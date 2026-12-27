// The admins' Users page: the accounts of the site
const service = require('../app/service');
const siteEmail = require('../app/email');
const User = require('../app/models/user');
const { start, quiet, id, account } = require('./support/routes');

const PASSWORD = 'Harvest moon 5k';
const admin = account('admin'), captain = account('captain'), member = account('user');
let site, ana;

beforeAll(async () => { site = await start(); });
afterAll(() => site.stop());
beforeEach(() => {
    quiet();
    process.env.SITE_URL = 'https://team.example';
    ana = new User({ username: 'ana', email: 'ana@example.com', role: 'user', enabled: false, password: 'hash' });
    jest.spyOn(User, 'findById').mockImplementation(async wanted => String(wanted) === String(ana._id) ? ana : null);
    jest.spyOn(User, 'findOne').mockImplementation(async query => query.email === ana.email ? ana : null);
    jest.spyOn(User, 'findByIdAndDelete').mockResolvedValue(ana);
    jest.spyOn(User.prototype, 'save').mockImplementation(async function () { return this; });
    jest.spyOn(User.prototype, 'populate').mockImplementation(async function () { return this; });
    jest.spyOn(siteEmail, 'sendEmail').mockResolvedValue({ status: 'sent' });
    site.as(admin);
});
afterEach(() => jest.restoreAllMocks());

// The list, as the database gives it (or the error it gives)
function stored(users) {
    const query = { populate: () => query, sort: () => query, lean: async () => { if (users instanceof Error) throw users; return users; } };
    return jest.spyOn(User, 'find').mockReturnValue(query);
}

test.each([['visitor', null], ['member', member], ['captain', captain]])('a %s is refused, and nothing is read or changed', async (name, someone) => {
    const find = stored([]);
    site.as(someone);
    for (const [method, path] of [['GET', ''], ['POST', ''], ['PUT', '/' + ana._id], ['DELETE', '/' + ana._id]]) {
        const res = await site.send(method, '/api/users' + path, method === 'GET' ? undefined : { username: 'x', email: 'x@example.com', password: PASSWORD, role: 'admin' });
        expect([method, res.status]).toEqual([method, 401]);
    }
    [find, User.findById, User.findByIdAndDelete, User.prototype.save].forEach(call => expect(call).not.toHaveBeenCalled());
});

describe('the list', () => {
    test('comes without password hashes, with who is on the site now', async () => {
        const old = new Date('2026-01-01');
        const find = stored([{ _id: admin._id, username: 'admin', lastActive: old }, { _id: id(), username: 'zoe', lastActive: old }]);
        const { status, json } = await site.send('GET', '/api/users');
        expect(status).toBe(200);
        expect(find).toHaveBeenCalledWith({}, User.WITHOUT_SECRETS);
        // The admin asking is active this minute; the database may be 5 minutes behind
        expect(Date.now() - new Date(json[0].lastActive)).toBeLessThan(5000);
        expect(json[1].lastActive).toBe(old.toISOString());
    });

    test('a database error is answered with a 500', async () => {
        stored(new Error('db down'));
        expect((await site.send('GET', '/api/users')).status).toBe(500);
    });
});

describe('adding an account', () => {
    test('enabled, with its password hashed, and in the activity log', async () => {
        const create = User.prototype.save;
        const { status, json } = await site.send('POST', '/api/users', { username: 'New', email: 'new@example.com', password: PASSWORD, role: 'captain' });
        expect(status).toBe(200);
        expect(json).toMatchObject({ username: 'New', email: 'new@example.com', role: 'captain', enabled: true });
        expect(json).not.toHaveProperty('password');
        expect(await create.mock.contexts[0].validPassword(PASSWORD)).toBe(true);
        expect(service.logActivity.mock.calls[0][0]).toMatchObject({ action: 'user_created', username: 'admin', targetName: 'New' });
    });

    test('is a plain user unless told otherwise', async () => {
        expect((await site.send('POST', '/api/users', { username: 'New', email: 'new@example.com', password: PASSWORD })).json.role).toBe('user');
    });

    test.each([
        ['no email', { username: 'New', password: PASSWORD }, /required/],
        ['a short password', { username: 'New', email: 'new@example.com', password: 'short' }, /at least 8/],
        ['an email already used', { username: 'New', email: 'ana@example.com', password: PASSWORD }, /already exists/]
    ])('%s is refused', async (name, body, message) => {
        const { status, json } = await site.send('POST', '/api/users', body);
        expect(status).toBe(400);
        expect(json.error).toMatch(message);
        expect(User.prototype.save).not.toHaveBeenCalled();
    });
});

describe('changing an account', () => {
    const change = body => site.send('PUT', '/api/users/' + ana._id, body);

    test('only what is sent changes, never the password', async () => {
        ana.member = id();
        const { status, json } = await change({ role: 'captain', password: 'Another one' });
        expect(status).toBe(200);
        expect(json).toMatchObject({ username: 'ana', role: 'captain', enabled: false, member: String(ana.member) });
        expect(ana.password).toBe('hash');
    });

    test('the member can be taken off', async () => {
        ana.member = id();
        await change({ member: '' });
        expect(ana.member).toBeNull();
    });

    test('enabling it emails the person, once and only when asked', async () => {
        await change({ enabled: true, notifyUser: true });
        expect(ana.enabled).toBe(true);
        expect(siteEmail.sendEmail).toHaveBeenCalledTimes(1);
        expect(siteEmail.sendEmail.mock.calls[0][0]).toMatchObject({ kind: 'account.activated', to: 'ana@example.com', sentBy: admin });
        await change({ enabled: true, notifyUser: true });
        ana.enabled = false;
        await change({ enabled: true });
        expect(siteEmail.sendEmail).toHaveBeenCalledTimes(1);
    });

    test('one that is not there: 404', async () => {
        expect((await site.send('PUT', '/api/users/' + id(), { role: 'admin' })).status).toBe(404);
    });
});

describe('deleting an account', () => {
    test('works for another one, not one\'s own', async () => {
        expect((await site.send('DELETE', '/api/users/' + admin._id)).status).toBe(400);
        expect(User.findByIdAndDelete).not.toHaveBeenCalled();
        expect((await site.send('DELETE', '/api/users/' + ana._id)).json).toEqual({ success: true });
        expect(User.findByIdAndDelete).toHaveBeenCalledWith(String(ana._id));
    });
});
