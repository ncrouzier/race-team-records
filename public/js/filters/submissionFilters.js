// A runner's submission, shown above the result form it fills in
// (views/templates/submissionReference.html)

// {{ submission | submissionRunner }}: the member, or the name they typed
angular.module('mcrrcApp').filter('submissionRunner', function () {
    return function (submission) {
        return submission ? window.ResultSubmissions.runnerName(submission) : '';
    };
});

// {{ submission | submissionDistance }}: "10k (road)", or the runner's words
angular.module('mcrrcApp').filter('submissionDistance', function () {
    return function (submission) {
        return submission ? window.ResultSubmissions.distanceLabel(submission) : '';
    };
});

// {{ centiseconds | submissionTime }}: "35:54", "1:25:00", "4:52.31"
angular.module('mcrrcApp').filter('submissionTime', function () {
    return function (cs) {
        return window.ResultSubmissions.formatTime(cs);
    };
});
