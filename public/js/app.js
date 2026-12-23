var app = angular.module('mcrrcApp', ['mcrrcApp.members', 'mcrrcApp.results', 'mcrrcApp.admin', 'mcrrcApp.authentication', 'mcrrcApp.tools', 'restangular', 'dialogs.main', 'ui.bootstrap', 'ui.select', 'ngSanitize', 'ui.router', 'appRoutes', 'angular-loading-bar', 'angularUtils.directives.dirPagination', 'LocalStorageModule','cgNotify']);

var membersModule = angular.module('mcrrcApp.members', []);
var resultsModule = angular.module('mcrrcApp.results', []);
var toolsModule = angular.module('mcrrcApp.tools', []);
var adminModule = angular.module('mcrrcApp.admin', []);
var authenticationModule = angular.module('mcrrcApp.authentication', []);

// JavaScript errors to Google Analytics as `exception` events, so problems
// seen by visitors (like the old "too much recursion") show up in GA. At most
// MAX_ERROR_EVENTS per page load, so one error in a loop cannot flood it.
// Angular's own errors come through $exceptionHandler; everything else
// (libraries, async functions that throw) through the window listeners.
var reportErrorToAnalytics = (function() {
    var MAX_ERROR_EVENTS = 5;
    var sent = 0;
    return function(error, source) {
        if (sent >= MAX_ERROR_EVENTS || typeof window.gtag !== 'function') return;
        sent++;
        var message = error && error.message ? error.message : String(error);
        window.gtag('event', 'exception', {
            description: message.slice(0, 150),
            source: source,
            fatal: false
        });
    };
})();

window.addEventListener('error', function(event) {
    reportErrorToAnalytics(event.error || event.message, 'window');
});
window.addEventListener('unhandledrejection', function(event) {
    reportErrorToAnalytics(event.reason, 'promise');
});

// Still logged to the console as before. Not through the Analytics service:
// it needs $timeout, which itself needs $exceptionHandler.
app.factory('$exceptionHandler', ['$log', function($log) {
    return function(exception, cause) {
        // A promise refused with nobody listening is not an error here: a
        // dialog cancelled, a request that failed. AngularJS passes those on
        // as this text; an error thrown in a .then() comes as the error itself
        // and is logged.
        if (typeof exception === 'string' && exception.indexOf('Possibly unhandled rejection: ') === 0) return;
        $log.error(exception, cause);
        reportErrorToAnalytics(exception, 'angular');
    };
}]);

app.config(function(paginationTemplateProvider) {
    paginationTemplateProvider.setPath('views/templates/dirPagination.tpl.html');
});

app.config(function(localStorageServiceProvider) {
    localStorageServiceProvider.setStorageType('localStorage');
    localStorageServiceProvider.setDefaultToCookie(false);
    localStorageServiceProvider.setPrefix('mcrrcApp');
});

// The server piggybacks the current unseen-activity-log count onto every
// /api/* response for a logged-in admin, as an X-Unseen-Activity-Count
// header (see server.js) — this interceptor is what actually keeps
// $rootScope.unseenActivityCount live from that, no matter which request
// happened to carry it.
app.config(['$httpProvider', function($httpProvider) {
    $httpProvider.interceptors.push(['$rootScope', function($rootScope) {
        return {
            response: function(response) {
                var header = response.headers('X-Unseen-Activity-Count');
                if (header !== null && header !== undefined) {
                    $rootScope.unseenActivityCount = parseInt(header, 10) || 0;
                }
                // Same mechanism: race series with suggestions waiting for review
                var pending = response.headers('X-Pending-Series-Count');
                if (pending !== null && pending !== undefined) {
                    $rootScope.pendingSeriesCount = parseInt(pending, 10) || 0;
                }
                // And members' correction requests waiting for an admin
                var corrections = response.headers('X-Pending-Corrections-Count');
                if (corrections !== null && corrections !== undefined) {
                    $rootScope.pendingCorrectionsCount = parseInt(corrections, 10) || 0;
                }
                // And results runners submitted, waiting to be added
                var submissions = response.headers('X-Pending-Submissions-Count');
                if (submissions !== null && submissions !== undefined) {
                    $rootScope.pendingSubmissionsCount = parseInt(submissions, 10) || 0;
                }
                // And volunteer jobs members submitted
                var volunteer = response.headers('X-Pending-Volunteer-Submissions-Count');
                if (volunteer !== null && volunteer !== undefined) {
                    $rootScope.pendingVolunteerSubmissionsCount = parseInt(volunteer, 10) || 0;
                }
                return response;
            }
        };
    }]);

    // A save went through: the cached data sets check whether it changed them
    // (DataCacheService). Not for requests that write nothing the caches hold.
    var NOT_EDITS = /(^|\/)api\/(heartbeat|login|logout|signup|forgot|reset|activitylogs|agegrade|extract)/;
    $httpProvider.interceptors.push(['$injector', function($injector) {
        return {
            response: function(response) {
                var config = response.config || {};
                if (config.method && config.method !== 'GET' && /(^|\/)api\//.test(config.url || '') &&
                    !NOT_EDITS.test(config.url)) {
                    $injector.get('DataCacheService').localEdit();
                }
                return response;
            }
        };
    }]);
}]);

app.run(['$http', '$rootScope', '$interval', '$q', 'AuthService', 'Restangular', '$transitions', 'ActivityLogService', 'Analytics', '$timeout', 'PageTitleService', function($http, $rootScope, $interval, $q, AuthService, Restangular, $transitions, ActivityLogService, Analytics, $timeout, PageTitleService) {
    Restangular.setBaseUrl('/api/');
    Restangular.setRestangularFields({
        id: "_id"
    });

    // Tooltips that matter on a phone (ranks, pace) open on hover where there
    // is a mouse, and on tap where there is not — a tap closes them again
    // when it lands elsewhere. Use as tooltip-trigger="$root.tapTooltipTrigger".
    var noHover = window.matchMedia && window.matchMedia('(hover: none)').matches;
    $rootScope.tapTooltipTrigger = noHover ? 'outsideClick' : 'mouseenter';
    $rootScope.noHover = noHover;

    // Lives on $rootScope (rather than a per-controller $scope) so the nav
    // badge and the Activity Log page itself share one live value — marking
    // logs as seen from either place clears the dot everywhere immediately.
    $rootScope.unseenActivityCount = 0;

    // The Admin tools dot's tooltip: what is waiting ("2 result submissions,
    // 1 correction request waiting")
    $rootScope.adminWaitingText = function () {
        var parts = [];
        function add(count, word) {
            if (count > 0) parts.push(count + ' ' + word + (count === 1 ? '' : 's'));
        }
        add($rootScope.pendingSubmissionsCount, 'result submission');
        add($rootScope.pendingVolunteerSubmissionsCount, 'volunteer submission');
        add($rootScope.pendingCorrectionsCount, 'correction request');
        // ("series" is its own plural)
        if ($rootScope.pendingSeriesCount > 0) parts.push($rootScope.pendingSeriesCount + ' race series');
        return parts.join(', ') + ' waiting';
    };

    // Something on an admin's to-do lists: the red dot on "Admin tools"
    // (desktop) and on "More" (phones). New activity log entries have their
    // own: on the username (desktop) and the Account tab (phones).
    $rootScope.adminWaiting = function () {
        return $rootScope.pendingSubmissionsCount > 0 || $rootScope.pendingVolunteerSubmissionsCount > 0 ||
            $rootScope.pendingCorrectionsCount > 0 || $rootScope.pendingSeriesCount > 0;
    };

    $rootScope.markActivityLogsSeen = function() {
        ActivityLogService.markAllSeen().then(function() {
            $rootScope.unseenActivityCount = 0;
            // The server has moved the last-seen cursor, so any page fetched
            // from now on comes back already marked seen — but rows already on
            // screen still carry unseen: true and would keep their highlight
            // until a reload. Tell the log page to clear them.
            $rootScope.$broadcast('activityLogsMarkedSeen');
        });
    };

    // Until this resolves nothing knows whether anyone is signed in, and a
    // template testing `!user` would briefly render its logged-out branch to a
    // logged-in visitor. Anything whose logged-out state is visibly different
    // should wait on authResolved rather than on user alone.
    $rootScope.authResolved = false;

    $http.get("/api/login").then(function(response) {
        var data = response.data;
        AuthService.setUser(data.user);
        $rootScope.authResolved = true;
    }, function() {
        $rootScope.authResolved = true;
    });

    // Pages for some roles only (a state's data.roles: the Participation and
    // Members stats, for admins and captains): anyone else goes to Racing
    // Stats. Waits for /api/login to say who is signed in, as a page opened
    // from its address arrives before that does.
    $transitions.onBefore({ to: function (state) { return !!(state.data && state.data.roles); } }, function (transition) {
        function decide() {
            var user = AuthService.isLoggedIn();
            var roles = transition.to().data.roles;
            return user && roles.indexOf(user.role) !== -1 ? true : transition.router.stateService.target('/stats/team');
        }
        if ($rootScope.authResolved) return decide();
        return $q(function (resolve) {
            var stop = $rootScope.$watch('authResolved', function (done) {
                if (!done) return;
                stop();
                resolve(decide());
            });
        });
    });

    function pingHeartbeat() {
        if (AuthService.isLoggedIn()) {
            $http.post('/api/heartbeat');
        }
    }

    // Track user activity on page navigation — also doubles as the ambient
    // carrier for the unseen-activity header above. A change that only moves
    // a page's own dynamic URL params (each filter change on "By result")
    // is not navigating anywhere, and would otherwise send one per keystroke.
    $transitions.onSuccess({}, function(transition) {
        if (transition.dynamic()) return;
        pingHeartbeat();
    });

    // Page titles and Google Analytics page views, one per page. Not for
    // dynamic param changes (a filter or page change rewrites the URL without
    // leaving the page). The URL is read a tick later, once the browser has
    // the new one; the page view waits for the page's title (a race's name
    // arrives with its data, PageTitleService). GA4's own history-based page
    // views must stay off (Admin > Data streams > Enhanced measurement), or
    // every page and filter change counts twice.
    $transitions.onStart({}, function(transition) {
        if (!transition.dynamic()) PageTitleService.begin();
    });
    $transitions.onSuccess({}, function(transition) {
        if (transition.dynamic()) return;
        var stateName = transition.to().name;
        var title = PageTitleService.forTransition(transition);
        $timeout(function() {
            var location = window.location.href;
            Analytics.setLocation(location);
            title.then(function(text) { Analytics.pageView(stateName, location, text); });
        }, 0, false);
    });

    // A stats link followed (a tile, a chart slice, a table row): which
    // panel, and optionally what in it. On the root scope so any template can
    // call it before its own click handler.
    $rootScope.trackDrill = function(panel, value) {
        var params = { panel: panel };
        if (value !== undefined && value !== null && value !== '') params.value = String(value);
        Analytics.event('stats_drilldown', params);
    };

    // Who is browsing, by role only (anonymous, user, captain, admin). The
    // page tag already has the role the server saw (index.ejs); this follows
    // a log in or out. Not before /api/login has answered: until then a
    // signed-in visitor looks anonymous, and their first page view would
    // count as one.
    $rootScope.$watch(function() {
        if (!$rootScope.authResolved) return undefined;
        var user = AuthService.isLoggedIn();
        return user && user.role ? user.role : 'anonymous';
    }, function(role) {
        if (role !== undefined) Analytics.setUser(AuthService.isLoggedIn());
    });

    // An admin who stays on one page for a while won't trigger a
    // navigation-driven heartbeat, so ping periodically too — same purpose
    // as before, just no longer a dedicated count-fetching endpoint.
    $interval(pingHeartbeat, 60000);
}]);

app.factory('MyCachingRestService', function(Restangular) {
    return Restangular.withConfig(function(RestangularConfigurer) {
        RestangularConfigurer.setDefaultHttpFields({cache: true});
    });
});


angular.module('mcrrcApp.results').controller('MainController', ['$scope', '$http', 'AuthService', '$state', '$transitions', 'ResultsService','MembersService','localStorageService', 'StatsService', function($scope, $http, AuthService, $state, $transitions, ResultsService,MembersService,localStorageService, StatsService) {
    $scope.$state = $state;

    // Phones: the bottom tab bar's sheets (views/partials/mobileNav.ejs):
    // 'more' (the rest of the menu) or 'account'. Any page change closes them.
    $scope.mobileMore = { open: false, sheet: 'more' };
    $scope.toggleMore = function(sheet) {
        sheet = sheet || 'more';
        var same = $scope.mobileMore.open && $scope.mobileMore.sheet === sheet;
        $scope.mobileMore.open = !same;
        $scope.mobileMore.sheet = sheet;
    };
    $scope.closeMore = function() {
        $scope.mobileMore.open = false;
    };
    $transitions.onSuccess({}, function() {
        $scope.mobileMore.open = false;
    });

    $scope.bannerStyle = {};
    // Which side of the photo the title sits on: away from the runner
    $scope.bannerTitlePosition = 'right';
    function applyBanner(pick) {
        $scope.bannerStyle = { 'background-image': 'url("' + pick.url + '")' };
        $scope.bannerTitlePosition = pick.titlePosition || 'right';
        $scope.bannerCopyright      = pick.copyright || null;
        $scope.bannerCopyrightStyle = (pick.copyright && pick.copyright.color) ? { color: pick.copyright.color } : {};
    }

    var _now = new Date();
    var _localDate = _now.getFullYear() + '-' + String(_now.getMonth() + 1).padStart(2, '0') + '-' + String(_now.getDate()).padStart(2, '0');
    $http.get('/api/banners', { params: { date: _localDate } }).then(function(resp) {
        var banners = resp.data || [];
        if (!banners.length) return;
        applyBanner(banners[0]);
    });

    $scope.$on('banner:preview', function(evt, pick) {
        applyBanner(pick);
    });


    $scope.currentYear = new Date().getFullYear();

    StatsService.getStats($scope.currentYear).then(function(stats) {
        $scope.milesRaced = stats.basicStats.milesRaced;
    });


        // Today's birthdays: the server matches day and month only. Asked
        // fresh on each visit (a few members at most), not kept: a new day
        // is a new question.
        var birthdayParams = {
            "filters[dateofbirth]": moment().format('LL'),
            "filters[memberStatus]": 'current',
            sort: 'dateofbirth'
        };

        MembersService.getMembers(birthdayParams).then(function(members) {
            $scope.birthdays = members;
            // When some go behind "+N", who shows is left to chance: the
            // list shuffled once per visit, not always the same three
            $scope.birthdaysShuffled = shuffled(members || []);
            birthdayParts = {};
            // Four or more: the ribbon (birthdayRibbon directive) measures
            // which way of writing them fits on one line
            $scope.birthdayMode = members && members.length > 3 ? 'short' : 'full';
        });

        // The ribbon's names, each with what follows it, by mode:
        //   full   every full name: "A B, C D and E F"
        //   first  every first name: "A, C and E"
        //   short  the first three first names, the rest in the "+N" list
        // Up to three are always 'full' (wrapping on a phone); for more, the
        // ribbon picks the first that fits on one line. One array per mode:
        // ng-repeat needs the same one each time.
        var birthdayParts = {};
        // A copy in random order (Fisher-Yates)
        function shuffled(list) {
            var copy = list.slice();
            for (var i = copy.length - 1; i > 0; i--) {
                var j = Math.floor(Math.random() * (i + 1));
                var t = copy[i]; copy[i] = copy[j]; copy[j] = t;
            }
            return copy;
        }

        // Set from the ribbon, whose ng-if gives it a child scope: here, on
        // this scope, so the names and the "+N" list read the same mode
        $scope.setBirthdayMode = function(mode) {
            $scope.birthdayMode = mode;
        };
        $scope.birthdayLine = function(mode) {
            mode = mode || $scope.birthdayMode || 'full';
            if (birthdayParts[mode]) return birthdayParts[mode];
            var list = $scope.birthdays || [];
            var shown = mode === 'short' ? ($scope.birthdaysShuffled || list).slice(0, 3) : list;
            birthdayParts[mode] = shown.map(function(m, i) {
                var after = '';
                if (mode === 'short') after = i < shown.length - 1 ? ', ' : ' ';
                else if (i < shown.length - 2) after = ', ';
                else if (i === shown.length - 2) after = ' and ';
                return { member: m, name: mode === 'full' ? m.firstname + ' ' + m.lastname : m.firstname, after: after };
            });
            return birthdayParts[mode];
        };


    //load result in cache
    // ResultsService.getResultsWithCacheSupport({
    //     "sort": '-race.racedate -race.order race.racename time ranking.overallrank members.firstname',
    //     "preload":false
    // }).then(function(results) {
    //     // console.log('return res in app.js', results);
    // });

    $scope.logout = function() {
        window.location.href = '/logout';
    };

}]);
