// Event cell for volunteer job tables: a link to the race page when the job
// was at a race, plain text otherwise.
angular.module('mcrrcApp').directive('volunteerEventName', function () {
    return {
        restrict: 'E',
        scope: {
            job: '='
        },
        template:
            '<a ng-if="job.race && job.race._id" ui-sref="/races({ raceId: job.race._id })"' +
            '  title="Open race">{{job.eventName}}</a>' +
            '<span ng-if="!job.race || !job.race._id">{{job.eventName}}</span>'
    };
});
