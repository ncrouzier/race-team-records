var app = angular.module('mcrrcApp');


// The name always goes to the runner. Rows that are themselves clickable
// (results lists, which open the individual result) rely on the
// stopPropagation here to keep the name pointing at the member.
app.directive('resultMembersNames', function () {
    return {
        scope: {
            result:'=result',
            race:'=race'
          },
        template: ' <a class="hoverhand" ng-click="$event.stopPropagation()" ui-sref="/members/member({ member: result.members[0].username })"><span  tooltip-append-to-body="true" uib-tooltip="{{result | membersNamesWithAgeFilter:race}}" >{{result.members | membersNamesFilter | cut:false:25:"..."}}</span></a>'
    };
});

app.directive('resultMembersNamesFull', function () {
    return {
        scope: {
            result:'=result',
            race:'=race'
          },
        template: ' <a class="hoverhand" ng-click="$event.stopPropagation()" ui-sref="/members/member({ member: result.members[0].username })"><span  tooltip-append-to-body="true" uib-tooltip="{{result | membersNamesWithAgeFilter:race}}" >{{result.members | membersNamesFilter}}</span></a>'
    };
});

app.directive('teamRequirements', ['TeamRequirementsConfig', function (TeamRequirementsConfig) {
    // A short "2/2 at 72%+, one 5k+" for a standard and the counts on it
    function countsText(rules, counts) {
        var txt = counts.qualifyingCount + '/' + rules.minQualifying + ' at ' + rules.minAgeGrade + '%+';
        if (rules.minQualifyingMeters > 0) txt += ' (1 mile or longer)';
        if (rules.minLong > 0) txt += ', ' + (counts.longQualifyingCount >= rules.minLong ? 'with' : 'needs') + ' one 5k or longer';
        return txt;
    }
    return {
        scope: {
            member: '=member',
        },
        link: function (scope) {
            // The stored stats with the checks (TeamRequirementsConfig.check)
            scope.$watch('member.teamRequirementStats', function (stats) {
                scope.req = stats ? TeamRequirementsConfig.check(stats) : null;
            }, true);

            scope.getProgressBarClass = function (req) {
                if (!req || !req.meetsRaces) return 'filling';
                return req.meetsAgeGrade ? 'full complete' : 'full';
            };
            scope.getStarClass = function (req) {
                if (!req || !req.meetsAgeGrade) return 'fa-star-o';
                var value = req.maxAgeGrade;
                if (value >= 90) return 'fa-star ageworld ageGradedRequirementMetStar';
                if (value >= 80) return 'fa-star agenational ageGradedRequirementMetStar';
                return 'fa-star ageregional ageGradedRequirementMetStar';
            };
            scope.getText = function (req) {
                if (!req) return '';
                var txt = '<span>' + req.raceCount + ' out of ' + req.minRaceCount + ' races ran';
                if (req.meetsAgeGrade) {
                    txt += ' and age grade requirement met (' + countsText(req.standardRules, req) + ')!';
                } else if (req.maxAgeGrade === 'N/A') {
                    txt += ' but no age graded races ran.';
                } else {
                    txt += ' but age grade requirement NOT met: ' + countsText(req.standardRules, req) + '.';
                }
                if (req.inTransition) {
                    txt += '<br>From ' + req.next.firstYear + ': ' + countsText(req.next.standardRules, req.next) + '.';
                }
                return txt + '</span>';
            };
        },
        template: '<div class="team-requirement-bar" tooltip-placement="bottom" uib-tooltip-html="getText(req)| unsafe">' +
            '<div class="requirement-progress">' +
                '<div class="progress-track">' +
                    '<div class="progress-fill" ng-class="getProgressBarClass(req)" ng-style="{' +
            'width: (req.raceCount / req.minRaceCount) * 100 + \'%\'}"></div>' +
                '</div>' +
                '<div class="requirement-stats">' +
                    '<span class="race-count">{{req.raceCount}}/{{req.minRaceCount}}</span>' +
                    '<i ng-class="getStarClass(req)" class="fa requirement-star"></i>' +
                '</div>' +
            '</div>' +
            '</div>'

    };

}]);




// Collapses a tall block to `show-more` pixels with a fade and a
// "Show more" / "Show less" toggle. Blocks only slightly taller than the
// limit are left open, so the toggle never hides just a line or two.
// `show-more-watch` names the expression whose change means new content
// (e.g. another member's bio), which re-measures and collapses again.
// `show-more-phone`, optional: the limit on phones (under 768px).
app.directive('showMore', ['$timeout', function ($timeout) {
    var SLACK = 80;
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            var limit = parseInt(attrs.showMore, 10) || 500;
            // show-more-phone: a shorter limit under 768px, where a desktop
            // limit fills the screen
            if (attrs.showMorePhone && window.matchMedia && window.matchMedia('(max-width: 767px)').matches) {
                limit = parseInt(attrs.showMorePhone, 10) || limit;
            }
            var expanded = false;
            var toggle = angular.element('<button type="button" class="btn btn-link show-more-toggle ng-hide"></button>');
            element.addClass('show-more').after(toggle);

            function update() {
                var tall = element[0].scrollHeight > limit + SLACK;
                var collapsed = tall && !expanded;
                toggle.toggleClass('ng-hide', !tall);
                element.toggleClass('show-more-collapsed', collapsed);
                element.css('max-height', collapsed ? limit + 'px' : '');
                toggle.html(expanded
                    ? 'Show less <i class="fa fa-chevron-up"></i>'
                    : 'Show more <i class="fa fa-chevron-down"></i>');
            }

            toggle.on('click', function () {
                expanded = !expanded;
                update();
                if (!expanded) {
                    element[0].scrollIntoView({ block: 'nearest' });
                }
            });

            scope.$watch(attrs.showMoreWatch, function () {
                expanded = false;
                element.css('max-height', '');
                $timeout(update, 0, false);
            });

            scope.$on('$destroy', function () {
                toggle.off('click').remove();
            });
        }
    };
}]);
