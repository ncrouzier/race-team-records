// A member's Records tab (views/memberRecords.html): how close they are to
// the team's records at each distance, then the records since beaten and the
// age records they hold at each distance
// (GET /api/members/:username/records, app/memberRecordsRoutes.js). The age
// parts come only for the member, admins and captains, so the page loads
// again when the login changes.
angular.module('mcrrcApp.members').controller('MemberRecordsController', ['$scope', '$state', '$stateParams', '$http', 'AuthService', 'MembersService', 'PageTitleService',
    function ($scope, $state, $stateParams, $http, AuthService, MembersService, PageTitleService) {

    var username = $stateParams.member;
    $scope.loading = true;
    // Team records since beaten: collapsed until clicked
    $scope.showFormer = false;

    MembersService.getMember(username).then(function (member) {
        if (!member) return $state.go('/members');
        $scope.currentMember = member;
        PageTitleService.set($scope, member.firstname + ' ' + member.lastname + ' – Records');
    }, function () {
        $state.go('/members');
    });

    $scope.authService = AuthService;
    $scope.$watch('authService.isLoggedIn()', function (user) {
        $scope.user = user;
    });
    $scope.$watch(function () { return $scope.user ? $scope.user._id + '|' + $scope.user.role : ''; }, load);

    function load() {
        $http.get('/api/members/' + encodeURIComponent(username) + '/records').then(function (res) {
            var data = res.data;
            $scope.data = data;
            $scope.error = null;
            // Open and masters are records of their own (as on the Records
            // pages): a race that set both counts twice, and a record can
            // stand in one and be beaten in the other
            data.records.teamRecords.forEach(function (r) {
                r.beatenIn = (r.categories || []).filter(function (c) { return (r.standingIn || []).indexOf(c) === -1; });
            });
            $scope.recordCounts = data.records.teamRecords.reduce(function (n, r) {
                n.total += (r.categories || []).length;
                n.standing += (r.standingIn || []).length;
                n.beaten += r.beatenIn.length;
                return n;
            }, { total: 0, standing: 0, beaten: 0 });
            // Since beaten: every record beaten in at least one of its categories
            $scope.former = data.records.teamRecords.filter(function (r) { return r.beatenIn.length; });
            // Who beat each, once per person (open and masters can go to the same one)
            $scope.former.forEach(function (r) {
                var seen = {};
                r.beatenList = Object.keys(r.beatenBy || {}).map(function (c) { return r.beatenBy[c]; })
                    .filter(function (b) { var key = b.member.username; if (seen[key]) return false; seen[key] = true; return true; });
            });
            // The surfaces they've raced on, in the table's order, with a count each
            var counts = {};
            data.records.distances.forEach(function (d) { counts[groupOf(d)] = (counts[groupOf(d)] || 0) + 1; });
            $scope.surfaces = GROUPS.filter(function (s) { return counts[s]; }).map(function (s) { return { name: s, count: counts[s] }; });
            // The table, by surface (each by distance, as the server sorts them)
            $scope.distanceGroups = $scope.surfaces.map(function (s) {
                return { surface: s.name, distances: data.records.distances.filter(function (d) { return groupOf(d) === s.name; }) };
            });
            if ($scope.surface && !counts[$scope.surface]) $scope.surface = null;
            $scope.ageGrid = ageGrid(data.records.ageRecords);
            $scope.formerGroups = formerGroups($scope.former);
            $scope.teamSince = data.records.teamRecords.reduce(function (year, r) {
                var y = new Date(r.result.race.racedate).getUTCFullYear();
                return year === null || y < year ? y : year;
            }, null);
        }, function () {
            $scope.error = 'Could not load the records. Try again in a moment.';
        }).finally(function () {
            $scope.loading = false;
        });
    }

    // "Can't score without goals": every surface, or one; relays last, a
    // group of their own
    var SURFACES = ['road', 'track', 'trail', 'ultra'];
    var GROUPS = SURFACES.concat('relay');
    function groupOf(d) { return d.relay ? 'relay' : d.racetype.surface; }
    $scope.surface = null;
    $scope.surfaces = [];
    $scope.distanceGroups = [];
    $scope.setSurface = function (surface) { $scope.surface = surface; };
    $scope.shown = function () {
        var all = $scope.data ? $scope.data.records.distances : [];
        return $scope.surface ? all.filter(function (d) { return groupOf(d) === $scope.surface; }) : all;
    };

    // The records since beaten, by surface (relays last), then distance (shortest first),
    // each distance's records newest first
    function formerGroups(former) {
        return GROUPS.map(function (surface) {
            var records = former.filter(function (r) { return (r.relay ? 'relay' : r.surface || 'road') === surface; }).sort(function (a, b) {
                return Math.round(a.meters || 0) - Math.round(b.meters || 0) || String(a.racetypeName).localeCompare(String(b.racetypeName)) ||
                    new Date(b.result.race.racedate) - new Date(a.result.race.racedate);
            });
            records.forEach(function (r, i) { r.sameAsAbove = i > 0 && records[i - 1].racetypeName === r.racetypeName; });
            return { surface: surface, records: records };
        }).filter(function (g) { return g.records.length; });
    }

    $scope.toggleFormer = function () { $scope.showFormer = !$scope.showFormer; };

    // A relay team, for a tooltip: "Ann A, Bea B"
    $scope.teamNames = function (team) {
        return (team || []).map(function (m) { return m.firstname + ' ' + m.lastname; }).join(', ');
    };

    // The categories it was beaten in: "open and masters", "masters"
    $scope.kindText = function (r) {
        return (r.beatenIn || r.categories || []).map(function (c) { return c === 'Master' ? 'masters' : 'open'; }).join(' and ');
    };

    // Age records as a grid: a row per distance (by surface, then distance), a
    // column per age from their first record to their last, a cell per record
    function ageGrid(ageRecords) {
        var held = [];
        ageRecords.forEach(function (d) { d.ages.forEach(function (a) { held.push(a.age); }); });
        if (!held.length) return { total: 0, ages: [], rows: [] };
        var min = Math.min.apply(null, held), max = Math.max.apply(null, held);
        var ages = [];
        for (var age = min; age <= max; age++) ages.push(age);
        var rows = ageRecords.slice().sort(function (a, b) {
            return SURFACES.indexOf(a.surface) - SURFACES.indexOf(b.surface) || (a.meters || 0) - (b.meters || 0);
        }).map(function (d, i, all) {
            var byAge = {};
            d.ages.forEach(function (a) { byAge[a.age] = a; });
            return {
                name: d.name, surface: d.surface,
                firstOfSurface: i === 0 || all[i - 1].surface !== d.surface,
                cells: ages.map(function (age) { return byAge[age] || null; })
            };
        });
        var surfaces = rows.filter(function (r) { return r.firstOfSurface; }).length;
        return { total: held.length, ages: ages, rows: rows, surfaces: surfaces };
    }

    // "team and masters": every record compared at this distance is theirs
    // (one line on phones), else null
    $scope.allHeld = function (d) {
        var parts = [['team', d.team]];
        if ($scope.data.records.masters) parts.push(['masters', d.masters]);
        if ($scope.data.records.age !== null) parts.push(['age ' + $scope.data.records.age, d.age && d.age.comparison]);
        if (!parts.every(function (p) { return p[1] && p[1].held; })) return null;
        var names = parts.map(function (p) { return p[0]; });
        return names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
    };

    // "the team record for women, the masters record and the record for age 52 (their best at that age)"
    $scope.comparedWith = function () {
        var records = $scope.data.records;
        var parts = ['the team record for ' + ($scope.data.member.sex === 'Female' ? 'women' : 'men')];
        if (records.masters) parts.push('the masters record');
        if (records.age !== null) parts.push('the record for age ' + records.age + ' (their best at that age)');
        return parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0];
    };

    // A gap in centiseconds, to the second: "1:12", "0:04"
    $scope.gapText = function (centiseconds) {
        var seconds = Math.round(centiseconds / 100);
        var h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60;
        var pad = function (n) { return (n < 10 ? '0' : '') + n; };
        return h ? h + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s);
    };
}]);
