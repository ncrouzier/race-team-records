// The admins' Activity Log page
const service = require('../app/service');
const ActivityLog = require('../app/models/activitylog');
const User = require('../app/models/user');
const { start, quiet, id, account } = require('./support/routes');

const admin = Object.assign(account('admin'), { lastSeenActivityLogAt: new Date('2026-12-10') });
let site;

beforeAll(async () => { site = await start(); });
afterAll(() => site.stop());
beforeEach(() => {
    quiet();
    site.as(admin);
    jest.spyOn(ActivityLog, 'updateOne').mockResolvedValue({});
    jest.spyOn(ActivityLog, 'findByIdAndDelete').mockResolvedValue({});
    jest.spyOn(ActivityLog, 'distinct').mockResolvedValue(['result_created', 'user_signup']);
});
afterEach(() => jest.restoreAllMocks());

// The entries the database gives, and what it was asked
function stored(logs, total = logs.length) {
    const asked = {};
    const query = {
        sort: value => { asked.sort = value; return query; }, skip: value => { asked.skip = value; return query; },
        limit: value => { asked.limit = value; return query; }, lean: async () => logs
    };
    jest.spyOn(ActivityLog, 'countDocuments').mockResolvedValue(total);
    jest.spyOn(ActivityLog, 'find').mockImplementation(filter => { asked.filter = filter; return query; });
    return asked;
}

test.each([['visitor', null], ['member', account('user')], ['captain', account('captain')]])('a %s is refused, and nothing is read or changed', async (name, someone) => {
    stored([]);
    jest.spyOn(service, 'getUnseenActivityLogCount');
    site.as(someone);
    for (const [method, path] of [['GET', ''], ['GET', '/actions'], ['GET', '/unseen-count'], ['DELETE', '/' + id()], ['POST', '/' + id() + '/seen'], ['POST', '/mark-seen']]) {
        expect([method, path, (await site.send(method, '/api/activitylogs' + path)).status]).toEqual([method, path, 401]);
    }
    [ActivityLog.find, ActivityLog.distinct, ActivityLog.findByIdAndDelete, ActivityLog.updateOne, service.getUnseenActivityLogCount]
        .forEach(call => expect(call).not.toHaveBeenCalled());
});

describe('a page of the log', () => {
    test('newest first, 50 at a time', async () => {
        const asked = stored([], 120);
        expect((await site.send('GET', '/api/activitylogs')).json).toEqual({ logs: [], total: 120, page: 1, pages: 3 });
        expect(asked).toEqual({ filter: {}, sort: '-createdAt', skip: 0, limit: 50 });
        expect((await site.send('GET', '/api/activitylogs?page=3&limit=20')).json).toMatchObject({ page: 3, pages: 6 });
        expect(asked).toMatchObject({ skip: 40, limit: 20 });
    });

    test('by action, person (as typed) and days, the last one whole', async () => {
        const asked = stored([]);
        await site.send('GET', '/api/activitylogs?action=user_signup&username=a.b(&from=2026-12-01&to=2026-12-02');
        expect(asked.filter).toEqual({
            action: 'user_signup', username: /a\.b\(/i,
            createdAt: { $gte: new Date('2026-12-01T00:00:00Z'), $lt: new Date('2026-12-03T00:00:00Z') }
        });
        await site.send('GET', '/api/activitylogs?action=All&from=yesterday');
        expect(asked.filter).toEqual({});
    });

    test('says which entries this admin has not seen, not who has', async () => {
        const after = new Date('2026-12-20');
        stored([
            { _id: 1, createdAt: after }, { _id: 2, createdAt: new Date('2026-12-01') }, { _id: 3, createdAt: after, handled: true },
            { _id: 4, createdAt: after, seenBy: [admin._id] }, { _id: 5, createdAt: after, seenBy: [id()] }
        ]);
        const { logs } = (await site.send('GET', '/api/activitylogs')).json;
        expect(logs.map(log => log.unseen)).toEqual([true, false, false, false, true]);
        logs.forEach(log => expect(log).not.toHaveProperty('seenBy'));
    });
});

test('the actions, for the filter', async () => {
    expect((await site.send('GET', '/api/activitylogs/actions')).json).toEqual(['result_created', 'user_signup']);
});

test('the count of unseen entries is this admin\'s', async () => {
    const count = jest.spyOn(service, 'getUnseenActivityLogCount').mockResolvedValue(4);
    expect((await site.send('GET', '/api/activitylogs/unseen-count')).json).toEqual({ count: 4 });
    expect(count).toHaveBeenCalledWith(admin);
});

test('opening an entry marks that one seen; marking all moves this admin\'s date', async () => {
    const entry = String(id());
    expect((await site.send('POST', '/api/activitylogs/' + entry + '/seen')).status).toBe(200);
    expect(ActivityLog.updateOne).toHaveBeenCalledWith({ _id: entry }, { $addToSet: { seenBy: admin._id } });
    const { json } = await site.send('POST', '/api/activitylogs/mark-seen');
    expect(User.updateOne).toHaveBeenCalledWith({ _id: admin._id }, { lastSeenActivityLogAt: new Date(json.lastSeenActivityLogAt) });
    expect(ActivityLog.updateOne).toHaveBeenCalledTimes(1);
});

test('an entry is deleted', async () => {
    const entry = String(id());
    expect((await site.send('DELETE', '/api/activitylogs/' + entry)).status).toBe(200);
    expect(ActivityLog.findByIdAndDelete).toHaveBeenCalledWith(entry);
});

test('a database error is answered with a 500', async () => {
    stored([]);
    [ActivityLog.countDocuments, ActivityLog.distinct, ActivityLog.updateOne, ActivityLog.findByIdAndDelete]
        .forEach(call => call.mockRejectedValue(new Error('db down')));
    for (const [method, path] of [['GET', ''], ['GET', '/actions'], ['DELETE', '/' + id()], ['POST', '/' + id() + '/seen']]) {
        expect([method, path, (await site.send(method, '/api/activitylogs' + path)).status]).toEqual([method, path, 500]);
    }
});
