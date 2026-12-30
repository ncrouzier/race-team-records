// Comp race forms: the members' page (/form/:id), their answers, and for
// captains the forms themselves.
const service = require('./service');
// Every email goes through siteEmail.sendEmail, which records it in the email log
const siteEmail = require('./email');
const { socialFor } = require('./socialPreviews');
const { centisToString } = require('./text');
const { milesRun, milesText } = require('./timedRaces');
const { CompRaceForm, CompRaceFormResponse } = require('./models/compraceform');
const RaceType = require('./models/racetype');
const Member = require('./models/member');
const Result = require('./models/result');

module.exports = function (app) {

    // Standalone member-facing form page (no auth required — inline login on page)
    app.get('/form/:uniqueId', async function (req, res) {
        try {
            const form = await CompRaceForm.findOne({ uniqueId: req.params.uniqueId }).lean();
            if (!form) return res.status(404).send('Form not found');
            // Backfill racetype._id for forms created before schema included it
            if (form.race && form.race.racetype && form.race.racetype.name && !form.race.racetype._id) {
                const rt = await RaceType.findOne({ name: form.race.racetype.name, surface: form.race.racetype.surface }).lean();
                if (rt) form.race.racetype._id = rt._id;
            }
            // Captains share this link in group chats: the preview says what it
            // is for and until when
            const closed = !form.isOpen || (form.closesAt && new Date(form.closesAt) < new Date());
            const closes = form.closesAt && new Date(form.closesAt).toLocaleDateString('en-US',
                { month: 'long', day: 'numeric', timeZone: 'America/New_York' });
            // The race's name reads better than the form's ("Parks Half Comp Form")
            const raceName = (form.race && form.race.racename) || form.title;
            const social = socialFor(req, form.title, closed ?
                'Sign-ups for ' + raceName + ' with the MCRRC Racing Team are closed.' :
                'Sign up for ' + raceName + ' with the MCRRC Racing Team.' + (closes ? ' Sign-ups close ' + closes + '.' : ''),
                form.bannerImageUrl);
            res.render('compRaceForm.ejs', { form, social, user: req.user || null, gaUserRole: req.user ? req.user.role : 'anonymous' });
        } catch (err) {
            res.status(500).send('Server error');
        }
    });

    // Member's own recent results (for populating the form dropdown)
    app.get('/api/members/me/results', service.isLoggedIn, async function (req, res) {
        try {
            const member = req.user.member;
            if (!member) return res.status(400).json({ error: 'No member profile linked' });

            const months = parseInt(req.query.months, 10);
            const lookbackStart = new Date();
            lookbackStart.setMonth(lookbackStart.getMonth() - (months > 0 ? months : 6));

            const results = await Result.find({ 'members._id': member._id, isRecordEligible: true, 'race.racedate': { $gte: lookbackStart } })
                .sort({ 'race.racedate': -1 })
                .select('time miles agegrade race.racename race.racedate race.racetype')
                .lean();

            const recentCount = results.length;
            res.json({ results, recentCount });
        } catch (err) {
            console.error('Error fetching member results:', err);
            res.status(500).json({ error: 'Error fetching results' });
        }
    });

    // Captain: list forms created by this user
    app.get('/api/comprace-forms', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const forms = await CompRaceForm.find().sort({ createdAt: -1 }).lean();
            const formIds = forms.map(f => f._id);
            const counts = await CompRaceFormResponse.aggregate([
                { $match: { form: { $in: formIds } } },
                { $group: { _id: '$form', count: { $sum: 1 } } }
            ]);
            const countMap = {};
            counts.forEach(c => { countMap[c._id.toString()] = c.count; });
            forms.forEach(f => { f.responseCount = countMap[f._id.toString()] || 0; });
            res.json(forms);
        } catch (err) {
            res.status(500).json({ error: 'Error fetching forms' });
        }
    });

    // Plain-object snapshot of the editable fields on a comp race form, used
    // as the before/after pair in activity log diffs.
    function snapshotCompRaceForm(form) {
        return {
            title: form.title,
            description: form.description || '',
            race: form.race ? {
                racename: form.race.racename || '',
                racedate: form.race.racedate || null,
                racetype: (form.race.racetype && form.race.racetype.name) ? form.race.racetype.name : null
            } : null,
            isOpen: !!form.isOpen,
            numComps: form.numComps || 0,
            numDiscounts: form.numDiscounts || 0,
            splitCompsByGender: !!form.splitCompsByGender,
            splitDiscountsByGender: !!form.splitDiscountsByGender,
            numCompsMale: form.numCompsMale || 0,
            numCompsFemale: form.numCompsFemale || 0,
            numDiscountsMale: form.numDiscountsMale || 0,
            numDiscountsFemale: form.numDiscountsFemale || 0,
            closesAt: form.closesAt || null,
            bannerImageUrl: form.bannerImageUrl || null,
            resultsLookbackMonths: form.resultsLookbackMonths || 6,
            uniqueId: form.uniqueId
        };
    }

    // Captain: create a new form
    app.post('/api/comprace-forms', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const { title, description, race, numComps, numDiscounts, splitCompsByGender, splitDiscountsByGender, numCompsMale, numCompsFemale, numDiscountsMale, numDiscountsFemale, closesAt, uniqueId, bannerImageUrl, resultsLookbackMonths } = req.body;
            console.log(req.body);
            if (!title || !race) return res.status(400).json({ error: 'title and race are required' });
            const formData = {
                title, description, race, createdBy: req.user._id,
                numComps: numComps || 0, numDiscounts: numDiscounts || 0,
                splitCompsByGender: !!splitCompsByGender, splitDiscountsByGender: !!splitDiscountsByGender,
                numCompsMale: numCompsMale || 0, numCompsFemale: numCompsFemale || 0,
                numDiscountsMale: numDiscountsMale || 0, numDiscountsFemale: numDiscountsFemale || 0,
                closesAt: closesAt || null, bannerImageUrl: bannerImageUrl || null,
                resultsLookbackMonths: resultsLookbackMonths || 6
            };
            if (uniqueId) formData.uniqueId = uniqueId;
            const form = new CompRaceForm(formData);
            await form.save();

            service.logActivity({
                userId: req.user._id, username: req.user.username,
                action: 'comprace_form_create',
                description: 'Created comp race form "' + form.title + '"',
                targetType: 'compraceform', targetId: form._id.toString(), targetName: form.title,
                metadata: { newValue: snapshotCompRaceForm(form) },
                ipAddress: req.ip
            });

            res.status(201).json(form);
        } catch (err) {
            console.error('Error creating comp race form:', err);
            if (err.code === 11000) return res.status(409).json({ error: `The URL ID "${err.keyValue?.uniqueId || req.body.uniqueId}" is already taken. Please choose a different one.` });
            res.status(500).json({ error: err.message || 'Error creating form' });
        }
    });

    // Captain: update a form
    app.put('/api/comprace-forms/:id', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const form = await CompRaceForm.findOne({ _id: req.params.id });
            if (!form) return res.status(404).json({ error: 'Form not found' });
            const oldSnapshot = snapshotCompRaceForm(form);
            const { title, description, isOpen, numComps, numDiscounts, splitCompsByGender, splitDiscountsByGender, numCompsMale, numCompsFemale, numDiscountsMale, numDiscountsFemale, race, closesAt, uniqueId, bannerImageUrl, resultsLookbackMonths } = req.body;

            const oldRaceTypeId = form.race && form.race.racetype && String(form.race.racetype._id);
            const newRaceTypeId = race && race.racetype && String(race.racetype._id);
            const raceTypeChanged = race !== undefined && newRaceTypeId !== oldRaceTypeId;

            if (title !== undefined) form.title = title;
            if (description !== undefined) form.description = description;
            if (isOpen !== undefined) form.isOpen = isOpen;
            if (numComps !== undefined) form.numComps = numComps;
            if (numDiscounts !== undefined) form.numDiscounts = numDiscounts;
            if (splitCompsByGender !== undefined) form.splitCompsByGender = !!splitCompsByGender;
            if (splitDiscountsByGender !== undefined) form.splitDiscountsByGender = !!splitDiscountsByGender;
            if (numCompsMale !== undefined) form.numCompsMale = numCompsMale;
            if (numCompsFemale !== undefined) form.numCompsFemale = numCompsFemale;
            if (numDiscountsMale !== undefined) form.numDiscountsMale = numDiscountsMale;
            if (numDiscountsFemale !== undefined) form.numDiscountsFemale = numDiscountsFemale;
            if (race !== undefined) form.race = race;
            if (closesAt !== undefined) form.closesAt = closesAt || null;
            if (uniqueId !== undefined && uniqueId) form.uniqueId = uniqueId;
            if (bannerImageUrl !== undefined) form.bannerImageUrl = bannerImageUrl || null;
            if (resultsLookbackMonths !== undefined) form.resultsLookbackMonths = resultsLookbackMonths || 6;
            await form.save();

            service.logActivity({
                userId: req.user._id, username: req.user.username,
                action: 'comprace_form_edit',
                description: 'Edited comp race form "' + form.title + '"',
                targetType: 'compraceform', targetId: form._id.toString(), targetName: form.title,
                metadata: { oldValue: oldSnapshot, newValue: snapshotCompRaceForm(form) },
                ipAddress: req.ip
            });

            if (raceTypeChanged) {
                const responses = await CompRaceFormResponse.find({ form: form._id, projectedTimeCentiseconds: { $exists: true, $ne: null } });
                const memberIds = [...new Set(responses.map(r => r.member).filter(Boolean).map(String))];
                const members = await Member.find({ _id: { $in: memberIds } }, 'sex dateofbirth').lean();
                const memberMap = Object.fromEntries(members.map(m => [String(m._id), m]));

                const raceDateObj = form.race.racedate ? new Date(form.race.racedate) : null;
                const racetype = form.race.racetype;
                const key = racetype && racetype.name ? racetype.name.toLowerCase() : null;

                await Promise.all(responses.map(async (resp) => {
                    const member = resp.member ? memberMap[String(resp.member)] : null;
                    if (!member || !member.sex || !member.dateofbirth || !racetype || !key || !raceDateObj) {
                        resp.projectedAgeGrade = null;
                    } else {
                        try {
                            const age = service.calculateAge(raceDateObj, member.dateofbirth);
                            const ag = await service.getAgeGrading(member.sex.toLowerCase(), age, racetype.surface, raceDateObj);
                            const cs = resp.projectedTimeCentiseconds;
                            resp.projectedAgeGrade = (ag && ag[key] && cs) ? parseFloat(((ag[key] / (cs / 100)) * 100).toFixed(2)) : null;
                        } catch (e) {
                            resp.projectedAgeGrade = null;
                        }
                    }
                    return resp.save();
                }));
            }

            res.json(form);
        } catch (err) {
            if (err.code === 11000) return res.status(409).json({ error: `The URL ID "${req.body.uniqueId}" is already taken. Please choose a different one.` });
            res.status(500).json({ error: 'Error updating form' });
        }
    });

    // Captain: delete a form and all its responses
    app.delete('/api/comprace-forms/:id', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const form = await CompRaceForm.findOne({ _id: req.params.id });
            if (!form) return res.status(404).json({ error: 'Form not found' });
            await CompRaceFormResponse.deleteMany({ form: form._id });
            await form.deleteOne();
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: 'Error deleting form' });
        }
    });

    // Captain: get all responses for a form
    app.get('/api/comprace-forms/:id/responses', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const form = await CompRaceForm.findOne({ _id: req.params.id }).lean();
            if (!form) return res.status(404).json({ error: 'Form not found' });
            const responses = await CompRaceFormResponse.find({ form: form._id })
                .sort({ submittedAt: 1 })
                .populate('user', 'username email')
                .populate('member', 'firstname lastname username membershipDates sex')
                .lean();

            if (form.race && form.race.linkedRace) {
                const memberIds = responses.filter(r => r.member).map(r => r.member._id);
                const actualResults = await Result.find({
                    'race._id': form.race.linkedRace,
                    'members._id': { $in: memberIds }
                }).lean();

                const resultsByMemberId = {};
                actualResults.forEach(res => {
                    res.members.forEach(m => {
                        resultsByMemberId[m._id.toString()] = res;
                    });
                });

                responses.forEach(r => {
                    if (r.member && resultsByMemberId[r.member._id.toString()]) {
                        r.actualResult = resultsByMemberId[r.member._id.toString()];
                    }
                });
            }

            res.json({ form, responses });
        } catch (err) {
            console.error('Error fetching responses', err);
            res.status(500).json({ error: 'Error fetching responses' });
        }
    });

    // Member: get form details (for the standalone page JS to use)
    app.get('/api/comprace-forms/:uniqueId/detail', service.isLoggedIn, async function (req, res) {
        try {
            const form = await CompRaceForm.findOne({ uniqueId: req.params.uniqueId }).lean();
            if (!form) return res.status(404).json({ error: 'Form not found' });
            res.json(form);
        } catch (err) {
            res.status(500).json({ error: 'Error fetching form' });
        }
    });

    // Member: check if already submitted
    app.get('/api/comprace-forms/:uniqueId/my-response', service.isLoggedIn, async function (req, res) {
        try {
            const form = await CompRaceForm.findOne({ uniqueId: req.params.uniqueId }).lean();
            if (!form) return res.status(404).json({ error: 'Form not found' });
            const existing = await CompRaceFormResponse.findOne({ form: form._id, user: req.user._id }).lean();
            res.json({ submitted: !!existing, response: existing || null });
        } catch (err) {
            res.status(500).json({ error: 'Server error' });
        }
    });

    // Shared helper: send captain notification email after a form response is submitted or edited
    // (switched off with the other form emails: app/email.js KINDS)
    function sendCaptainNotification(form, response, memberName, isEdit) {
        const captainsEmail = process.env.CAPTAINS_EMAIL;
        if (!captainsEmail) return;

        const siteUrl = (process.env.SITE_URL || '').replace(/\/$/, '');
        const formUrl = siteUrl + '/comp-race-forms/detail?formId=' + form._id;

        const raceLine = form.race ? form.race.racename + (form.race.racedate
            ? ' (' + new Date(form.race.racedate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) + ')'
            : '') : '(no race set)';

        const recentLine = response.recentResult
            ? (response.recentResult.race ? response.recentResult.race.racename + ' — ' : '')
            + (response.recentResult.miles ? milesText(response.recentResult.miles) : centisToString(response.recentResult.time))
            + (response.recentResult.agegrade != null ? ' (AG: ' + Number(response.recentResult.agegrade).toFixed(1) + '%)' : '')
            : 'No recent result provided';

        const projLine = response.projectedTimeCentiseconds
            ? centisToString(response.projectedTimeCentiseconds)
            + (response.projectedAgeGrade != null ? ' (AG: ' + Number(response.projectedAgeGrade).toFixed(1) + '%)' : '')
            : '—';

        const action = isEdit ? 'edited their response to' : 'responded to';
        const subject = (isEdit ? '[Edited] ' : '') + memberName + ' ' + action + ' ' + form.title;

        const body = [
            memberName + ' has ' + action + ' ' + form.title + ' for the ' + raceLine + '.',
            '',
            'Recent result: ' + recentLine,
            'Projected time: ' + projLine,
            'Comments: ' + (response.comments || '—'),
            '',
            'View all responses: ' + formUrl,
        ].join('\n');

        siteEmail.sendEmail({
            kind: 'comprace.response_notice',
            to: captainsEmail,
            subject,
            text: body,
            about: { type: 'compraceform', id: String(form._id), name: form.title }
        });
    }

    // Shared helper: build recentResult snapshot and calculate projected age grade
    async function buildResponseData(req, form, body) {
        const { recentResultId, manualResult, projectedTimeCentiseconds } = body;

        let recentResultSnapshot = null;
        if (recentResultId) {
            const result = await Result.findById(recentResultId).lean();
            if (result) {
                recentResultSnapshot = {
                    _id: result._id,
                    time: result.time,
                    miles: milesRun(result, result.race && result.race.racetype) || undefined,
                    agegrade: result.agegrade,
                    isManual: false,
                    race: {
                        _id: result.race && result.race._id,
                        racename: result.race && result.race.racename,
                        racedate: result.race && result.race.racedate,
                        racetype: result.race && result.race.racetype
                    }
                };
            }
        } else if (manualResult && manualResult.racename && manualResult.racedate && manualResult.time) {
            recentResultSnapshot = {
                time: Number(manualResult.time),
                agegrade: null,
                isManual: true,
                race: {
                    racename: manualResult.racename,
                    racedate: manualResult.racedate ? new Date(manualResult.racedate) : null,
                    racetype: null
                }
            };
        }

        let projectedAgeGrade = null;
        const cs = Number(projectedTimeCentiseconds);
        const member = req.user.member;
        if (cs && member && member.sex && member.dateofbirth && form.race && form.race.racetype) {
            try {
                const raceDateObj = new Date(form.race.racedate);
                const age = service.calculateAge(raceDateObj, member.dateofbirth);
                const ag = await service.getAgeGrading(member.sex.toLowerCase(), age, form.race.racetype.surface, raceDateObj);
                const key = form.race.racetype.name ? form.race.racetype.name.toLowerCase() : null;
                if (ag && key && ag[key]) {
                    projectedAgeGrade = parseFloat(((ag[key] / (cs / 100)) * 100).toFixed(2));
                }
            } catch (agErr) {
                console.error('Age grade calculation error:', agErr);
            }
        }

        return { recentResultSnapshot, projectedAgeGrade };
    }

    // Plain-object snapshot of a response's editable fields, used as the
    // before/after pair in activity log diffs.
    function snapshotCompRaceFormResponse(response) {
        return {
            comments: response.comments || '',
            projectedTimeCentiseconds: response.projectedTimeCentiseconds || null,
            recentResult: response.recentResult ? {
                racename: response.recentResult.race ? response.recentResult.race.racename : null,
                racedate: response.recentResult.race ? response.recentResult.race.racedate : null,
                time: response.recentResult.time,
                agegrade: response.recentResult.agegrade,
                isManual: !!response.recentResult.isManual
            } : null
        };
    }

    // Member: submit a signup
    app.post('/api/comprace-forms/:uniqueId/responses', service.isLoggedIn, async function (req, res) {
        try {
            const form = await CompRaceForm.findOne({ uniqueId: req.params.uniqueId }).lean();
            if (!form) return res.status(404).json({ error: 'Form not found' });
            if (!form.isOpen) return res.status(403).json({ error: 'This form is closed' });

            const existing = await CompRaceFormResponse.findOne({ form: form._id, user: req.user._id });
            if (existing) return res.status(409).json({ error: 'You have already submitted a response' });

            const { projectedTimeCentiseconds, comments } = req.body;
            const { recentResultSnapshot, projectedAgeGrade } = await buildResponseData(req, form, req.body);
            const member = req.user.member;

            const response = new CompRaceFormResponse({
                form: form._id,
                user: req.user._id,
                member: member ? member._id : null,
                recentResult: recentResultSnapshot,
                projectedTimeCentiseconds: projectedTimeCentiseconds ? Number(projectedTimeCentiseconds) : null,
                projectedAgeGrade,
                comments: comments || ''
            });
            await response.save();
            const memberName = (member && member.firstname) ? member.firstname + ' ' + member.lastname : req.user.username;
            sendCaptainNotification(form, response, memberName, false);

            service.logActivity({
                userId: req.user._id, username: req.user.username,
                action: 'comprace_response_submit',
                description: memberName + ' submitted a comp race form entry for "' + form.title + '"',
                targetType: 'compraceform_response', targetId: response._id.toString(), targetName: memberName,
                metadata: { formId: form._id.toString(), formTitle: form.title, newValue: snapshotCompRaceFormResponse(response) },
                ipAddress: req.ip
            });

            res.status(201).json(response);
        } catch (err) {
            console.error('Error submitting comp race form response:', err);
            res.status(500).json({ error: 'Error submitting response' });
        }
    });

    // Member: edit own response
    app.put('/api/comprace-forms/:uniqueId/responses/mine', service.isLoggedIn, async function (req, res) {
        try {
            const form = await CompRaceForm.findOne({ uniqueId: req.params.uniqueId }).lean();
            if (!form) return res.status(404).json({ error: 'Form not found' });
            if (!form.isOpen) return res.status(403).json({ error: 'This form is closed' });

            const response = await CompRaceFormResponse.findOne({ form: form._id, user: req.user._id });
            if (!response) return res.status(404).json({ error: 'No response found to edit' });

            const oldResponseSnapshot = snapshotCompRaceFormResponse(response);
            const { projectedTimeCentiseconds, comments } = req.body;
            const { recentResultSnapshot, projectedAgeGrade } = await buildResponseData(req, form, req.body);

            response.recentResult = recentResultSnapshot;
            response.projectedTimeCentiseconds = projectedTimeCentiseconds ? Number(projectedTimeCentiseconds) : null;
            response.projectedAgeGrade = projectedAgeGrade;
            response.comments = comments || '';
            await response.save();
            const editMember = req.user.member;
            const editMemberName = (editMember && editMember.firstname) ? editMember.firstname + ' ' + editMember.lastname : req.user.username;
            sendCaptainNotification(form, response, editMemberName, true);

            service.logActivity({
                userId: req.user._id, username: req.user.username,
                action: 'comprace_response_edit',
                description: editMemberName + ' edited their comp race form entry for "' + form.title + '"',
                targetType: 'compraceform_response', targetId: response._id.toString(), targetName: editMemberName,
                metadata: { formId: form._id.toString(), formTitle: form.title, oldValue: oldResponseSnapshot, newValue: snapshotCompRaceFormResponse(response) },
                ipAddress: req.ip
            });

            res.json(response);
        } catch (err) {
            console.error('Error editing comp race form response:', err);
            res.status(500).json({ error: 'Error editing response' });
        }
    });

    // Member: delete own response
    app.delete('/api/comprace-forms/:uniqueId/responses/mine', service.isLoggedIn, async function (req, res) {
        try {
            const form = await CompRaceForm.findOne({ uniqueId: req.params.uniqueId }).lean();
            if (!form) return res.status(404).json({ error: 'Form not found' });
            if (!form.isOpen) return res.status(403).json({ error: 'This form is closed' });

            const response = await CompRaceFormResponse.findOneAndDelete({ form: form._id, user: req.user._id });
            if (!response) return res.status(404).json({ error: 'No response found' });
            res.json({ success: true });
        } catch (err) {
            console.error('Error deleting own response:', err);
            res.status(500).json({ error: 'Error deleting response' });
        }
    });

    // Captain: delete a specific response
    app.delete('/api/comprace-forms/:id/responses/:responseId', service.isCaptainOrAdminLoggedIn, async function (req, res) {
        try {
            const form = await CompRaceForm.findOne({ _id: req.params.id }).lean();
            if (!form) return res.status(404).json({ error: 'Form not found' });
            const response = await CompRaceFormResponse.findOneAndDelete({ _id: req.params.responseId, form: form._id });
            if (!response) return res.status(404).json({ error: 'Response not found' });
            res.json({ success: true });
        } catch (err) {
            console.error('Error deleting response:', err);
            res.status(500).json({ error: 'Error deleting response' });
        }
    });
};
