angular.module('mcrrcApp.admin').controller('TeamApplicationsController', ['$scope', '$http', '$uibModal', 'dialogs', 'AuthService', '$stateParams', '$timeout', function ($scope, $http, $uibModal, dialogs, AuthService, $stateParams, $timeout) {

    $scope.authService = AuthService;
    $scope.$watch('authService.isLoggedIn()', function (user) {
        $scope.user = user;
        $scope.isAdmin = !!(user && user.role === 'admin');
        $scope.canReview = !!(user && (user.role === 'admin' || user.role === 'captain'));
    });

    $scope.applications = [];
    $scope.statusCounts = { pending: 0, approved: 0, rejected: 0 };
    $scope.minAgeGrade = 72; // today's, until the list loads
    $scope.raceCommitment = 8;

    // The standard an application is judged on: the one in force the day it
    // was submitted, stored with it (the server fills it in for older ones)
    $scope.standardOf = function (application) {
        return (application && application.standard) || { minAgeGrade: $scope.minAgeGrade, minLong: 0, longMeters: 5000 };
    };
    $scope.isLongRace = function (application, race) {
        return !!(race.racetype && race.racetype.meters >= $scope.standardOf(application).longMeters);
    };
    // Has the application enough races 5k or longer?
    $scope.hasLongRace = function (application) {
        var standard = $scope.standardOf(application);
        var long = (application.races || []).filter(function (race) { return $scope.isLongRace(application, race); }).length;
        return long >= standard.minLong;
    };
    $scope.statusFilter = 'pending';
    $scope.loading = true;
    $scope.error = null;
    $scope.expanded = {};
    $scope.busy = {};

    // A link to one application (/applications?id=..., from the Email Log):
    // every status, so it is in the list, opened and scrolled to once loaded
    var openId = $stateParams.id || null;
    if (openId) $scope.statusFilter = 'all';

    $scope.statusTabs = [
        { key: 'pending', label: 'Pending', icon: 'fa-hourglass-half' },
        { key: 'approved', label: 'Approved', icon: 'fa-check-circle' },
        { key: 'rejected', label: 'Rejected', icon: 'fa-times-circle' },
        { key: 'all', label: 'All', icon: 'fa-list' }
    ];

    function loadApplications() {
        $scope.loading = true;
        $scope.error = null;
        var params = { _: Date.now() };
        if ($scope.statusFilter !== 'all') params.status = $scope.statusFilter;
        $http.get('/api/team-applications', { params: params }).then(function (res) {
            $scope.applications = res.data.applications;
            $scope.statusCounts = res.data.statusCounts;
            $scope.minAgeGrade = res.data.minAgeGrade;
            $scope.raceCommitment = res.data.raceCommitment;
            if (openId) {
                var id = openId;
                openId = null;
                if ($scope.applications.some(function (a) { return a._id === id; })) {
                    $scope.expanded[id] = true;
                    $timeout(function () {
                        var row = document.getElementById('ta-' + id);
                        if (row) row.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    });
                }
            }
        }, function () {
            $scope.error = 'Failed to load applications.';
        }).finally(function () {
            $scope.loading = false;
        });
    }

    loadApplications();

    $scope.setFilter = function (key) {
        $scope.statusFilter = key;
        $scope.expanded = {};
        loadApplications();
    };

    $scope.toggleExpand = function (application) {
        $scope.expanded[application._id] = !$scope.expanded[application._id];
    };

    $scope.approve = function (application) {
        var modalInstance = $uibModal.open({
            templateUrl: 'views/modals/applicationApproveModal.html',
            controller: 'ApplicationApproveModalController',
            size: 'lg',
            resolve: {
                application: function () { return application; }
            }
        });
        modalInstance.result.then(function () {
            loadApplications();
        }, function () { });
    };

    // Hand-ticked follow-up steps after approval — plain on/off records, no side effects.
    // Keys match the server's APPLICATION_FLAGS.
    $scope.flags = [
        { key: 'team-notified', field: 'teamNotified', label: 'Team notified', tip: 'this member has been announced in a team email' },
        { key: 'groups-io', field: 'addedToGroupsIo', label: 'Groups.io', tip: 'this member has been added to the Groups.io list' }
    ];

    $scope.toggleFlag = function (application, flag) {
        var next = !application[flag.field];
        $scope.busy[application._id] = true;
        $http.put('/api/team-applications/' + application._id + '/flags/' + flag.key, { value: next }).then(function (res) {
            // Copy back every flag field so timestamps and usernames stay in sync
            $scope.flags.forEach(function (f) {
                application[f.field] = res.data.application[f.field];
            });
            application.teamNotifiedAt = res.data.application.teamNotifiedAt;
            application.teamNotifiedByUsername = res.data.application.teamNotifiedByUsername;
            application.addedToGroupsIoAt = res.data.application.addedToGroupsIoAt;
            application.addedToGroupsIoByUsername = res.data.application.addedToGroupsIoByUsername;
        }, function (res) {
            dialogs.error('Update failed', (res.data && res.data.error) || 'Failed to update the application.');
        }).finally(function () {
            $scope.busy[application._id] = false;
        });
    };

    // Sends the approval or rejection letter — always a deliberate, separate step
    // from the decision itself — or, once approved, the Signal group chat invite.
    $scope.sendEmail = function (application, type) {
        var modalInstance = $uibModal.open({
            templateUrl: 'views/modals/applicationEmailModal.html',
            controller: 'ApplicationEmailModalController',
            size: 'lg',
            // An edited draft shouldn't vanish on a stray click outside the dialog
            backdrop: 'static',
            resolve: {
                application: function () { return application; },
                type: function () { return type; }
            }
        });
        modalInstance.result.then(function (updated) {
            application.approvalEmail = updated.approvalEmail;
            application.rejectionEmail = updated.rejectionEmail;
            application.signalEmail = updated.signalEmail;
            application.signalInvited = updated.signalInvited;
            application.signalInvitedAt = updated.signalInvitedAt;
            application.signalInvitedByUsername = updated.signalInvitedByUsername;
        }, function () { });
    };

    // Captains can rewrite the approval and rejection wording itself, rather
    // than editing each outgoing email by hand.
    $scope.editEmailTemplates = function () {
        $uibModal.open({
            templateUrl: 'views/modals/emailTemplateModal.html',
            controller: 'EmailTemplateModalController',
            size: 'lg',
            // An edited draft shouldn't vanish on a stray click outside the dialog
            backdrop: 'static'
        });
    };

    $scope.decisionEmail = function (application) {
        return application.status === 'rejected' ? application.rejectionEmail : application.approvalEmail;
    };

    // Ticked either by sending the invite email or by hand from its dialog
    $scope.signalDone = function (application) {
        return !!application.signalInvited;
    };

    $scope.signalEmailed = function (application) {
        return !!(application.signalEmail && application.signalEmail.sentAt);
    };

    $scope.emailSent = function (application) {
        var email = $scope.decisionEmail(application);
        return !!(email && email.sentAt);
    };

    $scope.reject = function (application) {
        var modalInstance = $uibModal.open({
            templateUrl: 'views/modals/applicationRejectModal.html',
            controller: 'ApplicationRejectModalController',
            size: 'lg',
            resolve: {
                application: function () { return application; },
                minAgeGrade: function () { return $scope.standardOf(application).minAgeGrade; }
            }
        });
        modalInstance.result.then(function () {
            loadApplications();
        }, function () { });
    };

    $scope.reopen = function (application) {
        var dlg = dialogs.confirm('Move back to pending',
            'Move ' + $scope.fullname(application) + '\'s application back to pending?' +
            (application.member ? ' Any member record already created from it is left in place.' : ''));
        dlg.result.then(function () {
            $scope.busy[application._id] = true;
            $http.post('/api/team-applications/' + application._id + '/reopen', {}).then(function () {
                loadApplications();
            }, function (res) {
                dialogs.error('Could not reopen', (res.data && res.data.error) || 'Failed to reopen application.');
            }).finally(function () {
                $scope.busy[application._id] = false;
            });
        });
    };

    $scope.remove = function (application) {
        var name = $scope.fullname(application);
        var dlg = dialogs.confirm('Delete application',
            'Delete the application from ' + name + '? This cannot be undone.' +
            (application.member ? ' The member record already created from it is left in place.' : ''));
        dlg.result.then(function () {
            $http.delete('/api/team-applications/' + application._id).then(function () {
                $scope.applications = $scope.applications.filter(function (a) { return a._id !== application._id; });
                loadApplications();
            }, function (res) {
                dialogs.error('Delete failed', (res.data && res.data.error) || 'Failed to delete application.');
            });
        });
    };

    // --- display helpers ---

    $scope.fullname = function (application) {
        return application.firstname + ' ' + application.lastname;
    };

    $scope.ageOf = function (application) {
        if (!application.dateofbirth) return null;
        var dob = new Date(application.dateofbirth);
        var now = new Date();
        var age = now.getUTCFullYear() - dob.getUTCFullYear();
        var monthDiff = now.getUTCMonth() - dob.getUTCMonth();
        if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < dob.getUTCDate())) age--;
        return age;
    };

    $scope.centisToString = function (cs) {
        if (!cs) return '—';
        var totalSec = Math.floor(cs / 100);
        var h = Math.floor(totalSec / 3600);
        var m = Math.floor((totalSec % 3600) / 60);
        var s = totalSec % 60;
        function pad(n) { return String(n).padStart(2, '0'); }
        if (h > 0) return h + ':' + pad(m) + ':' + pad(s);
        return m + ':' + pad(s);
    };

}]);

angular.module('mcrrcApp.admin').controller('ApplicationApproveModalController', ['$scope', '$http', '$uibModalInstance', 'application', function ($scope, $http, $uibModalInstance, application) {

    $scope.application = application;
    $scope.matches = [];
    // Wrapped in an object on purpose: the radios live inside ng-if/ng-repeat child
    // scopes, and binding a bare primitive would be shadowed rather than written back.
    $scope.selection = { choice: null };   // an existing member _id, or 'new'
    $scope.saving = false;
    $scope.loading = true;
    $scope.error = null;

    // Look for an existing member with the same name before approving — a returning
    // runner should keep their old record rather than get a duplicate one.
    $http.get('/api/team-applications/' + application._id + '/member-matches').then(function (res) {
        $scope.matches = res.data.matches || [];
        // Default to the safer option: only link when the captain says so.
        $scope.selection.choice = $scope.matches.length ? null : 'new';
    }, function () {
        $scope.matches = [];
        $scope.selection.choice = 'new';
    }).finally(function () {
        $scope.loading = false;
    });

    // Flag a date-of-birth mismatch — the strongest hint that it's a different person
    $scope.sameDob = function (member) {
        if (!member.dateofbirth || !application.dateofbirth) return true;
        return new Date(member.dateofbirth).toISOString().split('T')[0] ===
            new Date(application.dateofbirth).toISOString().split('T')[0];
    };

    $scope.confirm = function () {
        $scope.error = null;
        if (!$scope.selection.choice) {
            $scope.error = 'Please choose whether this is a returning member or a new one.';
            return;
        }
        $scope.saving = true;
        var payload = $scope.selection.choice === 'new' ? {} : { existingMemberId: $scope.selection.choice };
        $http.post('/api/team-applications/' + application._id + '/approve', payload).then(function (res) {
            $uibModalInstance.close(res.data);
        }, function (res) {
            $scope.error = (res.data && res.data.error) || 'Failed to approve application.';
        }).finally(function () {
            $scope.saving = false;
        });
    };

    $scope.cancel = function () {
        $uibModalInstance.dismiss('cancel');
    };

}]);

angular.module('mcrrcApp.admin').controller('ApplicationRejectModalController', ['$scope', '$http', '$uibModalInstance', 'application', 'minAgeGrade', function ($scope, $http, $uibModalInstance, application, minAgeGrade) {

    $scope.application = application;
    $scope.minAgeGrade = minAgeGrade;
    // Object wrapper so the binding survives any child scope in the template
    $scope.form = { notes: '' };
    $scope.saving = false;
    $scope.error = null;

    $scope.confirm = function () {
        $scope.error = null;
        $scope.saving = true;
        $http.post('/api/team-applications/' + application._id + '/reject', { notes: $scope.form.notes }).then(function (res) {
            $uibModalInstance.close(res.data);
        }, function (res) {
            $scope.error = (res.data && res.data.error) || 'Failed to reject application.';
        }).finally(function () {
            $scope.saving = false;
        });
    };

    $scope.cancel = function () {
        $uibModalInstance.dismiss('cancel');
    };

}]);

angular.module('mcrrcApp.admin').controller('ApplicationEmailModalController', ['$scope', '$http', '$uibModalInstance', 'application', 'type', function ($scope, $http, $uibModalInstance, application, type) {

    $scope.application = application;
    $scope.type = type;
    // Object wrapper for the same reason as the approve dialog — the tabs live inside
    // an ng-if child scope. Opens on the preview: most emails go out as-is.
    $scope.view = { tab: 'preview' };
    $scope.loading = true;
    $scope.sending = false;
    $scope.error = null;
    $scope.previouslySentAt = null;
    $scope.copy = null;   // { mode: 'Cc'|'Bcc', address } — set from the server config
    $scope.email = { subject: '', body: '' };

    $http.get('/api/team-applications/' + application._id + '/email-template', { params: { type: type } }).then(function (res) {
        $scope.email.subject = res.data.subject;
        $scope.email.body = res.data.body;
        $scope.previouslySentAt = res.data.previouslySentAt || null;
        $scope.copy = res.data.copy || null;
    }, function (res) {
        $scope.error = (res.data && res.data.error) || 'Could not load the email template.';
    }).finally(function () {
        $scope.loading = false;
    });

    $scope.send = function () {
        $scope.error = null;
        if (!$scope.email.subject.trim() || !$scope.email.body.trim()) {
            $scope.error = 'The email needs both a subject and a message.';
            return;
        }
        $scope.sending = true;
        $http.post('/api/team-applications/' + application._id + '/send-email', {
            type: type,
            subject: $scope.email.subject,
            body: $scope.email.body
        }).then(function (res) {
            $uibModalInstance.close(res.data.application);
        }, function (res) {
            $scope.error = (res.data && res.data.error) || 'Failed to send the email.';
        }).finally(function () {
            $scope.sending = false;
        });
    };

    // Signal only: tick (or untick) the step without sending anything, for when
    // the invite went out some other way.
    $scope.setSignalDone = function (value) {
        $scope.error = null;
        $scope.sending = true;
        $http.put('/api/team-applications/' + application._id + '/flags/signal', { value: value }).then(function (res) {
            $uibModalInstance.close(res.data.application);
        }, function (res) {
            $scope.error = (res.data && res.data.error) || 'Failed to update the application.';
        }).finally(function () {
            $scope.sending = false;
        });
    };

    $scope.cancel = function () {
        $uibModalInstance.dismiss('cancel');
    };

}]);


angular.module('mcrrcApp.admin').controller('EmailTemplateModalController', ['$scope', '$http', '$uibModalInstance', '$timeout', function ($scope, $http, $uibModalInstance, $timeout) {

    // Tabs sit inside an ng-if, so the flag lives on an object rather than
    // directly on the scope — same reason as the send-email dialog.
    $scope.view = { tab: 'edit' };
    $scope.loading = true;
    $scope.saving = false;
    $scope.previewLoading = false;
    $scope.error = null;
    $scope.saved = null;
    $scope.templates = [];
    $scope.placeholders = [];
    $scope.current = null;
    $scope.draft = { subject: '', body: '' };
    $scope.preview = { subject: '', body: '', sampleApplicant: '', unknownTokens: [] };

    $http.get('/api/email-templates').then(function (res) {
        $scope.templates = res.data.templates || [];
        $scope.placeholders = res.data.placeholders || [];
        if ($scope.templates.length) $scope.selectTemplate($scope.templates[0]);
    }, function (res) {
        $scope.error = (res.data && res.data.error) || 'Could not load the templates.';
    }).finally(function () {
        $scope.loading = false;
    });

    $scope.selectTemplate = function (template) {
        $scope.current = template;
        $scope.draft = { subject: template.subject, body: template.body };
        $scope.view.tab = 'edit';
        $scope.saved = null;
        $scope.error = null;
        $scope.preview = { subject: '', body: '', sampleApplicant: '', unknownTokens: [] };
    };

    $scope.isDirty = function () {
        if (!$scope.current) return false;
        return $scope.draft.subject !== $scope.current.subject ||
            $scope.draft.body !== $scope.current.body;
    };

    $scope.onDraftChange = function () {
        $scope.saved = null;
        // A stale preview next to edited source is worse than no preview
        if ($scope.view.tab === 'preview') $scope.refreshPreview();
    };

    // Rendered by the server, by the same code that runs at send time, so what
    // is shown here is what the applicant receives.
    $scope.refreshPreview = function () {
        if (!$scope.current) return;
        $scope.previewLoading = true;
        $http.post('/api/email-templates/' + $scope.current.type + '/preview', {
            subject: $scope.draft.subject,
            body: $scope.draft.body
        }).then(function (res) {
            $scope.preview = {
                subject: res.data.subject,
                body: res.data.body,
                sampleApplicant: res.data.sampleApplicant,
                unknownTokens: res.data.unknownTokens || []
            };
        }, function (res) {
            $scope.error = (res.data && res.data.error) || 'Could not render the preview.';
        }).finally(function () {
            $scope.previewLoading = false;
        });
    };

    $scope.showPreview = function () {
        $scope.view.tab = 'preview';
        $scope.refreshPreview();
    };

    // Drop a placeholder in at the cursor, so it lands where the captain is
    // typing rather than at the end of the message.
    $scope.insertPlaceholder = function (token) {
        var text = '{{' + token + '}}';
        var field = document.getElementById('et-body');
        if (!field || $scope.view.tab !== 'edit') {
            $scope.draft.body = ($scope.draft.body || '') + text;
            $scope.onDraftChange();
            return;
        }
        var start = field.selectionStart;
        var end = field.selectionEnd;
        var body = $scope.draft.body || '';
        $scope.draft.body = body.slice(0, start) + text + body.slice(end);
        $scope.onDraftChange();
        $timeout(function () {
            field.focus();
            field.selectionStart = field.selectionEnd = start + text.length;
        });
    };

    function applySaved(template, message) {
        // Replace the entry in the list so the "edited" marker and the dirty
        // check both follow what is now stored.
        for (var i = 0; i < $scope.templates.length; i++) {
            if ($scope.templates[i].key === template.key) {
                $scope.templates[i] = template;
                break;
            }
        }
        $scope.current = template;
        $scope.draft = { subject: template.subject, body: template.body };
        $scope.saved = message;
    }

    $scope.save = function () {
        if (!$scope.current) return;
        $scope.error = null;
        $scope.saved = null;
        $scope.saving = true;
        $http.put('/api/email-templates/' + $scope.current.type, {
            subject: $scope.draft.subject,
            body: $scope.draft.body
        }).then(function (res) {
            applySaved(res.data, 'Template saved. New ' + res.data.type + ' emails will use it.');
        }, function (res) {
            $scope.error = (res.data && res.data.error) || 'Could not save the template.';
        }).finally(function () {
            $scope.saving = false;
        });
    };

    $scope.resetTemplate = function () {
        if (!$scope.current || !$scope.current.isCustom) return;
        if (!confirm('Discard the edited ' + $scope.current.type + ' template and go back to the built-in wording?')) return;
        $scope.error = null;
        $scope.saved = null;
        $scope.saving = true;
        $http.delete('/api/email-templates/' + $scope.current.type).then(function (res) {
            applySaved(res.data, 'Back to the built-in template.');
        }, function (res) {
            $scope.error = (res.data && res.data.error) || 'Could not reset the template.';
        }).finally(function () {
            $scope.saving = false;
        });
    };

    $scope.cancel = function () {
        $uibModalInstance.dismiss('cancel');
    };

}]);
