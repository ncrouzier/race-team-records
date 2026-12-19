// The team requirements (config/teamRequirements.js, bundled as the global
// `teamRequirements`): standardFor, evaluate, check, describe...
angular.module('mcrrcApp').constant('TEAM_REQUIREMENTS', teamRequirements);

angular.module('mcrrcApp').factory('TeamRequirementsConfig', ['TEAM_REQUIREMENTS', function (TEAM_REQUIREMENTS) {
    return TEAM_REQUIREMENTS;
}]);
