angular.module('mcrrcApp.results').controller('ResultDetailController', ['$scope', '$state', '$stateParams', '$timeout', '$filter', '$http', 'AuthService', 'ResultsService', 'PageTitleService', 'ResultDetailService', 'CorrectionService', 'Analytics', function ($scope, $state, $stateParams, $timeout, $filter, $http, AuthService, ResultsService, PageTitleService, ResultDetailService, CorrectionService, Analytics) {

    $scope.authService = AuthService;
    $scope.$watch('authService.isLoggedIn()', function (user) {
        $scope.user = user;
    });

    $scope.loading = true;
    $scope.notFound = false;
    $scope.result = null;
    $scope.race = null;
    $scope.stats = null;
    // Achievements earned by this run, listed in their own panel
    $scope.achievements = [];

    // The same badges as the achievement feed elsewhere, by lowercased name
    var BADGES = {
        pb: { icon: '🧨', label: 'Personal best' },
        agegrade: { icon: '🎖️', label: 'Age grade' },
        teamrecord: { icon: '🔥', label: 'Team record' },
        birthday: { icon: '🎂', label: 'Raced on their birthday' },
        newlocation: { icon: '📍', label: 'New location for the team' },
        racecount: { icon: '', label: 'Race count' }
    };

    // Each achievement once (some are stored several times over), with its badge.
    // No name on any: the runner is the page's title, and a team's are the team's.
    function achievementRows(list) {
        var seen = {};
        return (list || []).filter(function (a) {
            var key = a.name + '|' + a.text;
            if (seen[key]) return false;
            seen[key] = true;
            return true;
        }).map(function (a) {
            var key = (a.name || '').toLowerCase();
            var badge = BADGES[key] || { icon: '🌟', label: 'Achievement' };
            var count = key === 'racecount' && a.value && a.value.raceCount;
            return {
                icon: count || badge.icon,
                cls: count ? 'rd-achievement-count' : '',
                label: badge.label,
                text: a.text
            };
        });
    }
    // Histograms of the team's times at this distance, keyed 'all' and
    // 'gender'; distributionScope says which one the chart is showing.
    $scope.distributions = null;
    $scope.distributionScope = 'all';
    // Which populations the toggle can offer, built once the data lands
    $scope.distributionOptions = [];
    // The three placement bars, built from whichever rankings the result has
    $scope.placements = [];

    var distributionChart = null;

    // Colours match the rest of the site: the success green for overall
    // (the brand blue sat too close to the men's tint), the gender tints
    // (@male-color / @female-color, also used for the race page's dots), and
    // the warning orange for age group.
    var PLACEMENT_COLORS = {
        overall: '#43ac6a',
        Male: '#31708f',
        Female: '#8E3163',
        age: '#E99002'
    };

    // The histogram stays deliberately quiet so the highlighted bucket — the
    // only thing the chart is really saying — carries all the contrast.
    var DISTRIBUTION_BAR_COLOR = '#BFD9E2';
    var DISTRIBUTION_MARK_COLOR = '#E99002';

    $scope.getSurfaceClass = function (surfaceName) {
        if (!surfaceName) return '';
        return 'surface-' + surfaceName.toLowerCase().replace(/\s+/g, '-');
    };

    // "top 13.5%" — the share of the field this runner finished ahead of or
    // level with. Lower is better.
    function topPercent(rank, total) {
        if (!rank || !total) return null;
        return (rank / total) * 100;
    }

    // Share of the rest of the field this runner beat. Measured against the
    // other finishers rather than the whole field, so a win is 100% however
    // small the race — 1st of 20 is not "95%", there was nobody left to beat.
    function beatPercent(rank, total) {
        if (!rank || !total) return null;
        if (total <= 1) return 100;
        return ((total - rank) / (total - 1)) * 100;
    }

    // Both figures round away from flattering: 3rd of 429 beat 99.53% of the
    // field and must not display as "100%", which only a win earns.
    function formatBeat(rank, total) {
        var beat = beatPercent(rank, total);
        if (beat === null) return '';
        return (Math.floor(beat * 10) / 10).toFixed(1) + '%';
    }

    // Same idea the other way: top 0.699% rounds to "0.7%", never "0.6%".
    function formatTop(rank, total) {
        var top = topPercent(rank, total);
        if (top === null) return '';
        if (top < 0.1) return '<0.1%';
        return (Math.ceil(top * 10) / 10).toFixed(1) + '%';
    }

    function buildPlacements(result) {
        var ranking = result.ranking || {};
        var isFemale = result.members[0] && result.members[0].sex === 'Female';
        var rows = [
            { key: 'overall', label: 'Overall', rank: ranking.overallrank, total: ranking.overalltotal },
            { key: isFemale ? 'Female' : 'Male', label: isFemale ? 'Women' : 'Men', rank: ranking.genderrank, total: ranking.gendertotal },
            { key: 'age', label: 'Age group', rank: ranking.agerank, total: ranking.agetotal }
        ];

        return rows.filter(function (row) {
            return row.rank > 0 && row.total > 0;
        }).map(function (row) {
            var beat = beatPercent(row.rank, row.total);
            return {
                key: row.key,
                label: row.label,
                rank: row.rank,
                total: row.total,
                topText: formatTop(row.rank, row.total),
                beatText: formatBeat(row.rank, row.total),
                // The bar fills with the part of the field left behind, so a
                // win fills it completely and last place still shows a sliver.
                fillPercent: Math.max(2, beat),
                color: PLACEMENT_COLORS[row.key]
            };
        });
    }

    // The histogram currently on screen: this runner's times, their gender's,
    // or the whole team's
    $scope.currentDistribution = function () {
        if (!$scope.distributions) return null;
        return $scope.distributions[$scope.distributionScope];
    };

    $scope.showsDistributionToggle = function () {
        return $scope.distributionOptions.length > 1;
    };

    // Narrowest population first. A scope only appears when there were enough
    // results to bucket into a shape — a runner with three 10ks gets no
    // histogram of their own, and no button offering one.
    function buildDistributionOptions(result) {
        var options = [];
        if (!$scope.distributions) return options;

        var runner = result.members[0];
        if ($scope.distributions.member && runner) {
            options.push({ key: 'member', label: runner.firstname });
        }
        // A man's times and the team's are nearly the same set, so the gender
        // split is only worth a button for women.
        if ($scope.distributions.gender && $scope.stats && $scope.stats.sex === 'Female') {
            options.push({ key: 'gender', label: 'Women' });
        }
        if ($scope.distributions.all) {
            options.push({ key: 'all', label: 'All members' });
        }
        return options;
    }

    function runnerName() {
        var runner = $scope.result && $scope.result.members[0];
        return runner ? runner.firstname + ' ' + runner.lastname : 'this runner';
    }

    // What the chart is showing, for the panel heading
    $scope.distributionHeading = function () {
        var distance = $scope.stats ? $scope.stats.distanceLabel : '';
        if ($scope.distributionScope === 'member') {
            return 'Every ' + distance + ' run by ' + runnerName();
        }
        if ($scope.distributionScope === 'gender') {
            return 'Every ' + distance + ' run by ' + $scope.genderLabel() + ' on the team';
        }
        return 'Every team ' + distance + ' ever run';
    };

    // The y axis counts whatever population is on screen, so it only says
    // "team" when the whole team is what is being counted — a runner's own
    // history is not team results.
    $scope.distributionCountLabel = function () {
        if ($scope.distributionScope !== 'member') {
            return 'Team results';
        }
        var runner = $scope.result && $scope.result.members[0];
        if (!runner || !runner.firstname) {
            return 'Results';
        }
        var name = runner.firstname;
        return name + (name.slice(-1).toLowerCase() === 's' ? "'" : "'s") + ' results';
    };

    // …and the same population spelled out for the caption under it
    $scope.distributionSubject = function () {
        var distance = $scope.stats ? $scope.stats.distanceLabel : '';
        if ($scope.distributionScope === 'member') {
            return 'every ' + distance + ' run by ' + runnerName();
        }
        if ($scope.distributionScope === 'gender') {
            return 'every ' + distance + ' run by ' + $scope.genderLabel() + ' on the team';
        }
        return 'every ' + distance + ' the team has recorded';
    };

    $scope.genderLabel = function () {
        return $scope.stats && $scope.stats.sex === 'Female' ? 'women' : 'men';
    };

    // Each "How this time stands" line opens the "By result" list it was
    // ranked against: same distance, only results that count for standings,
    // fastest first, this result highlighted — so its position in that list
    // is the rank shown here. Built once per kind, so ui-sref sees a stable
    // object.
    var standingLinks = {};
    $scope.standingParams = function (kind) {
        if (!$scope.stats || !$scope.race || !$scope.result) return {};
        if (standingLinks[kind]) return standingLinks[kind];
        var type = $scope.race.racetype || {};
        var params = {
            distance: (type.name || '').toLowerCase(),
            surface: (type.surface || '').toLowerCase() || null,
            eligible: '1',
            sort: 'time',
            highlight: $scope.result._id
        };
        var sex = $scope.stats.sex === 'Female' ? 'f' : 'm';
        var year = String($scope.stats.year);
        if (kind === 'personal') params.runner = $scope.result.members[0].username;
        if (kind === 'teamYear') params.year = year;
        if (kind === 'teamGender') params.sex = sex;
        if (kind === 'teamGenderYear') { params.sex = sex; params.year = year; }
        if (kind === 'teamAgeGroup') { params.sex = sex; params.age = String($scope.stats.teamAgeGroup.age); }
        standingLinks[kind] = params;
        return params;
    };

    // "5th", or "T5th" when other results share the time
    $scope.rankText = function (standing) {
        if (!standing) return '';
        return (standing.tied ? 'T' : '') + $filter('addOrdinalSuffix')(standing.rank);
    };

    $scope.tieText = function (standing) {
        if (!standing || !standing.tied) return '';
        return 'tied with ' + standing.tied + ' other' + (standing.tied === 1 ? '' : 's');
    };

    $scope.genderNoun = function () {
        return $scope.stats && $scope.stats.sex === 'Female' ? 'woman' : 'man';
    };

    // Share of the population on screen that this time beat
    // Measured against the other results and rounded down, the same way the
    // placement bars are: only the genuinely fastest run may read as 100%.
    $scope.fasterThanText = function () {
        var dist = $scope.currentDistribution();
        if (!dist || !dist.total) return '0%';
        return Math.floor(beatPercent(dist.rank, dist.total)) + '%';
    };

    $scope.setDistributionScope = function (scope) {
        if ($scope.distributionScope === scope || !$scope.distributions[scope]) return;
        $scope.distributionScope = scope;
        buildDistributionChart();
    };

    // A solo runner's times at every edition of this race's series (newest
    // first), when they ran it more than once (app/memberRaceCounts.js series.editions). The
    // bars run from the slowest time (a short stub) to the best (full width),
    // so a few minutes show; an edition at another distance gets no bar.
    function throughTheYears(memberCounts) {
        if (memberCounts.length !== 1) return null;
        var series = memberCounts[0].counts.series;
        if (!series || !series.editions || series.editions.length < 2) return null;
        var best = null, slowest = null;
        series.editions.forEach(function (e) {
            if (e.best) best = e.time;
            if (!e.offDistance && e.time > 0 && (slowest === null || e.time > slowest)) slowest = e.time;
        });
        var editions = series.editions.map(function (e) {
            var row = angular.extend({ year: new Date(e.racedate).getUTCFullYear() }, e);
            if (best && e.time > 0 && !e.offDistance) {
                row.bar = slowest > best ? Math.round(15 + 85 * (slowest - e.time) / (slowest - best)) : 100;
                row.gap = e.time - best;
            }
            return row;
        });
        return {
            member: memberCounts[0].member,
            series: series,
            // Newest first
            editions: editions.slice().reverse(),
            years: byYear(editions)
        };
    }

    // A series run more than once a year (a parkrun): one row per year, newest
    // first, with that year's best time (its bar and gap) and best age grade;
    // its runs, newest first, open on a click. Null for a yearly race.
    function byYear(editions) {
        var years = {}, list = [];
        editions.forEach(function (e) {
            var y = years[e.year];
            if (!y) {
                y = years[e.year] = { year: e.year, runs: [], top: null, agegrade: null, current: false, best: false, open: false };
                list.push(y);
            }
            y.runs.unshift(e);
            if (e.current) y.current = e;
            if (e.best) y.best = true;
            if (!e.offDistance && e.time > 0 && (!y.top || e.time < y.top.time)) y.top = e;
            if (e.agegrade > 0 && (y.agegrade === null || e.agegrade > y.agegrade)) y.agegrade = e.agegrade;
        });
        if (!list.some(function (y) { return y.runs.length > 1; })) return null;
        return list.reverse();
    }
    $scope.toggleYear = function (y) { y.open = !y.open; };

    // The "By result" list showing one bar's results: the chart's population
    // (same distance, results that count for standings; the runner's own or
    // one sex's when the chart shows those) within the bar's times. The first
    // bar also holds anything faster than its start, and the last (overflow)
    // one everything slower, so each is open on that side, as in
    // app/resultStanding.js.
    function bucketParams(dist, index) {
        var bucket = dist.buckets[index];
        var type = ($scope.race && $scope.race.racetype) || {};
        var formatTime = function (centiseconds) {
            var seconds = Math.round(centiseconds / 100);
            var h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), sec = seconds % 60;
            var pad = function (n) { return (n < 10 ? '0' : '') + n; };
            return h ? h + ':' + pad(m) + ':' + pad(sec) : m + ':' + pad(sec);
        };
        var params = {
            distance: (type.name || '').toLowerCase(),
            surface: (type.surface || '').toLowerCase() || null,
            eligible: '1',
            sort: 'time',
            atleast: index > 0 ? formatTime(bucket.start) : null,
            under: bucket.overflow ? null : formatTime(bucket.end),
            // This result's bar: open on its page, its row marked
            highlight: index === dist.markIndex && $scope.result ? $scope.result._id : null
        };
        if ($scope.distributionScope === 'member' && $scope.result) params.runner = $scope.result.members[0].username;
        if ($scope.distributionScope === 'gender') params.sex = $scope.stats.sex === 'Female' ? 'f' : 'm';
        Analytics.event('select_content', { content_type: 'time_distribution_bar', item_id: params.distance });
        return params;
    }

    // Where this time sits among the team's times at the same distance
    function buildDistributionChart() {
        var canvas = document.getElementById('timeDistributionChart');
        var dist = $scope.currentDistribution();
        if (!canvas || !dist) return;

        if (distributionChart) {
            distributionChart.destroy();
            distributionChart = null;
        }

        var formatTime = $filter('secondsToTimeString');

        var labels = dist.buckets.map(function (bucket) {
            // The last bar collects everyone slower than the cutoff, so it is
            // an open-ended range rather than a point on the axis.
            if (bucket.overflow) {
                return '≥ ' + formatTime(bucket.start);
            }
            return formatTime(bucket.start);
        });

        // Everything is the muted team blue except the bucket this result
        // falls in, which takes the highlight colour.
        var colors = dist.buckets.map(function (bucket, i) {
            return i === dist.markIndex ? DISTRIBUTION_MARK_COLOR : DISTRIBUTION_BAR_COLOR;
        });

        distributionChart = new Chart(canvas.getContext('2d'), {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: $scope.distributionCountLabel(),
                    data: dist.buckets.map(function (bucket) { return bucket.count; }),
                    backgroundColor: colors,
                    borderWidth: 0,
                    // Touching bars, so it reads as a distribution rather than
                    // a set of separate categories.
                    categoryPercentage: 1,
                    barPercentage: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                // A bar opens its results in the "By result" list
                onClick: function (event, elements) {
                    if (!elements || !elements.length) return;
                    var params = bucketParams(dist, elements[0].index);
                    $scope.$applyAsync(function () { $state.go('/individualresults', params); });
                },
                onHover: function (event, elements) {
                    var target = event.native && event.native.target;
                    if (target) target.style.cursor = elements && elements.length ? 'pointer' : 'default';
                },
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        callbacks: {
                            footer: function () { return 'Click to see these results'; },
                            title: function (items) {
                                var bucket = dist.buckets[items[0].dataIndex];
                                if (bucket.overflow) {
                                    return 'Slower than ' + formatTime(bucket.start);
                                }
                                return formatTime(bucket.start) + ' – ' + formatTime(bucket.end);
                            },
                            label: function (item) {
                                var bucket = dist.buckets[item.dataIndex];
                                var share = dist.total ? (bucket.count / dist.total) * 100 : 0;
                                var text = bucket.count + ' result' + (bucket.count === 1 ? '' : 's') +
                                    ' (' + share.toFixed(1) + '%)';
                                if (item.dataIndex === dist.markIndex) {
                                    return [text, 'This result: ' + formatTime(dist.markTime)];
                                }
                                return text;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        title: {
                            display: true,
                            text: 'Finish time'
                        },
                        ticks: {
                            autoSkip: true,
                            maxTicksLimit: 14,
                            maxRotation: 45
                        },
                        grid: {
                            display: false
                        }
                    },
                    y: {
                        beginAtZero: true,
                        title: {
                            display: true,
                            text: $scope.distributionCountLabel()
                        },
                        ticks: {
                            precision: 0
                        }
                    }
                }
            }
        });
    }

    // Saving can change every figure on the page — standings, placement,
    // achievements, even the race — so it reloads the whole detail.
    $scope.editResult = function () {
        if (!$scope.user || $scope.user.role !== 'admin' || !$scope.result) return;
        ResultsService.retrieveResultForEdit($scope.result).then(function (saved) {
            if (saved) {
                load();
            }
        }, angular.noop);
    };

    // Any member (not an admin) may suggest corrections to it
    // (CorrectionService): what they may do once both the user and the result
    // are known, again after the form closes
    $scope.correction = null;
    function loadCorrection() {
        $scope.correction = null;
        if (!$scope.user || !$scope.result) return;
        var resultId = $scope.result._id;
        CorrectionService.forResult(resultId).then(function (status) {
            if ($scope.result && $scope.result._id === resultId) {
                status.resultId = resultId;
                $scope.correction = status;
            }
        }, angular.noop);
    }
    $scope.$watchGroup(['user._id', 'result._id'], loadCorrection);

    // The form starts from the result as it is now, not as it was when the
    // page loaded
    $scope.suggestCorrection = function () {
        if (!$scope.correction) return;
        var resultId = $scope.correction.resultId;
        CorrectionService.forResult(resultId).then(function (status) {
            status.resultId = resultId;
            $scope.correction = status;
            if (status.role !== 'can-send' && status.role !== 'own-pending') return;
            Analytics.event('correction_form_open', { pending: status.role === 'own-pending' });
            CorrectionService.openRequestModal(status).then(function (outcome) {
                // The request was closed meanwhile: the result may have been
                // corrected too, so the whole page reloads
                if (outcome === 'stale') load();
                loadCorrection();
            }, loadCorrection);
        }, angular.noop);
    };

    $scope.goToRace = function () {
        if (!$scope.race) return;
        $state.go('/races', { raceId: $scope.race._id });
    };

    $scope.goToResults = function () {
        $state.go('/results');
    };

    // "This time is equivalent to": the age grade as a time at the road
    // distances, for the runner's age that day (app/memberRecordsRoutes.js)
    $scope.equivalents = null;
    function loadEquivalents(result) {
        $scope.equivalents = null;
        if (!(result.agegrade > 0) || !result.members || result.members.length !== 1) return;
        var resultId = result._id;
        $http.get('/api/results/' + resultId + '/equivalents').then(function (res) {
            if (!res.data || !$scope.result || $scope.result._id !== resultId) return;
            var own = (($scope.race && $scope.race.racetype && $scope.race.racetype.name) || '').toLowerCase();
            var road = $scope.race && $scope.race.racetype && $scope.race.racetype.surface === 'road';
            res.data.rows.forEach(function (row) { row.current = road && row.distance === own; });
            $scope.equivalents = res.data;
        });
    }

    // The age-grading tables' names, as the race types write them
    var DISTANCE_NAMES = { 'half marathon': 'Half Marathon', 'marathon': 'Marathon' };
    $scope.distanceName = function (name) { return DISTANCE_NAMES[name] || name; };

    // A gap in centiseconds, to the second: "1:12", "0:04"
    function gapText(centiseconds) {
        var seconds = Math.round(centiseconds / 100);
        var h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), sec = seconds % 60;
        var pad = function (n) { return (n < 10 ? '0' : '') + n; };
        return h ? h + ':' + pad(m) + ':' + pad(sec) : m + ':' + pad(sec);
    }

    // Their best ever against the equivalent time
    $scope.versus = function (row) {
        var diff = row.best.time - row.time;
        if (Math.abs(diff) < 100) return 'same';
        return diff < 0 ? gapText(-diff) + ' faster' : gapText(diff) + ' slower';
    };

    function load() {
        var resultId = $stateParams.resultId;
        if (!resultId) {
            $scope.loading = false;
            $scope.notFound = true;
            return;
        }

        // From the cached race list when there is one, else the detail endpoint
        ResultDetailService.getDetail(resultId).then(function (detail) {
            $scope.loading = false;
            if (!detail || !detail.result) {
                $scope.notFound = true;
                return;
            }
            $scope.result = detail.result;
            standingLinks = {};
            $scope.race = detail.result.race;
            PageTitleService.set($scope, $filter('membersNamesFilter')(detail.result.members) + ' – ' +
                $scope.race.racename + ' (' + new Date($scope.race.racedate).getUTCFullYear() + ')');
            $scope.stats = detail.stats;
            $scope.memberCounts = detail.memberCounts || [];
            $scope.throughTheYears = throughTheYears($scope.memberCounts);
            $scope.distributions = detail.distributions || null;
            // Fall back to the whole team if the gender-scoped set was too
            // small to bucket.
            $scope.distributionScope =
                $scope.distributions && $scope.distributions[detail.defaultDistribution] ?
                    detail.defaultDistribution : 'all';
            $scope.distributionOptions = buildDistributionOptions(detail.result);
            $scope.placements = buildPlacements(detail.result);
            $scope.achievements = achievementRows(detail.result.achievements);
            loadEquivalents(detail.result);

            // The canvas only exists once the view has rendered the result.
            $timeout(buildDistributionChart);
        });
    }

    $scope.$on('$destroy', function () {
        if (distributionChart) {
            distributionChart.destroy();
            distributionChart = null;
        }
    });

    load();

}]);
