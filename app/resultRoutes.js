// The results: the list, one result (with what its page shows around it), and
// for admins adding, editing and deleting them, one by one or many at once.
const mongoose = require('mongoose');
const service = require('./service');
const raceSeriesSync = require('./raceSeriesSync');
const { raceMatchFilter } = require('./raceMatch');
const resultDuplicates = require('./resultDuplicates');
const { resultStanding } = require('./resultStanding');
const { isTimed, distanceFrom } = require('./timedRaces');
const Member = require('./models/member');
const Result = require('./models/result');
const Race = require('./models/race');
const RaceSeries = require('./models/raceseries');

// The time and the distance to save, of a result sent for a race: at a timed
// one, its own distance, and the race's duration when it has no time of its
// own. Null when that distance is missing.
function performance(data, racetype) {
    if (!isTimed(racetype)) return { time: data.time, miles: undefined, meters: undefined };
    const distance = distanceFrom(data);
    return distance && { time: data.time || racetype.duration, ...distance };
}
const NO_DISTANCE = 'Give the distance run: this race goes by time.';

module.exports = function (app) {

    // get all results
    app.get('/api/results', function (req, res) {
        const sort = req.query.sort;
        const limit = parseInt(req.query.limit);

        let query = Result.find();
        let filters;
        if (req.query.filters) {
            //filters means we are in record mode (I think)
            filters = JSON.parse(req.query.filters);
            query = query.where('isRecordEligible').equals(true);
            if (filters.category) {
                query = query.regex('category', filters.category);
            }
            if (filters.sex) {
                query = query.where('members.sex').regex(filters.sex);
            }
            if (filters.datefrom) {
                query = query.gte('race.racedate', filters.datefrom);
            }
            if (filters.dateto) {
                query = query.lte('race.racedate', filters.dateto);
            }
            if (filters.raceid) {
                query = query.where('race._id').equals(new mongoose.Types.ObjectId(filters.raceid));
            }
            if (filters.racetype) {
                const racetype = filters.racetype;
                query = query.where('race.racetype._id').equals(racetype._id);
                // A timed race's records: a distance run, by a runner alone
                if (isTimed(racetype)) query = query.where('miles').gt(0).where('members.1').exists(false);
            }
            if (filters.mode && limit) {
                if (filters.mode === 'All') {
                    query = query.limit(limit);
                }
            }

        }
        if (sort) {
            query = query.sort(sort);
        }

        if (limit && ((filters && !filters.mode) || !filters)) {
            query = query.limit(limit);
        }

        if (req.query.member) {
            const member = JSON.parse(req.query.member);
            query = query.where('members._id').equals(member._id);
        }

        query = query.select("-createdAt -updatedAt");

        // Returned: a failing query answers 500 (app/asyncErrors.js)
        return query.lean().exec().then(results => {
            let filteredResult = results;
            if (req.query.filters) {
                const filters = JSON.parse(req.query.filters);
                // One result per member. With no limit (an admin's "All")
                // that is everyone's best, not every result.
                if (filters.mode === 'Best') {
                    const maxCount = limit || Infinity;
                    filteredResult = [];
                    const resultLength = results.length;
                    let resCount = 0;
                    for (let i = 0; i < resultLength && resCount < maxCount; i++) {
                        if (!service.containsMember(filteredResult, results[i].members[0])) {
                            filteredResult.push(results[i]);
                            resCount++;
                        }
                    }
                }
            }
            res.json(filteredResult);
        });

    });

    // get a result
    app.get('/api/results/:result_id', async function (req, res) {
        res.json(mongoose.isValidObjectId(req.params.result_id) ? await Result.findById(req.params.result_id) : null);
    });

    // everything the single-result page shows: the result itself, where the
    // time stands on the team and in the runner's own history, and how the
    // team's times at this distance are spread out around it
    app.get('/api/results/:result_id/detail', async function (req, res) {
        try {
            const result = await Result.findById(new mongoose.Types.ObjectId(req.params.result_id));
            if (!result) {
                return res.status(404).json({ error: 'Result not found' });
            }

            // Where the time stands (app/resultStanding.js, which the result
            // page also runs on the cached race list): one query for every
            // record-eligible solo time at this race type, when it can rank
            const ranks = result.members.length === 1 && result.isRecordEligible === true && result.time > 0;
            const sameDistance = !ranks ? [] : (await Result.find({
                isRecordEligible: true,
                time: { $gt: 0 },
                'race.racetype._id': result.race.racetype._id,
                $expr: { $eq: [{ $size: '$members' }, 1] }
            }).select('time miles members._id members.sex members.dateofbirth race.racedate race.racename').lean())
                .map(r => ({
                    _id: r._id, time: r.time, miles: r.miles, memberId: r.members[0]._id, sex: r.members[0].sex,
                    dob: r.members[0].dateofbirth, racedate: r.race.racedate, racename: r.race.racename
                }));
            const response = Object.assign({ result: result },
                resultStanding({ result: result, race: result.race, sameDistance: sameDistance }));

            // Where this race falls in each runner's history: their Nth race,
            // Nth on this surface, and so on (app/memberRaceCounts.js). Every
            // runner of a relay has a history of their own.
            const { memberRaceCounts } = require('./memberRaceCounts');
            // The race's series, when it is a public one (two confirmed editions)
            let series = null;
            const found = await RaceSeries.findOne(
                { races: { $elemMatch: { race: result.race._id, status: 'confirmed' } } }, 'name races').lean();
            const confirmed = found ? found.races.filter(l => l.status === 'confirmed').map(l => String(l.race)) : [];
            if (confirmed.length >= 2) {
                const offDistance = found.races.filter(l => l.status === 'confirmed' && l.offDistance).map(l => String(l.race));
                series = { _id: found._id, name: found.name, raceIds: new Set(confirmed), offDistance: new Set(offDistance) };
            }
            response.memberCounts = [];
            for (const m of result.members) {
                const history = await Result.find({ 'members._id': m._id },
                    'time miles agegrade race._id race.racename race.racedate race.order race.racetype race.isMultisport').lean();
                const counts = memberRaceCounts({ result: result, history: history, series: series });
                if (counts) {
                    response.memberCounts.push({
                        member: { _id: m._id, firstname: m.firstname, lastname: m.lastname, username: m.username },
                        counts: counts
                    });
                }
            }

            res.json(response);
        } catch (err) {
            console.log('error building result detail', err);
            res.status(500).json({ error: 'Error while building result detail' });
        }
    });

    // The runners of a result being saved, in the order sent. Null when one is
    // not in the database (or none was sent).
    async function resultMembers(sent) {
        if (!Array.isArray(sent) || sent.length === 0) return null;
        const members = [];
        for (const m of sent) {
            const member = m && m._id ? await Member.findById(m._id) : null;
            if (!member) return null;
            members.push(member);
        }
        return members;
    }

    // Saving a result failed: always an answer, or the form waits forever.
    // Past the save itself, only what is worked out from it is missing: say
    // the result is there, so it is not entered a second time.
    function resultSaveFailed(res, err, saved) {
        console.error('Error saving a result' + (saved ? ' (saved, but not the updates after it)' : '') + ':', err);
        res.status(500).json({
            saved: saved,
            error: saved ?
                'The result was saved, but records and stats could not be updated. Reload the page before trying again.' :
                'The result could not be saved.'
        });
    }

    // create a result
    app.post('/api/results', service.isAdminLoggedIn, async function (req, res) {
        let saved = false;
        try {
            const members = await resultMembers(req.body.members);
            if (!members) return res.status(400).json({ error: 'Pick a team member for every runner.' });
            const run = performance(req.body, req.body.race.racetype);
            if (!run) return res.status(400).json({ error: NO_DISTANCE });

            const ag = await service.getAgeGrading(members[0].sex.toLowerCase(),
                service.calculateAge(req.body.race.racedate, members[0].dateofbirth),
                req.body.race.racetype.surface,
                req.body.race.racedate);

            let agegrade;
            if (ag && members.length === 1 && !req.body.race.isMultisport && req.body.isRecordEligible && req.body.time !== 0) { //do not deal with multiple racers
                if (ag[req.body.race.racetype.name.toLowerCase()] !== undefined) {
                    agegrade = (ag[req.body.race.racetype.name.toLowerCase()] / (req.body.time / 100) * 100).toFixed(2);
                }
            }

            //does the race exists?
            let race = await Race.findOne(raceMatchFilter(req.body.race));
            if (!race) {
                race = await Race.create({
                    racename: req.body.race.racename,
                    isMultisport: req.body.race.isMultisport,
                    distanceName: req.body.race.distanceName,
                    racedate: req.body.race.racedate,
                    order: req.body.race.order,
                    location: {
                        country: req.body.race.location.country,
                        state: req.body.race.location.state
                    },
                    racetype: req.body.race.racetype,
                    // Ticked on the form, which offers it only for a new race
                    clubRace: !!req.body.race.clubRace
                });
            }
            // The series the admin picked for this race on the form, if any
            raceSeriesSync.raceAssigned(race._id, req.body.seriesChoice, req.user.username);

            const result = await Result.create({
                race: race,
                members: members,
                ...run,
                legs: req.body.legs,
                ranking: req.body.ranking,
                comments: req.body.comments,
                resultlink: req.body.resultlink,
                agegrade: agegrade,
                is_accepted: false,
                isRecordEligible: req.body.isRecordEligible,
                customOptions: req.body.customOptions,
                achievements: [],
                done: false
            });
            saved = true;

            // PBs and stats of every runner at once, then this
            // location and this race type's records
            await service.updateMemberStatsBulk(result.members.map(m => m._id));
            await service.updateAllLocationAchievements(race.location.country, race.location.state);
            await service.updateAllTeamRecordAchievements([race.racetype._id]);

            const resultWithPBsAndAchievements = await Result.findById(result._id);
            // The stamp last, after every change above: a browser that sees it
            // has everything this save did
            await service.updateSystemInfoAndInvalidateSystemInfoCache('resultUpdate');
            res.json(resultWithPBsAndAchievements);
        } catch (err) {
            resultSaveFailed(res, err, saved);
        }
    });

    // Bulk update existing results
    app.put('/api/results/bulk', service.isAdminLoggedIn, async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        try {
            const { results } = req.body;

            if (!results || !Array.isArray(results) || results.length === 0) {
                return res.status(400).json({ error: 'Results array is required and must not be empty' });
            }

            const updatedResults = [];
            const previousMemberIds = new Set();

            // Process each result
            for (const resultData of results) {
                try {
                    if (!resultData._id) {
                        throw new Error('Result ID is required for updates');
                    }

                    // Find the existing result
                    const existingResult = await Result.findById(resultData._id);
                    if (!existingResult) {
                        throw new Error(`Result with ID ${resultData._id} not found`);
                    }
                    // Runners taken off a result need their stats updated too
                    existingResult.members.forEach(m => previousMemberIds.add(String(m._id)));

                    // At a timed race: the distance, when it was sent
                    const distance = isTimed(existingResult.race && existingResult.race.racetype) && distanceFrom(resultData);

                    // Update the result with new data
                    const updatedResult = await Result.findByIdAndUpdate(
                        resultData._id,
                        {
                            time: resultData.time,
                            ...distance,
                            ranking: resultData.ranking,
                            members: resultData.members,
                            legs: resultData.legs,
                            comments: resultData.comments,
                            resultlink: resultData.resultlink,
                            isRecordEligible: resultData.isRecordEligible,
                            customOptions: resultData.customOptions,
                            achievements: resultData.achievements
                        },
                        { returnDocument: 'after' }
                    );

                    if (updatedResult) {
                        updatedResults.push(updatedResult);
                    }

                } catch (resultError) {
                    console.error(`Error updating result ${resultData._id}:`, resultError);
                    // Continue with other results even if one fails
                }
            }

            // Every runner's stats at once, the ones taken off a result included
            const memberIds = new Set(previousMemberIds);
            updatedResults.forEach(result => {
                result.members.forEach(member => {
                    memberIds.add(member._id.toString());
                });
            });
            try {
                await service.updateMemberStatsBulk([...memberIds]);
            } catch (memberError) {
                console.error('Error updating member stats:', memberError);
            }

            // Times and eligibility change records; the race's location
            // achievement follows its results' race
            const locations = new Map();
            const racetypeIds = new Set();
            updatedResults.forEach(result => {
                if (result.race && result.race.location) {
                    locations.set(result.race.location.country + '|' + result.race.location.state, result.race.location);
                }
                if (result.race && result.race.racetype) racetypeIds.add(String(result.race.racetype._id));
            });
            for (const location of locations.values()) {
                await service.updateAllLocationAchievements(location.country, location.state);
            }
            await service.updateAllTeamRecordAchievements([...racetypeIds]);

            // Invalidate cache 
            await service.updateSystemInfoAndInvalidateSystemInfoCache("resultUpdate");

            res.json({
                success: true,
                message: `Successfully updated ${updatedResults.length} results`,
                updatedCount: updatedResults.length,
                totalRequested: results.length,
                results: updatedResults
            });

        } catch (error) {
            console.error('Bulk result update error:', error);
            res.status(500).json({ error: 'Failed to update bulk results', details: error.message });
        }
    });

    //update a result
    app.put('/api/results/:result_id', service.isAdminLoggedIn, async function (req, res) {
        let saved = false;
        try {
            const members = await resultMembers(req.body.members);
            if (!members) return res.status(400).json({ error: 'Pick a team member for every runner.' });
            const run = performance(req.body, req.body.race.racetype);
            if (!run) return res.status(400).json({ error: NO_DISTANCE });

            const ag = await service.getAgeGrading(members[0].sex.toLowerCase(),
                service.calculateAge(req.body.race.racedate, members[0].dateofbirth),
                req.body.race.racetype.surface,
                req.body.race.racedate);

            let agegrade;
            if (ag && members.length === 1 && !req.body.race.isMultisport && req.body.isRecordEligible && req.body.time !== 0) { //do not deal with multiple racers
                if (ag[req.body.race.racetype.name.toLowerCase()] !== undefined) {
                    agegrade = (ag[req.body.race.racetype.name.toLowerCase()] / (req.body.time / 100) * 100).toFixed(2);
                }
            }
            const result = await Result.findById(req.params.result_id);
            if (!result) return res.status(404).json({ error: 'Result not found' });
            const oldraceid = result.race._id;
            // What the edit may move away from: its runners, race type and
            // location are recalculated too
            const before = {
                memberIds: result.members.map(m => m._id),
                racetypeId: result.race.racetype && result.race.racetype._id,
                location: result.race.location || {}
            };
            const afterSave = async function (race) {
                const memberIds = before.memberIds.concat(result.members.map(m => m._id));
                await service.updateMemberStatsBulk([...new Set(memberIds.map(String))]);
                await service.updateAllLocationAchievements(race.location.country, race.location.state);
                if (before.location.country !== race.location.country || before.location.state !== race.location.state) {
                    await service.updateAllLocationAchievements(before.location.country, before.location.state);
                }
                await service.updateAllTeamRecordAchievements([race.racetype._id, before.racetypeId]);
            };
            //does the race exists?

            // Its own race first when the details still match it (several
            // races can share them), then any race that matches
            const raceFilter = raceMatchFilter(req.body.race);
            const race = await Race.findOne(Object.assign({ _id: oldraceid }, raceFilter)) ||
                await Race.findOne(raceFilter);
            if (!race) { //if race does not exists                        
                const r = await Race.create({
                    racename: req.body.race.racename,
                    isMultisport: req.body.race.isMultisport,
                    distanceName: req.body.race.distanceName,
                    racedate: req.body.race.racedate,
                    order: req.body.race.order,
                    location: {
                        country: req.body.race.location.country,
                        state: req.body.race.location.state
                    },
                    racetype: req.body.race.racetype,
                    // Ticked on the form, which offers it only for a new race
                    clubRace: !!req.body.race.clubRace
                });

                result.race = r;
                result.members = members;
                Object.assign(result, run);
                result.legs = req.body.legs;
                result.ranking = req.body.ranking;
                result.comments = req.body.comments;
                result.resultlink = req.body.resultlink;
                result.agegrade = agegrade;
                result.is_accepted = req.body.is_accepted;
                result.isRecordEligible = req.body.isRecordEligible;
                result.customOptions = req.body.customOptions;
                result.achievements = [];   //reset achievements
                //not dealing with achievements because not editable by user (yet?)                    
                await result.save();
                saved = true;
                // check if previous race entry is not a zombie now.
                const cleanQuery = Result.find().where('race._id').equals(oldraceid);
                const cleanResults = await cleanQuery.exec();
                if (cleanResults) {
                    if (cleanResults.length === 0) {
                        // The edit moved the last result onto the new race: its series link moves too
                        raceSeriesSync.raceReplaced(oldraceid, r._id);
                        Race.deleteOne({
                            _id: oldraceid
                        }).then(raceD => {
                            console.log("remove zombie race entry successful");
                        });
                    }
                }
                await afterSave(r);

                const resultWithPBsAndAchievements = await Result.findById(result._id);
                // The stamp last, after every change above: a browser that sees it
                // has everything this save did
                await service.updateSystemInfoAndInvalidateSystemInfoCache('resultUpdate');
                res.json(resultWithPBsAndAchievements);

            } else { // race exists
                result.race = race;

                result.members = members;
                Object.assign(result, run);
                result.legs = req.body.legs;
                result.ranking = req.body.ranking;
                result.comments = req.body.comments;
                result.resultlink = req.body.resultlink;
                result.agegrade = agegrade;
                result.is_accepted = req.body.is_accepted;
                result.isRecordEligible = req.body.isRecordEligible;
                result.customOptions = req.body.customOptions;
                result.achievements = [];   //reset achievements
                //not dealing with achievements because not editable by user (yet?)                
                await result.save();
                saved = true;
                // check if previous race entry is not a zombie now.
                const cleanQuery = Result.find().where('race._id').equals(oldraceid);
                const cleanResults = await cleanQuery.exec();
                if (cleanResults) {
                    if (cleanResults.length === 0) {
                        // The edit moved the last result onto `race`: its series link moves too
                        raceSeriesSync.raceReplaced(oldraceid, race._id);
                        Race.deleteOne({
                            _id: oldraceid
                        }).then(raceD => {
                            console.log("remove zombie race entry successful");
                        });
                    }
                }
                await afterSave(race);
                const resultWithPBsAndAchievements = await Result.findById(result._id);
                // The stamp last, after every change above: a browser that sees it
                // has everything this save did
                await service.updateSystemInfoAndInvalidateSystemInfoCache('resultUpdate');
                res.json(resultWithPBsAndAchievements);
            }

        } catch (err) {
            resultSaveFailed(res, err, saved);
        }
    });

    // create bulk results
    app.post('/api/results/bulk', service.isAdminLoggedIn, async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        try {
            const { results, race } = req.body;

            if (!results || !Array.isArray(results) || results.length === 0) {
                return res.status(400).json({ error: 'Results array is required and must not be empty' });
            }

            if (!race) {
                return res.status(400).json({ error: 'Race information is required' });
            }
            let existingRace = null;
            if (race._id) {
                existingRace = await Race.findById(race._id);
            }

            // No ID?, check if race exists or create it
            if (!existingRace) {
                existingRace = await Race.findOne(raceMatchFilter(race));
            }

            let raceToUse = existingRace;
            if (!existingRace) {
                raceToUse = await Race.create({
                    racename: race.racename,
                    isMultisport: race.isMultisport,
                    distanceName: race.distanceName,
                    racedate: race.racedate,
                    order: race.order,
                    location: {
                        country: race.location.country,
                        state: race.location.state
                    },
                    racetype: race.racetype,
                    clubRace: !!race.clubRace
                });
            } else if (race.clubRace === true && !existingRace.clubRace) {
                // Ticked "MCRRC club race" for a race already on the site: it
                // becomes one, with the copy of it every result keeps. An
                // unticked box leaves a club race as it is (the race edit
                // dialog is where that is undone).
                existingRace.clubRace = true;
                await existingRace.save();
                await Result.updateMany({ 'race._id': existingRace._id }, { $set: { 'race.clubRace': true } });
            }

            // The series the admin picked for this race on the form, if any
            raceSeriesSync.raceAssigned(raceToUse._id, req.body.seriesChoice, req.user.username);

            const createdResults = [];
            const memberIds = new Set(); // Track unique members for PB updates
            // Already saved, so not saved again (app/resultDuplicates.js): the
            // runners' names, for the answer. seenRunners catches the same
            // runners twice in this one request.
            const skippedNames = [];
            const seenRunners = new Set();
            let failedCount = 0;

            // Process each result
            for (const resultData of results) {
                try {
                    // Find members by ID from the member objects - throw error if they don't exist
                    const members = [];
                    for (const memberObj of resultData.members) {
                        const member = await Member.findById(memberObj._id);
                        if (!member) {
                            throw new Error(`Member with ID ${memberObj._id} not found`);
                        }
                        members.push(member);
                    }

                    const runnerIds = members.map(m => m._id);
                    const key = resultDuplicates.runnersKey(runnerIds);
                    // A race just created has no results to look through
                    if (seenRunners.has(key) || (existingRace &&
                        await Result.exists(resultDuplicates.savedResultFilter(raceToUse._id, runnerIds)))) {
                        skippedNames.push(members.map(m => m.firstname + ' ' + m.lastname).join(' & '));
                        continue;
                    }
                    seenRunners.add(key);
                    runnerIds.forEach(id => memberIds.add(id.toString()));

                    // Calculate age grade if applicable
                    let agegrade = null;
                    if (members.length === 1 && !raceToUse.isMultisport && resultData.isRecordEligible && resultData.time !== 0) {
                        const ag = await service.getAgeGrading(
                            members[0].sex.toLowerCase(),
                            service.calculateAge(raceToUse.racedate, members[0].dateofbirth),
                            raceToUse.racetype.surface,
                            raceToUse.racedate
                        );

                        if (ag && ag[raceToUse.racetype.name.toLowerCase()] !== undefined) {
                            agegrade = (ag[raceToUse.racetype.name.toLowerCase()] / (resultData.time / 100) * 100).toFixed(2);
                        }
                    }

                    // Create the result
                    const result = await Result.create({
                        race: raceToUse,
                        members: members,
                        ...performance(resultData, raceToUse.racetype) || { time: resultData.time || raceToUse.racetype.duration },
                        legs: resultData.legs || [],
                        ranking: resultData.ranking || {},
                        comments: resultData.comments || '',
                        resultlink: resultData.resultlink || '',
                        agegrade: agegrade,
                        is_accepted: resultData.is_accepted !== undefined ? resultData.is_accepted : false,
                        isRecordEligible: resultData.isRecordEligible !== undefined ? resultData.isRecordEligible : true,
                        customOptions: resultData.customOptions || [],
                        achievements: resultData.achievements || []
                    });

                    createdResults.push(result);

                } catch (resultError) {
                    console.error('Error creating result:', resultError);
                    // Continue with other results even if one fails
                    failedCount++;
                }
            }

            // Update PBs for all affected members using bulk operation
            try {
                await service.updateMemberStatsBulk(Array.from(memberIds));
            } catch (memberError) {
                console.error('Error updating member stats:', memberError);
            }

            // Update location achievements
            await service.updateAllLocationAchievements(raceToUse.location.country, raceToUse.location.state);
            await service.updateAllTeamRecordAchievements([raceToUse.racetype._id]);

            // Invalidate cache
            await service.updateSystemInfoAndInvalidateSystemInfoCache("resultUpdate");

            res.json({
                success: true,
                message: resultDuplicates.saveSummary(createdResults.length, skippedNames, failedCount),
                createdCount: createdResults.length,
                skippedCount: skippedNames.length,
                failedCount: failedCount,
                totalRequested: results.length,
                race: raceToUse
            });

        } catch (error) {
            console.error('Bulk result creation error:', error);
            res.status(500).json({ error: 'Failed to create bulk results', details: error.message });
        }
    });

    // delete a result
    app.delete('/api/results/:result_id', service.isAdminLoggedIn, async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        const result = await Result.findById(req.params.result_id);
        if (!result) return res.status(404).json({ error: 'Result not found' });
        const members = result.members;
        const oldraceid = result.race._id;
        const oldRacetypeId = result.race.racetype && result.race.racetype._id;
        const oldLocation = result.race.location || {};
        await Result.deleteOne({ _id: req.params.result_id });
        // A deleted result's open correction requests close
        await require('./correctionRoutes').closeForResult(req.params.result_id)
            .catch(err => console.error('Could not close correction requests:', err));
        // A race left with no results goes too
        const cleanResults = await Result.find().where('race._id').equals(oldraceid);
        if (cleanResults.length === 0) {
            await Race.deleteOne({ _id: oldraceid });
            console.log("remove zombie race entry successful");
        }
        // Its runners, its location (the race may be gone) and
        // its race type's records
        await service.updateMemberStatsBulk(members.map(m => m._id));
        await service.updateAllLocationAchievements(oldLocation.country, oldLocation.state);
        await service.updateAllTeamRecordAchievements([oldRacetypeId]);
        await service.updateSystemInfoAndInvalidateSystemInfoCache("resultUpdate");
        res.end('{"success" : "Result deleted successfully", "status" : 200}');
    });
};
