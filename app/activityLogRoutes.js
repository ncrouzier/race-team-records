// The admins' Activity Log page. Entries are written by service.logActivity;
// what is still unseen is counted by service.getUnseenActivityLogCount, which
// server.js also sends with every answer to an admin. Loaded by app/routes.js.
const service = require('./service');
const escapeRegex = require('./escapeRegex');
const ActivityLog = require('./models/activitylog');
const User = require('./models/user');

module.exports = function (app) {

    // Get activity logs (admin only, with filtering and pagination)
    app.get('/api/activitylogs', service.isAdminLoggedIn, async function (req, res) {
        try {
            const page = parseInt(req.query.page) || 1;
            const limit = parseInt(req.query.limit) || 50;
            const skip = (page - 1) * limit;

            let filter = {};

            if (req.query.action && req.query.action !== 'All') {
                filter.action = req.query.action;
            }
            if (req.query.username) {
                filter.username = new RegExp(escapeRegex(String(req.query.username)), 'i');
            }
            // from and to are days (YYYY-MM-DD), to included whole
            const fromDay = /^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '') ? new Date(req.query.from + 'T00:00:00Z') : null;
            const toDay = /^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '') ? new Date(req.query.to + 'T00:00:00Z') : null;
            if (fromDay || toDay) {
                filter.createdAt = {};
                if (fromDay) filter.createdAt.$gte = fromDay;
                if (toDay) filter.createdAt.$lt = new Date(toDay.getTime() + 24 * 3600 * 1000);
            }

            const total = await ActivityLog.countDocuments(filter);
            const logs = await ActivityLog.find(filter)
                .sort('-createdAt')
                .skip(skip)
                .limit(limit)
                .lean();

            // Same "unseen" definition as /unseen-count: newer than this
            // admin's last-seen cursor and not individually opened since.
            const since = req.user.lastSeenActivityLogAt || new Date();
            const myId = req.user._id.toString();
            logs.forEach(function (log) {
                log.unseen = !log.handled && log.createdAt > since && !(log.seenBy || []).some(function (id) { return id.toString() === myId; });
                delete log.seenBy;
            });

            res.json({
                logs: logs,
                total: total,
                page: page,
                pages: Math.ceil(total / limit)
            });
        } catch (err) {
            console.error('Error fetching activity logs:', err);
            res.status(500).json({ error: 'Error fetching activity logs' });
        }
    });

    // Get distinct action types (for filter dropdown)
    app.get('/api/activitylogs/actions', service.isAdminLoggedIn, async function (req, res) {
        try {
            const actions = await ActivityLog.distinct('action');
            res.json(actions);
        } catch (err) {
            console.error('Error fetching action types:', err);
            res.status(500).json({ error: 'Error fetching action types' });
        }
    });

    // Delete an activity log entry (admin only)
    app.delete('/api/activitylogs/:id', service.isAdminLoggedIn, async function (req, res) {
        try {
            await ActivityLog.findByIdAndDelete(req.params.id);
            res.json({ success: 'Activity log entry deleted' });
        } catch (err) {
            console.error('Error deleting activity log:', err);
            res.status(500).json({ error: 'Error deleting activity log entry' });
        }
    });

    // How many log entries are still unseen by this admin: created since
    // their "last seen" cursor (an admin who has never checked gets 0, not
    // the whole history — the cursor starts now rather than flooding them
    // with a huge backlog count) AND not individually opened since.
    app.get('/api/activitylogs/unseen-count', service.isAdminLoggedIn, async function (req, res) {
        try {
            const count = await service.getUnseenActivityLogCount(req.user);
            res.json({ count });
        } catch (err) {
            console.error('Error fetching unseen activity log count:', err);
            res.status(500).json({ error: 'Error fetching unseen count' });
        }
    });

    // Mark one entry as seen by this admin — called when they open its detail view.
    app.post('/api/activitylogs/:id/seen', service.isAdminLoggedIn, async function (req, res) {
        try {
            await ActivityLog.updateOne({ _id: req.params.id }, { $addToSet: { seenBy: req.user._id } });
            res.json({ success: true });
        } catch (err) {
            console.error('Error marking activity log entry as seen:', err);
            res.status(500).json({ error: 'Error marking entry as seen' });
        }
    });

    // Mark all current activity log entries as seen by this admin
    app.post('/api/activitylogs/mark-seen', service.isAdminLoggedIn, async function (req, res) {
        try {
            const now = new Date();
            await User.updateOne({ _id: req.user._id }, { lastSeenActivityLogAt: now });
            res.json({ success: true, lastSeenActivityLogAt: now });
        } catch (err) {
            console.error('Error marking activity logs as seen:', err);
            res.status(500).json({ error: 'Error marking activity logs as seen' });
        }
    });
};
