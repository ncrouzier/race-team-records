// Racing Stats tab: loyalty and course ratings across every race series
// (app/raceSeriesStats.js teamSeriesStats). Inside StatsController's page, so
// `user` (for highlighting your own rows) comes from there.
angular.module('mcrrcApp.results').controller('TeamSeriesStatsController', ['$scope', 'SeriesService',
    function ($scope, SeriesService) {

    $scope.courseView = 'fastest';
    // Each panel has its own "leave out parkruns"
    $scope.seriesFilter = { loyaltyNoParkrun: false, courseNoParkrun: false, recordNoParkrun: false };
    $scope.openRecords = {};
    $scope.recordSex = 'all';

    $scope.setRecordSex = function (sex) {
        $scope.recordSex = sex;
    };


    // The stats with and without parkruns, each fetched once, when first needed
    var loaded = {};
    var loading = {};
    function variant(noParkrun) {
        var key = noParkrun ? 'exclude' : 'include';
        if (!loaded[key] && !loading[key]) {
            loading[key] = true;
            SeriesService.getTeamStats(noParkrun).then(function (stats) {
                // Each holder's first few races, as one line
                ['all', 'men', 'women'].forEach(function (list) {
                    stats.recordHolders[list].forEach(function (h) {
                        h.preview = h.records.slice(0, 3).map(function (r) { return r.series.name; }).join(', ');
                    });
                });
                loaded[key] = stats;
            }, function () {
                $scope.seriesStatsError = true;
            });
        }
        return loaded[key] || null;
    }

    $scope.loyaltyStats = function () {
        return variant($scope.seriesFilter.loyaltyNoParkrun);
    };

    $scope.courseStats = function () {
        return variant($scope.seriesFilter.courseNoParkrun);
    };

    $scope.recordStats = function () {
        return variant($scope.seriesFilter.recordNoParkrun);
    };

    $scope.toggleRecords = function (row) {
        $scope.openRecords[row.member._id] = !$scope.openRecords[row.member._id];
    };

    // Club race participation follows the page's year (StatsController's
    // miscStats.year), each year fetched once
    var clubByYear = {};
    $scope.$watch('miscStats.year', function (year) {
        if (!year) return;
        var key = String(year);
        if (clubByYear[key]) {
            $scope.club = clubByYear[key];
            return;
        }
        $scope.club = null;
        SeriesService.getClubParticipation(year).then(function (club) {
            clubByYear[key] = club;
            if (String($scope.miscStats.year) === key) $scope.club = club;
        }, function () {
            $scope.clubError = true;
        });
    });

    $scope.setCourseView = function (view) {
        $scope.courseView = view;
    };

    $scope.signed = function (n) {
        return (n > 0 ? '+' : '') + n.toFixed(1);
    };
}]);
