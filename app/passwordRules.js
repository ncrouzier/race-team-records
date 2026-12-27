// What a new password must be: the message to show, or null when it is fine.
function validatePassword(password) {
    if (!password || password.length < 8) {
        return 'Password must be at least 8 characters long.';
    }
    if (password.length > 64) {
        return 'Password must be no more than 64 characters long.';
    }
    return null;
}

module.exports = { validatePassword };
