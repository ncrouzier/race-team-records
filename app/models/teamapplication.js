const mongoose = require('mongoose');

// A race the applicant submits as proof of the age-grade requirement.
// Stored as a snapshot (not linked to a Race/Result) — applicants aren't members yet.
const applicationRaceSchema = new mongoose.Schema({
    racename: String,
    racedate: Date,
    racetype: {
        _id: mongoose.Schema.Types.ObjectId,
        name: String,
        surface: String,
        meters: Number,
        miles: Number
    },
    timeCentiseconds: Number,
    agegrade: Number,
    // Optional link to the official results page. Stored only if it is http(s) —
    // the review page renders it as a clickable link.
    resultlink: String
}, { _id: false });

// An email that was sent to the applicant: its entry in the email log
// (models/emaillog.js), which holds the email itself, and when and by whom.
// The routes add the email's subject and body (HTML) back when they send an
// application to the browser (withSentEmails in app/teamApplicationRoutes.js).
function sentEmailSchema() {
    return {
        emailLog: { type: mongoose.Schema.Types.ObjectId, ref: 'EmailLog' },
        sentAt: { type: Date, default: null },
        sentByUsername: String
    };
}

const teamApplicationSchema = new mongoose.Schema({
    firstname: { type: String, required: true, trim: true },
    lastname: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    sex: { type: String, enum: ['male', 'female', 'other'], required: true },
    dateofbirth: { type: Date, required: true },
    races: [applicationRaceSchema],
    // The age grade standard the races are judged on: the one in force the day
    // the application was submitted (config/teamRequirements.js
    // standardForApplication). Applications from before it was saved have none:
    // the routes fill it in from createdAt when they send them to the browser.
    standard: {
        type: {
            key: String,          // 'legacy' or '2027'
            minAgeGrade: Number,  // percent, for both races
            minLong: Number,      // races that must be longMeters or longer
            longMeters: Number
        },
        default: undefined
    },
    motivation: { type: String, required: true },
    committedToRaces: { type: Boolean, required: true },

    // Club membership is a prerequisite for the team. Not `required`, unlike the
    // fields above: applications submitted before this question existed have no
    // value for it, and requiring it would fail validation the next time one of
    // those is saved (approving it, ticking a checklist box). New submissions are
    // required to answer by the route.
    isClubMember: { type: Boolean, default: null },

    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    // Set once approved — the Member document created from this application.
    member: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedByUsername: String,
    reviewedAt: { type: Date, default: null },
    reviewNotes: String,

    // True when approval attached a new membership period to an existing member
    // (a returning runner) rather than creating a fresh one.
    isReturningMember: { type: Boolean, default: false },

    // Sent by itself when the application is submitted
    confirmationEmail: sentEmailSchema(),
    // Decision emails are sent by hand after the decision, not automatically.
    approvalEmail: sentEmailSchema(),
    rejectionEmail: sentEmailSchema(),
    // Invite link to the team's Signal group chat, sent by hand after approval.
    // Sending it also ticks signalInvited below.
    signalEmail: sentEmailSchema(),

    // Hand-ticked bookkeeping on an approved application — each records who ticked it
    // and when, and can be switched back off.
    // Announced in one of the captains' team emails:
    teamNotified: { type: Boolean, default: false },
    teamNotifiedAt: { type: Date, default: null },
    teamNotifiedByUsername: String,
    // Added to the team's Groups.io mailing list:
    addedToGroupsIo: { type: Boolean, default: false },
    addedToGroupsIoAt: { type: Date, default: null },
    addedToGroupsIoByUsername: String,
    // Invited to the team's Signal group chat — ticked by sending signalEmail,
    // or by hand when the invite went out some other way:
    signalInvited: { type: Boolean, default: false },
    signalInvitedAt: { type: Date, default: null },
    signalInvitedByUsername: String,

    ipAddress: String
}, { timestamps: true });

module.exports = mongoose.model('TeamApplication', teamApplicationSchema);
