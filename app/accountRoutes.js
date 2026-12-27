// Logging in and out, signing up, and one's own account (profile, password,
// runner style). Loaded by app/routes.js, not server.js: these requests need
// what it sets up first (the X-...-Update headers, the last active time).
// How many tries someone gets is limited in server.js (authLimiter); the
// password check and sign-up themselves are in config/passport.js.
const crypto = require('crypto');
const service = require('./service');
// Every email goes through siteEmail.sendEmail, which records it in the email log
const siteEmail = require('./email');
const { endSessions } = require('./userSessions');
const returnPath = require('../config/returnPath');
const loginCodes = require('./loginCodes');
const { validatePassword } = require('./passwordRules');
const escapeRegex = require('./escapeRegex');
const User = require('./models/user');

module.exports = function (app, passport) {

    // =====================================
    // LOGIN ===============================
    // =====================================
    // show the login form
    app.get('/api/login', function (req, res) {
        // render the page and pass in any flash data if it exists
        res.send({
            user: req.user
        });
    });

    app.post('/api/login', function (req, res, next) {
        passport.authenticate('local-login', function (err, user, info) {
            if (err) {
                return next(err);
            }
            if (!user) {
                res.status(401).send(req.flash('loginMessage'));
            } else {
                req.logIn(user, function (err) {
                    if (err) {
                        return next(err);
                    }
                    const nowdate = new Date();
                    user.lastLogin = nowdate;
                    user.lastActive = nowdate;
                    // Only the dates: the login stands without them
                    user.save().catch(function (err) { console.error('Error saving the last login:', err); });
                    res.status(200).send({
                        message: req.flash('loginMessage'),
                        user: req.user
                    });
                });
            }
        })(req, res, next);
    });

    // =====================================
    // SIGNUP ==============================
    // =====================================
    // show the signup form
    app.get('/api/signup', function (req, res) {
        // render the page and pass in any flash data if it exists
        res.send({
            message: req.flash('signupMessage')
        });
    });

    app.post('/api/signup', function (req, res, next) {
        passport.authenticate('local-signup', function (err, user, info) {
            if (err) {
                return next(err);
            }
            if (!user) {
                res.status(401).send(req.flash('signupMessage'));
            } else {
                // Don't auto-login — account is disabled until admin approves.
                // In the activity log too, so it shows in the admins' unseen
                // count, not only in their email.
                service.logActivity({
                    userId: user._id,
                    username: user.username,
                    action: 'user_signup',
                    description: 'New account awaiting approval: ' + user.username + ' (' + user.email + ')',
                    targetType: 'user',
                    targetId: String(user._id),
                    targetName: user.username,
                    metadata: { email: user.email },
                    ipAddress: req.ip
                });
                // Send confirmation email to the user
                siteEmail.sendEmail({
                    kind: 'account.created',
                    to: user.email,
                    subject: 'MCRRC Racing Team - Account Created',
                    text: 'Hi ' + user.username + ',\n\n' +
                        'Your account has been created successfully.\n\n' +
                        'An administrator will review your account and you will be notified by email once it has been activated.\n\n' +
                        'Thank you,\nMCRRC Racing Team\n',
                    about: { type: 'user', id: String(user._id), name: user.username }
                });
                // Notify admins about new registration
                User.find({ role: 'admin', enabled: true }).then(function (admins) {
                    const adminEmails = admins.map(function (a) { return a.email; }).filter(Boolean);
                    if (adminEmails.length > 0) {
                        siteEmail.sendEmail({
                            kind: 'account.registration_notice',
                            to: adminEmails.join(','),
                            subject: 'MCRRC Racing Team - New Account Registration',
                            text: 'A new account has been created and is awaiting approval.\n\n' +
                                'Username: ' + user.username + '\n' +
                                'Email: ' + user.email + '\n\n' +
                                'Please log in to the admin panel to enable this account.\n',
                            about: { type: 'user', id: String(user._id), name: user.username }
                        });
                    }
                });
                res.status(200).json({ message: 'Account created. An administrator will review and enable your account.' });
            }
        })(req, res, next);
    });

    // =====================================
    // PROFILE SECTION =====================
    // =====================================
    // we will want this protected so you have to be logged in to visit
    // we will use route middleware to verify this (the isLoggedIn function)
    app.get('/api/profile', service.isLoggedIn, function (req, res) {
        res.send({
            user: req.user
        });
    });

    // Update own profile (username, email)
    app.put('/api/profile', service.isLoggedIn, async function (req, res) {
        try {
            const user = await User.findById(req.user._id);
            if (!user) {
                return res.status(404).json({ message: 'User not found.' });
            }

            // Check if email is being changed and if it's already taken
            if (req.body.email && req.body.email !== user.email) {
                const existing = await User.findOne({ email: req.body.email });
                if (existing) {
                    return res.status(400).json({ message: 'That email is already in use.' });
                }
                user.email = req.body.email;
            }

            if (req.body.username) user.username = req.body.username;

            await user.save();
            await user.populate('member', 'username firstname lastname dateofbirth sex');
            res.json(user);
        } catch (err) {
            console.error('Error updating profile:', err);
            res.status(500).json({ message: 'An error occurred. Please try again.' });
        }
    });

    // Change own password
    app.post('/api/profile/change-password', service.isLoggedIn, async function (req, res) {
        try {
            if (!req.body.currentPassword || !req.body.newPassword) {
                return res.status(400).json({ message: 'Current password and new password are required.' });
            }

            const passwordError = validatePassword(req.body.newPassword);
            if (passwordError) {
                return res.status(400).json({ message: passwordError });
            }

            const user = await User.findById(req.user._id);
            if (!user) {
                return res.status(404).json({ message: 'User not found.' });
            }

            // Verify current password
            if (!await user.validPassword(req.body.currentPassword)) {
                return res.status(400).json({ message: 'Current password is incorrect.' });
            }

            user.password = await user.generateHash(req.body.newPassword);
            await user.save();
            // Logged out everywhere but here
            await endSessions(user._id, req.sessionID);
            res.json({ message: 'Password changed successfully.' });
        } catch (err) {
            console.error('Error changing password:', err);
            res.status(500).json({ message: 'An error occurred. Please try again.' });
        }
    });

    // =====================================
    // LOGOUT ==============================
    // =====================================
    app.get('/logout', function (req, res) {
        const returnTo = req.query.returnTo;
        req.session.destroy(function (err) {
            const dest = returnPath.isSafe(returnTo) ? returnTo : '/';
            res.redirect(dest);
        });
    });

    // =====================================
    // PASSWORD RESET ======================
    // =====================================

    // Request password reset - sends email with reset link
    app.post('/api/forgot', function (req, res) {
        if (!req.body.email) {
            return res.status(400).json({ message: 'Email address is required.' });
        }

        const token = crypto.randomBytes(20).toString('hex');

        User.findOne({ email: new RegExp('^' + escapeRegex(req.body.email.trim()) + '$', 'i') }).then(function (user) {
            // Always return same message to prevent email enumeration
            if (!user) {
                return res.status(200).json({
                    message: 'If an account with that email exists, a password reset link has been sent.'
                });
            }

            // Hash the token before storing
            const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
            user.resetPasswordToken = hashedToken;
            user.resetPasswordExpires = Date.now() + 3600000; // 1 hour

            return user.save().then(function () {
                const resetUrl = process.env.SITE_URL + '/reset-password/' + token;

                return siteEmail.sendEmail({
                    kind: 'account.password_reset',
                    to: user.email,
                    subject: 'MCRRC Racing Team - Password Reset',
                    text: 'You are receiving this because you (or someone else) requested a password reset for your account.\n\n' +
                        'Please click on the following link, or paste it into your browser to complete the process:\n\n' +
                        resetUrl + '\n\n' +
                        'This link will expire in 1 hour.\n\n' +
                        'If you did not request this, please ignore this email and your password will remain unchanged.\n',
                    about: { type: 'user', id: String(user._id), name: user.username },
                    // The logged copy must not reset the password
                    secrets: [token]
                }).then(function (log) {
                    if (log.status !== 'sent') {
                        return res.status(500).json({ message: 'Error sending email. Please try again later.' });
                    }
                    res.status(200).json({
                        message: 'If an account with that email exists, a password reset link has been sent.'
                    });
                });
            });
        }).catch(function (err) {
            console.error('Error in forgot password:', err);
            res.status(500).json({ message: 'An error occurred. Please try again later.' });
        });
    });

    // Validate reset token
    app.get('/api/reset/:token', function (req, res) {
        const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex');

        User.findOne({
            resetPasswordToken: hashedToken,
            resetPasswordExpires: { $gt: Date.now() }
        }).then(function (user) {
            if (!user) {
                return res.status(400).json({ message: 'Password reset token is invalid or has expired.' });
            }
            res.status(200).json({ message: 'Token is valid.' });
        }).catch(function (err) {
            console.error('Error checking a reset link:', err);
            res.status(500).json({ message: 'An error occurred.' });
        });
    });

    // Perform password reset
    app.post('/api/reset/:token', function (req, res) {
        if (!req.body.password) {
            return res.status(400).json({ message: 'Password is required.' });
        }

        const passwordError = validatePassword(req.body.password);
        if (passwordError) {
            return res.status(400).json({ message: passwordError });
        }

        const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex');

        User.findOne({
            resetPasswordToken: hashedToken,
            resetPasswordExpires: { $gt: Date.now() }
        }).then(async function (user) {
            if (!user) {
                return res.status(400).json({ message: 'Password reset token is invalid or has expired.' });
            }

            user.password = await user.generateHash(req.body.password);
            user.resetPasswordToken = undefined;
            user.resetPasswordExpires = undefined;

            return user.save().then(async function () {
                // Whoever was logged in with the old password no longer is
                await endSessions(user._id);

                // Send confirmation email (best-effort)
                siteEmail.sendEmail({
                    kind: 'account.password_changed',
                    to: user.email,
                    subject: 'MCRRC Racing Team - Password Changed',
                    text: 'This is a confirmation that the password for your account (' + user.email + ') has just been changed.\n',
                    about: { type: 'user', id: String(user._id), name: user.username }
                });

                res.status(200).json({ message: 'Password has been reset successfully.' });
            });
        }).catch(function (err) {
            console.error('Error in reset password:', err);
            res.status(500).json({ message: 'An error occurred. Please try again later.' });
        });
    });

    // =====================================
    // MAGIC LINK LOGIN ====================
    // =====================================

    // Request a one-click login link by email
    app.post('/api/login/magic', function (req, res) {
        if (!req.body.email) {
            return res.status(400).json({ message: 'Email address is required.' });
        }

        const returnTo = returnPath.isSafe(req.body.returnTo) ? req.body.returnTo : null;
        const token = crypto.randomBytes(20).toString('hex');

        // Always return the same message to prevent email enumeration
        const genericResponse = { message: 'If an account with that email exists, a login link and a code have been sent to it.' };

        User.findOne({ email: new RegExp('^' + escapeRegex(req.body.email.trim()) + '$', 'i') }).then(function (user) {
            if (!user) {
                return res.status(200).json(genericResponse);
            }

            // Disabled accounts can't log in at all — don't hand out a working
            // link, but keep the response identical either way.
            if (!user.enabled) {
                return res.status(200).json(genericResponse);
            }

            const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
            user.magicLoginTokenHash = hashedToken;
            user.magicLoginTokenExpires = Date.now() + 15 * 60 * 1000; // 15 minutes
            // A code to type instead, where the link would open in another
            // browser (a site saved to an iPhone's home screen)
            const code = loginCodes.makeCode();
            user.magicLoginCodeHash = loginCodes.hashCode(user._id, code);
            user.magicLoginCodeAttempts = 0;

            return user.save().then(function () {
                let loginUrl = process.env.SITE_URL + '/magic-login/' + token;
                if (returnTo) {
                    loginUrl += '?returnTo=' + encodeURIComponent(returnTo);
                }

                return siteEmail.sendEmail({
                    kind: 'account.login_link',
                    to: user.email,
                    subject: 'MCRRC Racing Team - Your Login Link',
                    text: 'You are receiving this because you (or someone else) asked to log in to your MCRRC Racing Team account with an email link.\n\n' +
                        'Please click on the following link, or paste it into your browser to log in:\n\n' +
                        loginUrl + '\n\n' +
                        'Or type this code on the login page:\n\n' +
                        code + '\n\n' +
                        'The link and the code expire in 15 minutes and can only be used once.\n\n' +
                        'If you did not request this, please ignore this email — your account is unaffected.\n',
                    about: { type: 'user', id: String(user._id), name: user.username },
                    // The logged copy must not log anyone in
                    secrets: [token, code]
                }).then(function (log) {
                    if (log.status !== 'sent') {
                        return res.status(500).json({ message: 'Error sending email. Please try again later.' });
                    }
                    res.status(200).json(genericResponse);
                });
            });
        }).catch(function (err) {
            console.error('Error in magic login request:', err);
            res.status(500).json({ message: 'An error occurred. Please try again later.' });
        });
    });

    // Consume a login link and log the user in. POST rather than GET, and
    // requires an explicit click on the landing page (no auto-submit on load)
    // so that email-security link scanners can't burn the single-use token
    // before the real user gets to it.
    app.post('/api/login/magic/:token', function (req, res) {
        const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex');

        User.findOne({
            magicLoginTokenHash: hashedToken,
            magicLoginTokenExpires: { $gt: Date.now() }
        }).then(function (user) {
            if (!user) {
                return res.status(400).json({ message: 'This login link is invalid or has expired.' });
            }
            if (!user.enabled) {
                return res.status(403).json({ message: 'Your account is pending approval by an administrator.' });
            }

            // Single use — clear the token (and its code) before establishing the session
            user.magicLoginTokenHash = undefined;
            user.magicLoginTokenExpires = undefined;
            user.magicLoginCodeHash = undefined;
            user.magicLoginCodeAttempts = undefined;

            const nowdate = new Date();
            user.lastLogin = nowdate;
            user.lastActive = nowdate;

            return user.save().then(function () {
                req.logIn(user, function (err) {
                    if (err) {
                        console.error('Error logging in via magic link:', err);
                        return res.status(500).json({ message: 'An error occurred. Please try again later.' });
                    }
                    res.status(200).json({ user: req.user });
                });
            });
        }).catch(function (err) {
            console.error('Error in magic login verify:', err);
            res.status(500).json({ message: 'An error occurred. Please try again later.' });
        });
    });

    // Log in with the code from the login email (app/loginCodes.js): the
    // email it was sent to and the code. A wrong code uses up one of the
    // tries; too many cancel it (and the link) so a new one must be asked for.
    app.post('/api/login/magic-code', function (req, res) {
        const email = (req.body && req.body.email || '').trim();
        const invalid = { message: 'This code is not right, or it has expired. Check the email, or ask for a new one.' };
        if (!email || !req.body.code) {
            return res.status(400).json({ message: 'Enter your email address and the code from the email.' });
        }

        User.findOne({ email: new RegExp('^' + escapeRegex(email) + '$', 'i') }).then(function (user) {
            if (!user) return res.status(400).json(invalid);
            const result = loginCodes.checkCode(user, req.body.code);
            if (result === 'expired') return res.status(400).json(invalid);
            if (result === 'locked' || result === 'wrong') {
                user.magicLoginCodeAttempts = (user.magicLoginCodeAttempts || 0) + 1;
                const cancelled = result === 'locked' || user.magicLoginCodeAttempts >= loginCodes.MAX_ATTEMPTS;
                if (cancelled) {
                    user.magicLoginTokenHash = undefined;
                    user.magicLoginTokenExpires = undefined;
                    user.magicLoginCodeHash = undefined;
                    user.magicLoginCodeAttempts = undefined;
                }
                return user.save().then(function () {
                    res.status(400).json(cancelled
                        ? { message: 'Too many wrong codes: this one is cancelled. Ask for a new login email.', cancelled: true }
                        : invalid);
                });
            }
            if (!user.enabled) {
                return res.status(403).json({ message: 'Your account is pending approval by an administrator.' });
            }

            // Single use — clear the code and its link before the session
            user.magicLoginTokenHash = undefined;
            user.magicLoginTokenExpires = undefined;
            user.magicLoginCodeHash = undefined;
            user.magicLoginCodeAttempts = undefined;
            const nowdate = new Date();
            user.lastLogin = nowdate;
            user.lastActive = nowdate;

            return user.save().then(function () {
                req.logIn(user, function (err) {
                    if (err) {
                        console.error('Error logging in with a login code:', err);
                        return res.status(500).json({ message: 'An error occurred. Please try again later.' });
                    }
                    res.status(200).json({ user: req.user });
                });
            });
        }).catch(function (err) {
            console.error('Error in login code verify:', err);
            res.status(500).json({ message: 'An error occurred. Please try again later.' });
        });
    });

    // =====================================
    // RUNNER STYLE ========================
    // =====================================

    // Appearance of the age grade podium runner, kept on the account so it
    // follows the member between browsers. Anonymous visitors keep theirs in
    // localStorage only.

    // Values land in SVG fill attributes, so only exact shapes are accepted:
    // the literal 'random', a hex colour, or a small hairstyle index. Anything
    // else is dropped rather than corrected.
    const RUNNER_COLOUR_FIELDS = ['hair', 'skin', 'shorts', 'shoes'];
    const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

    function sanitizeRunnerPref(input) {
        if (!input || typeof input !== 'object') return null;
        const clean = {};

        RUNNER_COLOUR_FIELDS.forEach(function (field) {
            const value = input[field];
            if (value === 'random' || (typeof value === 'string' && HEX_COLOUR.test(value))) {
                clean[field] = value;
            }
        });

        const style = input.hairStyle;
        if (style === 'random') {
            clean.hairStyle = 'random';
        } else if (Number.isInteger(style) && style >= 0 && style < 20) {
            clean.hairStyle = style;
        }

        return Object.keys(clean).length ? clean : null;
    }

    app.get('/api/users/me/runner-style', service.isLoggedIn, function (req, res) {
        res.json({ runnerStyle: req.user.runnerStyle || null });
    });

    app.put('/api/users/me/runner-style', service.isLoggedIn, async function (req, res) {
        try {
            const incoming = req.body && req.body.runnerStyle;
            if (!incoming || typeof incoming !== 'object') {
                return res.status(400).json({ error: 'runnerStyle is required.' });
            }

            const runnerStyle = {};
            const male = sanitizeRunnerPref(incoming.male);
            const female = sanitizeRunnerPref(incoming.female);
            if (male) runnerStyle.male = male;
            if (female) runnerStyle.female = female;

            await User.updateOne({ _id: req.user._id }, { runnerStyle: runnerStyle });
            res.json({ runnerStyle: runnerStyle });
        } catch (err) {
            console.error('Error saving runner style:', err);
            res.status(500).json({ error: 'Could not save your runner style.' });
        }
    });
};
