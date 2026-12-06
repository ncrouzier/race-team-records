// <on-this-day>: the home page's "On this day" card (views/home.html). What
// the team did on today's date in earlier years (app/onThisDay.js): one
// moment, picked at random (a kind among the kinds the day has, then one of
// its moments), and the day's other moments under "Also on this day",
// grouped by race. Nothing shows on a day with none.
angular.module('mcrrcApp').directive('onThisDay', ['$http', 'AuthService', function ($http, AuthService) {
    var KINDS = ['record', 'win', 'first', 'turnout', 'agbest'];
    var ICONS = { record: '🔥', win: '🏆', first: '🎉', turnout: '👟', agbest: '🎖️' };
    var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
        'August', 'September', 'October', 'November', 'December'];

    function pad(n) {
        return (n < 10 ? '0' : '') + n;
    }

    return {
        restrict: 'E',
        scope: {},
        templateUrl: 'views/directives/onThisDay.html',
        link: function (scope) {
            var day = new Date();
            scope.open = false;
            scope.icon = function (m) { return ICONS[m.type]; };
            // A function: the link sits in an ng-if, a scope of its own
            scope.toggle = function () { scope.open = !scope.open; };

            // Admins can move through the days (previous, next, a random day)
            // to see what the card shows on any of them
            scope.$watch(function () { return AuthService.isLoggedIn(); }, function (user) {
                scope.isAdmin = !!(user && user.role === 'admin');
            });
            scope.shiftDay = function (n) {
                day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + n);
                load();
            };
            // A random day of this year, so "years ago" still counts from now
            scope.randomDay = function () {
                var year = new Date().getFullYear();
                var days = (new Date(year + 1, 0, 1) - new Date(year, 0, 1)) / 864e5;
                day = new Date(year, 0, 1 + Math.floor(Math.random() * days));
                load();
            };

            // The day's moments: one picked at random, the others listed
            function load() {
                var date = day.getFullYear() + '-' + pad(day.getMonth() + 1) + '-' + pad(day.getDate());
                scope.dateLabel = MONTHS[day.getMonth()] + ' ' + day.getDate();
                $http.get('/api/on-this-day', { params: { date: date } }).then(function (res) {
                    var moments = (res.data && res.data.moments) || {};
                    var kinds = KINDS.filter(function (k) { return moments[k] && moments[k].length; });
                    scope.headline = null;
                    scope.others = [];
                    scope.groups = [];
                    if (!kinds.length) return;
                    var kind = kinds[Math.floor(Math.random() * kinds.length)];
                    // Then any of that kind's moments, so a day with a single kind
                    // still changes from one visit to the next
                    scope.headline = moments[kind][Math.floor(Math.random() * moments[kind].length)];
                    KINDS.forEach(function (k) {
                        (moments[k] || []).forEach(function (m) {
                            if (m !== scope.headline) scope.others.push(m);
                        });
                    });
                    scope.groups = byRace(scope.others);
                }, function () { /* the card just does not show */ });
            }
            load();

            // [{ race, year, yearsAgo, moments }], in the order of each race's
            // first moment (the moments come in KINDS order: records first)
            function byRace(moments) {
                var groups = [], seen = {};
                moments.forEach(function (m) {
                    var id = m.race._id;
                    if (!seen[id]) {
                        seen[id] = { race: m.race, year: m.year, yearsAgo: m.yearsAgo, moments: [] };
                        groups.push(seen[id]);
                    }
                    seen[id].moments.push(m);
                });
                return groups;
            }

            scope.single = function (m) {
                return m.members && m.members.length === 1 ? m.members[0] : null;
            };

            scope.names = function (m) {
                return (m.members || []).map(function (p) { return p.firstname + ' ' + p.lastname; }).join(' & ');
            };

            // "women's half marathon", "masters men's 8k"
            scope.recordLabel = function (m) {
                var r = m.record;
                var masters = r.categories.length === 1 && r.categories[0] === 'Master' ? 'masters ' : '';
                var sex = r.sex === 'Female' ? 'women\'s ' : r.sex === 'Male' ? 'men\'s ' : '';
                return masters + sex + r.racetypeName;
            };

            // "woman" or "man", for a win among the women or the men
            scope.sexWord = function (m, plural) {
                var p = scope.single(m);
                var female = p ? p.sex === 'Female' : false;
                if (plural) return female ? 'women' : 'men';
                return female ? 'woman' : 'man';
            };

            scope.yearsAgo = function (m) {
                return m.yearsAgo === 1 ? 'A year ago' : m.yearsAgo + ' years ago';
            };
        }
    };
}]);
