// The race types: a distance on a surface. Races, race series and results keep a
// copy of theirs, which follows when the race type is edited.
const mongoose = require('mongoose');
const service = require('./service');
const bumpStamp = require('./models/stamp');
const Race = require('./models/race');
const RaceSeries = require('./models/raceseries');
const RaceType = require('./models/racetype');
const Result = require('./models/result');
const { isTimed, distanceFrom } = require('./timedRaces');

// The copies kept by the races and the race series. Together: a race whose
// distance has another name than its series' counts as run at another distance.
// Straight to the database: through the save hooks, each race would be matched
// to a series again, though it is still the same race.
async function updateCopies(racetype) {
    const fields = ['name', 'surface', 'isVariable', 'hasAgeGradedInfo'];
    // A variable one has no length of its own: each race keeps its own
    if (!racetype.isVariable) fields.push('meters', 'miles');
    const copy = Object.fromEntries(fields.map(field => ['racetype.' + field, racetype[field]]));
    const timed = isTimed(racetype);
    if (timed) copy['racetype.duration'] = racetype.duration;
    const change = { $set: copy, $unset: timed ? { 'racetype.meters': 1, 'racetype.miles': 1 } : { 'racetype.duration': 1 } };
    await Promise.all([Race, RaceSeries].map(model => model.updateMany({ 'racetype._id': racetype._id }, change)));
}

// Only what has no length has a duration
const durationOf = ({ isVariable, duration }) => isVariable && duration > 0 ? Number(duration) : undefined;

module.exports = function (app) {

    // get all racetypes
    app.get('/api/racetypes', async function (req, res) {
        const sort = req.query.sort;
        const limit = parseInt(req.query.limit)
        const surface = req.query.surface;
        const isVariable = req.query.isVariable;

        let query = RaceType.find();
        if (surface) {
            query = query.where('surface').equals(surface);
        }
        if (isVariable) {
            query = query.where('isVariable').equals(isVariable);
        }
        if (sort) {
            query = query.sort(sort);
        }
        if (limit) {
            query = query.limit(limit);
        }

        res.json(await query.lean().exec());
    });

    // get a racetype
    app.get('/api/racetypes/:racetype_id', async function (req, res) {
        const racetype = mongoose.isValidObjectId(req.params.racetype_id) ? await RaceType.findById(req.params.racetype_id) : null;
        if (!racetype) return res.status(404).json({ error: 'Race type not found' });
        res.json(racetype);
    });

    // create racetype and send it back
    app.post('/api/racetypes', service.isAdminLoggedIn, async function (req, res) {
        try {
            const racetype = await RaceType.create({
                name: req.body.name,
                surface: req.body.surface,
                meters: req.body.meters,
                miles: req.body.miles,
                isVariable: req.body.isVariable,
                duration: durationOf(req.body),
                hasAgeGradedInfo: req.body.hasAgeGradedInfo
            });
            await service.invalidateSystemInfoCache();
            res.json(racetype);
        } catch (raceTypeErr) {
            console.error('Error creating race type:', raceTypeErr);
            res.status(500).json({ error: 'Error while creating race type.' });
        }
    });

    // The bests and team records of a timed race type depend on more than its
    // results: worked out again when it was one, or is one now
    async function recountTimed(racetype, results) {
        const members = new Map(results.flatMap(result => result.members).map(member => [String(member._id), member._id]));
        if (members.size) await service.updateMemberStatsBulk([...members.values()]);
        await service.updateAllTeamRecordAchievements([racetype._id]);
        if (results.length) await bumpStamp('resultUpdate');
    }

    //update a racetype
    app.put('/api/racetypes/:racetype_id', service.isAdminLoggedIn, async function (req, res) {
        const racetype = await RaceType.findById(req.params.racetype_id);
        if (!racetype) return res.status(404).json({ error: 'Race type not found' });
        const wasTimed = isTimed(racetype);
        racetype.name = req.body.name;
        racetype.surface = req.body.surface;
        racetype.meters = req.body.meters;
        racetype.miles = req.body.miles;
        racetype.isVariable = req.body.isVariable;
        racetype.duration = durationOf(req.body);
        racetype.hasAgeGradedInfo = req.body.hasAgeGradedInfo;
        await racetype.save();
        await updateCopies(racetype);

        const results = await Result.find({ 'race.racetype._id': racetype._id });
        const update = function (result) {
            // Now a timed race: the distance goes from the race to the result
            if (isTimed(racetype) && !(result.miles > 0)) Object.assign(result, distanceFrom(result.race.racetype));
            // A variable one has no length of its own: each result keeps its own
            const length = req.body.isVariable ? result.race.racetype : req.body;
            result.race.racetype = {
                _id: result.race.racetype._id,
                name: req.body.name,
                surface: req.body.surface,
                meters: isTimed(racetype) ? undefined : length.meters,
                miles: isTimed(racetype) ? undefined : length.miles,
                isVariable: req.body.isVariable,
                duration: racetype.duration,
                hasAgeGradedInfo: req.body.hasAgeGradedInfo
            };
            return result.save();
        };
        // Every result saved before the answer, some at a time: a common
        // distance has thousands. One that fails does not stop the others.
        const failures = [];
        for (let i = 0; i < results.length; i += 100) {
            const saved = await Promise.allSettled(results.slice(i, i + 100).map(update));
            failures.push(...saved.filter(outcome => outcome.status === 'rejected'));
        }
        if (wasTimed || isTimed(racetype)) await recountTimed(racetype, results);
        // Browsers read the races again, and the server's caches are dropped
        await bumpStamp('raceUpdate');
        if (failures.length > 0) {
            console.error('Race type saved, but not ' + failures.length + ' of its results:', failures[0].reason);
            return res.status(500).json({ error: 'The race type is saved, but not ' + failures.length + ' of its ' + results.length + ' results.' });
        }
        res.end('{"success" : "Result updated successfully", "status" : 200}');
    });

    // delete a racetype
    app.delete('/api/racetypes/:racetype_id', service.isAdminLoggedIn, async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        await RaceType.deleteOne({ _id: req.params.racetype_id });
        await service.invalidateSystemInfoCache();
        res.end('{"success" : "Racetype deleted successfully", "status" : 200}');
    });
};
