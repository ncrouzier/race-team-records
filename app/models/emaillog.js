// One email the site sent (or tried to): the site's only record of its email.
// Written by app/email.js, which every email goes through; read by the Email
// Log page (app/emailLogRoutes.js) and by the pages that show an email they
// sent (a team application's decision emails).
const mongoose = require('mongoose');

const addressSchema = new mongoose.Schema({
    name: String,
    address: String
}, { _id: false });

const emailLogSchema = new mongoose.Schema({
    // What it is, from app/email.js KINDS: 'application.approval', ...
    kind: { type: String, required: true },
    // Who may read it: 'captain' (captains and admins) or 'admin'
    audience: { type: String, enum: ['captain', 'admin'], required: true },

    from: addressSchema,
    to: [addressSchema],
    cc: [addressSchema],
    bcc: [addressSchema],
    replyTo: addressSchema,
    subject: String,
    // As sent, but for the secrets taken out (a login link, a reset link):
    // see `redacted`
    text: String,
    html: String,
    redacted: { type: Boolean, default: false },

    // 'sent', 'failed' (error says why) or 'off' (email is switched off on
    // this site: SEND_EMAIL_FOR_FORM)
    status: { type: String, enum: ['sent', 'failed', 'off'], required: true },
    error: String,
    // Brevo's id for it, to look it up in Brevo's own logs
    providerMessageId: String,

    // Who sent it: a captain or admin by hand, or the site itself ('system')
    sentBy: {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        username: String
    },
    // What it is about: { type: 'teamapplication', id, name }
    about: {
        type: { type: String },
        id: String,
        name: String
    },

    createdAt: { type: Date, default: Date.now }
});

emailLogSchema.index({ createdAt: -1 });
emailLogSchema.index({ audience: 1, createdAt: -1 });
emailLogSchema.index({ 'about.type': 1, 'about.id': 1 });

module.exports = mongoose.model('EmailLog', emailLogSchema);
