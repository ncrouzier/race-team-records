// The Email Log page's API: the emails the site sent (models/emaillog.js),
// for captains (the captains' duties: applications, comp race forms) and
// admins (everything). What a role may read is decided here, on the server
// (app/email.js kindsFor, canRead, logQuery).
//
//   GET /api/email-logs?kind&status&from&to&q&page   a page of emails, newest
//       first, without their bodies; with the kinds the role may filter on
//   GET /api/email-logs/:id                         one email in full
const mongoose = require('mongoose');
const service = require('./service');
const EmailLog = require('./models/emaillog');
const { KINDS, kindsFor, canRead, logQuery } = require('./email');

const PAGE_SIZE = 50;

module.exports = function (app) {

    app.get('/api/email-logs', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const role = req.user.role;
            const query = logQuery(role, req.query);
            const page = Math.max(1, parseInt(req.query.page, 10) || 1);
            const [emails, total] = await Promise.all([
                EmailLog.find(query)
                    .sort({ createdAt: -1 })
                    .skip((page - 1) * PAGE_SIZE)
                    .limit(PAGE_SIZE)
                    .select('-text -html')
                    .lean(),
                EmailLog.countDocuments(query)
            ]);
            res.json({
                emails: emails,
                total: total,
                page: page,
                pageSize: PAGE_SIZE,
                kinds: kindsFor(role).map(kind => ({ kind: kind, label: KINDS[kind].label }))
            });
        } catch (err) {
            console.error('Error listing the email log:', err);
            res.status(500).json({ error: 'Could not load the email log' });
        }
    });

    app.get('/api/email-logs/:id', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const log = mongoose.isValidObjectId(req.params.id) ? await EmailLog.findById(req.params.id).lean() : null;
            // An email the role may not read is "not found", as one that does not exist
            if (!canRead(req.user.role, log)) return res.status(404).json({ error: 'Email not found' });
            res.json(log);
        } catch (err) {
            console.error('Error loading an email:', err);
            res.status(500).json({ error: 'Could not load the email' });
        }
    });
};
