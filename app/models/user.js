const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Appearance of the celebrating runner on the age grade podium. Each field is
// either the string 'random' — re-rolled on every visit — or a fixed value:
// a hex colour, or an index into the hairstyle list. Stored per gender so the
// men's and women's figures can be styled independently.
const runnerStylePrefSchema = new mongoose.Schema({
    hairStyle: mongoose.Schema.Types.Mixed,
    hair: String,
    skin: String,
    shorts: String,
    shoes: String
}, { _id: false });

// Never sent to a browser, not even the user's own: the password hash, and
// what proves a reset link, login link or login code.
const SECRETS = ['password', 'resetPasswordToken', 'resetPasswordExpires',
    'magicLoginTokenHash', 'magicLoginTokenExpires', 'magicLoginCodeHash', 'magicLoginCodeAttempts'];

// define the schema for our user model
const userSchema = mongoose.Schema({
    email: String,
    password: String,
    role: String,
    username: String,
    member: { type: mongoose.Schema.Types.ObjectId, ref: 'Member' },
    enabled: { type: Boolean, default: false },
    resetPasswordToken: String,
    resetPasswordExpires: Date,
    magicLoginTokenHash: String,
    magicLoginTokenExpires: Date,
    // The code sent with the link (app/loginCodes.js): same expiry
    magicLoginCodeHash: String,
    magicLoginCodeAttempts: Number,
    lastSeenActivityLogAt: Date,
    runnerStyle: {
        male: runnerStylePrefSchema,
        female: runnerStylePrefSchema
    },
    lastLogin: Date,
    lastActive: Date,
    createdAt: Date,
    updatedAt: Date
}, {
    // What res.json and res.send make of a user. A lean() query skips this:
    // select WITHOUT_SECRETS there.
    toJSON: {
        transform: function (doc, json) {
            SECRETS.forEach(function (field) { delete json[field]; });
            return json;
        }
    }
});

// methods ======================

// keep track of when users are updated and created
userSchema.pre('save', function () {
    if (this.isNew) {
        this.createdAt = Date.now();
    }
    this.updatedAt = Date.now();
});

// generating a hash (async — does not block the event loop)
userSchema.methods.generateHash = async function (password) {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(password, salt);
};

// checking if password is valid (async — does not block the event loop)
userSchema.methods.validPassword = async function (password) {
    return bcrypt.compare(password, this.password);
};

// create the model for users and expose it to our app
module.exports = mongoose.model('User', userSchema);
// As a query's field selection
module.exports.WITHOUT_SECRETS = SECRETS.map(function (field) { return '-' + field; }).join(' ');
