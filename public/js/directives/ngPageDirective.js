// A page moved to Angular (docs/ANGULAR_MIGRATION.md):
//   template: '<ng-page page="race-types"></ng-page>'
// Downloads Angular the first time one is opened, has it draw the page in
// here, and removes it when the visitor leaves. `site` is all that Angular
// uses of AngularJS: ng/site/site.ts describes it, and the two must agree.
angular.module('mcrrcApp').directive('ngPage', ['$http', '$rootScope', '$exceptionHandler', '$state', '$location', 'AuthService', 'NotificationService', 'Analytics', 'MembersService', 'VolunteerJobsService', function($http, $rootScope, $exceptionHandler, $state, $location, AuthService, NotificationService, Analytics, MembersService, VolunteerJobsService) {
    var cachedLists = {
        members: function() { return MembersService.getMembersWithCacheSupport({}); },
        volunteerJobs: function() { return VolunteerJobsService.getVolunteerJobsWithCacheSupport(); }
    };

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
        setParams: function(params) {
            $rootScope.$evalAsync(function() { $state.go('.', params); });
        },
        cached: function(list) {
            return cachedLists[list]().then(function(rows) { return rows.plain(); });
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
