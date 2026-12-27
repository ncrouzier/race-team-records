// The team members: the list, one member, their bio, and their photo with its
// thumbnail (app/memberPhotos.js, app/profileThumbnails.js). Members change
// their own bio and photo; the rest is for admins.
const { publicSelect, publicSort } = require('./publicMembers');
const service = require('./service');
const { sanitizeBio } = require('./bioHtml');
const profileThumbnails = require('./profileThumbnails');
const memberPhotos = require('./memberPhotos');
const { rateLimit } = require('express-rate-limit');
const express = require('express');
const Member = require('./models/member');
const Result = require('./models/result');
const VolunteerJob = require('./models/volunteerjob');

module.exports = function (app) {

    //get all members
    app.get('/api/members', async function (req, res) {

        const filters = req.query.filters;
        const sort = req.isAuthenticated() ? req.query.sort : publicSort(req.query.sort);
        const limit = parseInt(req.query.limit);
        const select = req.query.select;

        let query = Member.find();
        if (filters) {
            if (filters.name) {
                query = query.where({
                    $expr: {
                        $eq: [{ $toLower: { $concat: ['$firstname', '$lastname'] } }, filters.name.toLowerCase()]
                    }
                });
            }
            if (filters.username) {
                query.where('username').equals(filters.username);
            }
            if (filters.firstname) {
                query.where('firstname').equals(filters.firstname);
            }
            if (filters.lastname) {
                query.where('lastname').equals(filters.lastname);
            }
            if (filters.category) {
                const datetobemaster = service.getAddDateToDate(new Date(), -40, 0, 0);
                if (filters.category === 'Open') {
                    query = query.gt('dateofbirth', datetobemaster);
                } else if (filters.category === 'Master') {
                    query = query.lte('dateofbirth', datetobemaster);
                }
            }
            if (filters.sex) {
                query = query.regex('sex', filters.sex);
            }
            if (filters.memberStatus) {
                if (filters.memberStatus !== 'all') {
                    query = query.where('memberStatus').equals(filters.memberStatus);
                }
            }

            if (filters.dateofbirth) {
                const dob = new Date(filters.dateofbirth);
                query = query.and({
                    "$expr": {
                        "$and": [
                            { "$eq": [{ "$dayOfMonth": "$dateofbirth" }, { "$dayOfMonth": dob }] },
                            { "$eq": [{ "$month": "$dateofbirth" }, { "$month": dob }] }
                        ]
                    }
                });
            }
        }

        if (sort) {
            query = query.sort(sort);
        }
        if (limit) {
            query = query.limit(limit);
        }
        // Built as one list and applied in a single .select() call: Mongoose
        // silently drops a `+field` override (used below for +profileThumb)
        // when it arrives in a *second* .select() call merged onto a query
        // that already excluded other fields.
        let selectParts = [];
        if (select) {
            selectParts.push.apply(selectParts, String(select).split(/\s+/).filter(Boolean));
        } else {
            // This is a list endpoint, so it returns a summary of each member.
            //
            // personalBests embeds a whole result document per entry — which
            // itself nests the full race, members array, legs and achievements
            // — and accounts for ~86% of the collection's bytes. bio adds
            // another ~10%. Neither is usable in a list view, and callers that
            // need them fetch the member individually: both the bio tab and
            // the stats tab already re-request via getMember() when the object
            // they were handed has no bio.
            //
            // Callers that genuinely want these ask for them with an explicit
            // `select`, which takes the branch above (the Stats pages do this to
            // keep personalBests.result.agegrade for the age-grade histogram).
            selectParts.push('-bio', '-personalBests');
        }
        // No teamRequirementStats when not logged in
        if (!req.isAuthenticated()) selectParts = publicSelect(selectParts);
        query = query.select(selectParts.join(' '));
        query.lean().exec().then(members => {
            // A page that explicitly asked for +profileThumb (every
            // avatar on the site comes from such a list) gets the URL of
            // each member's thumbnail file: versioned, so the browser
            // keeps each photo until it changes, while the list itself is
            // downloaded again on any member or result change.
            members.forEach(member => {
                if (member.profileThumb) {
                    const url = profileThumbnails.thumbUrl(member);
                    if (url) {
                        member.profileThumbUrl = url;
                    }
                    delete member.profileThumb;
                }
            });
            res.json(members); // return all members in JSON format
        }).catch(err => {
            console.error('GET /api/members failed:', err.message);
            res.status(500).json({ error: 'Could not load members' });
        });

    });

    // get a member
    app.get('/api/members/:member_id', async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        let query;

        // Check if member_id is actually a username (not a MongoDB ObjectId)
        if (req.params.member_id && !req.params.member_id.match(/^[0-9a-fA-F]{24}$/)) {
            // It's a username, search by username
            query = Member.findOne({
                username: req.params.member_id
            });
        } else {
            // It's an ObjectId, search by _id
            query = Member.findOne({
                _id: req.params.member_id
            });
        }

        //remove teamRequirementStats if not logged in
        if (!req.isAuthenticated()) {
            query = query.select('-teamRequirementStats');
        }
        const member = await query.lean().exec();
        if (member) {
            res.json(member);
        } else {
            res.status(404).json({ error: 'Member not found' });
        }
    });

    app.get('/api/members/:member_id/pbs', async function (req, res) {
        const pbraces = ['1 mile', '5k', '5 miles', '10k', '10 miles', 'Half Marathon', 'Marathon'];
        // The best at each distance. A failing query answers 500 (app/asyncErrors.js)
        const pbs = await Promise.all(pbraces.map(pb => Result.findOne({
            'members._id': req.params.member_id,
            'race.racetype.name': pb
        }).sort('time')));
        res.json(pbs.filter(Boolean).sort(service.sortResultsByDistance));
    });

    // create member
    app.post('/api/members', service.isAdminLoggedIn, async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        const member = await Member.create({
            firstname: req.body.firstname,
            lastname: req.body.lastname,
            alternateFullNames: req.body.alternateFullNames,
            dateofbirth: req.body.dateofbirth,
            sex: req.body.sex,
            bio: sanitizeBio(req.body.bio),
            // No pictureLink: photos are uploaded (PUT /api/members/:id/photo)
            memberStatus: req.body.memberStatus,
            membershipDates: req.body.membershipDates,
            achievements: req.body.achievements,
            done: false
        });
        //will be 0 but initialize the fields
        await service.updateTeamRequirementStats(member);
        profileThumbnails.regenerateInBackground(member, () => service.markMemberProfileChanged());
        await service.invalidateSystemInfoCache();
        res.end('{"success" : "Member created successfully", "status" : 200}');

    });

    // A member's thumbnail by id alone, for links that do not know its
    // version (the navbar's avatar, a member list fetched without
    // +profileThumb). The same file as /uploads/photos/<id>.thumb.jpg, cached
    // an hour rather than for good. Public, like the rest of a member's bio info.
    app.get('/api/members/:member_id/thumbnail.jpg', function (req, res) {
        if (!memberPhotos.ID_PATTERN.test(req.params.member_id)) return res.status(404).end();
        sendThumbnail(res, req.params.member_id, 'public, max-age=3600');
    });

    // The file of a member's thumbnail, with sendFile's ETag (a 304 when
    // unchanged); a 404 when there is none
    function sendThumbnail(res, memberId, cacheControl) {
        res.set({
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'",
            'Cache-Control': cacheControl
        });
        res.sendFile(profileThumbnails.fileFor(memberId), { dotfiles: 'deny', headers: { 'Content-Type': 'image/jpeg' } }, function (err) {
            if (err && !res.headersSent) {
                res.removeHeader('Cache-Control');
                res.status(err.status === 404 || err.code === 'ENOENT' ? 404 : 500).end();
            }
        });
    }

    //update a member's bio (own member or admin)
    app.put('/api/members/:member_id/bio', service.isLoggedIn, async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        try {
            const isOwnMember = req.user.member && req.user.member._id.equals(req.params.member_id);
            const isAdmin = req.user.role === 'admin';
            if (!isOwnMember && !isAdmin) {
                return res.status(403).json({ error: 'You can only edit your own bio' });
            }
            const member = await Member.findById(req.params.member_id);
            if (!member) {
                return res.status(404).json({ error: 'Member not found' });
            }
            const oldBio = member.bio || '';
            member.bio = sanitizeBio(req.body.bio);
            await member.save();

            // Log the bio edit
            service.logActivity({
                userId: req.user._id,
                username: req.user.username,
                action: 'bio_edit',
                description: 'Updated bio for ' + member.firstname + ' ' + member.lastname,
                targetType: 'member',
                targetId: member._id.toString(),
                targetName: member.firstname + ' ' + member.lastname,
                metadata: { targetUsername: member.username, oldValue: oldBio, newValue: member.bio || '' },
                ipAddress: req.ip
            });

            res.json({ success: 'Bio updated successfully', bio: member.bio });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Error updating bio' });
        }
    });

    // ---- Member photos, stored on the server (app/memberPhotos.js) ----

    // The member's own user, or an admin
    function canEditMemberPhoto(req) {
        const isOwnMember = req.user.member && req.user.member._id.equals(req.params.member_id);
        return isOwnMember || req.user.role === 'admin';
    }

    // Per user, not per IP: uploads are signed in, and each one costs a decode
    const photoUploadLimiter = rateLimit({
        windowMs: 60 * 60 * 1000,
        max: 20,
        keyGenerator: function (req) { return 'photo:' + String(req.user._id); },
        message: { error: 'Too many photo uploads. Try again in an hour.' },
        standardHeaders: true,
        legacyHeaders: false
    });

    // The raw file is the request body, its Content-Type the browser's idea of
    // the type. Only the accepted image types are read at all, and no more
    // than MAX_UPLOAD_BYTES: a bigger body is refused before it is buffered.
    const readPhotoBody = express.raw({
        type: memberPhotos.ACCEPTED_TYPES,
        limit: memberPhotos.MAX_UPLOAD_BYTES
    });

    // Once the member is saved with its new pictureLink: the activity log
    // (the caller makes the new thumbnail)
    function photoChanged(req, member, oldLink, newLink, action) {
        service.logActivity({
            userId: req.user._id,
            username: req.user.username,
            action: 'photo_edit',
            description: (action === 'remove' ? 'Removed photo for ' : 'Uploaded photo for ') + member.firstname + ' ' + member.lastname,
            targetType: 'member',
            targetId: member._id.toString(),
            targetName: member.firstname + ' ' + member.lastname,
            metadata: { targetUsername: member.username, oldValue: oldLink, newValue: newLink },
            ipAddress: req.ip
        });
    }

    // Upload a member's photo (own member or admin)
    app.put('/api/members/:member_id/photo', service.isLoggedIn, function (req, res, next) {
        if (!memberPhotos.ID_PATTERN.test(req.params.member_id)) return res.status(404).json({ error: 'Member not found' });
        if (!canEditMemberPhoto(req)) return res.status(403).json({ error: 'You can only change your own photo' });
        if (!req.is(memberPhotos.ACCEPTED_TYPES)) {
            return res.status(415).json({ error: 'Only JPEG, PNG or WebP photos are accepted (iPhone HEIC photos are not).' });
        }
        next();
    }, photoUploadLimiter, function (req, res, next) {
        readPhotoBody(req, res, function (err) {
            if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'The file is over 20 MB.' });
            if (err) return res.status(400).json({ error: 'The upload could not be read.' });
            next();
        });
    }, async function (req, res) {
        try {
            const member = await Member.findById(req.params.member_id);
            if (!member) return res.status(404).json({ error: 'Member not found' });

            const oldLink = member.pictureLink || '';
            const link = await memberPhotos.savePhoto(member._id, req.body);
            member.pictureLink = link;
            // A crop chosen on the old photo means nothing on the new one
            member.profileThumbCrop = undefined;
            await member.save();
            photoChanged(req, member, oldLink, link, 'upload');

            // The thumbnail now, not in the background: the photo pop-up's
            // next step shows the square it was cut from (face detection's
            // pick) for the member to adjust
            await profileThumbnails.generateForMember(member);
            await service.markMemberProfileChanged();
            const fresh = await Member.findById(member._id).select('+profileThumb').lean();
            const thumb = fresh && fresh.profileThumb;

            res.json({ success: 'Photo updated', pictureLink: link, thumbCrop: (thumb && thumb.crop) || null });
        } catch (err) {
            if (err.photoError) return res.status(err.status || 400).json({ error: err.message });
            console.error('Photo upload failed:', err);
            res.status(500).json({ error: 'The photo could not be saved.' });
        }
    });

    // Remove a member's photo (own member or admin): back to initials
    app.delete('/api/members/:member_id/photo', service.isLoggedIn, async function (req, res) {
        try {
            if (!memberPhotos.ID_PATTERN.test(req.params.member_id)) return res.status(404).json({ error: 'Member not found' });
            if (!canEditMemberPhoto(req)) return res.status(403).json({ error: 'You can only change your own photo' });
            const member = await Member.findById(req.params.member_id);
            if (!member) return res.status(404).json({ error: 'Member not found' });

            const oldLink = member.pictureLink || '';
            await memberPhotos.deletePhoto(member._id);
            member.pictureLink = '';
            member.profileThumbCrop = undefined;
            await member.save();
            photoChanged(req, member, oldLink, '', 'remove');
            profileThumbnails.regenerateInBackground(member, () => service.markMemberProfileChanged());

            res.json({ success: 'Photo removed', pictureLink: '' });
        } catch (err) {
            console.error('Photo removal failed:', err);
            res.status(500).json({ error: 'The photo could not be removed.' });
        }
    });

    // Serve a stored photo, or a thumbnail (<id>.thumb.jpg, made by
    // app/profileThumbnails.js). Not express.static on the folder: only a
    // member id names a file here, so there is no directory listing, no
    // temporary file half-written by an upload, nothing else in the folder.
    app.get('/uploads/photos/:file', function (req, res) {
        const m = /^([a-f0-9]{24})(\.thumb)?\.jpg$/.exec(req.params.file);
        if (!m) return res.status(404).end();
        if (m[2]) {
            // The link carries ?v=<hash of the file>: a new thumbnail is a new URL
            return sendThumbnail(res, m[1], req.query.v ? 'public, max-age=31536000, immutable' : 'public, max-age=300');
        }
        res.set({
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'",
            // The link carries ?v=<hash of the photo>: a new photo is a new URL
            'Cache-Control': req.query.v ? 'public, max-age=31536000, immutable' : 'public, max-age=300'
        });
        res.sendFile(memberPhotos.fileFor(m[1]), { dotfiles: 'deny', headers: { 'Content-Type': 'image/jpeg' } }, function (err) {
            if (err && !res.headersSent) {
                res.removeHeader('Cache-Control');
                res.status(err.status === 404 || err.code === 'ENOENT' ? 404 : 500).end();
            }
        });
    });

    // An admin picks which square of a member's photo makes their thumbnail
    // (body: { crop: { left, top, size } } as fractions, or { crop: null } to
    // go back to automatic face detection). Regenerates it right away and
    // returns it, so the picker can show the result.
    // The square the current thumbnail is cut from (own member or admin):
    // { crop, chosen } — chosen when a member or admin picked it, else what
    // face detection picked. A thumbnail made before squares were recorded is
    // remade once to learn its square.
    app.get('/api/members/:member_id/thumbnail-crop', service.isLoggedIn, async function (req, res) {
        try {
            if (!memberPhotos.ID_PATTERN.test(req.params.member_id)) return res.status(404).json({ error: 'Member not found' });
            if (!canEditMemberPhoto(req)) return res.status(403).json({ error: 'You can only change your own thumbnail' });
            let member = await Member.findById(req.params.member_id).select('+profileThumb pictureLink profileThumbCrop').lean();
            if (!member) return res.status(404).json({ error: 'Member not found' });
            const link = (member.pictureLink || '').trim();
            if (!link) return res.json({ crop: null, chosen: false });

            const chosen = profileThumbnails.cropFor(member, link);
            if (chosen) return res.json({ crop: { left: chosen.left, top: chosen.top, size: chosen.size }, chosen: true });

            const thumb = member.profileThumb;
            if (!thumb || !thumb.crop || thumb.sourceHash !== profileThumbnails.hashSource(link)) {
                await profileThumbnails.generateForMember(member);
                member = await Member.findById(member._id).select('+profileThumb').lean();
            }
            const auto = member.profileThumb && member.profileThumb.crop;
            res.json({ crop: auto ? { left: auto.left, top: auto.top, size: auto.size } : null, chosen: false });
        } catch (err) {
            console.error('Could not read the thumbnail crop:', err);
            res.status(500).json({ error: 'Could not read the thumbnail' });
        }
    });

    // Choose the thumbnail's square (own member or admin), or null for automatic
    const thumbCropLimiter = rateLimit({
        windowMs: 60 * 60 * 1000,
        max: 60,
        keyGenerator: function (req) { return 'thumbcrop:' + String(req.user._id); },
        message: { error: 'Too many thumbnail changes. Try again in an hour.' },
        standardHeaders: true,
        legacyHeaders: false
    });
    app.put('/api/members/:member_id/thumbnail-crop', service.isLoggedIn, function (req, res, next) {
        if (!memberPhotos.ID_PATTERN.test(req.params.member_id)) return res.status(404).json({ error: 'Member not found' });
        if (!canEditMemberPhoto(req)) return res.status(403).json({ error: 'You can only change your own thumbnail' });
        next();
    }, thumbCropLimiter, async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        try {
            const member = await Member.findById(req.params.member_id);
            if (!member) {
                return res.status(404).json({ error: 'Member not found' });
            }
            const link = (member.pictureLink || '').trim();
            if (!link) {
                return res.status(400).json({ error: 'This member has no photo' });
            }

            const crop = req.body && req.body.crop;
            if (crop) {
                const left = Number(crop.left), top = Number(crop.top), size = Number(crop.size);
                const valid = [left, top, size].every(n => isFinite(n) && n >= 0 && n <= 1) && size >= 0.05;
                if (!valid) {
                    return res.status(400).json({ error: 'Invalid crop' });
                }
                member.profileThumbCrop = { left, top, size, sourceHash: profileThumbnails.hashSource(link) };
            } else {
                member.profileThumbCrop = undefined;
            }
            await member.save();

            const ok = await profileThumbnails.generateForMember(member);
            if (!ok) {
                return res.status(502).json({ error: 'Could not read the photo to make the thumbnail' });
            }
            const fresh = await Member.findById(member._id).select('+profileThumb').lean();
            // Cached member lists carry the thumbnails' URLs: tell browsers they changed
            await service.markMemberProfileChanged();

            service.logActivity({
                userId: req.user._id,
                username: req.user.username,
                action: 'photo_edit',
                description: (crop ? 'Set the thumbnail crop for ' : 'Reset the thumbnail to automatic for ') + member.firstname + ' ' + member.lastname,
                targetType: 'member',
                targetId: member._id.toString(),
                targetName: member.firstname + ' ' + member.lastname,
                metadata: { targetUsername: member.username },
                ipAddress: req.ip
            });

            res.json({
                crop: fresh.profileThumbCrop || null,
                thumbUrl: profileThumbnails.thumbUrl(fresh)
            });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Error updating the thumbnail' });
        }
    });

    //update a member
    app.put('/api/members/:member_id', service.isAdminLoggedIn, async function (req, res) {
        res.setHeader("Content-Type", "application/json");
        try {
            const member = await Member.findById(req.params.member_id);
            if (!member) {
                return res.status(404).json({ error: 'Member not found' });
            }

            // Store old values to detect changes that require age grade recalculation
            const oldDateOfBirth = member.dateofbirth;
            const oldSex = member.sex;

            // Update member fields
            member.firstname = req.body.firstname;
            member.lastname = req.body.lastname;
            member.alternateFullNames = req.body.alternateFullNames;
            member.username = req.body.username || member.username;
            member.dateofbirth = req.body.dateofbirth;
            member.sex = req.body.sex;
            member.bio = sanitizeBio(req.body.bio);
            // pictureLink is not taken from the form: photos are uploaded
            // (PUT /api/members/:id/photo), the server sets the link
            member.memberStatus = req.body.memberStatus;
            member.membershipDates = req.body.membershipDates;
            member.achievements = req.body.achievements;

            // Save the updated member
            await member.save();

            // Check if age grade recalculation is needed
            const needsAgeGradeRecalculation =
                oldDateOfBirth.getTime() !== member.dateofbirth.getTime() ||
                oldSex !== member.sex;

            // Find all results for this member
            const results = await Result.find({ 'members._id': member._id }).populate('race');

            // Prepare bulk operations for result updates
            const resultBulkOperations = [];

            for (const result of results) {
                let resultModified = false;

                // Update member info in result only if changed
                for (const memberElement of result.members) {
                    if (memberElement._id.equals(member._id)) {
                        // Check if any member info actually changed
                        const memberInfoChanged =
                            memberElement.firstname !== member.firstname ||
                            memberElement.lastname !== member.lastname ||
                            memberElement.username !== member.username ||
                            memberElement.sex !== member.sex ||
                            memberElement.dateofbirth.getTime() !== member.dateofbirth.getTime();

                        if (memberInfoChanged) {
                            memberElement.firstname = member.firstname;
                            memberElement.lastname = member.lastname;
                            memberElement.username = member.username;
                            memberElement.sex = member.sex;
                            memberElement.dateofbirth = member.dateofbirth;
                            resultModified = true;
                        }
                    }
                }

                // Recalculate age grade if needed
                if (needsAgeGradeRecalculation &&
                    result.members.length === 1 &&
                    !result.race.isMultisport &&
                    result.isRecordEligible &&
                    result.time !== 0) {

                    const ag = await service.getAgeGrading(
                        member.sex.toLowerCase(),
                        service.calculateAge(result.race.racedate, member.dateofbirth),
                        result.race.racetype.surface,
                        result.race.racedate
                    );

                    if (ag && ag[result.race.racetype.name.toLowerCase()] !== undefined) {
                        const newAgeGrade = (ag[result.race.racetype.name.toLowerCase()] / (result.time / 100) * 100).toFixed(2);
                        result.agegrade = newAgeGrade;
                        resultModified = true;
                    }
                }

                // Add to bulk operations if modified
                if (resultModified) {
                    resultBulkOperations.push({
                        updateOne: {
                            filter: { _id: result._id },
                            update: {
                                $set: {
                                    members: result.members,
                                    ...(result.agegrade !== undefined && { agegrade: result.agegrade })
                                }
                            }
                        }
                    });
                }
            }

            // Execute result updates
            if (resultBulkOperations.length > 0) {
                await Result.bulkWrite(resultBulkOperations);
            }

            // Find all volunteer jobs for this member and update embedded member info
            const volunteerJobs = await VolunteerJob.find({ 'member._id': member._id });
            const volunteerJobBulkOperations = [];

            for (const job of volunteerJobs) {
                // Check if any member info actually changed
                const memberInfoChanged =
                    job.member.firstname !== member.firstname ||
                    job.member.lastname !== member.lastname ||
                    job.member.username !== member.username ||
                    job.member.sex !== member.sex ||
                    job.member.dateofbirth.getTime() !== member.dateofbirth.getTime();

                if (memberInfoChanged) {
                    volunteerJobBulkOperations.push({
                        updateOne: {
                            filter: { _id: job._id },
                            update: {
                                $set: {
                                    'member.firstname': member.firstname,
                                    'member.lastname': member.lastname,
                                    'member.username': member.username,
                                    'member.sex': member.sex,
                                    'member.dateofbirth': member.dateofbirth
                                }
                            }
                        }
                    });
                }
            }

            // Execute volunteer job updates
            if (volunteerJobBulkOperations.length > 0) {
                await VolunteerJob.bulkWrite(volunteerJobBulkOperations);
            }

            // Update member stats using bulk operations
            await service.updateMemberStatsBulk([member._id]);

            // The member's own save stamped memberUpdate or memberProfileUpdate
            // (Member's save hook); volunteer jobs embedding their name were
            // rewritten with bulkWrite, which no hook sees
            if (volunteerJobBulkOperations.length > 0) {
                await service.updateSystemInfoAndInvalidateSystemInfoCache('volunteerJobUpdate');
            }

            res.json({
                success: "Member updated successfully, results updated: " + resultBulkOperations.length + ", volunteer jobs updated: " + volunteerJobBulkOperations.length,
                status: 200
            });

        } catch (error) {
            console.error('Error updating member:', error);
            res.status(500).json({ error: 'Error updating member' });
        }
    });

    // delete a member
    app.delete('/api/members/:member_id', service.isAdminLoggedIn, async function (req, res) {
        const deleteResult = await Member.deleteOne({ _id: req.params.member_id });
        if (deleteResult.deletedCount === 1) {
            await memberPhotos.deletePhoto(req.params.member_id).catch(err => console.error('Could not delete the member photo:', err));
            await service.invalidateSystemInfoCache();
            await service.markMemberProfileChanged();
            res.send('{"success" : "Member deleted successfully", "status" : 200}');
        } else {
            res.send('{"error" : "Member not deleted", "status" : 200}');
        }
    });
};
