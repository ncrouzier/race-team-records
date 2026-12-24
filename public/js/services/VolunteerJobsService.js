angular.module('mcrrcApp.results').factory('VolunteerJobsService', ['Restangular', '$q', 'DexieService', 'DataCacheService', function (Restangular, $q, DexieService, DataCacheService) {

    var factory = {};
    var volunteerjobs = Restangular.all('volunteerjobs');

    // =====================================
    // API CALLS ============================

    // Every volunteer job, newest first (public, like the volunteering stats):
    // answered at once from the copy this browser keeps, which is replaced in
    // the background when the jobs change (DataCacheService)
    var allJobs = DataCacheService.create({
        name: 'volunteerjobs',
        stampFields: ['volunteerJobUpdate'],
        readStore: function () {
            return $q.when(DexieService.open()).then(function () {
                return DexieService.volunteerjobs.get('all');
            }).then(function (stored) {
                if (!stored || !stored.data) return null;
                return {
                    stamp: DataCacheService.stampOf(JSON.parse(stored.date)),
                    data: Restangular.restangularizeCollection(null, JSON.parse(stored.data), 'volunteerjobs', true)
                };
            });
        },
        writeStore: function (entry) {
            return $q.when(DexieService.volunteerjobs.put({
                instance: 'all', date: JSON.stringify(entry.stamp), data: JSON.stringify(entry.data)
            }));
        },
        fetchFresh: function () {
            return volunteerjobs.getList({ sort: '-jobDate' });
        }
    });

    factory.getVolunteerJobsWithCacheSupport = function () {
        return allJobs.get();
    };

    return factory;
}]);
