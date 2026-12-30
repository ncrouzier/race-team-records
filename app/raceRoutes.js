// One race, or races by name and date, and for admins finding the one that
// matches, editing and deleting. The list the site shows: app/raceInfosRoutes.js.
const mongoose = require('mongoose');
const service = require('./service');
const raceSeriesSync = require('./raceSeriesSync');
const { raceMatchFilter } = require('./raceMatch');
const { isTimed, distanceFrom } = require('./timedRaces');
const Member = require('./models/member');
const Result = require('./models/result');
const Race = require('./models/race');
const VolunteerJob = require('./models/volunteerjob');

module.exports = function (app) {

    // get a racelist
    app.get('/api/races', function (req, res) {
        const sort = req.query.sort;
        const limit = parseInt(req.query.limit);
        let query = Race.find();
        if (req.query.filters) {
            const filters = JSON.parse(req.query.filters);
            if (filters.dateFrom) {
                query.gte('racedate', new Date(filters.dateFrom));
            }
            if (filters.dateTo) {
                query.lte('racedate', new Date(filters.dateTo));
            }
            if (filters.racename) {
                query = query.regex('racename', new RegExp(filters.racename, 'i'));
            }
        }
        if (sort) {
            query = query.sort(sort);
        }
        if (limit) {
            query = query.limit(limit);
        }

        // Returned: a failing query answers 500 (app/asyncErrors.js)
        return query.lean().exec().then(async races => {
            if (req.query.withCount === 'true') {
                const resultCounts = await Result.aggregate([
                    { $match: { 'race._id': { $in: races.map(r => r._id) } } },
                    { $group: { _id: '$race._id', count: { $sum: 1 } } }
                ]);
                const countMap = {};
                resultCounts.forEach(rc => { countMap[rc._id.toString()] = rc.count; });
                // lean() already yields plain objects, so the previous
                // toObject() call would throw here.
                const racesWithCount = races.map(r => {
                    r.resultCount = countMap[r._id.toString()] || 0;
                    return r;
                });
                res.json(racesWithCount);
            } else {
                res.json(races);
            }
        });
    });

    // get a single race by ID
    // Admins: the race a result with these details would be saved against, if
    // it exists yet (the add-result form says so, and offers the club race
    // flag only for a race it will create). Matched as saving matches.
    app.post('/api/races/match', service.isAdminLoggedIn, async function (req, res) {
        try {
            const race = (req.body && req.body.race) || {};
            const location = race.location || {};
            if (!race.racename || !race.racedate || !location.country || !race.racetype || !race.racetype._id) {
                return res.json({ complete: false, race: null });
            }
            const found = await Race.findOne(raceMatchFilter(race), 'racename racedate clubRace').lean();
            res.json({ complete: true, race: found ? { _id: found._id, racename: found.racename, clubRace: !!found.clubRace } : null });
        } catch (err) {
            console.error('Race match error:', err);
            res.status(500).json({ error: 'Could not look the race up' });
        }
    });

    app.get('/api/races/:race_id', async function (req, res) {
        const race = mongoose.isValidObjectId(req.params.race_id) ? await Race.findById(req.params.race_id) : null;
        if (!race) return res.status(404).json({ error: 'Race not found' });
        res.json(race);
    });

    // update a race
    app.put('/api/races/:race_id', service.isAdminLoggedIn, async function (req, res) {

        try {

            const race = await Race.findById(req.params.race_id);
            const oldRace = JSON.parse(JSON.stringify(race));
            if (!race) {
                return res.status(404).json({ error: 'Race not found' });
            }

            let raceToUse;
            // Check if race exists or create it
            const existingRace = await Race.findOne({
                '_id': { $ne: race._id },
                'racename': req.body.racename,
                'isMultisport': req.body.isMultisport,
                'distanceName': req.body.distanceName,
                'racedate': req.body.racedate,
                'location.country': req.body.location.country,
                'location.state': req.body.location.state,
                'racetype._id': req.body.racetype._id,
                'order': req.body.order
            });

            if (existingRace) {
                raceToUse = existingRace;
            } else {
                raceToUse = race;
                // Update raceToUse with request body data
                raceToUse.racename = req.body.racename;
                raceToUse.distanceName = req.body.distanceName;
                raceToUse.racedate = req.body.racedate;
                raceToUse.order = req.body.order;
                raceToUse.isMultisport = req.body.isMultisport;
                // Left as it is by callers that do not send it
                if (req.body.clubRace !== undefined) raceToUse.clubRace = !!req.body.clubRace;
                raceToUse.racetype = req.body.racetype;
                raceToUse.location = req.body.location;
                raceToUse.achievements = req.body.achievements || [];
                raceToUse.customOptions = req.body.customOptions || [];
                raceToUse.photoLinks = req.body.photoLinks || [];
                await raceToUse.save();
            }

            // Update the race data
            const updatedRace = raceToUse;

            // Update all related results
            const results = await Result.find({ 'race._id': req.params.race_id }).populate('members');

            // OPTIMIZATION: Collect all unique member IDs to avoid duplicate processing
            const allMemberIds = new Set();
            for (const result of results) {
                result.members.forEach(member => {
                    allMemberIds.add(member._id.toString());
                });
            }

            // OPTIMIZATION: Use bulk operations for result updates
            const resultBulkOperations = [];
            const ageGradeResults = [];

            // Now a timed race: each result keeps its own distance, and starts
            // from the race's when it has none ("Odd distance" until now)
            const timedValues = result => {
                if (!isTimed(updatedRace.racetype)) return {};
                const distance = result.miles > 0 ? null : distanceFrom(oldRace.racetype);
                return { ...distance, time: result.time || updatedRace.racetype.duration, agegrade: null };
            };

            for (const result of results) {
                // Check if age grade needs recalculation
                if (result.members.length === 1 &&
                    !isTimed(updatedRace.racetype) &&
                    !updatedRace.isMultisport &&
                    result.isRecordEligible &&
                    result.time !== 0) {

                    ageGradeResults.push({
                        resultId: result._id,
                        member: result.members[0],
                        raceUpdate: raceToUse
                    });
                } else {
                    // Add to bulk operations for results that don't need age grade recalculation
                    resultBulkOperations.push({
                        updateOne: {
                            filter: { _id: result._id },
                            update: { $set: { race: raceToUse, ...timedValues(result) } }
                        }
                    });
                }
            }

            // Process age grade calculations in parallel
            const ageGradePromises = ageGradeResults.map(async ({ resultId, member, raceUpdate }) => {
                // Get the result to access its time
                const result = results.find(r => r._id.toString() === resultId.toString());
                if (!result) {
                    return null;
                }

                const ag = await service.getAgeGrading(
                    member.sex.toLowerCase(),
                    service.calculateAge(updatedRace.racedate, member.dateofbirth),
                    updatedRace.racetype.surface,
                    updatedRace.racedate
                );

                let newAgeGrade = null;
                if (ag && ag[updatedRace.racetype.name.toLowerCase()] !== undefined) {
                    newAgeGrade = (ag[updatedRace.racetype.name.toLowerCase()] / (result.time / 100) * 100).toFixed(2);
                }
                return {
                    updateOne: {
                        filter: { _id: resultId },
                        update: {
                            $set: {
                                race: raceUpdate,
                                agegrade: newAgeGrade
                            }
                        }
                    }
                };
            });

            const ageGradeBulkOps = await Promise.all(ageGradePromises);
            // Filter out null operations (failed age grade calculations)
            const validAgeGradeOps = ageGradeBulkOps.filter(op => op !== null);
            resultBulkOperations.push(...validAgeGradeOps);

            // Execute all result updates in a single bulk operation
            if (resultBulkOperations.length > 0) {
                await Result.bulkWrite(resultBulkOperations);
            }

            // OPTIMIZATION: Update all unique members in bulk to avoid version conflicts
            const memberIdsArray = Array.from(allMemberIds);

            try {
                await service.updateMemberStatsBulk(memberIdsArray);

            } catch (error) {
                console.error(`❌ Error in bulk member stats update:`, error.message);
                // Fallback to individual updates with retry logic

                for (const memberId of memberIdsArray) {
                    let memberUpdateSuccess = false;
                    let retryCount = 0;
                    const maxRetries = 3;

                    while (!memberUpdateSuccess && retryCount < maxRetries) {
                        try {
                            const member = await Member.findById(memberId);
                            if (!member) {
                                break;
                            }

                            await service.updateMemberStats(member);
                            memberUpdateSuccess = true;

                        } catch (error) {
                            retryCount++;
                            if (error.name === 'VersionError') {
                                console.log(`🔄 Version conflict for member ${memberId}, retry ${retryCount}/${maxRetries}`);
                                if (retryCount >= maxRetries) {
                                    console.error(`❌ Failed to update member ${memberId} after ${maxRetries} retries:`, error.message);
                                }
                                await new Promise(resolve => setTimeout(resolve, 100 * retryCount));
                            } else {
                                console.error(`❌ Error updating member ${memberId}:`, error.message);
                                break;
                            }
                        }
                    }

                }
            }

            // Its location's first race may have changed (a new date or a
            // new location), and the old location's too when it moved
            await service.updateAllLocationAchievements(updatedRace.location.country, updatedRace.location.state);
            if (oldRace.location.country !== updatedRace.location.country || oldRace.location.state !== updatedRace.location.state) {
                await service.updateAllLocationAchievements(oldRace.location.country, oldRace.location.state);
            }
            await service.updateAllTeamRecordAchievements([oldRace.racetype && oldRace.racetype._id, updatedRace.racetype && updatedRace.racetype._id]);

            // Volunteer jobs linked to this race follow it: the new name (and
            // the merged-into race, when the edit merged two races), and the
            // new date for jobs that were on race day. A job dated the day
            // before or after keeps its own date.
            const linkedJobs = await VolunteerJob.find({ 'race._id': race._id });
            if (linkedJobs.length > 0) {
                const oldDay = oldRace.racedate ? new Date(oldRace.racedate).toISOString().slice(0, 10) : null;
                await VolunteerJob.bulkWrite(linkedJobs.map(function (job) {
                    const set = {
                        race: { _id: updatedRace._id, racename: updatedRace.racename, racedate: updatedRace.racedate },
                        eventName: updatedRace.racename
                    };
                    if (oldDay && job.jobDate && new Date(job.jobDate).toISOString().slice(0, 10) === oldDay) {
                        set.jobDate = updatedRace.racedate;
                    }
                    return { updateOne: { filter: { _id: job._id }, update: { $set: set } } };
                }));
                VolunteerJob.prototype.updateSystemInfo('mcrrc', Date.now());
            }

            // Get the updated race with populated results
            const populatedRace = await Race.aggregate([
                {
                    $match: { _id: updatedRace._id }
                },
                {
                    $lookup: {
                        from: 'results',
                        localField: '_id',
                        foreignField: 'race._id',
                        as: 'results'
                    }
                },
                {
                    $set: {
                        results: {
                            $map: {
                                input: "$results",
                                as: "result",
                                in: {
                                    $mergeObjects: [
                                        "$$result",
                                        {
                                            race: {
                                                _id: "$$result.race._id"
                                            }
                                        }
                                    ]
                                }
                            }
                        }
                    }
                }
            ]);

            // Return the first (and only) result from the aggregation
            const raceWithResults = populatedRace[0];

            await service.updateSystemInfoAndInvalidateSystemInfoCache("resultUpdate");

            // If we found an existing race we are merging into it, delete the old race AFTER all updates are complete
            if (existingRace) {
                raceSeriesSync.raceReplaced(race._id, existingRace._id);
                await race.deleteOne();
            }

            // The series picked in the edit dialog, applied after any merge above
            raceSeriesSync.raceAssigned(raceToUse._id, req.body.seriesChoice, req.user.username, { override: true });

            res.json(raceWithResults);
        } catch (err) {
            console.error('Error updating race:', err);
            res.status(500).json({ error: 'Error updating race' });
        }
    });

    app.delete('/api/raceinfos/:race_id', service.isAdminLoggedIn, async function (req, res) {
        //remove all results then the race itself
        const raceId = req.params.race_id;
        const query = Result.find().where('race._id').equals(raceId);
        const results = await query.exec();
        // Collect all member IDs first
        const memberIds = new Set();
        await Result.deleteMany({ _id: { $in: results.map(r => r._id) } });
        // Their open correction requests close with them
        await require('./correctionRoutes').closeForResults(results.map(r => r._id))
            .catch(err => console.error('Could not close correction requests:', err));
        results.forEach(res => {
            res.members.forEach(m => memberIds.add(m._id));
        });

        // Update stats for all members in bulk
        if (memberIds.size > 0) {
            await service.updateMemberStatsBulk(Array.from(memberIds));
        }
        await Race.deleteOne({
            _id: raceId
        }).then(async raceD => {
            await service.updateSystemInfoAndInvalidateSystemInfoCache("resultUpdate");
            res.json('{"success" : "Result deleted successfully", "status" : 200}');
        });
    });
};
