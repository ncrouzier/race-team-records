angular.module('mcrrcApp.members').factory('MembersService', ['Restangular', '$q', 'DexieService', 'DataCacheService', function (Restangular, $q, DexieService, DataCacheService) {
    var factory = {};
    var members = Restangular.all('members');

    // =====================================
    // MEMBERS API CALLS ===================
    // =====================================

    //retrieve members
    factory.getMembers = function (params) {
        return members.getList(params).then(function (members) {
            return members;
        });
    };

    // Members, kept in this browser like the race list: answered at once from
    // the copy here, replaced in the background when members change
    // (DataCacheService). One copy per query: pages ask for different
    // fields, filters and orders, which only the server applies.
    var memberLists = {};
    // Every member (past ones too), without the heavy bio / personal bests,
    // with the URL of each one's profile thumbnail (profileThumbUrl,
    // versioned: the browser keeps each photo until it changes). One cached
    // list shared by the members page (which filters it by status itself)
    // and by every avatar on the site (MemberThumbsService).
    var ALL_MEMBERS_WITH_THUMBS = { select: '-bio -personalBests +profileThumb' };
    factory.getAllMembersWithThumbs = function () {
        return factory.getMembersWithCacheSupport(ALL_MEMBERS_WITH_THUMBS);
    };

    factory.getMembersWithCacheSupport = function (params) {
        var key = JSON.stringify(params || {});
        if (!memberLists[key]) {
            memberLists[key] = DataCacheService.create({
                name: 'members:' + key,
                stampFields: DataCacheService.MEMBER_DATA,
                readStore: function () {
                    return $q.when(DexieService.open()).then(function () {
                        return DexieService.members.get(key);
                    }).then(function (stored) {
                        if (!stored || !stored.data) return null;
                        return {
                            stamp: stored.stamp,
                            data: Restangular.restangularizeCollection(null, JSON.parse(stored.data), 'members', true)
                        };
                    });
                },
                writeStore: function (entry) {
                    return $q.when(DexieService.members.put({ params: key, stamp: entry.stamp, data: JSON.stringify(entry.data) }));
                },
                fetchFresh: function () {
                    return members.getList(params);
                }
            });
        }
        return memberLists[key].get();
    };

    //retrieve a member by id
    factory.getMember = function (id) {
        return Restangular.one('members', id).get().then(
            function (member) {
                return member;
            },
            function (res) {
                console.log('Error: ' + res.status);
            });
    };

    factory.getParticipation = function (params) {
        return Restangular.one('stats/participation').get(params).then(function (results) {
            return results;
        });

    };

    // Volunteering stats for one year (YYYY) or all time ('all'); logged-in
    // users only, so a 401 here means the session has ended.
    factory.getVolunteeringStats = function (year) {
        return Restangular.one('stats/volunteering').get({ year: year || 'all' }).then(function (stats) {
            return stats.plain ? stats.plain() : stats;
        });
    };

    return factory;

}]);
