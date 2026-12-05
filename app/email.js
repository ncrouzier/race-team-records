// Every email the site sends goes through sendEmail, which sends it and
// records it in the email log (models/emaillog.js), whatever happens:
//
//   const log = await email.sendEmail({
//       kind: 'application.approval',          // one of KINDS
//       to, cc, bcc, replyTo, subject, text, html,
//       from,                                  // default: the team's address
//       sentBy: req.user,                      // default: the site ('system')
//       about: { type: 'teamapplication', id, name },
//       secrets: [token, code]                 // kept out of the logged copy
//   });
//   log.status: 'sent', 'failed' (log.error) or 'off'
//
// It never throws: a failure is in the log, and in the server's console. With
// no recipient there is nothing to send and nothing is logged (null).
//
// KINDS says who may read each kind of email on the Email Log page:
// 'captain' (the captains' duties: applications, comp race forms; admins see
// them too) or 'admin'. And whether SEND_EMAIL_FOR_FORM switches it off
// (`form`: the comp race form and application emails, as before).

const KINDS = {
    'application.confirmation': { label: 'Application received (to applicant)', audience: 'captain', form: true },
    'application.approval': { label: 'Application approved (to applicant)', audience: 'captain', form: true },
    'application.rejection': { label: 'Application not accepted (to applicant)', audience: 'captain', form: true },
    'application.signal': { label: 'Signal group invite (to applicant)', audience: 'captain', form: true },
    'application.notice': { label: 'New application (to captains)', audience: 'captain', form: true },
    'comprace.response_notice': { label: 'Comp race form response (to captains)', audience: 'captain', form: true },

    'account.created': { label: 'Account created', audience: 'admin' },
    'account.registration_notice': { label: 'New account to approve (to admins)', audience: 'admin' },
    'account.activated': { label: 'Account activated', audience: 'admin' },
    'account.password_reset': { label: 'Password reset link', audience: 'admin' },
    'account.password_changed': { label: 'Password changed', audience: 'admin' },
    'account.login_link': { label: 'Login link and code', audience: 'admin' },
    'contact.message': { label: 'Contact page message (to admin)', audience: 'admin' },
    'correction.notice': { label: 'Correction request (to admin)', audience: 'admin' },
    'result_submission.notice': { label: 'Result submitted (to admin)', audience: 'admin' },
    'volunteer_submission.notice': { label: 'Volunteer job submitted (to admin)', audience: 'admin' }
};

const STATUSES = ['sent', 'failed', 'off'];

// 'a@x.org', 'a@x.org, b@x.org', { name, address } or an array of these, as
// the mail transport takes them -> [{ name, address }]
function addresses(value) {
    if (!value) return [];
    if (Array.isArray(value)) return value.flatMap(addresses);
    if (typeof value === 'string') {
        return value.split(',').map(s => s.trim()).filter(Boolean).map(address => ({ address }));
    }
    if (value.address) return [value.name ? { name: value.name, address: value.address } : { address: value.address }];
    return [];
}

// The text with each secret replaced, so the logged copy cannot be used to
// log in or reset a password
function redact(text, secrets) {
    if (!text) return text;
    return (secrets || []).filter(Boolean).reduce((out, secret) => out.split(String(secret)).join('[removed]'), text);
}

// The kinds a role may read: all for admins, the captains' for captains,
// none for anyone else
function kindsFor(role) {
    return Object.keys(KINDS).filter(kind => role === 'admin' || (role === 'captain' && KINDS[kind].audience === 'captain'));
}

function canRead(role, log) {
    return !!log && (role === 'admin' || (role === 'captain' && log.audience === 'captain'));
}

function escapeRegex(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// The Mongo filter for the Email Log page: what the role may read, narrowed
// by the page's filters (kind, status, from and to as YYYY-MM-DD, manual:
// '1' leaves out the emails the site sent by itself, q: words matched in the
// subject, a recipient's address or name, or the sender)
function logQuery(role, filters) {
    filters = filters || {};
    const query = {};
    if (role !== 'admin') query.audience = 'captain';
    if (filters.kind && kindsFor(role).indexOf(filters.kind) !== -1) query.kind = filters.kind;
    if (filters.status && STATUSES.indexOf(filters.status) !== -1) query.status = filters.status;
    if (filters.manual === '1' || filters.manual === 'true' || filters.manual === true) query['sentBy.username'] = { $ne: 'system' };
    const from = /^\d{4}-\d{2}-\d{2}$/.test(filters.from || '') ? new Date(filters.from + 'T00:00:00Z') : null;
    const to = /^\d{4}-\d{2}-\d{2}$/.test(filters.to || '') ? new Date(filters.to + 'T00:00:00Z') : null;
    if (from || to) {
        query.createdAt = {};
        if (from) query.createdAt.$gte = from;
        // The whole "to" day
        if (to) query.createdAt.$lt = new Date(to.getTime() + 24 * 3600 * 1000);
    }
    const words = String(filters.q || '').trim().split(/\s+/).filter(Boolean).slice(0, 5);
    if (words.length) {
        query.$and = words.map(word => {
            const re = new RegExp(escapeRegex(word), 'i');
            return { $or: [{ subject: re }, { 'to.address': re }, { 'to.name': re }, { 'sentBy.username': re }, { 'about.name': re }] };
        });
    }
    return query;
}

// The sender, with its transport, model and settings given (the tests pass
// fakes): { sendEmail }
function createEmailSender(deps) {
    const env = deps.env || process.env;

    function defaultFrom() {
        return { name: 'MCRRC Racing Team', address: env.MCRRC_FROM_EMAIL };
    }

    async function sendEmail(options) {
        const kind = KINDS[options.kind];
        if (!kind) throw new Error('Unknown email kind: ' + options.kind);
        const to = addresses(options.to);
        if (!to.length) return null;

        const from = addresses(options.from || defaultFrom())[0];
        const replyTo = addresses(options.replyTo)[0];
        const user = options.sentBy;
        const record = {
            kind: options.kind,
            audience: kind.audience,
            from: from,
            to: to,
            cc: addresses(options.cc),
            bcc: addresses(options.bcc),
            replyTo: replyTo,
            subject: options.subject,
            text: redact(options.text, options.secrets),
            html: redact(options.html, options.secrets),
            redacted: !!(options.secrets && options.secrets.filter(Boolean).length),
            sentBy: user && user.username ? { user: user._id, username: user.username } : { username: 'system' },
            about: options.about || undefined,
            createdAt: new Date()
        };

        if (kind.form && env.SEND_EMAIL_FOR_FORM !== 'true') {
            record.status = 'off';
            console.log('SEND_EMAIL_FOR_FORM is not enabled: "' + options.subject + '" not sent to ' + to.map(a => a.address).join(', '));
        } else {
            try {
                const info = await deps.transport().sendMail({
                    from: options.from || defaultFrom(),
                    to: options.to,
                    cc: options.cc,
                    bcc: options.bcc,
                    replyTo: options.replyTo,
                    subject: options.subject,
                    text: options.text,
                    html: options.html
                });
                record.status = 'sent';
                if (info && info.messageId) record.providerMessageId = String(info.messageId);
            } catch (err) {
                record.status = 'failed';
                record.error = String(err && err.message || err).slice(0, 1000);
                console.error('Email failed (' + options.kind + ', "' + options.subject + '"):', err);
            }
        }

        try {
            return await deps.EmailLog.create(record);
        } catch (err) {
            console.error('Could not record the email in the email log:', err);
            return record;
        }
    }

    return { sendEmail };
}

let defaultSender = null;

// The site's sender: the global transport (config/mail.js) and the real model
function sendEmail(options) {
    if (!defaultSender) {
        defaultSender = createEmailSender({
            transport: () => global.transport,
            EmailLog: require('./models/emaillog')
        });
    }
    return defaultSender.sendEmail(options);
}

module.exports = { KINDS, STATUSES, sendEmail, createEmailSender, addresses, redact, kindsFor, canRead, logQuery };
