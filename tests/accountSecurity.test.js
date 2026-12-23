const mongoose = require('mongoose');
const { sanitizeBio } = require('../app/bioHtml');
const { endSessions } = require('../app/userSessions');
const returnPath = require('../config/returnPath');
const User = require('../app/models/user');

afterEach(() => jest.restoreAllMocks());

describe('sanitizeBio', () => {
    test('takes out scripts, event handlers and script links', () => {
        const out = sanitizeBio('<img src="x" onerror="alert(1)"><script>alert(2)</script><a href="javascript:alert(3)">me</a><svg onload="alert(4)"></svg>');
        expect(out).not.toMatch(/onerror|onload|script|alert/i);
        expect(out).toContain('<img src="x"');
        expect(out).toContain('me</a>');
    });

    test('keeps what the bio editor writes, and the labels it reads back', () => {
        const out = sanitizeBio('<span class="bold">Hometown: </span>Rockville<br>\n' +
            '<a href="https://www.strava.com/athletes/1" target="blank"><img src="images/strava.png" width="20" height="20"></a>');
        expect(out).toContain('<span class="bold">Hometown: </span>Rockville');
        expect(out).toContain('<a href="https://www.strava.com/athletes/1" target="blank">');
        expect(out).toContain('<img src="images/strava.png" width="20" height="20"');
    });

    test('only the known classes, and no bio stays no bio', () => {
        expect(sanitizeBio('<span class="bold modal-backdrop">a</span>')).toBe('<span class="bold">a</span>');
        expect(sanitizeBio(undefined)).toBeUndefined();
        expect(sanitizeBio(null)).toBeNull();
        expect(sanitizeBio('')).toBe('');
    });
});

describe('returnPath.isSafe', () => {
    test.each(['/', '/form/abc', '/pages/handbook?x=1#top', '/results?next=https://example.com'])('%s is on this site', path => {
        expect(returnPath.isSafe(path)).toBe(true);
    });

    test.each(['//example.com', '/\\example.com', '/\t/example.com', '/\n/example.com', '\\\\example.com',
        'https://example.com', 'javascript:alert(1)', 'form', '', null, undefined, ['/a']])('%j is refused', path => {
        expect(returnPath.isSafe(path)).toBe(false);
    });
});

describe('what a user record sends to a browser', () => {
    const secrets = {
        password: 'hash', resetPasswordToken: 'reset', resetPasswordExpires: new Date(),
        magicLoginTokenHash: 'link', magicLoginTokenExpires: new Date(), magicLoginCodeHash: 'code', magicLoginCodeAttempts: 1
    };

    test('no password hash or login token, and the rest is there', () => {
        const user = new User(Object.assign({ username: 'ana', email: 'ana@example.com', role: 'user', enabled: true }, secrets));
        const sent = JSON.parse(JSON.stringify({ user })).user;
        Object.keys(secrets).forEach(field => expect(sent).not.toHaveProperty(field));
        expect(sent).toMatchObject({ username: 'ana', email: 'ana@example.com', role: 'user', enabled: true });
        // The document itself still has them
        expect(user.password).toBe('hash');
    });

    test('WITHOUT_SECRETS leaves out the same fields', () => {
        expect(User.WITHOUT_SECRETS.split(' ').sort()).toEqual(Object.keys(secrets).map(f => '-' + f).sort());
    });
});

describe('a logged-in browser', () => {
    function deserialize(found) {
        const passport = { serializeUser: () => {}, use: () => {}, deserializeUser: fn => { passport.fn = fn; } };
        require('../config/passport')(passport);
        jest.spyOn(User, 'findById').mockReturnValue({ populate: () => found });
        return new Promise(resolve => passport.fn('id', (err, user) => resolve({ err, user })));
    }

    test('stays logged in while the account is enabled', async () => {
        const user = { enabled: true };
        expect(await deserialize(Promise.resolve(user))).toEqual({ err: null, user });
    });

    test('is logged out once the account is disabled or deleted', async () => {
        expect((await deserialize(Promise.resolve({ enabled: false }))).user).toBe(false);
        expect((await deserialize(Promise.resolve(null))).user).toBe(false);
    });

    test('a database error is reported, not left hanging', async () => {
        const boom = new Error('db down');
        expect((await deserialize(Promise.reject(boom))).err).toBe(boom);
    });
});

describe('endSessions', () => {
    function sessions(deleteMany) {
        return jest.spyOn(mongoose.connection, 'collection').mockReturnValue({ deleteMany });
    }

    test('ends every session of the user, or all but the one given', async () => {
        const deleteMany = jest.fn().mockResolvedValue({ deletedCount: 2 });
        sessions(deleteMany);
        expect(await endSessions('u1')).toBe(2);
        expect(deleteMany).toHaveBeenLastCalledWith({ 'session.passport.user': 'u1' });
        await endSessions('u1', 'here');
        expect(deleteMany).toHaveBeenLastCalledWith({ 'session.passport.user': 'u1', _id: { $ne: 'here' } });
    });

    test('a failure is logged, the password change stands', async () => {
        const log = jest.spyOn(console, 'error').mockImplementation(() => {});
        sessions(jest.fn().mockRejectedValue(new Error('no')));
        expect(await endSessions('u1')).toBe(0);
        expect(log).toHaveBeenCalled();
    });
});
