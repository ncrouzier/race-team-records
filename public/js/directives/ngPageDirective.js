// A page moved to Angular (docs/ANGULAR_MIGRATION.md):
//   template: '<ng-page page="race-types"></ng-page>'
// Downloads Angular the first time one is opened, has it draw the page in
// here, and removes it when the visitor leaves. `site` is all that Angular
// uses of AngularJS: ng/site/site.ts describes it, and the two must agree.
angular.module('mcrrcApp').directive('ngPage', ['$http', '$q', '$rootScope', '$exceptionHandler', '$state', '$location', '$transitions', 'AuthService', 'NotificationService', 'Analytics', 'MembersService', 'VolunteerJobsService', 'ResultsService', function($http, $q, $rootScope, $exceptionHandler, $state, $location, $transitions, AuthService, NotificationService, Analytics, MembersService, VolunteerJobsService, ResultsService) {
    var cachedLists = {
        members: function() { return MembersService.getMembersWithCacheSupport({}); },
        volunteerJobs: function() { return VolunteerJobsService.getVolunteerJobsWithCacheSupport(); },
        // (not copied below: the full list, shared by every page)
        races: function() { return ResultsService.getRaceResultsWithCacheSupport({}); }
    };

    // A form of AngularJS's, opened from outside it: what was saved, or null
    function form(open) {
        return $q.when().then(open).then(function(saved) { return saved && saved._id ? { _id: saved._id } : null; }, function() { return null; });
    }

    var site = {
        request: function(method, url, options) {
            return $http(angular.extend({ method: method, url: url }, options)).then(function(response) {
                return response.data;
            });
        },
        watchUser: function(callback) {
            $rootScope.$watchGroup([AuthService.isLoggedIn, 'authResolved'], function(values) {
                callback(values[0] || null, !!values[1]);
            });
        },
        param: function(name) {
            return $state.params[name] || $location.search()[name] || null;
        },
        returnTo: function() {
            var path = $location.search().returnTo;
            return returnPath.isSafe(path) ? path : null;
        },
        // (called outside a digest, like notify)
        go: function(path) {
            $rootScope.$evalAsync(function() { $location.url(path); });
        },
        replaceWith: function(path) {
            $rootScope.$evalAsync(function() { $location.url(path).replace(); });
        },
        setParams: function(params, replace) {
            $rootScope.$evalAsync(function() { $state.go('.', params, replace ? { location: 'replace' } : {}); });
        },
        cached: function(list) {
            return cachedLists[list]().then(function(rows) { return list === 'races' ? rows : rows.plain(); });
        },
        watchUnseen: function(callback) {
            return $rootScope.$watch('unseenActivityCount', function(count) { callback(count || 0); });
        },
        setUnseen: function(count) {
            $rootScope.$evalAsync(function() { $rootScope.unseenActivityCount = count; });
        },
        editResult: function(id, request) {
            return form(function() { return ResultsService.retrieveResultForEdit({ _id: id }, { request: request }); });
        },
        editRace: function(id, request) {
            return form(function() { return ResultsService.showEditRaceModal({ _id: id }, { request: request }); });
        },
        addResult: function(submission) {
            return form(function() { return ResultsService.showAddResultFromSubmission(submission); });
        },
        showBanner: function(banner) {
            $rootScope.$evalAsync(function() { $rootScope.$broadcast('banner:preview', banner); });
        },
        beforeLeaving: function(ask) {
            return $transitions.onStart({}, function(transition) {
                var answer = ask();
                if (!answer) return;
                answer.then(function(leave) {
                    if (leave) $rootScope.$evalAsync(function() { $state.go(transition.to().name, transition.params('to')); });
                });
                return false;
            });
        },
        loggedIn: function(user, method, returnTo) {
            AuthService.setUser(user);
            Analytics.eventThen('login', { method: method }, function() {
                window.location.href = returnTo || '/';
            });
        },
        track: function(event, params) { Analytics.event(event, params); },
        notify: function(successful, text) {
            $rootScope.$evalAsync(function() { NotificationService.showNotifiction(successful, text); });
        },
        reportError: function(error) { $exceptionHandler(error); }
    };

    return {
        restrict: 'E',
        link: function(scope, element, attrs) {
            var remove = null, gone = false;
            // The browser tests wait for this class to go (tests/browser/fixtures.js)
            element.css('display', 'block').addClass('ng-page-loading');

            import('/dist/ng/main.js').then(function() {
                return gone ? null : window.mcrrcAngular.mount(attrs.page, element[0], site);
            }).then(function(removePage) {
                if (gone && removePage) removePage();
                else remove = removePage;
            }).catch(function(error) {
                // Most likely no connection, or a new version of the site put
                // online since this one was opened, with files of other names
                $exceptionHandler(error);
                if (!gone) element.html('<div class="alert alert-warning">This page could not be loaded. <a href="" onclick="location.reload(); return false">Reload it</a>.</div>');
            }).finally(function() {
                element.removeClass('ng-page-loading');
            });

            scope.$on('$destroy', function() {
                gone = true;
                if (remove) remove();
            });
        }
    };
}]);
