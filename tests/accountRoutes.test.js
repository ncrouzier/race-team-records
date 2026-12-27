// Logging in, signing up and one's own account: the real routes, passport and
// session, with the accounts kept in memory instead of the database.
const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const passport = require('passport');
const service = require('../app/service');
const siteEmail = require('../app/email');
const User = require('../app/models/user');
const loginCodes = require('../app/loginCodes');

jest.mock('../app/userSessions', () => ({ endSessions: jest.fn().mockResolvedValue(0) }));
const { endSessions } = require('../app/userSessions');

const PASSWORD = 'Harvest moon 5k';
let server, base, accounts, emails, ana, hash;

// The account a query finds: by id, email (text or expression) or token still valid
function find(query) {
    return accounts.find(account => Object.entries(query).every(([field, wanted]) => {
        if (wanted instanceof RegExp) return wanted.test(account[field]);
        if (wanted && wanted.$gt) return account[field] > wanted.$gt;
        return String(account[field]) === String(wanted);
    })) || null;
}

beforeAll(async () => {
    hash = await new User().generateHash(PASSWORD);
    require('../config/passport')(passport);
    const app = express();
    require('../app/asyncErrors')(app);
    app.use(express.json());
    app.use(session({ secret: 'test', resave: false, saveUninitialized: false }));
    app.use(passport.initialize());
    app.use(passport.session());
    app.use(flash());
    jest.spyOn(require('../app/models/systeminfo'), 'findOne').mockResolvedValue({});
    await require('../app/routes')(app, null, passport);
    server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
    base = 'http://127.0.0.1:' + server.address().port;
});
afterAll(() => new Promise(resolve => server.close(resolve)));

beforeEach(() => {
    process.env.SITE_URL = 'https://team.example';
    ana = new User({ username: 'ana', email: 'ana@example.com', role: 'user', enabled: true, password: hash });
    accounts = [ana, new User({ username: 'boss', email: 'boss@example.com', role: 'admin', enabled: true, password: hash })];
    emails = [];
    endSessions.mockClear();
    jest.spyOn(User, 'findOne').mockImplementation(async query => find(query));
    jest.spyOn(User, 'find').mockImplementation(async query => accounts.filter(a => a.role === query.role && a.enabled === query.enabled));
    jest.spyOn(User, 'findById').mockImplementation(id => {
        const found = Promise.resolve(find({ _id: id }));
        return Object.assign(found, { populate: () => found });
    });
    jest.spyOn(User, 'updateOne').mockImplementation((query, changes) => {
        Object.assign(find(query), changes);
        return Object.assign(Promise.resolve(), { exec: () => {} });
    });
    jest.spyOn(User.prototype, 'save').mockImplementation(async function () {
        if (!accounts.includes(this)) accounts.push(this);
        return this;
    });
    jest.spyOn(User.prototype, 'populate').mockImplementation(async function () { return this; });
    jest.spyOn(service, 'getCachedSystemInfo').mockResolvedValue({ memberUpdate: new Date('2026-12-01') });
    jest.spyOn(service, 'logActivity').mockResolvedValue(null);
    jest.spyOn(siteEmail, 'sendEmail').mockImplementation(async email => { emails.push(email); return { status: 'sent' }; });
});
afterEach(() => jest.restoreAllMocks());

// A browser: it keeps its session cookie from one request to the next
function browser() {
    let cookie = '';
    return async function (method, path, body) {
        const res = await fetch(base + path, {
            method, redirect: 'manual', headers: { 'content-type': 'application/json', cookie },
            body: body && JSON.stringify(body), signal: AbortSignal.timeout(2000)
        });
        if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
        const text = await res.text();
        let json = null;
        try { json = JSON.parse(text); } catch (e) { /* plain text */ }
        return { status: res.status, headers: res.headers, text, json };
    };
}
const who = async send => { const user = (await send('GET', '/api/login')).json.user; return user ? user.username : null; };
async function loggedIn() {
    const send = browser();
    expect((await send('POST', '/api/login', { email: 'ana@example.com', password: PASSWORD })).status).toBe(200);
    return send;
}

describe('a visitor', () => {
    test.each([
        ['GET', '/api/profile'], ['PUT', '/api/profile'], ['POST', '/api/profile/change-password'],
        ['GET', '/api/users/me/runner-style'], ['PUT', '/api/users/me/runner-style']
    ])('is refused %s %s', async (method, path) => {
        const res = await browser()(method, path, method === 'GET' ? undefined : { username: 'x', currentPassword: PASSWORD, newPassword: 'long enough' });
        expect(res.status).toBe(401);
        expect(User.prototype.save).not.toHaveBeenCalled();
        expect(User.updateOne).not.toHaveBeenCalled();
    });
});

describe('logging in with a password', () => {
    test('the right one, in any case of the email, opens a session; logging out ends it', async () => {
        const send = browser();
        const res = await send('POST', '/api/login', { email: ' Ana@Example.com ', password: PASSWORD });
        expect(res.status).toBe(200);
        expect(res.json.user.username).toBe('ana');
        expect(res.json.user).not.toHaveProperty('password');
        expect(ana.lastLogin).toBeInstanceOf(Date);
        expect(await who(send)).toBe('ana');
        expect((await send('GET', '/logout?returnTo=/records')).headers.get('location')).toBe('/records');
        expect(await who(send)).toBe(null);
    });

    test.each([
        ['a wrong password', { email: 'ana@example.com', password: 'nope' }],
        ['an unknown email', { email: 'zoe@example.com', password: PASSWORD }]
    ])('%s is refused, with the same answer', async (name, body) => {
        const send = browser();
        const res = await send('POST', '/api/login', body);
        expect(res.status).toBe(401);
        expect(res.json).toEqual(['Invalid email or password.']);
        expect(await who(send)).toBe(null);
    });

    test('an account waiting for approval is refused', async () => {
        ana.enabled = false;
        const send = browser();
        const res = await send('POST', '/api/login', { email: 'ana@example.com', password: PASSWORD });
        expect(res.status).toBe(401);
        expect(res.text).toMatch(/pending approval/);
        expect(await who(send)).toBe(null);
    });

    // Both are set up at the top of app/routes.js, before the login routes
    test('the answer says when the data last changed, and the visit is recorded', async () => {
        const send = await loggedIn();
        const res = await send('GET', '/api/login');
        expect(res.headers.get('x-member-update')).toBe('2026-12-01T00:00:00.000Z');
        expect(User.updateOne.mock.calls[0][1]).toEqual({ lastActive: expect.any(Date) });
    });
});

describe('signing up', () => {
    test('makes a disabled account, not logged in, and tells the person and the admins', async () => {
        const send = browser();
        const res = await send('POST', '/api/signup', { username: 'New', email: 'New@example.com', password: PASSWORD, role: 'admin', enabled: true });
        expect(res.status).toBe(200);
        expect(accounts[2]).toMatchObject({ username: 'New', email: 'new@example.com', role: 'user', enabled: false });
        expect(await who(send)).toBe(null);
        await new Promise(resolve => setTimeout(resolve, 20));
        expect(emails.map(e => [e.kind, e.to])).toEqual([
            ['account.created', 'new@example.com'], ['account.registration_notice', 'boss@example.com']]);
        expect(service.logActivity.mock.calls[0][0]).toMatchObject({ action: 'user_signup', targetName: 'New' });
    });

    test.each([
        ['an email already used', { email: 'ANA@example.com', password: PASSWORD }, /already exists/],
        ['a short password', { email: 'new@example.com', password: 'short' }, /at least 8/],
        ['a very long password', { email: 'new@example.com', password: 'x'.repeat(65) }, /no more than 64/]
    ])('%s is refused', async (name, body, message) => {
        const res = await browser()('POST', '/api/signup', Object.assign({ username: 'New' }, body));
        expect(res.status).toBe(401);
        expect(res.text).toMatch(message);
        expect(accounts).toHaveLength(2);
    });
});

describe('one\'s own account', () => {
    test('changes the name and email, and nothing else', async () => {
        const send = await loggedIn();
        const res = await send('PUT', '/api/profile', { username: 'Ana B', email: 'ana.b@example.com', role: 'admin', _id: String(accounts[1]._id) });
        expect(res.status).toBe(200);
        expect(ana).toMatchObject({ username: 'Ana B', email: 'ana.b@example.com', role: 'user' });
        expect(accounts[1].username).toBe('boss');
        expect((await send('GET', '/api/profile')).json.user.username).toBe('Ana B');
    });

    test('someone else\'s email is refused', async () => {
        const res = await (await loggedIn())('PUT', '/api/profile', { email: 'boss@example.com' });
        expect(res.status).toBe(400);
        expect(ana.email).toBe('ana@example.com');
    });

    test('a new password needs the current one, and logs out the other browsers', async () => {
        const send = await loggedIn();
        const change = (currentPassword, newPassword) => send('POST', '/api/profile/change-password', { currentPassword, newPassword });
        expect((await change('', 'A better one')).status).toBe(400);
        expect((await change(PASSWORD, 'short')).json.message).toMatch(/at least 8/);
        expect((await change('nope', 'A better one')).json.message).toBe('Current password is incorrect.');
        expect(ana.password).toBe(hash);
        expect(endSessions).not.toHaveBeenCalled();
        expect((await change(PASSWORD, 'A better one')).status).toBe(200);
        expect(await ana.validPassword('A better one')).toBe(true);
        expect(endSessions).toHaveBeenCalledWith(ana._id, expect.any(String));
    });

    test('the runner\'s style keeps only known colours and hairstyles', async () => {
        const send = await loggedIn();
        const runnerStyle = { female: { hair: '#a1B2c3', skin: 'red" onload="x', shoes: 'random', hairStyle: 19, other: 1 }, male: { hairStyle: 20 } };
        const res = await send('PUT', '/api/users/me/runner-style', { runnerStyle });
        expect(res.json).toEqual({ runnerStyle: { female: { hair: '#a1B2c3', shoes: 'random', hairStyle: 19 } } });
        expect((await send('GET', '/api/users/me/runner-style')).json).toEqual(res.json);
        expect((await send('PUT', '/api/users/me/runner-style', {})).status).toBe(400);
    });
});

describe('a forgotten password', () => {
    const token = () => emails[0].text.match(/reset-password\/(\w+)/)[1];

    test('is reset once with the emailed link, which logs out every browser', async () => {
        const send = browser();
        expect((await send('POST', '/api/forgot', { email: 'ANA@example.com' })).status).toBe(200);
        expect(emails[0]).toMatchObject({ kind: 'account.password_reset', to: 'ana@example.com', secrets: [token()] });
        expect(ana.resetPasswordToken).not.toBe(token());
        expect((await send('GET', '/api/reset/' + token())).status).toBe(200);
        expect((await send('POST', '/api/reset/' + token(), { password: 'short' })).status).toBe(400);
        expect((await send('POST', '/api/reset/' + token(), { password: 'A better one' })).status).toBe(200);
        expect(await ana.validPassword('A better one')).toBe(true);
        expect(endSessions).toHaveBeenCalledWith(ana._id);
        expect((await send('POST', '/api/reset/' + token(), { password: 'Once more now' })).status).toBe(400);
    });

    test('an old or invented link is refused', async () => {
        const send = browser();
        await send('POST', '/api/forgot', { email: 'ana@example.com' });
        ana.resetPasswordExpires = new Date(Date.now() - 1000);
        expect((await send('GET', '/api/reset/' + token())).status).toBe(400);
        expect((await send('POST', '/api/reset/' + token(), { password: 'A better one' })).status).toBe(400);
        expect((await send('POST', '/api/reset/0000', { password: 'A better one' })).status).toBe(400);
        expect(ana.password).toBe(hash);
    });

    test('an unknown email gets the same answer, and no email', async () => {
        const send = browser();
        const known = await send('POST', '/api/forgot', { email: 'ana@example.com' });
        const unknown = await send('POST', '/api/forgot', { email: 'a.a@example.com' });
        expect([unknown.status, unknown.text]).toEqual([known.status, known.text]);
        expect(emails).toHaveLength(1);
        expect((await send('POST', '/api/forgot', {})).status).toBe(400);
    });
});

describe('logging in by email', () => {
    const link = () => emails[0].text.match(/magic-login\/(\w+)(\S*)/);
    const code = () => emails[0].secrets[1];
    const ask = (send, more) => send('POST', '/api/login/magic', Object.assign({ email: 'ana@example.com' }, more));

    test('the link logs in once, and cancels its code', async () => {
        const send = browser();
        await ask(send, { returnTo: '/records' });
        expect(link()[2]).toBe('?returnTo=%2Frecords');
        const typed = code();
        expect((await send('POST', '/api/login/magic/' + link()[1])).json.user.username).toBe('ana');
        expect(await who(send)).toBe('ana');
        const other = browser();
        expect((await other('POST', '/api/login/magic/' + link()[1])).status).toBe(400);
        expect((await other('POST', '/api/login/magic-code', { email: 'ana@example.com', code: typed })).status).toBe(400);
        expect(await who(other)).toBe(null);
    });

    test('the code logs in once, and cancels its link', async () => {
        const send = browser();
        await ask(send);
        expect((await send('POST', '/api/login/magic-code', { email: 'Ana@example.com', code: code() })).status).toBe(200);
        expect(await who(send)).toBe('ana');
        const other = browser();
        expect((await other('POST', '/api/login/magic/' + link()[1])).status).toBe(400);
        expect((await other('POST', '/api/login/magic-code', { email: 'ana@example.com', code: code() })).status).toBe(400);
    });

    test('too many wrong codes cancel it, and the link', async () => {
        const send = browser();
        await ask(send);
        const wrong = code() === '111111' ? '222222' : '111111';
        const answers = [];
        for (let i = 0; i < loginCodes.MAX_ATTEMPTS; i++) {
            answers.push(!!(await send('POST', '/api/login/magic-code', { email: 'ana@example.com', code: wrong })).json.cancelled);
        }
        expect(answers).toEqual([false, false, false, false, true]);
        expect((await send('POST', '/api/login/magic-code', { email: 'ana@example.com', code: code() })).status).toBe(400);
        expect((await send('POST', '/api/login/magic/' + link()[1])).status).toBe(400);
        expect(await who(send)).toBe(null);
    });

    test('an unknown or disabled account gets the same answer, and no email', async () => {
        const send = browser();
        const known = await ask(send);
        const unknown = await ask(send, { email: 'zoe@example.com' });
        ana.enabled = false;
        const disabled = await ask(send);
        expect([unknown.status, unknown.text, disabled.status, disabled.text]).toEqual([known.status, known.text, known.status, known.text]);
        expect(emails).toHaveLength(1);
        // Disabled since the email went out
        expect((await send('POST', '/api/login/magic/' + link()[1])).status).toBe(403);
        expect((await send('POST', '/api/login/magic-code', { email: 'ana@example.com', code: code() })).status).toBe(403);
        expect(await who(send)).toBe(null);
    });

    test('a link after 15 minutes is refused, and one never leads to another site', async () => {
        const send = browser();
        await ask(send, { returnTo: '//example.com' });
        expect(link()[2]).toBe('');
        ana.magicLoginTokenExpires = new Date(Date.now() - 1000);
        expect((await send('POST', '/api/login/magic/' + link()[1])).status).toBe(400);
        expect((await send('POST', '/api/login/magic-code', { email: 'ana@example.com', code: code() })).status).toBe(400);
    });

    test('an email that cannot be sent says so', async () => {
        siteEmail.sendEmail.mockResolvedValue({ status: 'failed' });
        expect((await ask(browser())).status).toBe(500);
        expect((await browser()('POST', '/api/forgot', { email: 'ana@example.com' })).status).toBe(500);
    });
});

// The person gets an error to read, not a page that waits for ever
describe('when the database fails', () => {
    const down = () => Promise.reject(new Error('db down'));
    const requests = [
        ['POST', '/api/login', { email: 'ana@example.com', password: PASSWORD }],
        ['POST', '/api/signup', { username: 'New', email: 'new@example.com', password: PASSWORD }],
        ['POST', '/api/forgot', { email: 'ana@example.com' }],
        ['GET', '/api/reset/abc', undefined],
        ['POST', '/api/reset/abc', { password: 'A better one' }],
        ['POST', '/api/login/magic', { email: 'ana@example.com' }],
        ['POST', '/api/login/magic/abc', {}],
        ['POST', '/api/login/magic-code', { email: 'ana@example.com', code: '042917' }]
    ];
    beforeEach(() => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        // The link /abc and the code 042917 are good
        const crypto = require('crypto');
        ana.magicLoginTokenHash = ana.resetPasswordToken = crypto.createHash('sha256').update('abc').digest('hex');
        ana.magicLoginTokenExpires = ana.resetPasswordExpires = new Date(Date.now() + 60000);
        ana.magicLoginCodeHash = loginCodes.hashCode(ana._id, '042917');
    });

    test.each(requests)('reading an account, %s %s answers with a 500', async (method, path, body) => {
        User.findOne.mockImplementation(down);
        const send = browser();
        expect((await send(method, path, body)).status).toBe(500);
        expect(await who(send)).toBe(null);
        expect(emails).toHaveLength(0);
    });

    test.each(requests.filter(([method, path]) => method === 'POST' && path !== '/api/login'))(
        'saving it, %s %s answers with a 500, and nobody is logged in or emailed', async (method, path, body) => {
            User.prototype.save.mockImplementation(down);
            const send = browser();
            expect((await send(method, path, body)).status).toBe(500);
            expect(await who(send)).toBe(null);
            expect(emails).toHaveLength(0);
        });

    test('the date of the last login not being saved does not stop a login', async () => {
        User.prototype.save.mockImplementation(down);
        expect(await who(await loggedIn())).toBe('ana');
    });
});
