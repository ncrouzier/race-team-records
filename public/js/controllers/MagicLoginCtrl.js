angular.module('mcrrcApp.authentication').controller('MagicLoginController', ['$scope', '$http', '$location', '$stateParams', 'AuthService', 'Analytics', function ($scope, $http, $location, $stateParams, AuthService, Analytics) {

    // Deliberately does NOT auto-submit on load — the token is single-use, and
    // an email-security link scanner that pre-fetches this page would burn it
    // before the real user clicks. Logging in requires an explicit click.
    $scope.token = $stateParams.token;
    $scope.working = false;
    $scope.failed = false;
    $scope.message = '';
    // Carried through to the "request a new link" fallback so an expired
    // link doesn't strand the user away from wherever they started.
    $scope.returnTo = $location.search().returnTo || '';

    $scope.completeLogin = function () {
        $scope.working = true;
        $http.post('/api/login/magic/' + $scope.token).then(function (response) {
            var data = response.data;
            AuthService.setUser(data.user);
            var returnTo = $location.search().returnTo;
            // Only a path on this site: the same rule the server applies when
            // it builds the emailed link, but the address can be edited since
            Analytics.eventThen('login', { method: 'email_link' }, function () {
                window.location.href = returnPath.isSafe(returnTo) ? returnTo : '/';
            });
        }, function (response) {
            var data = response.data;
            $scope.working = false;
            $scope.failed = true;
            $scope.message = (data && data.message) || 'This login link is invalid or has expired.';
        });
    };

}]);
