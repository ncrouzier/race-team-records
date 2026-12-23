// The real routes of app/routes.js on a test app, logged in as the user each
// test gives, with the database calls they make stubbed.
const express = require('express');
const mongoose = require('mongoose');
const service = require('../app/service');
const raceSeriesSync = require('../app/raceSeriesSync');
const Member = require('../app/models/member');
const Race = require('../app/models/race');
const Result = require('../app/models/result');

let server, base, user;

const id = () => new mongoose.Types.ObjectId();
const memberId = id();
const admin = { _id: id(), username: 'admin', role: 'admin' };
const member = { _id: id(), username: 'ana', role: 'user', member: { _id: memberId } };

beforeAll(async () => {
    const app = express();
    require('../app/asyncErrors')(app);
    app.use(express.json());
    app.use((req, res, next) => {
        req.user = user;
        req.isAuthenticated = () => !!user;
        req.session = { destroy: done => done() };
        next();
    });
    // Looked up once as the routes load
    jest.spyOn(require('../app/models/systeminfo'), 'findOne').mockResolvedValue({});
    await require('../app/routes')(app, null, {}, null);
    server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
    base = 'http://127.0.0.1:' + server.address().port;
});
afterAll(() => new Promise(resolve => server.close(resolve)));

beforeEach(() => {
    user = null;
    jest.spyOn(service, 'getCachedSystemInfo').mockResolvedValue(null);
    jest.spyOn(service, 'logActivity').mockResolvedValue(null);
    jest.spyOn(require('../app/models/user'), 'updateOne').mockReturnValue({ exec: () => {} });
    jest.spyOn(raceSeriesSync, 'raceAssigned').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const send = (method, path, body) => fetch(base + path, {
    method, redirect: 'manual', headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(5000)
});

describe('PUT /api/races/:id', () => {
    test('is for admins: a member or visitor is refused before the race is read', async () => {
        const find = jest.spyOn(Race, 'findById').mockResolvedValue(null);
        expect((await send('PUT', '/api/races/' + id(), {})).status).toBe(401);
        user = member;
        expect((await send('PUT', '/api/races/' + id(), {})).status).toBe(401);
        expect(find).not.toHaveBeenCalled();
        user = admin;
        expect((await send('PUT', '/api/races/' + id(), {})).status).toBe(404);
    });
});

describe('PUT /api/members/:id/bio', () => {
    test('saves, logs and returns the bio without its script', async () => {
        user = member;
        const doc = { _id: memberId, firstname: 'Ana', lastname: 'B', bio: 'old', save: jest.fn().mockResolvedValue() };
        jest.spyOn(Member, 'findById').mockResolvedValue(doc);
        const res = await send('PUT', '/api/members/' + memberId + '/bio', { bio: '<b>Hi</b><img src="x" onerror="alert(1)">' });
        expect(res.status).toBe(200);
        expect((await res.json()).bio).toBe('<b>Hi</b><img src="x" />');
        expect(doc.bio).toBe('<b>Hi</b><img src="x" />');
        expect(service.logActivity.mock.calls[0][0].metadata).toMatchObject({ oldValue: 'old', newValue: '<b>Hi</b><img src="x" />' });
    });
});

describe('GET /logout', () => {
    test.each([['/form/abc', '/form/abc'], ['//example.com/x', '/'], ['/\\example.com', '/'], ['https://example.com', '/']])(
        'returnTo %s goes to %s', async (returnTo, expected) => {
            const res = await send('GET', '/logout?returnTo=' + encodeURIComponent(returnTo));
            expect(res.status).toBe(302);
            expect(res.headers.get('location')).toBe(expected);
        });
});

describe('saving a result always answers', () => {
    const race = {
        _id: id(), racename: 'Test 5K', racedate: '2026-05-01', isMultisport: false,
        location: { country: 'USA', state: 'MD' }, racetype: { _id: id(), name: '5k', surface: 'road' }
    };
    const body = { members: [{ _id: memberId }], race, time: 120000, isRecordEligible: true };
    const runner = { _id: memberId, sex: 'Female', dateofbirth: new Date('1990-01-01') };

    beforeEach(() => {
        user = admin;
        jest.spyOn(Member, 'findById').mockResolvedValue(runner);
        jest.spyOn(service, 'getAgeGrading').mockResolvedValue({ '5k': 900 });
        jest.spyOn(Race, 'findOne').mockResolvedValue(race);
        jest.spyOn(service, 'updateMemberStatsBulk').mockResolvedValue();
        jest.spyOn(service, 'updateAllLocationAchievements').mockResolvedValue();
        jest.spyOn(service, 'updateAllTeamRecordAchievements').mockResolvedValue();
        jest.spyOn(service, 'updateSystemInfoAndInvalidateSystemInfoCache').mockResolvedValue();
    });
    const stored = () => ({ _id: id(), members: [{ _id: memberId }], race, save: jest.fn().mockResolvedValue() });

    test('created, in a race already there', async () => {
        const create = jest.spyOn(Result, 'create').mockResolvedValue(stored());
        const newRace = jest.spyOn(Race, 'create');
        jest.spyOn(Result, 'findById').mockResolvedValue({ _id: 'r1' });
        const res = await send('POST', '/api/results', body);
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ _id: 'r1' });
        expect(create.mock.calls[0][0]).toMatchObject({ time: 120000, agegrade: '75.00', is_accepted: false });
        expect(newRace).not.toHaveBeenCalled();
    });

    test('created, with its race when that is new', async () => {
        Race.findOne.mockResolvedValue(null);
        const newRace = jest.spyOn(Race, 'create').mockResolvedValue(race);
        jest.spyOn(Result, 'create').mockResolvedValue(stored());
        jest.spyOn(Result, 'findById').mockResolvedValue({ _id: 'r1' });
        expect((await send('POST', '/api/results', body)).status).toBe(200);
        expect(newRace.mock.calls[0][0]).toMatchObject({ racename: 'Test 5K', clubRace: false });
    });

    test('the create fails: 500, and says it is not saved', async () => {
        jest.spyOn(Result, 'create').mockRejectedValue(new Error('validation'));
        const res = await send('POST', '/api/results', body);
        expect(res.status).toBe(500);
        expect(await res.json()).toMatchObject({ saved: false });
    });

    test('only the records update fails: 500, and says the result is there', async () => {
        jest.spyOn(Result, 'create').mockResolvedValue(stored());
        service.updateMemberStatsBulk.mockRejectedValue(new Error('stats'));
        const res = await send('POST', '/api/results', body);
        expect(res.status).toBe(500);
        expect(await res.json()).toMatchObject({ saved: true });
    });

    test('no runner, or one that is not in the database: 400', async () => {
        expect((await send('POST', '/api/results', { race })).status).toBe(400);
        Member.findById.mockResolvedValue(null);
        expect((await send('POST', '/api/results', body)).status).toBe(400);
        expect((await send('PUT', '/api/results/' + id(), body)).status).toBe(400);
    });

    test('an edit is saved', async () => {
        const result = stored();
        jest.spyOn(Result, 'findById').mockResolvedValue(result);
        jest.spyOn(Result, 'find').mockReturnValue({ where: () => ({ equals: () => ({ exec: async () => [result] }) }) });
        expect((await send('PUT', '/api/results/' + result._id, body)).status).toBe(200);
        expect(result.save).toHaveBeenCalled();
        expect(result.time).toBe(120000);
    });

    test('an edit that fails: 500; of a result that is gone: 404', async () => {
        const result = stored();
        result.save.mockRejectedValue(new Error('version'));
        const find = jest.spyOn(Result, 'findById').mockResolvedValue(result);
        const res = await send('PUT', '/api/results/' + result._id, body);
        expect(res.status).toBe(500);
        expect(await res.json()).toMatchObject({ saved: false });
        find.mockResolvedValue(null);
        expect((await send('PUT', '/api/results/' + id(), body)).status).toBe(404);
    });
});

describe('POST /api/racetypes', () => {
    const RaceType = require('../app/models/racetype');

    test('gives back the saved race type, with its id', async () => {
        user = admin;
        jest.spyOn(service, 'invalidateSystemInfoCache').mockResolvedValue();
        const _id = id();
        jest.spyOn(RaceType, 'create').mockResolvedValue({ _id, name: '12k' });
        const res = await send('POST', '/api/racetypes', { name: '12k' });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ _id: String(_id), name: '12k' });
    });

    test('answers when it cannot be saved: 500', async () => {
        user = admin;
        jest.spyOn(RaceType, 'create').mockRejectedValue(new Error('db'));
        expect((await send('POST', '/api/racetypes', { name: '12k' })).status).toBe(500);
    });
});

describe('isUserLoggedIn', () => {
    test.each([['user', true], ['captain', true], ['admin', true], ['disabled', false]])('%s: %s', (role, allowed) => {
        const next = jest.fn();
        const res = { status: jest.fn().mockReturnThis(), send: jest.fn() };
        service.isUserLoggedIn({ isAuthenticated: () => true, user: { role } }, res, next);
        expect(next).toHaveBeenCalledTimes(allowed ? 1 : 0);
        if (!allowed) expect(res.status).toHaveBeenCalledWith(401);
    });
});
