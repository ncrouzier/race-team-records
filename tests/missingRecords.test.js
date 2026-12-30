// Requests about something that is not there, or whose address holds no id at
// all, say so (they used to leave the page waiting), and an edited race type
// reaches its races, series and results before the answer.
const service = require('../app/service');
const Member = require('../app/models/member');
const Race = require('../app/models/race');
const RaceSeries = require('../app/models/raceseries');
const RaceType = require('../app/models/racetype');
const Result = require('../app/models/result');
const SystemInfo = require('../app/models/systeminfo');
const VolunteerJob = require('../app/models/volunteerjob');
const { start, quiet, id, account } = require('./support/routes');

let site;
beforeAll(async () => { site = await start(); });
afterAll(() => site.stop());
beforeEach(() => {
    quiet();
    jest.spyOn(service, 'invalidateSystemInfoCache').mockResolvedValue();
    site.as(account('admin'));
});
afterEach(() => jest.restoreAllMocks());

describe('something that is not there: 404', () => {
    beforeEach(() => {
        [Race, RaceType, Result, VolunteerJob].forEach(model => jest.spyOn(model, 'findById').mockResolvedValue(null));
        jest.spyOn(Member, 'findOne').mockReturnValue({ select() { return this; }, lean() { return this; }, exec: async () => null });
    });
    test.each([
        ['GET', '/api/races/'], ['GET', '/api/racetypes/'], ['PUT', '/api/racetypes/'],
        ['GET', '/api/volunteerjobs/'], ['DELETE', '/api/results/'], ['GET', '/api/members/']
    ])('%s %s:id', async (method, path) => {
        const answer = await site.send(method, path + id(), method === 'PUT' ? {} : undefined);
        expect(answer.status).toBe(404);
        expect(answer.json.error).toMatch(/not found/);
    });

    test.each(['/api/races/nope', '/api/racetypes/nope', '/api/volunteerjobs/nope'])('GET %s: the database is not asked', async path => {
        expect((await site.send('GET', path)).status).toBe(404);
        [Race, RaceType, VolunteerJob].forEach(model => expect(model.findById).not.toHaveBeenCalled());
    });

    test('a result: an empty answer, as the pages expect', async () => {
        expect(await site.send('GET', '/api/results/' + id())).toMatchObject({ status: 200, json: null });
        expect(await site.send('GET', '/api/results/nope')).toMatchObject({ status: 200, json: null });
    });
});

describe('PUT /api/racetypes/:id', () => {
    const typeId = id();
    const fields = { name: '5k', surface: 'road', meters: 5000, miles: 3.1, isVariable: false, hasAgeGradedInfo: true };
    let results;
    const stub = count => {
        jest.spyOn(RaceType, 'findById').mockResolvedValue({ _id: typeId, save: jest.fn().mockResolvedValue() });
        results = Array.from({ length: count }, (_, i) => ({
            race: { racetype: { _id: typeId, name: 'old', meters: 1000 + i, miles: i } },
            save: jest.fn(async function () { await new Promise(resolve => setTimeout(resolve, 1)); this.saved = true; })
        }));
        jest.spyOn(Result, 'find').mockResolvedValue(results);
        [Race, RaceSeries].forEach(model => jest.spyOn(model, 'updateMany').mockResolvedValue({}));
        jest.spyOn(SystemInfo, 'updateOne').mockResolvedValue({});
    };
    const copied = () => [Race, RaceSeries].map(model => model.updateMany.mock.calls);

    test('its races and series follow, and browsers read the races again', async () => {
        stub(0);
        await site.send('PUT', '/api/racetypes/' + typeId, fields);
        const call = [{ 'racetype._id': typeId }, {
            $set: Object.fromEntries(Object.entries(fields).map(([key, value]) => ['racetype.' + key, value])), $unset: { 'racetype.duration': 1 }
        }];
        expect(copied()).toEqual([[call], [call]]);
        expect(SystemInfo.updateOne).toHaveBeenCalledWith({ name: 'mcrrc' }, { $set: { raceUpdate: expect.any(Date) } });
    });

    test('every result is saved, then the cache dropped, then the answer', async () => {
        stub(250);
        service.invalidateSystemInfoCache.mockImplementation(async () => { expect(results.every(result => result.saved)).toBe(true); });
        expect(await site.send('PUT', '/api/racetypes/' + typeId, fields)).toMatchObject({ status: 200, json: { status: 200 } });
        expect(service.invalidateSystemInfoCache).toHaveBeenCalledTimes(1);
        expect(results[249].race.racetype).toEqual({ _id: typeId, ...fields });
    });

    test('a variable one: each result keeps its own length', async () => {
        stub(2);
        await site.send('PUT', '/api/racetypes/' + typeId, { ...fields, isVariable: true });
        expect(results[1].race.racetype).toMatchObject({ name: '5k', meters: 1001, miles: 1, isVariable: true });
        copied().forEach(([[, { $set }]]) => {
            expect($set).toMatchObject({ 'racetype.name': '5k', 'racetype.isVariable': true });
            expect(Object.keys($set)).not.toEqual(expect.arrayContaining(['racetype.meters']));
            expect(Object.keys($set)).not.toEqual(expect.arrayContaining(['racetype.miles']));
        });
    });

    test('one result fails: the others are saved, and the answer says so', async () => {
        stub(150);
        results[3].save.mockRejectedValue(new Error('not valid'));
        const answer = await site.send('PUT', '/api/racetypes/' + typeId, fields);
        expect(answer.status).toBe(500);
        expect(answer.json.error).toMatch(/not 1 of its 150 results/);
        expect(results.filter(result => result.saved)).toHaveLength(149);
    });
});
