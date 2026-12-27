// For admins, by address: work out again what the site stores from the results
// (age grades, achievements, personal bests), and refresh a cache.
const service = require('./service');
const Member = require('./models/member');
const Result = require('./models/result');

module.exports = function (app) {

    // Refresh age grading cache
    app.post('/api/refresh-agegrading-cache', service.isAdminLoggedIn, async function (req, res) {
        try {
            await service.refreshAgeGradingCache();
            res.json({ success: true, message: 'Age grading cache refreshed successfully' });
        } catch (error) {
            console.error('Error refreshing age grading cache:', error);
            res.status(500).json({ error: 'Failed to refresh age grading cache' });
        }
    });

    // update agegrade
    app.get('/updateAgeGrade', service.isAdminLoggedIn, async function (req, res) {
        let query = Result.find();
        query = query.or([{
            'race.racetype.surface': 'track'
        }, {
            'race.racetype.surface': 'road'
        }]);

        const results = await query.exec();
        if (results) {
            const diffrenceArray = [];
            let numberOfUpdates = 0;
            let maxDiff = 0;
            for (const res of results) {

                //SYNC ISSUE
                const ag = await service.getAgeGrading(res.members[0].sex.toLowerCase(),
                    service.calculateAge(res.race.racedate, res.members[0].dateofbirth),
                    res.race.racetype.surface,
                    res.race.racedate
                );

                if (ag && res.members.length === 1 && !res.race.isMultisport && res.isRecordEligible) { //do not deal with multiple racers
                    if (ag[res.race.racetype.name.toLowerCase()] !== undefined) {
                        const agegrade = (ag[res.race.racetype.name.toLowerCase()] / (res.time / 100) * 100).toFixed(2);
                        if (res.agegrade - agegrade > maxDiff) {
                            maxDiff = res.agegrade - agegrade;
                        }
                        if (res.agegrade - agegrade) {
                            diffrenceArray.push({
                                "runner": res.members[0].firstname + ' ' + res.members[0].lastname,
                                "racename": res.race.racename,
                                "date": res.race.racedate,
                                "old": res.agegrade,
                                "new": agegrade,
                                "diff": res.agegrade - agegrade
                            });
                        }
                        res.agegrade = agegrade;
                        res.save().then(() => {
                            numberOfUpdates++;
                        });
                    } else {
                        if (res.agegrade !== undefined) {
                            //if the ag info doesn't exist and we used to have one, we remove it
                            //Maybe this distance is not track since having a newer age grading data set. e.g. 2 miles track was tracked in the 2005 dataset but not anymore in the 2023.
                            res.agegrade = undefined;
                            res.save().then(() => {
                                numberOfUpdates++;
                            });
                        }
                    }
                } else {
                    if (res.agegrade !== undefined) {
                        //if the ag info doesn't exist and we used to have one, we remove it
                        //Maybe this distance is not track since having a newer age grading data set. e.g. 2 miles track was tracked in the 2005 dataset but not anymore in the 2023.
                        res.agegrade = undefined;
                        res.save().then(() => {
                            numberOfUpdates++;
                        });
                    }
                }
            };
            diffrenceArray.sort((a, b) => b.diff - a.diff);
            await service.invalidateSystemInfoCache();
            res.json({
                'numberOfUpdates': numberOfUpdates,
                'differences': diffrenceArray
            });

        }
    });

    //update all achievements
    app.get('/updateAchievements', service.isAdminLoggedIn, async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        try {
            const members = await Member.find().sort("lastname");
            const achievements = [];
            for (const member of members) {
                achievements.push({
                    "member": member.firstname + " " + member.lastname,
                    "achievements": await service.updateAchievements(member)
                });
            }
            await service.invalidateSystemInfoCache();
            res.end('{"success" : "Achievements updated successfully", "status" : 200 , "achievements" : ' + JSON.stringify(achievements) + '}');
        } catch (err) {
            console.error('Achievements not updated:', err);
            res.status(500).json({ error: 'Achievements not updated: ' + err });
        }

    });

    app.get('/updatePBsandAchivements', service.isAdminLoggedIn, async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        try {
            const members = await Member.find().select('_id firstname memberStatus teamRequirementStats');

            // Extract member IDs for bulk processing
            const memberIds = members.map(member => member._id);

            // OPTIMIZATION: Use bulk team requirement stats update
            await service.updatePBsandAchivementsBulk(memberIds);
            await service.updateAllTeamRecordAchievements();
            res.end('{"success" : "Pbs and achievements updated successfully", "status" : 200}');
        } catch (err) {
            console.error('Pbs and achievements not updated:', err);
            res.status(500).json({ error: 'Pbs and achievements not updated: ' + err });
        }
    });

    app.get('/updateResultsUpdateDatesAndCreatedAt', service.isAdminLoggedIn, async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        try {
            const returnRes = [];
            const resultquery = Result.find();
            resultquery.sort('race.racedate race.order');
            const results = await resultquery.exec();
            for (const result of results) {
                let saveNeeded = false;
                const date = Date.now();
                if (!result.updatedAt) {
                    saveNeeded = true;
                    if (!result.createdAt) {
                        returnRes.push("Result missing createdAt and updatedAt: " + result.race.racename + " (" + result.members[0].firstname + " " + result.members[0].lastname + ")!");
                        result.updatedAt = date;
                        result.createdAt = date;
                    } else {
                        returnRes.push("Result only missing updatedAt " + result.race.racename + " (" + result.members[0].firstname + " " + result.members[0].lastname + ")!");
                        result.updatedAt = date;
                    }
                } else {
                    if (!result.createdAt) {
                        saveNeeded = true;
                        returnRes.push("Result only missing createdAt " + result.race.racename + " (" + result.members[0].firstname + " " + result.members[0].lastname + ")!");
                        result.createdAt = date;
                    }
                }
                if (saveNeeded) {
                    await result.save();
                }

            }
            await service.invalidateSystemInfoCache();
            res.end('{"success" : "results updated successfully", "status" : 200 ,  "Results":' + JSON.stringify(returnRes) + '}');

        } catch (err) {
            console.error('results not updated:', err);
            res.status(500).json({ error: 'results not updated: ' + err });
        }
    });
};
