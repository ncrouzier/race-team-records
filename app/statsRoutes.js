// The figures behind some Stats pages: places raced, volunteering, participation.
const service = require('./service');
const Member = require('./models/member');
const Race = require('./models/race');
const VolunteerJob = require('./models/volunteerjob');

module.exports = function (app) {

    // get a location data
    app.get('/api/locations', function (req, res) {
        const type = req.query.type;
        let typeq;
        if (type === "country") {
            typeq = '$location.country';
        } else if (type === "state") {
            typeq = '$location.state';
        } else {
            typeq = '$location.state';
        }

        const query = Race.aggregate([
            {
                $group: {
                    _id: typeq,
                    number: { $sum: 1 }
                }
            },
            {
                $project: {
                    _id: 0, //
                    name: "$_id",
                    count: "$number"
                }
            }
        ]);

        // Returned: a failing query answers 500 (app/asyncErrors.js)
        return query.exec().then(results => {
            const ret = [];
            results.forEach(function (resu) {
                if (resu["name"] !== null) {
                    ret.push([resu["name"], resu["count"]])
                }
            });

            res.json(ret); // return all race in JSON format            
        });

    });

    // get participation stats
    // Volunteering stats for the Stats page, open to everyone like the other
    // stats: member names (already public on member pages), dates, events
    // and the role each volunteer filled.
    // ?year=YYYY narrows to one calendar year; anything else is all time.
    app.get('/api/stats/volunteering', async function (req, res) {
        try {
            const year = /^\d{4}$/.test(req.query.year || '') ? parseInt(req.query.year, 10) : null;
            const match = year ? {
                jobDate: { $gte: new Date(Date.UTC(year, 0, 1)), $lt: new Date(Date.UTC(year + 1, 0, 1)) }
            } : {};

            const [jobs, yearRows, currentMembers] = await Promise.all([
                VolunteerJob.find(match).sort('jobDate').lean(),
                VolunteerJob.aggregate([{ $group: { _id: { $year: '$jobDate' } } }, { $sort: { _id: -1 } }]),
                Member.find({ memberStatus: 'current' }).select('_id').lean()
            ]);

            // Event names are typed in by hand for jobs not linked to a race,
            // so grouping is case- and spacing-insensitive; the label shown is
            // the most-used spelling. (Job descriptions are free text too and
            // too inconsistent to group at all, so the page lists no roles.)
            const normalise = function (text) {
                return (text || '').trim().toLowerCase().replace(/\s+/g, ' ');
            };
            // A job linked to a race groups by that race, so two spellings of
            // one race cannot split it; other events group by name.
            const eventKey = function (job) {
                return job.race && job.race._id ? 'race:' + job.race._id : normalise(job.eventName);
            };
            const groupBy = function (keyOf, labelOf) {
                const groups = new Map();
                for (const job of jobs) {
                    const key = keyOf(job);
                    if (!key) continue;
                    let group = groups.get(key);
                    if (!group) {
                        group = { jobs: 0, volunteers: new Set(), spellings: new Map(), lastDate: null, raceId: null };
                        groups.set(key, group);
                    }
                    if (job.race && job.race._id) group.raceId = job.race._id;
                    const label = labelOf(job);
                    group.jobs++;
                    group.volunteers.add(String(job.member && job.member._id));
                    group.spellings.set(label, (group.spellings.get(label) || 0) + 1);
                    group.lastDate = job.jobDate;
                }
                return Array.from(groups.values()).map(function (group) {
                    const label = Array.from(group.spellings.entries()).sort(function (a, b) { return b[1] - a[1]; })[0][0];
                    return { name: label, raceId: group.raceId, jobs: group.jobs, volunteers: group.volunteers.size, lastDate: group.lastDate };
                }).sort(function (a, b) { return b.jobs - a.jobs || a.name.localeCompare(b.name); });
            };

            // One row per member, most jobs first, each carrying their jobs
            // so the table can expand to show what they did.
            const byMember = new Map();
            for (const job of jobs) {
                if (!job.member || !job.member._id) continue;
                const id = String(job.member._id);
                let row = byMember.get(id);
                if (!row) {
                    row = {
                        member: {
                            _id: job.member._id,
                            firstname: job.member.firstname,
                            lastname: job.member.lastname,
                            username: job.member.username
                        },
                        jobs: [],
                        events: new Set()
                    };
                    byMember.set(id, row);
                }
                row.jobs.push({
                    jobDate: job.jobDate,
                    eventName: job.eventName,
                    raceId: job.race && job.race._id ? job.race._id : null,
                    description: job.description
                });
                row.events.add(eventKey(job));
            }
            const volunteers = Array.from(byMember.values()).map(function (row) {
                return {
                    member: row.member,
                    jobCount: row.jobs.length,
                    eventCount: row.events.size,
                    lastDate: row.jobs[row.jobs.length - 1].jobDate,
                    jobs: row.jobs.slice().reverse()
                };
            }).sort(function (a, b) {
                return b.jobCount - a.jobCount ||
                    (a.member.lastname || '').localeCompare(b.member.lastname || '');
            });

            // Jobs per month for one year, or per year across all time
            let timeline;
            if (year) {
                timeline = Array.from({ length: 12 }, function (_, month) { return { label: month, jobs: 0 }; });
                for (const job of jobs) timeline[new Date(job.jobDate).getUTCMonth()].jobs++;
            } else {
                const perYear = new Map();
                for (const job of jobs) {
                    const y = new Date(job.jobDate).getUTCFullYear();
                    perYear.set(y, (perYear.get(y) || 0) + 1);
                }
                timeline = Array.from(perYear.entries()).sort(function (a, b) { return a[0] - b[0]; })
                    .map(function (entry) { return { label: entry[0], jobs: entry[1] }; });
            }

            const events = groupBy(eventKey, function (job) { return (job.eventName || '').trim(); });

            const currentIds = new Set(currentMembers.map(function (m) { return String(m._id); }));
            const currentVolunteers = volunteers.filter(function (v) { return currentIds.has(String(v.member._id)); }).length;

            res.json({
                year: year,
                years: yearRows.map(function (row) { return row._id; }).filter(Boolean),
                totals: {
                    jobs: jobs.length,
                    volunteers: volunteers.length,
                    events: events.length,
                    currentMembers: currentIds.size,
                    currentVolunteers: currentVolunteers
                },
                volunteers: volunteers,
                events: events,
                timeline: timeline
            });
        } catch (err) {
            console.log('error building volunteering stats', err);
            res.status(500).json({ error: 'Error while building volunteering stats' });
        }
    });

    app.get('/api/stats/participation', service.isUserLoggedIn, function (req, res) {
        const startdateReq = parseInt(req.query.startdate);
        const enddateReq = parseInt(req.query.enddate);
        let startdate;
        if (startdateReq !== undefined) {
            startdate = new Date(startdateReq);
        } else {
            startdate = new Date(new Date().getFullYear(), 0, 1);
        }

        let enddate;
        if (enddateReq !== undefined) {
            enddate = new Date(enddateReq);
        } else {
            enddate = new Date();
        }

        const query = Member.aggregate(
            [
                {
                    '$match': {
                        '$or': [
                            {
                                'membershipDates': {
                                    '$elemMatch': {
                                        '$or': [
                                            {
                                                'start': {
                                                    '$lte': startdate
                                                }
                                            }, {
                                                'start': {
                                                    '$lte': new Date('2013-01-01T00:00:00.000Z')
                                                }
                                            }
                                        ],
                                        'end': {
                                            '$gte': startdate
                                        }
                                    }
                                }
                            }, {
                                'membershipDates': {
                                    '$elemMatch': {
                                        'start': {
                                            '$lte': enddate
                                        },
                                        '$or': [
                                            {
                                                'end': {
                                                    '$gte': enddate
                                                }
                                            }, {
                                                'end': {
                                                    '$gte': startdate
                                                }
                                            }, {
                                                'end': {
                                                    '$exists': false
                                                }
                                            }
                                        ]
                                    }
                                }
                            }
                        ]
                    }
                }, {
                    '$lookup': {
                        'from': 'results',
                        'let': { 'memberId': '$_id' },
                        'as': 'results',
                        'pipeline': [
                            {
                                '$match': {
                                    '$expr': {
                                        '$in': ['$$memberId', '$members._id']
                                    },
                                    'race.racedate': {
                                        '$gte': startdate,
                                        '$lte': enddate
                                    }
                                }
                            }
                        ]
                    }
                },
                {
                    '$set': {
                        "bestAgeGroup": {
                            '$reduce': {
                                'input': '$results',
                                'initialValue': null,
                                'in': {
                                    '$cond': {
                                        'if': {
                                            '$or': [
                                                { '$eq': ['$$value', null] },
                                                { '$gt': [{ '$ifNull': ['$$this.agegrade', 0] }, { '$ifNull': ['$$value.agegrade', 0] }] }
                                            ]
                                        },
                                        'then': '$$this',
                                        'else': '$$value'
                                    }
                                }
                            }
                        }
                    }
                },

                {
                    '$replaceRoot': {
                        'newRoot': {
                            'firstname': '$firstname',
                            'lastname': '$lastname',
                            'username': '$username',
                            'memberStatus': '$memberStatus',
                            'dateofbirth': '$dateofbirth',
                            'numberofraces': {
                                '$size': '$results'
                            },
                            "max": "$bestAgeGroup.agegrade",
                            "maxRaceId": "$bestAgeGroup.race._id",
                        }
                    }
                }, {
                    '$sort': {
                        'numberofraces': -1,
                        'maxsortvalue': -1
                    }
                }
            ]);

        // Returned: a failing query answers 500 (app/asyncErrors.js)
        return query.exec().then(participation => {
            res.json(participation); // return all members in JSON format        
        });

    });
};
