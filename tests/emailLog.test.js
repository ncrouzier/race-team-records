const { createEmailSender, KINDS, kindsFor, canRead, logQuery, redact, addresses } = require('../app/email');
const { logEntry } = require('../migrations/move-application-emails-to-log');

// A sender with a fake transport and model: what was sent, what was logged
function setup(options) {
    options = options || {};
    const sent = [];
    const logged = [];
    const sender = createEmailSender({
        env: Object.assign({ MCRRC_FROM_EMAIL: 'team@mcrrc.example', SEND_EMAIL_FOR_FORM: 'true' }, options.env),
        transport: () => ({
            sendMail: async mail => {
                if (options.fail) throw new Error('Brevo API error 401: bad key');
                sent.push(mail);
                return { messageId: '<abc@brevo>' };
            }
        }),
        EmailLog: {
            create: async record => {
                if (options.logFails) throw new Error('database down');
                const doc = Object.assign({ _id: 'log' + (logged.length + 1) }, record);
                logged.push(doc);
                return doc;
            }
        }
    });
    return { sender, sent, logged };
}

beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('sendEmail', () => {
    test('sends and logs, from the team, by the site', async () => {
        const { sender, sent, logged } = setup();
        const log = await sender.sendEmail({
            kind: 'account.activated', to: 'runner@x.org', subject: 'Activated', text: 'Hi',
            about: { type: 'user', id: 'u1', name: 'runner' }
        });
        expect(sent).toHaveLength(1);
        expect(sent[0]).toMatchObject({ to: 'runner@x.org', subject: 'Activated', text: 'Hi', from: { address: 'team@mcrrc.example' } });
        expect(logged).toHaveLength(1);
        expect(log).toMatchObject({
            kind: 'account.activated', audience: 'admin', status: 'sent', providerMessageId: '<abc@brevo>',
            to: [{ address: 'runner@x.org' }], from: { name: 'MCRRC Racing Team', address: 'team@mcrrc.example' },
            sentBy: { username: 'system' }, about: { type: 'user', id: 'u1', name: 'runner' }, redacted: false
        });
    });

    test('a captain sending by hand, with the captains in bcc', async () => {
        const { sender } = setup();
        const log = await sender.sendEmail({
            kind: 'application.approval', to: 'applicant@x.org', bcc: 'captains@x.org', subject: 'Welcome', html: '<p>Welcome</p>',
            sentBy: { _id: 'c1', username: 'captainjane' }
        });
        expect(log).toMatchObject({ audience: 'captain', status: 'sent', sentBy: { user: 'c1', username: 'captainjane' }, bcc: [{ address: 'captains@x.org' }] });
    });

    test('a failure is logged with its reason, and does not throw', async () => {
        const { sender, logged } = setup({ fail: true });
        const log = await sender.sendEmail({ kind: 'contact.message', to: 'team@x.org', subject: 'Hello', text: 'Hi' });
        expect(log.status).toBe('failed');
        expect(log.error).toMatch(/401/);
        expect(logged).toHaveLength(1);
    });

    test('form emails switched off are logged as not sent, and not sent', async () => {
        const { sender, sent } = setup({ env: { SEND_EMAIL_FOR_FORM: '' } });
        const log = await sender.sendEmail({ kind: 'application.notice', to: 'captains@x.org', subject: 'New', text: 'x' });
        expect(log.status).toBe('off');
        expect(sent).toHaveLength(0);
    });

    test('the switch only applies to the form emails', async () => {
        const { sender, sent } = setup({ env: { SEND_EMAIL_FOR_FORM: '' } });
        const log = await sender.sendEmail({ kind: 'account.password_changed', to: 'a@x.org', subject: 'Changed', text: 'x' });
        expect(log.status).toBe('sent');
        expect(sent).toHaveLength(1);
    });

    test('secrets go out in the email but not into the log', async () => {
        const { sender, sent } = setup();
        const log = await sender.sendEmail({
            kind: 'account.login_link', to: 'a@x.org', subject: 'Login',
            text: 'Link: https://site/magic-login/tok123?returnTo=%2F\nCode: 482913\nAgain tok123',
            secrets: ['tok123', '482913']
        });
        expect(sent[0].text).toContain('tok123');
        expect(sent[0].text).toContain('482913');
        expect(log.text).not.toContain('tok123');
        expect(log.text).not.toContain('482913');
        expect(log.text).toBe('Link: https://site/magic-login/[removed]?returnTo=%2F\nCode: [removed]\nAgain [removed]');
        expect(log.redacted).toBe(true);
    });

    test('no recipient: nothing sent, nothing logged', async () => {
        const { sender, sent, logged } = setup();
        expect(await sender.sendEmail({ kind: 'application.notice', to: '', subject: 'x', text: 'x' })).toBeNull();
        expect(sent).toHaveLength(0);
        expect(logged).toHaveLength(0);
    });

    test('a log that cannot be saved still says what happened', async () => {
        const { sender, sent } = setup({ logFails: true });
        const log = await sender.sendEmail({ kind: 'account.created', to: 'a@x.org', subject: 'x', text: 'x' });
        expect(sent).toHaveLength(1);
        expect(log.status).toBe('sent');
    });

    test('an unknown kind is a programming error', async () => {
        const { sender } = setup();
        await expect(sender.sendEmail({ kind: 'nope', to: 'a@x.org', subject: 'x' })).rejects.toThrow(/Unknown email kind/);
    });
});

describe('who reads what', () => {
    test('captains: their duties only; admins: everything; others: nothing', () => {
        expect(kindsFor('captain').sort()).toEqual(Object.keys(KINDS).filter(k => KINDS[k].audience === 'captain').sort());
        expect(kindsFor('captain')).toContain('application.approval');
        expect(kindsFor('captain')).toContain('comprace.response_notice');
        expect(kindsFor('captain')).not.toContain('account.login_link');
        expect(kindsFor('admin')).toHaveLength(Object.keys(KINDS).length);
        expect(kindsFor('user')).toEqual([]);
    });

    test('canRead', () => {
        expect(canRead('captain', { audience: 'captain' })).toBe(true);
        expect(canRead('captain', { audience: 'admin' })).toBe(false);
        expect(canRead('admin', { audience: 'admin' })).toBe(true);
        expect(canRead('user', { audience: 'captain' })).toBe(false);
        expect(canRead('admin', null)).toBe(false);
    });

    test('a captain\'s query is held to the captains\' emails, whatever is asked', () => {
        expect(logQuery('captain', {})).toEqual({ audience: 'captain' });
        // An admin-only kind asked for is ignored, and the audience stays
        expect(logQuery('captain', { kind: 'account.password_reset' })).toEqual({ audience: 'captain' });
        expect(logQuery('admin', { kind: 'account.password_reset' })).toEqual({ kind: 'account.password_reset' });
    });

    test('status, dates (the whole "to" day) and search words', () => {
        const q = logQuery('admin', { status: 'failed', from: '2026-12-01', to: '2026-12-03', q: 'jane approved' });
        expect(q.status).toBe('failed');
        expect(q.createdAt.$gte.toISOString()).toBe('2026-12-01T00:00:00.000Z');
        expect(q.createdAt.$lt.toISOString()).toBe('2026-12-04T00:00:00.000Z');
        expect(q.$and).toHaveLength(2);
        expect(q.$and[0].$or[0].subject.test('Jane Doe')).toBe(true);
    });

    test('bad filter values are ignored, and search is literal', () => {
        const q = logQuery('admin', { status: 'nope', from: 'yesterday', q: 'a.b(' });
        expect(q.status).toBeUndefined();
        expect(q.createdAt).toBeUndefined();
        expect(q.$and[0].$or[0].subject.test('axb')).toBe(false);
        expect(q.$and[0].$or[0].subject.test('a.b(')).toBe(true);
    });
});

describe('helpers', () => {
    test('addresses in every form the transport takes', () => {
        expect(addresses('a@x.org, b@x.org')).toEqual([{ address: 'a@x.org' }, { address: 'b@x.org' }]);
        expect(addresses({ name: 'A', address: 'a@x.org' })).toEqual([{ name: 'A', address: 'a@x.org' }]);
        expect(addresses([{ address: 'a@x.org' }, 'b@x.org'])).toEqual([{ address: 'a@x.org' }, { address: 'b@x.org' }]);
        expect(addresses(undefined)).toEqual([]);
    });

    test('redact leaves text without secrets alone', () => {
        expect(redact('hello', [])).toBe('hello');
        expect(redact(undefined, ['x'])).toBeUndefined();
    });
});

describe('moving applications\' saved emails into the log', () => {
    const application = { _id: 'a1', firstname: 'Jane', lastname: 'Doe', email: 'jane@x.org' };

    test('a saved email becomes a sent captains\' email, dated as sent', () => {
        const entry = logEntry(Object.assign({}, application, {
            approvalEmail: { subject: 'Welcome', body: '<p>Hi</p>', sentAt: new Date('2026-05-01T12:00:00Z'), sentByUsername: 'captainjane' }
        }), 'approvalEmail');
        expect(entry).toMatchObject({
            kind: 'application.approval', audience: 'captain', status: 'sent', subject: 'Welcome', html: '<p>Hi</p>',
            to: [{ name: 'Jane Doe', address: 'jane@x.org' }], sentBy: { username: 'captainjane' },
            about: { type: 'teamapplication', id: 'a1', name: 'Jane Doe' }
        });
        expect(entry.createdAt.toISOString()).toBe('2026-05-01T12:00:00.000Z');
    });

    test('nothing to move: never sent, or already moved', () => {
        expect(logEntry(application, 'approvalEmail')).toBeNull();
        expect(logEntry(Object.assign({}, application, { signalEmail: { sentAt: null } }), 'signalEmail')).toBeNull();
        expect(logEntry(Object.assign({}, application, {
            rejectionEmail: { emailLog: 'log1', sentAt: new Date() }
        }), 'rejectionEmail')).toBeNull();
    });

    test('the automatic confirmation is by the site', () => {
        const entry = logEntry(Object.assign({}, application, {
            confirmationEmail: { subject: 'Received', body: '<p>Thanks</p>', sentAt: new Date(), sentByUsername: 'system' }
        }), 'confirmationEmail');
        expect(entry).toMatchObject({ kind: 'application.confirmation', sentBy: { username: 'system' } });
    });
});

describe('hiding automatic emails', () => {
    test('manual=1 leaves out what the site sent by itself, for any role', () => {
        expect(logQuery('captain', { manual: '1' })).toEqual({ audience: 'captain', 'sentBy.username': { $ne: 'system' } });
        expect(logQuery('admin', { manual: '1' })).toEqual({ 'sentBy.username': { $ne: 'system' } });
    });

    test('off unless asked for', () => {
        expect(logQuery('admin', { manual: '0' })).toEqual({});
        expect(logQuery('admin', {})).toEqual({});
    });
});
