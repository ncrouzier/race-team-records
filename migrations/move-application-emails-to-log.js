/**
 * Moves the emails saved on team applications (confirmationEmail, approvalEmail,
 * rejectionEmail, signalEmail: subject and body copied onto the application)
 * into the email log (models/emaillog.js), where every email is now recorded.
 * Each field keeps when and by whom, and points to its log entry instead.
 *
 *   node migrations/move-application-emails-to-log.js           dry run: print what it would do
 *   node migrations/move-application-emails-to-log.js --write   do it
 *
 * Safe to re-run: a field that already points to the log is left alone.
 * The captains' copy (cc or bcc) was not recorded then, so the moved emails
 * list the applicant only.
 */

require('dotenv').config();
const mongoose = require('mongoose');
const TeamApplication = require('../app/models/teamapplication');
const EmailLog = require('../app/models/emaillog');

const WRITE = process.argv.slice(2).indexOf('--write') !== -1;

const FIELDS = {
    confirmationEmail: 'application.confirmation',
    approvalEmail: 'application.approval',
    rejectionEmail: 'application.rejection',
    signalEmail: 'application.signal'
};

// The log entry for one saved email (raw, as stored before), or null when
// there is nothing to move
function logEntry(application, field) {
    const saved = application[field];
    if (!saved || !saved.sentAt || saved.emailLog) return null;
    if (!saved.subject && !saved.body) return null;
    return {
        kind: FIELDS[field],
        audience: 'captain',
        from: { name: 'MCRRC Racing Team', address: process.env.MCRRC_FROM_EMAIL },
        to: application.email ? [{ name: application.firstname + ' ' + application.lastname, address: application.email }] : [],
        subject: saved.subject || '',
        html: saved.body || '',
        status: 'sent',
        sentBy: { username: saved.sentByUsername || 'system' },
        about: { type: 'teamapplication', id: String(application._id), name: application.firstname + ' ' + application.lastname },
        createdAt: saved.sentAt
    };
}

async function main() {
    // The server's own database (server.js)
    await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_DEV_URL);
    // The raw documents: subject and body are no longer in the schema
    const applications = await TeamApplication.collection.find({}).toArray();
    let moved = 0;
    for (const application of applications) {
        for (const field of Object.keys(FIELDS)) {
            const entry = logEntry(application, field);
            if (!entry) continue;
            moved++;
            console.log((WRITE ? 'Moving ' : 'Would move ') + field + ' of ' + entry.about.name +
                ' (' + new Date(entry.createdAt).toISOString().slice(0, 10) + ', "' + entry.subject + '")');
            if (!WRITE) continue;
            const log = await EmailLog.create(entry);
            await TeamApplication.collection.updateOne({ _id: application._id }, {
                $set: { [field + '.emailLog']: log._id },
                $unset: { [field + '.subject']: '', [field + '.body']: '' }
            });
        }
    }
    console.log((WRITE ? 'Moved ' : 'Would move ') + moved + ' email(s) from ' + applications.length + ' application(s).' +
        (WRITE ? '' : ' Run with --write to do it.'));
    await mongoose.disconnect();
}

if (require.main === module) {
    main().catch(err => {
        console.error(err);
        process.exit(1);
    });
}

module.exports = { logEntry, FIELDS };
