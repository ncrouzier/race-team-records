// GET /api/members/:username/records: a member's Records tab
// (app/memberRecords.js). Public, like the other member tabs, except what
// gives away their age today: the records for that age. Those go only to
// the member themselves, admins and captains, as the member pages show the
// age. Also GET /api/results/:id/equivalents, for the result page.
//
// The team-wide index is built from every result, so it is kept until the
// results change (SystemInfo.resultUpdate).

const Member = require('./models/member');
const Result = require('./models/result');
const service = require('./service');
const { buildIndex, memberRecords, equivalents, ageAt } = require('./memberRecords');

const RESULT_FIELDS = 'time miles category isRecordEligible agegrade achievements ' +
    'members._id members.firstname members.lastname members.username members.sex members.dateofbirth ' +
    'race._id race.racename race.racedate race.order race.isMultisport race.racetype';

let cache = { stamp: null, data: null, building: null };

async function getData() {
    const info = await service.getCachedSystemInfo();
    const stamp = info && info.resultUpdate ? new Date(info.resultUpdate).getTime() : 0;
    if (cache.stamp !== stamp) cache = { stamp, data: null, building: null };
    if (cache.data) return cache.data;
    if (!cache.building) {
        const current = cache;
        current.building = Result.find({}).select(RESULT_FIELDS).lean()
            .then(results => { current.data = { results, index: buildIndex(results) }; return current.data; })
            .catch(err => { current.building = null; throw err; });
    }
    return cache.building;
}

function mayShowAge(user, member) {
    if (!user) return false;
    if (user.role === 'admin' || user.role === 'captain') return true;
    return !!(user.member && user.member._id && String(user.member._id) === String(member._id));
}

module.exports = function (app) {
    // GET /api/results/:id/equivalents: what this result's age grade is worth
    // at the other road distances, for the runner's age that day (the result
    // page's "This time is equivalent to"), with their best at each. Solo
    // results with an age grade only; null otherwise.
    app.get('/api/results/:id/equivalents', async function (req, res) {
        try {
            const { results, index } = await getData();
            const id = String(req.params.id);
            const result = results.find(r => String(r._id) === id);
            const m = result && result.members && result.members.length === 1 ? result.members[0] : null;
            res.set('Cache-Control', 'public, max-age=300');
            if (!result || !m || !(result.agegrade > 0) || !m.sex || !m.dateofbirth) return res.json(null);

            const date = new Date(result.race.racedate);
            const age = ageAt(m.dateofbirth, date);
            const found = await service.getAgeGrading(m.sex.toLowerCase(), age, 'road', date);
            const standards = found && found.toObject ? found.toObject() : found;
            const mid = String(m._id);
            const theirs = results.filter(r => (r.members || []).some(x => String(x._id) === mid));
            const records = memberRecords(index, m, theirs, { now: date });
            res.json(equivalents(result, standards, records.distances));
        } catch (err) {
            console.error('Result equivalents:', err);
            res.status(500).json({ error: 'Could not compute the equivalent times' });
        }
    });

    app.get('/api/members/:username/records', async function (req, res) {
        try {
            const member = await Member.findOne({ username: String(req.params.username) })
                .select('firstname lastname username sex dateofbirth').lean();
            if (!member) return res.status(404).json({ error: 'Member not found' });

            const { results, index } = await getData();
            const id = String(member._id);
            const theirs = results.filter(r => (r.members || []).some(m => String(m._id) === id));
            const withAge = mayShowAge(req.user, member);
            const now = new Date();
            const records = memberRecords(index, member, theirs, { now, withAge });

            // Who is asking changes the answer (the age parts)
            res.set('Cache-Control', 'private, no-cache');
            res.json({
                member: { _id: member._id, firstname: member.firstname, lastname: member.lastname, username: member.username, sex: member.sex },
                records
            });
        } catch (err) {
            console.error('Member records:', err);
            res.status(500).json({ error: 'Could not load this member\'s records' });
        }
    });
};
