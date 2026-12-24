// What AngularJS and the pages moved to Angular have of each other
// (docs/ANGULAR_MIGRATION.md). `site` is all that Angular uses of AngularJS:
// ng/site/site.ts describes it, and the two must agree.
angular.module('mcrrcApp').factory('ngSite', ['$http', '$rootScope', '$exceptionHandler', '$state', '$location', '$transitions', 'AuthService', 'NotificationService', 'Analytics', 'MembersService', 'VolunteerJobsService', 'ResultsService', 'SeriesService', 'MemberThumbsService', 'PageTitleService', 'ResultDetailService', function($http, $rootScope, $exceptionHandler, $state, $location, $transitions, AuthService, NotificationService, Analytics, MembersService, VolunteerJobsService, ResultsService, SeriesService, MemberThumbsService, PageTitleService, ResultDetailService) {
    var cachedLists = {
        members: function() { return MembersService.getMembersWithCacheSupport({}); },
        membersWithAwards: function() { return MembersService.getMembersWithCacheSupport({ select: 'firstname lastname username achievements sex pictureLink' }); },
        membersWithPhotos: function() { return MembersService.getAllMembersWithThumbs(); },
        volunteerJobs: function() { return VolunteerJobsService.getVolunteerJobsWithCacheSupport(); },
        // (neither copied below: every page shares them)
        races: function() { return ResultsService.getRaceResultsWithCacheSupport({}); },
        latestRaces: function() {
            // (from midnight, so that it is the same question all day)
            var from = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).setUTCHours(0, 0, 0, 0);
            return ResultsService.getRaceResultsWithCacheSupport({ filters: { dateFrom: from }, sort: '-racedate -order racename', type: 'last60' });
        }
    };

    // Not in the middle of a move to another page, which it would stop
    function changeParams(params, options, page) {
        if ($state.transition) return $state.transition.promise.finally(function() { changeParams(params, options, page); }).catch(angular.noop);
        if ($state.current.name === page) $state.go('.', params, options);
    }

    // What sets the title gives it back when this is destroyed: with the page
    var titleScope = null;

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
        setParams: function(params, replace) {
            var page = $state.current.name;
            $rootScope.$evalAsync(function() { changeParams(params, { location: replace ? 'replace' : true, custom: { byPage: true } }, page); });
        },
        watchParams: function(callback) {
            return $transitions.onSuccess({}, function(transition) {
                if (transition.to().name === transition.from().name && !transition.options().custom.byPage) callback();
            });
        },
        cached: function(list) {
            return cachedLists[list]().then(function(rows) { return list === 'races' || list === 'latestRaces' ? rows : rows.plain(); });
        },
        watchUnseen: function(callback) {
            return $rootScope.$watch('unseenActivityCount', function(count) { callback(count || 0); });
        },
        setUnseen: function(count) {
            $rootScope.$evalAsync(function() { $rootScope.unseenActivityCount = count; });
        },
        race: function(id, fresh) { return ResultsService.getRaceInfoById(id, { fresh: fresh }); },
        resultDetail: function(id) { return ResultDetailService.getDetail(id); },
        seriesOfRace: function(id) { return SeriesService.getForRace(id); },
        series: function() { return SeriesService.getList(); },
        oneSeries: function(id) { return SeriesService.getSeries(id); },
        teamSeriesStats: function(noParkruns) { return SeriesService.getTeamStats(noParkruns); },
        clubRaces: function(year) { return SeriesService.getClubParticipation(year); },
        photoOf: function(memberId) { return MemberThumbsService.get(memberId); },
        setTitle: function(title) {
            if (titleScope) PageTitleService.set(titleScope, title);
        },
        showBanner: function(banner) {
            $rootScope.$evalAsync(function() { $rootScope.$broadcast('banner:preview', banner); });
        },
        beforeLeaving: function(ask) {
            return $transitions.onStart({}, function(transition) {
                var answer = ask();
                if (!answer) return;
                answer.then(function(leave) {
                    if (leave) $rootScope.$evalAsync(function() { $state.go(transition.to().name, transition.params('to')); });
                });
                return false;
            });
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

    // Downloads Angular, the first time
    function load() {
        return import('/dist/ng/main.js').then(function() { return window.mcrrcAngular; });
    }

    return {
        // Draws a page in an element; resolves with what removes it
        mount: function(page, element) {
            return load().then(function(ng) { return ng.mount(page, element, site); });
        },
        // Whose title it is while a page is there (null: nobody's)
        titleFor: function(scope, was) {
            if (scope || titleScope === was) titleScope = scope;
        }
    };
}]);
