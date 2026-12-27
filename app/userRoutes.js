// The admins' Users page: the accounts of the site. One's own account is in
// app/accountRoutes.js. Loaded by app/routes.js, which passes when each user
// was last active (user id: Date), ahead of what the database has.
const service = require('./service');
// Every email goes through siteEmail.sendEmail, which records it in the email log
const siteEmail = require('./email');
const { validatePassword } = require('./passwordRules');
const User = require('./models/user');

module.exports = function (app, lastActiveCache) {

    // Get all users
    app.get('/api/users', service.isAdminLoggedIn, async function (req, res) {
        try {
            const users = await User.find({}, User.WITHOUT_SECRETS).populate('member', 'firstname lastname username sex memberStatus').sort('username').lean();
            users.forEach(function (user) {
                const cached = lastActiveCache[user._id.toString()];
                if (cached) {
                    user.lastActive = cached;
                }
            });
            res.json(users);
        } catch (err) {
            console.error('Error listing the users:', err);
            res.status(500).json({ error: 'Could not load the users' });
        }
    });

    // Create a user (admin only)
    app.post('/api/users', service.isAdminLoggedIn, async function (req, res) {
        try {
            if (!req.body.email || !req.body.username || !req.body.password) {
                return res.status(400).json({ error: 'Email, username and password are required' });
            }

            const passwordError = validatePassword(req.body.password);
            if (passwordError) {
                return res.status(400).json({ error: passwordError });
            }

            const existing = await User.findOne({ email: req.body.email });
            if (existing) {
                return res.status(400).json({ error: 'A user with that email already exists' });
            }

            const newUser = new User();
            newUser.email = req.body.email;
            newUser.username = req.body.username;
            newUser.password = await newUser.generateHash(req.body.password);
            newUser.role = req.body.role || 'user';
            newUser.enabled = true; // Admin-created users are enabled by default
            if (req.body.member) newUser.member = req.body.member;

            await newUser.save();

            // Like a sign-up (user_signup), so every new account is in the log
            service.logActivity({
                userId: req.user._id,
                username: req.user.username,
                action: 'user_created',
                description: 'Created the account ' + newUser.username + ' (' + newUser.email + ', ' + newUser.role + ')',
                targetType: 'user',
                targetId: String(newUser._id),
                targetName: newUser.username,
                metadata: { email: newUser.email, role: newUser.role },
                ipAddress: req.ip
            });

            // Populate member before returning
            await newUser.populate('member', 'firstname lastname username sex memberStatus');
            res.json(newUser);
        } catch (err) {
            res.status(500).send(err);
        }
    });

    // Update a user (admin only)
    app.put('/api/users/:user_id', service.isAdminLoggedIn, async function (req, res) {
        try {
            const user = await User.findById(req.params.user_id);
            if (!user) {
                return res.status(404).json({ error: 'User not found' });
            }

            const wasEnabled = user.enabled;

            if (req.body.username) user.username = req.body.username;
            if (req.body.email) user.email = req.body.email;
            if (req.body.role) user.role = req.body.role;
            if (req.body.hasOwnProperty('enabled')) user.enabled = req.body.enabled;
            // Allow setting or clearing member association
            if (req.body.hasOwnProperty('member')) {
                user.member = req.body.member || null;
            }

            await user.save();

            // Send activation notification email if requested
            if (req.body.notifyUser && user.enabled && !wasEnabled && user.email) {
                siteEmail.sendEmail({
                    kind: 'account.activated',
                    to: user.email,
                    subject: 'MCRRC Racing Team - Account Activated',
                    text: 'Hi ' + user.username + ',\n\n' +
                        'Your account has been activated. You can now log in at:\n\n' +
                        process.env.SITE_URL + '/login' + '\n\n' +
                        'Thank you,\nMCRRC Racing Team\n',
                    sentBy: req.user,
                    about: { type: 'user', id: String(user._id), name: user.username }
                });
            }

            await user.populate('member', 'firstname lastname username sex memberStatus');
            res.json(user);
        } catch (err) {
            res.status(500).send(err);
        }
    });

    // Delete a user (admin only)
    app.delete('/api/users/:user_id', service.isAdminLoggedIn, async function (req, res) {
        try {
            if (req.params.user_id === req.user._id.toString()) {
                return res.status(400).json({ error: 'Cannot delete your own account' });
            }
            await User.findByIdAndDelete(req.params.user_id);
            res.json({ success: true });
        } catch (err) {
            res.status(500).send(err);
        }
    });
};
