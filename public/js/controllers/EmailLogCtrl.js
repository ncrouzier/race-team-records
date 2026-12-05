// The Email Log page (/email-log): the emails the site sent, newest first.
// Captains see the ones about their duties (team applications, comp race
// forms), admins all of them; the server decides (app/emailLogRoutes.js).
// The filters live in the URL, so a filtered list can be linked to.
angular.module('mcrrcApp.admin').controller('EmailLogController', ['$scope', '$http', '$state', '$stateParams', '$uibModal', 'AuthService',
    function ($scope, $http, $state, $stateParams, $uibModal, AuthService) {

        $scope.authService = AuthService;
        $scope.$watch('authService.isLoggedIn()', function (user) {
            $scope.user = user;
        });

        $scope.STATUSES = [
            { key: 'sent', label: 'Sent' },
            { key: 'failed', label: 'Failed' },
            { key: 'off', label: 'Not sent (email off)' }
        ];
        $scope.kinds = [];
        $scope.emails = [];
        $scope.total = 0;
        $scope.loading = true;
        $scope.error = '';

        function fromDay(text) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(text || '')) return null;
            var parts = text.split('-').map(Number);
            return new Date(parts[0], parts[1] - 1, parts[2]);
        }

        function toDay(date) {
            if (!date || isNaN(date.getTime())) return null;
            var pad = function (n) { return (n < 10 ? '0' : '') + n; };
            return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
        }

        $scope.filters = {
            kind: $stateParams.kind || '',
            status: $stateParams.status || '',
            from: fromDay($stateParams.from),
            to: fromDay($stateParams.to),
            q: $stateParams.q || ''
        };
        $scope.page = Math.max(1, parseInt($stateParams.page, 10) || 1);

        function params() {
            var f = $scope.filters;
            return {
                kind: f.kind || null,
                status: f.status || null,
                from: toDay(f.from),
                to: toDay(f.to),
                q: f.q || null,
                page: $scope.page > 1 ? String($scope.page) : null
            };
        }

        $scope.load = function () {
            var p = params();
            // The URL follows, replacing the history entry
            $state.go('/email-log', p, { location: 'replace' });
            $scope.loading = true;
            $http.get('/api/email-logs', { params: p }).then(function (res) {
                $scope.emails = res.data.emails;
                $scope.total = res.data.total;
                $scope.pageSize = res.data.pageSize;
                $scope.pages = Math.max(1, Math.ceil(res.data.total / res.data.pageSize));
                $scope.kinds = res.data.kinds;
                $scope.error = '';
            }, function () {
                $scope.error = 'Could not load the email log.';
            }).finally(function () {
                $scope.loading = false;
            });
        };

        // Any filter change starts again from the first page
        $scope.filtersChanged = function () {
            $scope.page = 1;
            $scope.load();
        };

        $scope.hasFilters = function () {
            var f = $scope.filters;
            return !!(f.kind || f.status || f.from || f.to || f.q);
        };

        $scope.clearFilters = function () {
            $scope.filters = { kind: '', status: '', from: null, to: null, q: '' };
            $scope.filtersChanged();
        };

        $scope.goToPage = function (page) {
            if (page < 1 || page > $scope.pages) return;
            $scope.page = page;
            $scope.load();
        };

        var kindLabels = {};
        $scope.$watch('kinds', function (kinds) {
            kindLabels = {};
            (kinds || []).forEach(function (k) { kindLabels[k.kind] = k.label; });
        });
        $scope.kindLabel = function (kind) {
            return kindLabels[kind] || kind;
        };

        $scope.recipients = function (email) {
            return (email.to || []).map(function (a) { return a.name ? a.name + ' <' + a.address + '>' : a.address; }).join(', ');
        };

        $scope.open = function (email) {
            $uibModal.open({
                templateUrl: 'views/modals/emailLogModal.html',
                controller: 'EmailLogModalController',
                size: 'lg',
                windowClass: 'email-log-modal',
                resolve: {
                    summary: function () { return email; },
                    kindLabel: function () { return $scope.kindLabel(email.kind); }
                }
            });
        };

        $scope.load();
    }]);

// One email in full: who it went to, its status, what it is about, and the
// email itself (HTML in a sandboxed frame, or the plain text)
angular.module('mcrrcApp.admin').controller('EmailLogModalController', ['$scope', '$http', '$state', '$uibModalInstance', 'summary', 'kindLabel',
    function ($scope, $http, $state, $uibModalInstance, summary, kindLabel) {
        $scope.email = summary;
        $scope.kindLabel = kindLabel;
        $scope.loading = true;
        $http.get('/api/email-logs/' + summary._id).then(function (res) {
            $scope.email = res.data;
        }, function () {
            $scope.error = 'Could not load this email.';
        }).finally(function () {
            $scope.loading = false;
        });

        $scope.addresses = function (list) {
            return (list || []).map(function (a) { return a.name ? a.name + ' <' + a.address + '>' : a.address; }).join(', ');
        };

        // The page an email is about, when there is one to open
        $scope.aboutLink = function (about) {
            if (!about || !about.type) return null;
            switch (about.type) {
                case 'teamapplication': return { state: '/applications', params: {} };
                case 'compraceform': return { state: '/comp-race-forms/detail', params: { formId: about.id } };
                case 'user': return { state: '/users', params: {} };
                case 'resultsubmission': return { state: '/result-submissions', params: {} };
                case 'volunteersubmission': return { state: '/volunteer-submissions', params: {} };
                case 'correctionrequest': return { state: '/corrections', params: {} };
                default: return null;
            }
        };

        $scope.openAbout = function (about) {
            var link = $scope.aboutLink(about);
            if (!link) return;
            $uibModalInstance.dismiss();
            $state.go(link.state, link.params);
        };

        $scope.close = function () {
            $uibModalInstance.dismiss();
        };
    }]);

// <iframe email-frame="html">: an email's HTML, shown as the recipient's mail
// app would, in a sandbox: no scripts run, links open in a new tab. As tall
// as its content.
angular.module('mcrrcApp.admin').directive('emailFrame', function () {
    return {
        restrict: 'A',
        scope: { html: '=emailFrame' },
        link: function (scope, element) {
            var frame = element[0];
            // Scripts stay off; same origin only so the height can be read
            frame.setAttribute('sandbox', 'allow-same-origin allow-popups allow-popups-to-escape-sandbox');
            function fit() {
                try {
                    var doc = frame.contentDocument;
                    if (doc && doc.body) frame.style.height = (doc.documentElement.scrollHeight + 4) + 'px';
                } catch (e) { /* left at its CSS height */ }
            }
            frame.addEventListener('load', fit);
            scope.$watch('html', function (html) {
                frame.srcdoc = '<!doctype html><html><head><meta charset="utf-8"><base target="_blank">' +
                    '<style>body{margin:0;padding:12px 14px;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#333;word-wrap:break-word}' +
                    'a{color:#008cba}img{max-width:100%}</style></head><body>' + (html || '') + '</body></html>';
            });
        }
    };
});
