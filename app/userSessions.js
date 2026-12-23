// Ends a user's logins, on every browser, when their password changes: whoever
// knew the old one is out too. Sessions are documents of the store server.js
// sets up (connect-mongo), holding the user's id as passport saved it.

const mongoose = require('mongoose');

// keepSessionId: the browser the password was changed from, to stay logged in
async function endSessions(userId, keepSessionId) {
    const filter = { 'session.passport.user': String(userId) };
    if (keepSessionId) filter._id = { $ne: keepSessionId };
    try {
        const result = await mongoose.connection.collection('sessions').deleteMany(filter);
        return result.deletedCount;
    } catch (err) {
        // The password is changed already: that must not look like a failure
        console.error('Could not end the sessions of user ' + userId + ':', err);
        return 0;
    }
}

module.exports = { endSessions };
