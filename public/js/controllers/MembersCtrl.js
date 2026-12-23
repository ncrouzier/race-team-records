// The dialogs of a member's page (MembersService.js): their details, bio and
// photo. The pages themselves are Angular's (ng/pages/members).
angular.module('mcrrcApp.members').controller('MemberModalInstanceController', ['$scope', '$uibModalInstance', '$filter', 'member', function ($scope, $uibModalInstance, $filter, member) {

    // make sure dates are always UTC
    // $scope.$watch('formData.dateofbirth ', function(date) {
    //   $scope.formData.dateofbirth = $filter('date')($scope.formData.dateofbirth, 'yyyy-MM-dd', 'UTC');
    // });

    // $scope.$watch('formData.addMembershipDates', function(date) {
    //   if ($scope.formData.membershipDates){
    //     for (i=0;i<$scope.formData.membershipDates.length;i++) {
    //         $scope.formData.membershipDates[i].start = $filter('date')($scope.formData.membershipDates[i].start, 'yyyy-MM-dd', 'UTC');
    //         $scope.formData.membershipDates[i].end = $filter('date')($scope.formData.membershipDates[i].end, 'yyyy-MM-dd', 'UTC');
    //     }
    //   }
    // });



    $scope.editmode = false;
    if (member) {
        $scope.formData = member;
        $scope.formData.dateofbirth = new Date(member.dateofbirth);
        $scope.editmode = true;
        for (i = 0; i < $scope.formData.membershipDates.length; i++) {
            if ($scope.formData.membershipDates[i].start !== undefined) {
                $scope.formData.membershipDates[i].start = new Date($scope.formData.membershipDates[i].start);
            }
            if ($scope.formData.membershipDates[i].end !== undefined) {
                $scope.formData.membershipDates[i].end = new Date($scope.formData.membershipDates[i].end);
            }
        }

    } else {
        $scope.formData = {};
        $scope.formData.memberStatus = 'current';
        $scope.formData.dateofbirth = new Date($filter('date')(new Date().setHours(0, 0, 0, 0), 'yyyy-MM-dd', 'UTC'));
        $scope.formData.membershipDates = [];
        $scope.formData.membershipDates.push({
            start: new Date($filter('date')(new Date().setHours(0, 0, 0, 0), "yyyy-MM-dd", 'UTC')),
            end: undefined
        });
        $scope.editmode = false;
    }


    $scope.addMembershipDates = function () {
        if (!$scope.formData.membershipDates) {
            $scope.formData.membershipDates = [];
        }
        $scope.formData.membershipDates.push({ start: new Date($filter('date')(new Date().setHours(0, 0, 0, 0), "yyyy-MM-dd", 'UTC')), end: new Date($filter('date')(new Date().setHours(0, 0, 0, 0), "yyyy-MM-dd", 'UTC')) });
    };



    $scope.addMember = function () {
        $uibModalInstance.close($scope.formData);
    };

    $scope.editMember = function () {
        $uibModalInstance.close($scope.formData);
    };

    $scope.cancel = function () {
        $uibModalInstance.dismiss('cancel');
    };

    // =====================================
    // DATE PICKER CONFIG ==================
    // =====================================
    $scope.open = function ($event) {
        $event.preventDefault();
        $event.stopPropagation();

        $scope.opened = true;
    };

    $scope.openedMembershipStartDatePickers = [];
    $scope.openStartDatePicker = function ($event, index) {
        $event.preventDefault();
        $event.stopPropagation();

        for (i = 0; i < $scope.openedMembershipStartDatePickers.length; i++) {
            $scope.openedMembershipStartDatePickers[i] = false;
        }
        $scope.openedMembershipStartDatePickers[index] = true;
    };

    $scope.openedMembershipEndDatePickers = [];
    $scope.openEndDatePicker = function ($event, index) {
        $event.preventDefault();
        $event.stopPropagation();

        for (i = 0; i < $scope.openedMembershipEndDatePickers.length; i++) {
            $scope.openedMembershipEndDatePickers[i] = false;
        }
        $scope.openedMembershipEndDatePickers[index] = true;
    };

    $scope.newAlternateName = '';

    $scope.addAlternateName = function () {
        if ($scope.newAlternateName && $scope.newAlternateName.trim()) {
            if (!$scope.formData.alternateFullNames) {
                $scope.formData.alternateFullNames = [];
            }
            $scope.formData.alternateFullNames.push($scope.newAlternateName.trim());
            $scope.newAlternateName = '';
        }
    };

    $scope.removeAlternateName = function (index) {
        $scope.formData.alternateFullNames.splice(index, 1);
    };

    // Initialize alternateFullNames array if it doesn't exist
    if (!$scope.formData.alternateFullNames) {
        $scope.formData.alternateFullNames = [];
    }

    // =====================================
    // ACHIEVEMENTS =========================
    // =====================================
    var DEFAULT_ICONS = {
        'ROY': { img: '/images/roy.svg' },
        'MUTROY': { img: '/images/mutroy.svg' }
    };

    var DEFAULT_TEXT = {
        'ROY': 'Runner of the Year',
        'MUTROY': 'Mountain/Ultra/Trail Runner of the Year'
    };

    // Initialize achievements array and valueJson for editing
    if (!$scope.formData.achievements) {
        $scope.formData.achievements = [];
    }
    $scope.formData.achievements.forEach(function (ach) {
        ach.valueJson = ach.value ? JSON.stringify(ach.value) : '';
    });

    $scope.addAchievement = function () {
        $scope.formData.achievements.push({ name: '', text: '', value: null, valueJson: '' });
    };

    $scope.removeAchievement = function (index) {
        $scope.formData.achievements.splice(index, 1);
    };

    $scope.setAchievementPreset = function (index, presetName) {
        var ach = $scope.formData.achievements[index];
        ach.name = presetName;
        ach.text = DEFAULT_TEXT[presetName];
        ach.value = DEFAULT_ICONS[presetName];
        ach.valueJson = JSON.stringify(DEFAULT_ICONS[presetName]);
    };

    // Before closing modal, parse valueJson back to value
    var originalEditMember = $scope.editMember;
    $scope.editMember = function () {
        parseAchievementValues();
        originalEditMember();
    };

    var originalAddMember = $scope.addMember;
    $scope.addMember = function () {
        parseAchievementValues();
        originalAddMember();
    };

    function parseAchievementValues() {
        if ($scope.formData.achievements) {
            $scope.formData.achievements.forEach(function (ach) {
                if (ach.valueJson && ach.valueJson.trim()) {
                    try {
                        ach.value = JSON.parse(ach.valueJson);
                    } catch (e) {
                        ach.value = ach.valueJson;
                    }
                } else {
                    ach.value = null;
                }
                delete ach.valueJson;
            });
            // Remove empty achievements (no name and no text)
            $scope.formData.achievements = $scope.formData.achievements.filter(function (ach) {
                return ach.name || ach.text;
            });
        }
    }

}]);

angular.module('mcrrcApp.members').controller('BioEditModalInstanceController', ['$scope', '$uibModalInstance', 'member', function ($scope, $uibModalInstance, member) {

    $scope.simpleOptions = {
        forced_root_block: false,
        plugins: 'link image',
        toolbar: 'bold italic underline | link image',
        menubar: false,
        statusbar: false,
        height: 80,
        branding: false,
        base_url: '/libs/tinymce',
        suffix: '.min',
        content_style: 'body { margin: 0.5em; }'
    };

    $scope.mediumOptions = {
        forced_root_block: false,
        plugins: 'link image',
        toolbar: 'bold italic underline | link image',
        menubar: false,
        statusbar: false,
        height: 120,
        branding: false,
        base_url: '/libs/tinymce',
        suffix: '.min',
        content_style: 'body { margin: 0.5em; }'
    };

    $scope.tallOptions = {
        forced_root_block: false,
        plugins: 'link image',
        toolbar: 'bold italic underline | link image',
        menubar: false,
        statusbar: false,
        height: 150,
        branding: false,
        base_url: '/libs/tinymce',
        suffix: '.min',
        content_style: 'body { margin: 0.5em; }'
    };

    $scope.runningLogsOptions = {
        forced_root_block: false,
        plugins: 'link image',
        toolbar: 'bold italic underline | link image | strava garmin',
        menubar: false,
        statusbar: false,
        height: 80,
        branding: false,
        base_url: '/libs/tinymce',
        suffix: '.min',
        content_style: 'body { margin: 0.5em; }'
    };

    var bioFields = [
        { key: 'occupation', label: 'Occupation', options: $scope.simpleOptions },
        { key: 'college', label: 'College/Grad School Attended', options: $scope.simpleOptions },
        { key: 'hometown', label: 'Hometown', options: $scope.simpleOptions },
        { key: 'favoriteRace', label: 'Favorite race', options: $scope.simpleOptions },
        { key: 'bestMoment', label: 'Best running moment', options: $scope.mediumOptions },
        { key: 'goals', label: 'Running goals', options: $scope.mediumOptions },
        { key: 'gear', label: 'Running gear I can\'t live without', options: $scope.simpleOptions },
        { key: 'funFact', label: 'Fun fact', options: $scope.mediumOptions },
        { key: 'prs', label: 'All Time PRs', options: $scope.tallOptions },
        { key: 'runningLogs', label: 'Running logs', options: $scope.runningLogsOptions }
    ];

    var sectionFields = [

    ];

    function parseBio(html) {
        var result = {};
        if (!html) return result;

        // Build all labels for matching
        var allFields = bioFields.concat(sectionFields);

        for (var i = 0; i < allFields.length; i++) {
            var field = allFields[i];
            var label = field.label;
            // Match <span class="bold">Label: </span> or <span class="bold">Label:</span>
            var pattern = '<span class="bold">' + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ':?\\s*</span>';
            var regex = new RegExp(pattern, 'i');
            var match = html.match(regex);
            if (match) {
                var startIdx = html.indexOf(match[0]) + match[0].length;
                // Find the next <span class="bold"> or end of string
                var nextBold = html.indexOf('<span class="bold">', startIdx);
                var content = nextBold > -1 ? html.substring(startIdx, nextBold) : html.substring(startIdx);
                // Clean up: remove leading/trailing <br>, <div>, whitespace
                content = content.replace(/^(\s|<br\s*\/?>|<\/?div>|<\/?p>)+/gi, '');
                content = content.replace(/(\s|<br\s*\/?>|<\/?div>|<\/?p>)+$/gi, '');
                result[field.key] = content;
            }
        }
        return result;
    }

    function assembleBio() {
        var parts = [];

        // Regular fields: <span class="bold">Label: </span>Value<br>
        for (var i = 0; i < bioFields.length; i++) {
            var field = bioFields[i];
            var value = ($scope.formData[field.key] || '').trim();
            if (value) {
                if (field.key === 'runningLogs' || field.key === 'prs') {
                    parts.push('<br><span class="bold">' + field.label + ': </span><br>');
                    parts.push(value + '<br>');
                } else {
                    parts.push('<span class="bold">' + field.label + ': </span>' + value + '<br>');
                }
            }
        }

        // // All Time PRs section
        // var prs = ($scope.formData.prs || '').trim();
        // if (prs) {
        //     parts.push('<br><span class="bold">All Time PRs:</span><br>');
        //     parts.push(prs + '<br>');
        // }

        // // Running logs section
        // var logs = ($scope.formData.runningLogs || '').trim();
        // if (logs) {
        //     parts.push('<br><span class="bold">Running logs:</span><br>');
        //     parts.push(logs);
        // }
        return parts.join('\n');
    }

    // Parse existing bio into fields
    var parsed = parseBio(member.bio || '');
    $scope.formData = {};
    var allFieldDefs = bioFields.concat(sectionFields);
    for (var i = 0; i < allFieldDefs.length; i++) {
        $scope.formData[allFieldDefs[i].key] = parsed[allFieldDefs[i].key] || '';
    }

    $scope.bioFields = bioFields;



    $scope.saveBio = function () {
        $uibModalInstance.close(assembleBio());
    };

    $scope.cancel = function () {
        $uibModalInstance.dismiss('cancel');
    };
}]);

angular.module('mcrrcApp.members').controller('PhotoEditModalInstanceController', ['$scope', '$q', '$uibModalInstance', 'member', 'MembersService', function ($scope, $q, $uibModalInstance, member, MembersService) {
    // A photo is sent as it is, so the server's resize (to 1000 px) works
    // from the original and the photo is compressed once. Only one over the
    // server's limits (20 MB, 100 megapixels, the same as banners) is shrunk
    // here first, to RESIZE_TO px at high quality.
    var RESIZE_TO = 6000;
    var RESIZE_ABOVE_BYTES = 19.5 * 1024 * 1024;
    var RESIZE_ABOVE_PIXELS = 100 * 1000 * 1000;
    var MAX_BYTES = 20 * 1024 * 1024;
    var ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

    $scope.memberName = member.firstname + ' ' + member.lastname;
    $scope.currentUrl = member.pictureLink || null;
    $scope.previewUrl = null;
    // 'photo' (choose / upload / remove), then 'thumb' (the round crop)
    $scope.step = 'photo';
    $scope.justUploaded = false;
    $scope.draft = { crop: null };
    // What changed, for the page: { pictureLink, profileThumbCrop }
    var result = { pictureLink: member.pictureLink || '', profileThumbCrop: member.profileThumbCrop };

    function hasCrop(c) {
        return !!(c && isFinite(c.size));
    }
    $scope.upload = null;
    $scope.busy = false;
    $scope.error = null;

    function sizeText(bytes) {
        return bytes >= 1024 * 1024 ? (bytes / 1024 / 1024).toFixed(1) + ' MB' : Math.round(bytes / 1024) + ' KB';
    }

    function setPreview(blob) {
        if ($scope.previewUrl) URL.revokeObjectURL($scope.previewUrl);
        $scope.previewUrl = blob ? URL.createObjectURL(blob) : null;
    }

    // The file, decoded upright (EXIF orientation applied) and drawn at most
    // RESIZE_ABOVE_SIDE px, as a high quality JPEG; the file itself when it is
    // already small enough
    function shrinkIfNeeded(file) {
        if (!window.createImageBitmap) return $q.when(file);
        return $q.when(createImageBitmap(file, { imageOrientation: 'from-image' })).then(function (bitmap) {
            var longSide = Math.max(bitmap.width, bitmap.height);
            if (file.size <= RESIZE_ABOVE_BYTES && bitmap.width * bitmap.height <= RESIZE_ABOVE_PIXELS) {
                bitmap.close && bitmap.close();
                return file;
            }
            var scale = Math.min(1, RESIZE_TO / longSide);
            var canvas = document.createElement('canvas');
            canvas.width = Math.round(bitmap.width * scale);
            canvas.height = Math.round(bitmap.height * scale);
            var ctx = canvas.getContext('2d');
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            bitmap.close && bitmap.close();
            return $q(function (resolve) {
                canvas.toBlob(function (blob) { resolve(blob || file); }, 'image/jpeg', 0.95);
            });
        }, function () {
            // The browser could not decode it: let the server judge (and explain)
            return file;
        });
    }

    $scope.onFileChosen = function (file) {
        $scope.error = null;
        $scope.confirmRemove = false;
        var isHeic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
        if (isHeic) {
            $scope.error = 'iPhone HEIC photos are not accepted. Export it as JPEG first (see the tips below).';
            return;
        }
        if (ACCEPTED.indexOf(file.type) === -1) {
            $scope.error = 'Only JPEG, PNG or WebP photos are accepted.';
            return;
        }
        $scope.busy = true;
        shrinkIfNeeded(file).then(function (blob) {
            if (blob.size > MAX_BYTES) {
                $scope.error = 'This photo is over 20 MB. Try a smaller one.';
                return;
            }
            $scope.upload = blob;
            $scope.chosen = { name: file.name, sizeText: sizeText(blob.size) + (blob !== file ? ' after resizing' : '') };
            setPreview(blob);
        }).finally(function () {
            $scope.busy = false;
        });
    };

    function failed(res) {
        $scope.busy = false;
        $scope.error = (res && res.data && res.data.error) ||
            (res && res.status === 413 ? 'The file is too large.' : 'The photo could not be saved. Try again.');
    }

    $scope.savePhoto = function () {
        if (!$scope.upload) return;
        $scope.busy = true;
        $scope.error = null;
        MembersService.uploadMemberPhoto(member._id, $scope.upload).then(function (res) {
            // Saved: the photo is changed whatever happens in step 2
            setPreview(null);
            result = { pictureLink: res.pictureLink, profileThumbCrop: undefined };
            $scope.currentUrl = res.pictureLink;
            $scope.upload = null;
            $scope.justUploaded = true;
            $scope.busy = false;
            // The server made the thumbnail already: start from its square
            openThumbnailStep(res.thumbCrop);
        }, failed);
    };

    // ---- Step 2: the thumbnail ----

    // Step 2 starts on the square the current thumbnail is cut from (null:
    // the cropper's own default), so "unchanged" means keep it as it is
    var startCrop = null;

    function openThumbnailStep(crop) {
        startCrop = hasCrop(crop) ? { left: crop.left, top: crop.top, size: crop.size } : null;
        $scope.draft = { crop: startCrop ? angular.copy(startCrop) : null };
        $scope.thumbSrc = result.pictureLink;
        $scope.error = null;
        $scope.step = 'thumb';
    }

    // From step 1 without uploading: ask where the current thumbnail is
    $scope.goToThumbnail = function () {
        $scope.busy = true;
        $scope.error = null;
        MembersService.getThumbnailCrop(member._id).then(function (res) {
            $scope.busy = false;
            openThumbnailStep(res.crop);
        }, function () {
            $scope.busy = false;
            openThumbnailStep(null);
        });
    };

    function near(a, b) {
        return Math.abs(Number(a) - Number(b)) < 0.002;
    }

    $scope.thumbChanged = function () {
        var c = $scope.draft.crop;
        if (!c) return false;
        if (!startCrop) return true;
        return !(near(c.left, startCrop.left) && near(c.top, startCrop.top) && near(c.size, startCrop.size));
    };

    $scope.backToPhoto = function () {
        $scope.error = null;
        $scope.step = 'photo';
    };

    function sendCrop(crop) {
        $scope.busy = true;
        $scope.error = null;
        MembersService.setThumbnailCrop(member._id, crop).then(function (res) {
            result.profileThumbCrop = res.crop || undefined;
            $uibModalInstance.close(result);
        }, function (res) {
            $scope.busy = false;
            $scope.error = (res && res.data && res.data.error) || 'The thumbnail could not be saved.';
        });
    }

    // Unchanged: the thumbnail stays as it is (automatic, or the crop
    // already chosen), nothing to send
    $scope.saveThumbnail = function () {
        if (!$scope.thumbChanged()) return $uibModalInstance.close(result);
        var c = $scope.draft.crop;
        sendCrop({ left: Number(c.left), top: Number(c.top), size: Number(c.size) });
    };

    $scope.removePhoto = function () {
        $scope.busy = true;
        $scope.error = null;
        MembersService.removeMemberPhoto(member._id).then(function () {
            $uibModalInstance.close({ pictureLink: '', profileThumbCrop: undefined });
        }, failed);
    };

    // After an upload the photo is already saved: closing reports it
    $scope.cancel = function () {
        setPreview(null);
        if ($scope.justUploaded) $uibModalInstance.close(result);
        else $uibModalInstance.dismiss('cancel');
    };
}]);
