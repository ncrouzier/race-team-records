// A page moved to Angular (docs/ANGULAR_MIGRATION.md):
//   template: '<ng-page page="race-types"></ng-page>'
// Downloads Angular the first time one is opened, has it draw the page in
// here, and removes it when the visitor leaves.
angular.module('mcrrcApp').directive('ngPage', ['$exceptionHandler', 'ngSite', function($exceptionHandler, ngSite) {
    return {
        restrict: 'E',
        link: function(scope, element, attrs) {
            var remove = null, gone = false;
            ngSite.titleFor(scope);
            // The browser tests wait for this class to go (tests/browser/fixtures.js)
            element.css('display', 'block').addClass('ng-page-loading');

            ngSite.mount(attrs.page, element[0]).then(function(removePage) {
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
                ngSite.titleFor(null, scope);
                if (remove) remove();
            });
        }
    };
}]);
