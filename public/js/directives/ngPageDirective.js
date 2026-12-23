// A page moved to Angular (docs/ANGULAR_MIGRATION.md):
//   template: '<ng-page page="race-types"></ng-page>'
// Downloads Angular the first time one is opened, has it draw the page in
// here, and removes it when the visitor leaves. `site` is all that Angular
// uses of AngularJS: ng/site/site.ts describes it, and the two must agree.
angular.module('mcrrcApp').directive('ngPage', ['$http', '$rootScope', '$exceptionHandler', 'AuthService', 'NotificationService', function($http, $rootScope, $exceptionHandler, AuthService, NotificationService) {
    var site = {
        request: function(method, url, options) {
            return $http(angular.extend({ method: method, url: url }, options)).then(function(response) {
                return response.data;
            });
        },
        watchUser: function(callback) {
            $rootScope.$watch(AuthService.isLoggedIn, function(user) { callback(user || null); });
        },
        // (called outside a digest)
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
