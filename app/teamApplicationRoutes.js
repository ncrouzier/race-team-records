// Applications to the team: the form's page (/apply) and what it sends, and for
// captains reading them, deciding, and the emails' wording
// (app/applicationEmails.js).
const service = require('./service');
const { socialFor } = require('./socialPreviews');
const { APPLICATION_MIN_RACE_METERS, APPLICATION_RACE_COMMITMENT, APPLICATION_RACE_MAX_AGE_DAYS, applicationStandard } = require('./applicationRules');
const { sendApplicationNotification, sendApplicationConfirmation, templateSummary, storedDecisionTemplate, EMAIL_TEMPLATE_PLACEHOLDERS, emailTemplateValues, renderEmailTemplate, sanitizeEmailBody, unknownEmailTokens, templateType, EMAIL_TEMPLATE_KEYS, htmlToPlainText, EMAIL_TEMPLATE_LABELS, sentEmailType, withSentEmails, SENT_EMAILS, captainsCopyInfo, buildDecisionTemplate, sendDecisionEmail, sentEmailRecord } = require('./applicationEmails');
const RaceType = require('./models/racetype');
const Member = require('./models/member');
const TeamApplication = require('./models/teamapplication');
const EmailTemplate = require('./models/emailtemplate');

module.exports = function (app) {

    // Public application form page
    function applySocial(req) {
        return socialFor(req, 'Join the MCRRC Racing Team',
            'Apply to the MCRRC Racing Team: requirements and the application form.');
    }

    app.get('/apply', async function (req, res) {
        try {
            // Only distances today's age grading standards cover — the two races are
            // there to be age graded, so anything else is a dead end for the applicant.
            // The mile is the floor: shorter track events (60m through 1500m) say
            // little about the distance running the team is asking about.
            const marked = await RaceType.find({
                hasAgeGradedInfo: true,
                isVariable: { $ne: true },
                meters: { $gte: APPLICATION_MIN_RACE_METERS }
            })
                .sort({ meters: 1 })
                .select('name surface meters miles')
                .lean();
            const graded = await Promise.all(marked.map(racetype => service.isAgeGradedToday(racetype)));
            const racetypes = marked.filter((racetype, i) => graded[i]);
            res.render('applyForm.ejs', { social: applySocial(req), racetypes, raceCommitment: APPLICATION_RACE_COMMITMENT, raceMaxAgeDays: APPLICATION_RACE_MAX_AGE_DAYS, standard: applicationStandard(new Date()) });
        } catch (err) {
            console.error('Error loading apply page:', err);
            res.render('applyForm.ejs', { social: applySocial(req), racetypes: [], raceCommitment: APPLICATION_RACE_COMMITMENT, raceMaxAgeDays: APPLICATION_RACE_MAX_AGE_DAYS, standard: applicationStandard(new Date()) });
        }
    });

    // Age grade for someone who is not (yet) a member — the applicant supplies their
    // own sex/dob, so this can't reuse /api/agegrade/calculate which reads req.user.member.
    async function calculateApplicantAgeGrade(sex, dateofbirth, racetype, racedate, timeCentiseconds) {
        if (!sex || !dateofbirth || !racetype || !racetype.name || !racetype.surface || !racedate || !timeCentiseconds) return null;
        // Age grading tables only cover male/female; 'other' has no standard to grade against.
        const gradingSex = sex === 'female' ? 'female' : (sex === 'male' ? 'male' : null);
        if (!gradingSex) return null;
        try {
            const raceDateObj = new Date(racedate);
            const age = service.calculateAge(raceDateObj, new Date(dateofbirth));
            const ag = await service.getAgeGrading(gradingSex, age, racetype.surface, raceDateObj);
            const key = racetype.name.toLowerCase();
            if (!ag || !ag[key]) return null;
            return parseFloat(((ag[key] / (Number(timeCentiseconds) / 100)) * 100).toFixed(2));
        } catch (err) {
            console.error('Applicant age grade calculation error:', err);
            return null;
        }
    }

    // Public: live age grade preview for the apply form
    app.get('/api/team-applications/agegrade', async function (req, res) {
        try {
            const { sex, dateofbirth, racetype_id, racedate, timeCentiseconds } = req.query;
            if (!racetype_id) return res.json({ agegrade: null });
            const racetype = await RaceType.findById(racetype_id).lean();
            if (!racetype) return res.json({ agegrade: null });
            const agegrade = await calculateApplicantAgeGrade(sex, dateofbirth, racetype, racedate, timeCentiseconds);
            res.json({ agegrade, minAgeGrade: applicationStandard(new Date()).minAgeGrade });
        } catch (err) {
            res.json({ agegrade: null });
        }
    });

    // Applicants paste links like "coolrunning.com/results/123" as often as full URLs.
    // Accept both, but only ever store http(s) — the review page turns this into an
    // anchor, so a javascript: or data: URL must never survive.
    function normalizeResultLink(value) {
        const raw = String(value || '').trim();
        if (!raw) return { ok: true, url: '' };

        const candidate = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw;
        let parsed;
        try {
            parsed = new URL(candidate);
        } catch (err) {
            return { ok: false };
        }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return { ok: false };
        if (!parsed.hostname || parsed.hostname.indexOf('.') === -1) return { ok: false };
        return { ok: true, url: parsed.href };
    }

    // Public: submit a team application
    app.post('/api/team-applications', async function (req, res) {
        try {
            const { firstname, lastname, email, sex, dateofbirth, races, motivation, committedToRaces, isClubMember } = req.body;

            if (!firstname || !firstname.trim()) return res.status(400).json({ error: 'First name is required' });
            if (!lastname || !lastname.trim()) return res.status(400).json({ error: 'Last name is required' });
            if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'A valid email address is required' });
            if (!['male', 'female', 'other'].includes(sex)) return res.status(400).json({ error: 'Please select a gender' });
            if (!dateofbirth || isNaN(new Date(dateofbirth).getTime())) return res.status(400).json({ error: 'A valid date of birth is required' });
            if (!Array.isArray(races) || races.length < 2) return res.status(400).json({ error: 'Please provide two recent races' });
            if (typeof isClubMember !== 'boolean') return res.status(400).json({ error: 'Please tell us whether you are a current MCRRC club member' });
            if (typeof committedToRaces !== 'boolean') return res.status(400).json({ error: 'Please answer whether you can commit to ' + APPLICATION_RACE_COMMITMENT + ' races a year' });
            if (!motivation || !String(motivation).trim()) return res.status(400).json({ error: 'Please tell us why you want to join the team' });

            const existingPending = await TeamApplication.findOne({ email: String(email).toLowerCase().trim(), status: 'pending' }).lean();
            if (existingPending) return res.status(409).json({ error: 'You already have an application under review. The captains will be in touch.' });

            // Races have to be recent enough to say something about current fitness.
            const oldestAllowedRaceDate = new Date();
            oldestAllowedRaceDate.setDate(oldestAllowedRaceDate.getDate() - APPLICATION_RACE_MAX_AGE_DAYS);
            const todayEnd = new Date();
            todayEnd.setHours(23, 59, 59, 999);

            // Recompute every age grade server-side — never trust the value the browser sends.
            const racesToSave = [];
            for (const race of races.slice(0, 2)) {
                if (!race || !race.racename || !race.racename.trim()) return res.status(400).json({ error: 'Each race needs a name' });
                if (!race.racedate || isNaN(new Date(race.racedate).getTime())) return res.status(400).json({ error: 'Each race needs a valid date' });
                if (new Date(race.racedate) < oldestAllowedRaceDate) return res.status(400).json({ error: 'Both races must have taken place in the last ' + APPLICATION_RACE_MAX_AGE_DAYS + ' days' });
                if (new Date(race.racedate) > todayEnd) return res.status(400).json({ error: 'Race dates can\'t be in the future' });
                if (!race.timeCentiseconds || Number(race.timeCentiseconds) <= 0) return res.status(400).json({ error: 'Each race needs a valid finish time' });

                let racetypeSnapshot = null;
                if (race.racetype_id) {
                    const rt = await RaceType.findById(race.racetype_id).lean();
                    if (rt) racetypeSnapshot = { _id: rt._id, name: rt.name, surface: rt.surface, meters: rt.meters, miles: rt.miles };
                }
                if (!racetypeSnapshot) return res.status(400).json({ error: 'Each race needs a distance' });

                const link = normalizeResultLink(race.resultlink);
                if (!link.ok) return res.status(400).json({ error: 'The results link for "' + race.racename.trim() + '" doesn\'t look like a valid web address' });

                racesToSave.push({
                    racename: race.racename.trim(),
                    racedate: new Date(race.racedate),
                    racetype: racetypeSnapshot,
                    timeCentiseconds: Number(race.timeCentiseconds),
                    agegrade: await calculateApplicantAgeGrade(sex, dateofbirth, racetypeSnapshot, race.racedate, race.timeCentiseconds),
                    resultlink: link.url
                });
            }

            // Two different distances — 5k road and 5000m track are the same distance,
            // so compare meters rather than race type.
            if (racesToSave[0].racetype.meters === racesToSave[1].racetype.meters) {
                return res.status(400).json({ error: 'Please submit two races at different distances' });
            }

            // The standard in force today, saved with the application so it is
            // reviewed on the rules it was submitted under
            const standard = applicationStandard(new Date());
            const longRaces = racesToSave.filter(r => Number(r.racetype.meters) >= standard.longMeters).length;
            if (longRaces < standard.minLong) {
                return res.status(400).json({ error: 'At least one of your two races must be 5k or longer' });
            }

            const application = new TeamApplication({
                firstname: firstname.trim(),
                lastname: lastname.trim(),
                email: email.trim().toLowerCase(),
                sex,
                dateofbirth: new Date(dateofbirth),
                races: racesToSave,
                standard,
                motivation: motivation ? String(motivation).trim() : '',
                committedToRaces: committedToRaces,
                isClubMember: isClubMember,
                ipAddress: req.ip
            });
            await application.save();

            sendApplicationNotification(application);
            sendApplicationConfirmation(application);

            // Submitted from the public form, so there is no logged-in user —
            // logActivity falls back to 'system' for the username.
            const applicantName = application.firstname + ' ' + application.lastname;
            service.logActivity({
                action: 'application_submitted',
                description: applicantName + ' submitted a team application',
                targetType: 'teamapplication',
                targetId: application._id.toString(),
                targetName: applicantName,
                metadata: {
                    email: application.email,
                    isClubMember: application.isClubMember,
                    committedToRaces: application.committedToRaces,
                    // The age grades the captains will be judging, so the entry
                    // says something without opening the application.
                    ageGrades: application.races.map(function (race) {
                        return {
                            racename: race.racename,
                            distance: race.racetype && race.racetype.name,
                            agegrade: race.agegrade
                        };
                    })
                },
                ipAddress: req.ip
            });

            res.status(201).json({ success: true, id: application._id });
        } catch (err) {
            console.error('Error submitting team application:', err);
            res.status(500).json({ error: 'Something went wrong submitting your application. Please try again.' });
        }
    });

    // Captain/admin: both templates, as editable source
    app.get('/api/email-templates', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const templates = [];
            // In the order an applicant receives them
            for (const type of ['confirmation', 'approval', 'signal', 'rejection']) {
                templates.push(templateSummary(type, await storedDecisionTemplate(type)));
            }
            res.json({ templates: templates, placeholders: EMAIL_TEMPLATE_PLACEHOLDERS });
        } catch (err) {
            console.error('Error loading email templates:', err);
            res.status(500).json({ error: 'Error loading email templates' });
        }
    });

    // Captain/admin: what a template looks like with a sample applicant filled
    // in. Rendered server-side by the same function that runs at send time, so
    // the preview cannot drift from what is actually sent.
    app.post('/api/email-templates/:type/preview', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const sample = {
                firstname: 'Alex',
                lastname: 'Runner',
                email: 'alex.runner@example.com',
                createdAt: new Date(),
                races: [
                    { racename: 'Country Road 5K', racedate: new Date('2026-09-20T00:00:00Z'), racetype: { name: '5k' }, timeCentiseconds: 115700 },
                    { racename: 'Parks Half Marathon', racedate: new Date('2026-09-07T00:00:00Z'), racetype: { name: 'Half Marathon' }, timeCentiseconds: 532000 }
                ]
            };
            const values = emailTemplateValues(sample);
            res.json({
                subject: renderEmailTemplate(req.body.subject, values),
                body: sanitizeEmailBody(renderEmailTemplate(req.body.body, values)),
                sampleApplicant: sample.firstname + ' ' + sample.lastname,
                // Named so the editor can warn about a typo'd token rather than
                // leaving the captain to spot {{frstname}} in the preview.
                unknownTokens: unknownEmailTokens([req.body.subject, req.body.body].join('\n'), values)
            });
        } catch (err) {
            console.error('Error previewing email template:', err);
            res.status(500).json({ error: 'Error previewing the template' });
        }
    });

    // Captain/admin: save an edited template
    app.put('/api/email-templates/:type', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const type = templateType(req.params.type);
            const key = EMAIL_TEMPLATE_KEYS[type];

            const subject = (req.body.subject || '').trim();
            const body = sanitizeEmailBody(req.body.body).trim();
            if (!subject) return res.status(400).json({ error: 'The template needs a subject' });
            if (!body || !htmlToPlainText(body)) return res.status(400).json({ error: 'The template needs a message' });

            const previous = await storedDecisionTemplate(type);

            await EmailTemplate.findOneAndUpdate(
                { key: key },
                { key: key, subject: subject, body: body, updatedAt: new Date(), updatedByUsername: req.user.username },
                { upsert: true, new: true, setDefaultsOnInsert: true }
            );

            service.logActivity({
                userId: req.user._id,
                username: req.user.username,
                action: 'email_template_edit',
                description: 'Edited the team application ' + type + ' email template',
                targetType: 'emailtemplate',
                targetId: key,
                targetName: EMAIL_TEMPLATE_LABELS[type],
                metadata: {
                    type: type,
                    wasCustom: previous.isCustom,
                    oldValue: { subject: previous.subject, body: previous.body },
                    newValue: { subject: subject, body: body }
                },
                ipAddress: req.ip
            });

            res.json(templateSummary(type, await storedDecisionTemplate(type)));
        } catch (err) {
            console.error('Error saving email template:', err);
            res.status(500).json({ error: 'Error saving the template' });
        }
    });

    // Captain/admin: drop the override and go back to the built-in wording
    app.delete('/api/email-templates/:type', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const type = templateType(req.params.type);
            const key = EMAIL_TEMPLATE_KEYS[type];
            const previous = await storedDecisionTemplate(type);
            if (!previous.isCustom) {
                return res.json(templateSummary(type, previous));
            }

            await EmailTemplate.deleteOne({ key: key });

            service.logActivity({
                userId: req.user._id,
                username: req.user.username,
                action: 'email_template_reset',
                description: 'Reset the team application ' + type + ' email template to the default',
                targetType: 'emailtemplate',
                targetId: key,
                targetName: EMAIL_TEMPLATE_LABELS[type],
                metadata: {
                    type: type,
                    oldValue: { subject: previous.subject, body: previous.body }
                },
                ipAddress: req.ip
            });

            res.json(templateSummary(type, await storedDecisionTemplate(type)));
        } catch (err) {
            console.error('Error resetting email template:', err);
            res.status(500).json({ error: 'Error resetting the template' });
        }
    });

    // Captain/admin: template to prefill the send-email dialog with
    app.get('/api/team-applications/:id/email-template', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const type = sentEmailType(req.query.type);
            const application = await TeamApplication.findById(req.params.id).lean();
            if (!application) return res.status(404).json({ error: 'Application not found' });

            // An email already sent comes back as-is, so a resend starts from
            // what the applicant actually received.
            const already = (await withSentEmails(application))[SENT_EMAILS[type].field];
            if (already && already.sentAt) {
                return res.json({
                    subject: already.subject, body: already.body,
                    previouslySentAt: already.sentAt, copy: captainsCopyInfo()
                });
            }
            const template = await buildDecisionTemplate(application, type);
            res.json(Object.assign(template, { copy: captainsCopyInfo() }));
        } catch (err) {
            console.error('Error building email template:', err);
            res.status(500).json({ error: 'Error building email template' });
        }
    });

    // Captain/admin: send the approval, rejection or Signal invite email to the applicant
    app.post('/api/team-applications/:id/send-email', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const type = sentEmailType(req.body.type);
            const application = await TeamApplication.findById(req.params.id);
            if (!application) return res.status(404).json({ error: 'Application not found' });

            if (application.status !== SENT_EMAILS[type].status) {
                return res.status(400).json({ error: 'This application is ' + application.status + ' — the ' + EMAIL_TEMPLATE_LABELS[type].toLowerCase() + ' doesn\'t apply' });
            }

            const subject = (req.body.subject || '').trim();
            const body = sanitizeEmailBody(req.body.body).trim();
            if (!subject) return res.status(400).json({ error: 'The email needs a subject' });
            // Markup with no readable text (or just whitespace) is not a message
            if (!body || !htmlToPlainText(body)) return res.status(400).json({ error: 'The email needs a message' });

            // Only an email that went out counts as sent
            const log = await sendDecisionEmail(application, type, subject, body, req.user);
            if (!log) return res.status(400).json({ error: 'This application has no email address' });
            if (log.status === 'off') {
                return res.status(409).json({ error: 'Email is switched off on this site (SEND_EMAIL_FOR_FORM), so nothing was sent' });
            }
            if (log.status !== 'sent') {
                return res.status(502).json({ error: 'The email could not be sent: ' + (log.error || 'unknown error') + '. Nothing was recorded; try again.' });
            }

            const sentAt = log.createdAt;
            application[SENT_EMAILS[type].field] = sentEmailRecord(log);
            if (type === 'signal') {
                application.signalInvited = true;
                application.signalInvitedAt = sentAt;
                application.signalInvitedByUsername = req.user.username;
            }
            await application.save();

            service.logActivity({
                userId: req.user._id,
                username: req.user.username,
                action: 'application_email_sent',
                description: 'Sent ' + type + ' email to ' + application.firstname + ' ' + application.lastname,
                targetType: 'teamapplication',
                targetId: application._id.toString(),
                targetName: application.firstname + ' ' + application.lastname,
                metadata: { type: type, subject: subject, emailLogId: String(log._id) },
                ipAddress: req.ip
            });

            res.json({ success: true, application: await withSentEmails(application) });
        } catch (err) {
            console.error('Error sending decision email:', err);
            res.status(500).json({ error: 'Error sending email' });
        }
    });

    // Name comparison for returning-member detection: case-insensitive, accent-insensitive,
    // and tolerant of stray or repeated whitespace on either side.
    function normalizeName(str) {
        return String(str || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim();
    }

    // Captain/admin: existing members who might be this applicant coming back.
    // An entry in alternateFullNames is a whole name ("Jane Smith"), so it is compared
    // against the application's firstname and lastname joined together — not to either
    // one on its own.
    app.get('/api/team-applications/:id/member-matches', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const application = await TeamApplication.findById(req.params.id).lean();
            if (!application) return res.status(404).json({ error: 'Application not found' });

            const target = normalizeName(application.firstname + ' ' + application.lastname);

            // Compared in JS rather than in the query: normalising the *stored* value
            // (case, accents, doubled spaces) isn't something a Mongo regex can do.
            const members = await Member.find()
                .select('firstname lastname username sex dateofbirth memberStatus membershipDates alternateFullNames')
                .lean();

            const matches = [];
            members.forEach(function (member) {
                if (normalizeName(member.firstname + ' ' + member.lastname) === target) {
                    matches.push(Object.assign({ matchedOn: 'name' }, member));
                    return;
                }
                const alt = (member.alternateFullNames || []).find(function (name) {
                    return normalizeName(name) === target;
                });
                if (alt) matches.push(Object.assign({ matchedOn: 'alternate', matchedAlternateName: alt }, member));
            });

            res.json({ matches });
        } catch (err) {
            console.error('Error finding member matches:', err);
            res.status(500).json({ error: 'Error finding member matches' });
        }
    });

    // Captain/admin: list applications
    app.get('/api/team-applications', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const query = {};
            if (req.query.status) query.status = req.query.status;
            const applications = await TeamApplication.find(query)
                .sort({ createdAt: -1 })
                .populate('member', 'firstname lastname username')
                .lean();
            const counts = await TeamApplication.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
            const statusCounts = { pending: 0, approved: 0, rejected: 0 };
            counts.forEach(function (c) { statusCounts[c._id] = c.count; });
            res.json({ applications: await withSentEmails(applications), statusCounts, minAgeGrade: applicationStandard(new Date()).minAgeGrade, raceCommitment: APPLICATION_RACE_COMMITMENT });
        } catch (err) {
            console.error('Error fetching team applications:', err);
            res.status(500).json({ error: 'Error fetching applications' });
        }
    });

    // Captain/admin: single application
    app.get('/api/team-applications/:id', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const application = await TeamApplication.findById(req.params.id)
                .populate('member', 'firstname lastname username')
                .lean();
            if (!application) return res.status(404).json({ error: 'Application not found' });
            res.json(await withSentEmails(application));
        } catch (err) {
            res.status(500).json({ error: 'Error fetching application' });
        }
    });

    // Captain/admin: approve an application — creates the real Member
    app.post('/api/team-applications/:id/approve', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const application = await TeamApplication.findById(req.params.id);
            if (!application) return res.status(404).json({ error: 'Application not found' });
            if (application.status === 'approved') return res.status(409).json({ error: 'This application has already been approved' });

            const startDate = req.body.membershipStart ? new Date(req.body.membershipStart) : new Date();

            // Members are stored capitalised ('Male'/'Female') everywhere else in the
            // app — the members page buckets on that exact string — but the apply form
            // posts the lowercase enum value.
            const memberSex = application.sex ? application.sex.charAt(0).toUpperCase() + application.sex.slice(1) : application.sex;

            let member;
            let isReturning = false;

            if (req.body.existingMemberId) {
                // Returning runner — attach a new membership period to the member they
                // already have, so their old results and records stay attached.
                member = await Member.findById(req.body.existingMemberId);
                if (!member) return res.status(404).json({ error: 'The existing member you selected no longer exists' });

                const alreadyOpen = (member.membershipDates || []).some(function (d) { return !d.end; });
                if (alreadyOpen) {
                    return res.status(409).json({ error: member.firstname + ' ' + member.lastname + ' already has an open membership — no new period was added.' });
                }
                member.membershipDates.push({ start: startDate });
                isReturning = true;
            } else {
                member = new Member({
                    firstname: application.firstname,
                    lastname: application.lastname,
                    sex: memberSex,
                    dateofbirth: application.dateofbirth,
                    membershipDates: [{ start: startDate }]
                });
            }

            await member.save();
            await service.updateTeamRequirementStats(member);

            application.status = 'approved';
            application.member = member._id;
            application.isReturningMember = isReturning;
            application.reviewedBy = req.user._id;
            application.reviewedByUsername = req.user.username;
            application.reviewedAt = new Date();
            if (req.body.notes !== undefined) application.reviewNotes = req.body.notes;
            await application.save();

            await service.invalidateSystemInfoCache();

            service.logActivity({
                userId: req.user._id,
                username: req.user.username,
                action: 'application_approved',
                description: 'Approved team application for ' + application.firstname + ' ' + application.lastname,
                targetType: 'teamapplication',
                targetId: application._id.toString(),
                targetName: application.firstname + ' ' + application.lastname,
                metadata: { memberId: member._id.toString(), memberUsername: member.username, returningMember: isReturning },
                ipAddress: req.ip
            });

            res.json({ success: true, application: await withSentEmails(application), member, isReturningMember: isReturning });
        } catch (err) {
            console.error('Error approving application:', err);
            res.status(500).json({ error: 'Error approving application' });
        }
    });

    // Captain/admin: reject an application
    app.post('/api/team-applications/:id/reject', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const application = await TeamApplication.findById(req.params.id);
            if (!application) return res.status(404).json({ error: 'Application not found' });

            application.status = 'rejected';
            application.reviewedBy = req.user._id;
            application.reviewedByUsername = req.user.username;
            application.reviewedAt = new Date();
            if (req.body.notes !== undefined) application.reviewNotes = req.body.notes;
            await application.save();

            service.logActivity({
                userId: req.user._id,
                username: req.user.username,
                action: 'application_rejected',
                description: 'Rejected team application for ' + application.firstname + ' ' + application.lastname,
                targetType: 'teamapplication',
                targetId: application._id.toString(),
                targetName: application.firstname + ' ' + application.lastname,
                metadata: { notes: req.body.notes || '' },
                ipAddress: req.ip
            });

            // No email here — the captains send the rejection letter separately.
            res.json({ success: true, application: await withSentEmails(application) });
        } catch (err) {
            console.error('Error rejecting application:', err);
            res.status(500).json({ error: 'Error rejecting application' });
        }
    });

    // Hand-ticked follow-up steps on an approved application. Each stores its own
    // flag, timestamp and the username that set it, and toggles freely both ways.
    const APPLICATION_FLAGS = {
        'team-notified': {
            field: 'teamNotified',
            atField: 'teamNotifiedAt',
            byField: 'teamNotifiedByUsername',
            description: 'announced to the team'
        },
        'groups-io': {
            field: 'addedToGroupsIo',
            atField: 'addedToGroupsIoAt',
            byField: 'addedToGroupsIoByUsername',
            description: 'added to Groups.io'
        },
        // Normally ticked by sending the Signal invite email; set directly when
        // the invite went out some other way.
        'signal': {
            field: 'signalInvited',
            atField: 'signalInvitedAt',
            byField: 'signalInvitedByUsername',
            description: 'invited to Signal'
        }
    };

    // Captain/admin: tick or untick one of the follow-up steps
    app.put('/api/team-applications/:id/flags/:flag', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const flag = APPLICATION_FLAGS[req.params.flag];
            if (!flag) return res.status(400).json({ error: 'Unknown flag "' + req.params.flag + '"' });

            const application = await TeamApplication.findById(req.params.id);
            if (!application) return res.status(404).json({ error: 'Application not found' });
            if (application.status !== 'approved') {
                return res.status(400).json({ error: 'Only approved applications can be marked as ' + flag.description });
            }

            const on = req.body.value !== false;
            application[flag.field] = on;
            application[flag.atField] = on ? new Date() : null;
            application[flag.byField] = on ? req.user.username : null;
            await application.save();

            res.json({ success: true, application: await withSentEmails(application) });
        } catch (err) {
            console.error('Error updating application flag:', err);
            res.status(500).json({ error: 'Error updating application' });
        }
    });

    // Admin: move an application back to pending (undo a decision).
    // Any Member already created by an approval is left alone — deleting members is a separate, deliberate action.
    app.post('/api/team-applications/:id/reopen', service.isAdminLoggedIn, async function (req, res) {
        try {
            const application = await TeamApplication.findById(req.params.id);
            if (!application) return res.status(404).json({ error: 'Application not found' });
            application.status = 'pending';
            application.reviewedBy = null;
            application.reviewedByUsername = null;
            application.reviewedAt = null;
            await application.save();
            res.json({ success: true, application: await withSentEmails(application) });
        } catch (err) {
            res.status(500).json({ error: 'Error reopening application' });
        }
    });

    // Admin: delete an application
    app.delete('/api/team-applications/:id', service.isAdminLoggedIn, async function (req, res) {
        try {
            const application = await TeamApplication.findByIdAndDelete(req.params.id);
            if (!application) return res.status(404).json({ error: 'Application not found' });
            service.logActivity({
                userId: req.user._id,
                username: req.user.username,
                action: 'application_deleted',
                description: 'Deleted team application for ' + application.firstname + ' ' + application.lastname,
                targetType: 'teamapplication',
                targetId: application._id.toString(),
                targetName: application.firstname + ' ' + application.lastname,
                ipAddress: req.ip
            });
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: 'Error deleting application' });
        }
    });
};
