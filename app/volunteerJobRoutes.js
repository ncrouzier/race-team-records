// The volunteer jobs members did. Anyone may read them; adding and editing
// them is for admins (members report theirs: app/volunteerSubmissionRoutes.js).
const mongoose = require('mongoose');
const service = require('./service');
const Member = require('./models/member');
const Race = require('./models/race');
const VolunteerJob = require('./models/volunteerjob');

module.exports = function (app) {

    // get all volunteer jobs
    // What the public volunteer job lists leave out of each job
    const VOLUNTEER_PUBLIC_FIELDS = '-member.sex -member.dateofbirth';

    // Anyone may read the jobs, like the volunteering stats (the race page
    // shows who volunteered at it, from this list); adding and editing them
    // stays with admins
    app.get('/api/volunteerjobs', function (req, res) {
        res.setHeader("Content-Type", "application/json");

        const filters = req.query.filters;
        const sort = req.query.sort;
        const limit = parseInt(req.query.limit);

        // The volunteer's sex and birth date stay in the database (the
        // volunteering stats use them) but are not sent: the list is public
        let query = VolunteerJob.find().select(VOLUNTEER_PUBLIC_FIELDS);

        if (filters) {
            if (filters.memberId) {
                if (!mongoose.isValidObjectId(filters.memberId)) {
                    return res.status(400).json({ error: 'filters.memberId must be a member id' });
                }
                query = query.where('member._id').equals(filters.memberId);
            }
            if (filters.eventName) {
                // The search text taken literally: the list is public, and a
                // pattern from the URL could throw, or take the server minutes
                const text = String(filters.eventName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                query = query.regex('eventName', new RegExp(text, 'i'));
            }
            if (filters.dateFrom) {
                query = query.where('jobDate').gte(new Date(filters.dateFrom));
            }
            if (filters.dateTo) {
                query = query.where('jobDate').lte(new Date(filters.dateTo));
            }
        }

        if (sort) {
            query = query.sort(sort);
        }
        if (limit) {
            query = query.limit(limit);
        }

        // Returned: a failing query answers 500 (app/asyncErrors.js)
        return query.lean().exec().then(jobs => {
            res.json(jobs);
        });
    });

    // get a single volunteer job
    app.get('/api/volunteerjobs/:job_id', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        const job = mongoose.isValidObjectId(req.params.job_id) ? await VolunteerJob.findById(req.params.job_id) : null;
        if (!job) return res.status(404).json({ error: 'Volunteer job not found' });
        res.json(job);
    });

    // get all volunteer jobs for a member
    app.get('/api/members/:member_id/volunteerjobs', function (req, res) {
        res.setHeader("Content-Type", "application/json");
        const sort = req.query.sort || '-jobDate';
        if (!mongoose.isValidObjectId(req.params.member_id)) {
            return res.status(400).json({ error: 'Not a member id' });
        }

        let query = VolunteerJob.find({
            'member._id': req.params.member_id
        }).select(VOLUNTEER_PUBLIC_FIELDS);

        if (sort) {
            query = query.sort(sort);
        }

        // Returned: a failing query answers 500 (app/asyncErrors.js)
        return query.exec().then(jobs => {
            res.json(jobs);
        });
    });

    // Resolves the raceId a volunteer job form sends into the race link stored
    // on the job, plus the event name that goes with it. Returns null when no
    // race was chosen, and throws when the race does not exist.
    const volunteerRaceLink = async function (raceId) {
        if (!raceId) return null;
        if (!mongoose.Types.ObjectId.isValid(raceId)) throw new Error('Invalid race id');
        const race = await Race.findById(raceId).select('racename racedate').lean();
        if (!race) throw new Error('Race not found');
        return {
            race: { _id: race._id, racename: race.racename, racedate: race.racedate },
            eventName: race.racename,
            racedate: race.racedate
        };
    };

    // create a volunteer job
    app.post('/api/volunteerjobs', service.isAdminLoggedIn, async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        try {
            // Validate that member exists
            const member = await Member.findById(req.body.member._id);
            if (!member) {
                return res.status(400).json({ error: 'Member not found' });
            }

            let link;
            try {
                link = await volunteerRaceLink(req.body.raceId);
            } catch (e) {
                return res.status(400).json({ error: e.message });
            }

            // Create volunteer job with embedded member info
            const volunteerJob = await VolunteerJob.create({
                member: {
                    _id: member._id,
                    firstname: member.firstname,
                    lastname: member.lastname,
                    username: member.username,
                    sex: member.sex,
                    dateofbirth: member.dateofbirth
                },
                race: link ? link.race : undefined,
                jobDate: req.body.jobDate || (link && link.racedate),
                eventName: link ? link.eventName : req.body.eventName,
                description: req.body.description
            });

            await service.invalidateSystemInfoCache();
            res.json({ success: 'Volunteer job created successfully', job: volunteerJob });
        } catch (err) {
            res.status(400).send(err);
        }
    });

    // batch create volunteer jobs
    app.post('/api/volunteerjobs/batch', service.isAdminLoggedIn, async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        try {
            const { jobs } = req.body;

            // Either a race (which supplies the name, and the date unless one
            // is given) or a typed event name and date
            let link;
            try {
                link = await volunteerRaceLink(req.body.raceId);
            } catch (e) {
                return res.status(400).json({ error: e.message });
            }
            const eventName = link ? link.eventName : req.body.eventName;
            const jobDate = req.body.jobDate || (link && link.racedate);

            if (!eventName || !jobDate) {
                return res.status(400).json({ error: 'A race, or an event name and job date, are required' });
            }
            if (!jobs || !Array.isArray(jobs) || jobs.length === 0) {
                return res.status(400).json({ error: 'Jobs array is required and must not be empty' });
            }

            const createdJobs = [];

            for (const jobData of jobs) {
                try {
                    const member = await Member.findById(jobData.memberId);
                    if (!member) {
                        console.error('Member with ID ' + jobData.memberId + ' not found, skipping');
                        continue;
                    }

                    const volunteerJob = await VolunteerJob.create({
                        member: {
                            _id: member._id,
                            firstname: member.firstname,
                            lastname: member.lastname,
                            username: member.username,
                            sex: member.sex,
                            dateofbirth: member.dateofbirth
                        },
                        race: link ? link.race : undefined,
                        jobDate: jobDate,
                        eventName: eventName,
                        description: jobData.description
                    });

                    createdJobs.push(volunteerJob);
                } catch (jobError) {
                    console.error('Error creating volunteer job:', jobError);
                }
            }

            await service.invalidateSystemInfoCache();
            res.json({
                success: true,
                jobs: createdJobs,
                createdCount: createdJobs.length,
                totalRequested: jobs.length
            });
        } catch (err) {
            res.status(500).json({ error: 'Failed to create batch volunteer jobs' });
        }
    });

    // update a volunteer job
    app.put('/api/volunteerjobs/:job_id', service.isAdminLoggedIn, async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        try {
            const job = await VolunteerJob.findById(req.params.job_id);

            if (!job) {
                return res.status(404).json({ error: 'Volunteer job not found' });
            }

            // Update fields if provided
            if (req.body.jobDate) job.jobDate = req.body.jobDate;
            if (req.body.eventName) job.eventName = req.body.eventName;
            if (req.body.description) job.description = req.body.description;

            // raceId: an id links the job to that race (and takes its name),
            // null turns it back into a typed event, absent leaves it alone
            if (Object.prototype.hasOwnProperty.call(req.body, 'raceId')) {
                let link;
                try {
                    link = await volunteerRaceLink(req.body.raceId);
                } catch (e) {
                    return res.status(400).json({ error: e.message });
                }
                if (link) {
                    job.race = link.race;
                    job.eventName = link.eventName;
                } else {
                    job.race = undefined;
                }
            }

            // If member is being updated, validate and update
            if (req.body.member && req.body.member._id) {
                const member = await Member.findById(req.body.member._id);
                if (!member) {
                    return res.status(400).json({ error: 'Member not found' });
                }
                job.member = {
                    _id: member._id,
                    firstname: member.firstname,
                    lastname: member.lastname,
                    username: member.username,
                    sex: member.sex,
                    dateofbirth: member.dateofbirth
                };
            }

            await job.save();
            await service.invalidateSystemInfoCache();
            res.json({ success: 'Volunteer job updated successfully', job: job });
        } catch (err) {
            res.status(400).send(err);
        }
    });

    // delete a volunteer job
    app.delete('/api/volunteerjobs/:job_id', service.isAdminLoggedIn, async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        try {
            const deleteResult = await VolunteerJob.deleteOne({
                _id: req.params.job_id
            });

            if (deleteResult.deletedCount === 1) {
                await service.invalidateSystemInfoCache();
                res.json({ success: 'Volunteer job deleted successfully' });
            } else {
                res.status(404).json({ error: 'Volunteer job not found' });
            }
        } catch (err) {
            res.status(400).send(err);
        }
    });
};
