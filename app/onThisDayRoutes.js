// GET /api/on-this-day?date=YYYY-MM-DD: the team's moments on that date in
// earlier years (app/onThisDay.js). The date is the visitor's today; without
// it, today in Maryland. Public, like the home page.
//
// The index is built from every result, so it is kept until the results
// change (SystemInfo.resultUpdate), and each date's answer with it.

const Result = require('./models/result');
const service = require('./service');
const { RESULT_FIELDS, buildIndex, momentsOn } = require('./onThisDay');

let cache = { stamp: null, index: null, building: null, days: new Map() };

function todayInMaryland() {
    // en-CA writes dates as YYYY-MM-DD
    return new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}

async function resultStamp() {
    const info = await service.getCachedSystemInfo();
    return info && info.resultUpdate ? new Date(info.resultUpdate).getTime() : 0;
}

async function getIndex() {
    const stamp = await resultStamp();
    if (cache.stamp !== stamp) {
        cache = { stamp, index: null, building: null, days: new Map() };
    }
    if (cache.index) return cache;
    if (!cache.building) {
        const current = cache;
        current.building = Result.find({}).select(RESULT_FIELDS).lean()
            .then(results => { current.index = buildIndex(results); return current; })
            .catch(err => { current.building = null; throw err; });
    }
    return cache.building;
}

module.exports = function (app) {
    app.get('/api/on-this-day', async function (req, res) {
        const asked = String(req.query.date || '');
        const date = /^\d{4}-\d{2}-\d{2}$/.test(asked) && !isNaN(new Date(asked + 'T00:00:00Z')) ? asked : todayInMaryland();
        try {
            const current = await getIndex();
            if (!current.days.has(date)) {
                current.days.set(date, momentsOn(current.index, date));
                if (current.days.size > 50) current.days.delete(current.days.keys().next().value);
            }
            res.set('Cache-Control', 'public, max-age=300');
            res.json({ date, moments: current.days.get(date) });
        } catch (err) {
            console.error('On this day:', err);
            res.status(500).json({ error: 'Could not load this day\'s moments' });
        }
    });
};
