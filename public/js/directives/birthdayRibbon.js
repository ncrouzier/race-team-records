// <div birthday-ribbon>: today's birthdays (views/index.ejs), on the main
// controller's scope. With four or more, it sets scope.birthdayMode to the
// fullest way of writing them that fits on one line (app.js birthdayLine):
// every full name, else every first name, else the first three and "+N".
// Measured in a hidden copy of the line inside the ribbon, so with its fonts,
// and again when the window is resized or the web fonts arrive.
angular.module('mcrrcApp').directive('birthdayRibbon', ['$timeout', '$window', function ($timeout, $window) {
    var MODES = ['full', 'first', 'short'];

    return {
        restrict: 'A',
        link: function (scope, element) {
            var ribbon = element[0];
            var probe = document.createElement('span');
            probe.setAttribute('aria-hidden', 'true');
            probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;left:0;top:0;pointer-events:none';
            ribbon.appendChild(probe);

            // The line as it would read, built with the DOM (names are text)
            function fill(mode) {
                probe.textContent = '';
                var cake = document.createElement('span');
                cake.className = 'birthday-ribbon-cake';
                cake.textContent = '🎂';
                probe.appendChild(cake);
                probe.appendChild(document.createTextNode(' '));
                var hello = document.createElement('span');
                hello.className = 'birthday-ribbon-hello';
                hello.textContent = 'Happy birthday';
                probe.appendChild(hello);
                probe.appendChild(document.createTextNode(' '));
                scope.birthdayLine(mode).forEach(function (part) {
                    var a = document.createElement('a');
                    a.textContent = part.name;
                    probe.appendChild(a);
                    probe.appendChild(document.createTextNode(part.after));
                });
                if (mode === 'short') {
                    var more = document.createElement('a');
                    more.textContent = '+' + (scope.birthdays.length - 3) + ' ▾';
                    probe.appendChild(more);
                }
                probe.appendChild(document.createTextNode('!'));
            }

            function measure() {
                var list = scope.birthdays || [];
                if (list.length <= 3) return;
                var style = $window.getComputedStyle(ribbon);
                var room = ribbon.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
                var pick = 'short';
                for (var i = 0; i < MODES.length - 1; i++) {
                    fill(MODES[i]);
                    if (probe.offsetWidth <= room) {
                        pick = MODES[i];
                        break;
                    }
                }
                probe.textContent = '';
                if (scope.birthdayMode !== pick) {
                    scope.$applyAsync(function () { scope.setBirthdayMode(pick); });
                }
            }

            var pending = null;
            function soon() {
                if (pending) $timeout.cancel(pending);
                pending = $timeout(measure, 120, false);
            }

            scope.$watch('birthdays', function () { $timeout(measure, 0, false); });
            angular.element($window).on('resize', soon);
            if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon);

            scope.$on('$destroy', function () {
                angular.element($window).off('resize', soon);
                if (pending) $timeout.cancel(pending);
            });
        }
    };
}]);
