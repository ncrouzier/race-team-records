// A page moved to Angular (docs/ANGULAR_MIGRATION.md):
//   template: '<ng-page page="race-types"></ng-page>'
// Downloads Angular the first time one is opened, has it draw the page in
// here, and removes it when the visitor leaves. `site` is all that Angular
// uses of AngularJS: ng/site/site.ts describes it, and the two must agree.
angular.module('mcrrcApp').directive('ngPage', ['$http', '$q', '$rootScope', '$exceptionHandler', '$state', '$location', '$transitions', 'AuthService', 'NotificationService', 'Analytics', 'MembersService', 'VolunteerJobsService', 'ResultsService', 'SeriesService', 'MemberThumbsService', 'PageTitleService', 'ResultDetailService', 'CorrectionService', '$compile', function($http, $q, $rootScope, $exceptionHandler, $state, $location, $transitions, AuthService, NotificationService, Analytics, MembersService, VolunteerJobsService, ResultsService, SeriesService, MemberThumbsService, PageTitleService, ResultDetailService, CorrectionService, $compile) {
    var cachedLists = {
        members: function() { return MembersService.getMembersWithCacheSupport({}); },
        membersWithAwards: function() { return MembersService.getMembersWithCacheSupport({ select: 'firstname lastname username achievements sex pictureLink' }); },
        membersWithPhotos: function() { return MembersService.getAllMembersWithThumbs(); },
        volunteerJobs: function() { return VolunteerJobsService.getVolunteerJobsWithCacheSupport(); },
        // (not copied below: the full list, shared by every page)
        races: function() { return ResultsService.getRaceResultsWithCacheSupport({}); }
    };

    // A form of AngularJS's, opened from outside it: what was saved, or null
    function form(open) {
        return $q.when().then(open).then(function(saved) { return idsOf(saved); }, function() { return null; });
    }
    function idsOf(saved) {
        return saved && saved._id ? { _id: saved._id, race: saved.race && (saved.race._id || saved.race) } : null;
    }

    // Not in the middle of a move to another page, which it would stop
    function changeParams(params, options, page) {
        if ($state.transition) return $state.transition.promise.finally(function() { changeParams(params, options, page); }).catch(angular.noop);
        if ($state.current.name === page) $state.go('.', params, options);
    }

    // A directive drawn in an element of Angular's
    function part(html, element, values) {
        var scope = angular.extend($rootScope.$new(true), values);
        angular.element(element).append($compile(html)(scope));
        return {
            show: function(changes) { scope.$evalAsync(function() { angular.extend(scope, changes); }); },
            remove: function() { scope.$destroy(); }
        };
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
            return cachedLists[list]().then(function(rows) { return list === 'races' ? rows : rows.plain(); });
        },
        watchUnseen: function(callback) {
            return $rootScope.$watch('unseenActivityCount', function(count) { callback(count || 0); });
        },
        setUnseen: function(count) {
            $rootScope.$evalAsync(function() { $rootScope.unseenActivityCount = count; });
        },
        editResult: function(id, request) {
            return form(function() { return ResultsService.retrieveResultForEdit({ _id: id }, { request: request }); });
        },
        editRace: function(id, request) {
            return form(function() { return ResultsService.showEditRaceModal({ _id: id }, { request: request }); });
        },
        addResult: function(submission) {
            return form(function() { return ResultsService.showAddResultFromSubmission(submission); });
        },
        addResultLike: function(id) {
            var added = false;
            function count(saved) { added = added || !!saved; }
            // ("Save and add another" keeps the form open)
            return $q.when().then(function() { return ResultsService.showAddResultModal({ _id: id }, count); })
                .then(count, angular.noop).then(function() { return added; });
        },
        suggestCorrection: function(status) {
            return $q.when().then(function() { return CorrectionService.openRequestModal(status); }).catch(function() { return null; });
        },
        addResults: function(likeId, added) {
            function tell(saved) { if (saved) added(idsOf(saved)); }
            return $q.when().then(function() { return ResultsService.showAddResultModal(likeId ? { _id: likeId } : null, tell); }).then(tell, angular.noop);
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
        podium: function(element) {
            var podium = part('<age-podium percent="percent" sex="sex"></age-podium>', element, { percent: null, sex: null });
            return { show: function(percent, sex) { podium.show({ percent: percent, sex: sex }); }, remove: podium.remove };
        },
        weatherMap: function(element, picked) {
            var map = part('<weather-map weather="weather" on-pick="picked(lat, lon)"></weather-map>', element, { weather: null, picked: picked });
            return { show: function(weather) { map.show({ weather: weather }); }, remove: map.remove };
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

    return {
        restrict: 'E',
        link: function(scope, element, attrs) {
            var remove = null, gone = false;
            titleScope = scope;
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
                if (titleScope === scope) titleScope = null;
                if (remove) remove();
            });
        }
    };
}]);
