import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { bikeSpeed, paceText, swimPaceText } from './format';
import { Race, Result } from './result';
import { lengthRun } from './timed';
import { Tooltip } from './tooltip';

const CLASSES = [
    { from: 90, star: 'ageworld', name: 'World Class' }, { from: 80, star: 'agenational', name: 'National Class' },
    { from: 70, star: 'ageregional', name: 'Regional Class' }
];

// The pace of a result, with a star for a good age grade (resultPace, whose
// element's name it keeps). In rows that open something: a click or tap here is
// for the tooltip, and goes no further.
@Component({
    selector: 'result-pace',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Tooltip],
    host: { '(click)': '$event.stopPropagation()' },
    template: `<span class="resultPace">@switch (race().racetype.name) {
        @case ('Swim') {<span>{{ swim() }}</span><br><small class="resultPaceTxt">/100m</small>}
        @case ('Cycling') {<span>{{ bike() }}</span><br><small class="resultPaceTxt">mph</small>}
        @default {@if (known()) {<span [class.hoverhand]="graded()" [appTooltip]="tip()" tap="pace">{{ pace() }}@if (grade(); as grade) { <i class="{{ grade.star }} fa fa-star"></i>}<br><small class="resultPaceTxt">min/mi</small></span>}}
    }</span>`
})
export class ResultPace {
    readonly result = input.required<Pick<Result, 'time' | 'agegrade' | 'miles'>>();
    readonly race = input.required<Pick<Race, 'racetype'>>();

    protected readonly graded = computed(() => this.result().agegrade != null);
    protected readonly grade = computed(() => CLASSES.find(({ from }) => (this.result().agegrade ?? 0) >= from));
    protected readonly tip = computed(() => {
        const name = this.grade()?.name;
        return this.graded() ? { html: '<span>Age Grade: ' + this.result().agegrade + '%</span>' + (name ? '<br><span>' + name + '</span>' : '') } : null;
    });
    private readonly miles = computed(() => lengthRun(this.result(), this.race().racetype));
    // (not at a timed race whose distance is missing)
    protected readonly known = computed(() => this.miles() !== 0);
    protected readonly pace = computed(() => paceText(this.result().time, this.miles()));
    protected readonly swim = computed(() => swimPaceText(this.result().time, this.race().racetype.meters));
    protected readonly bike = computed(() => bikeSpeed(this.result().time, this.race().racetype.miles));
}
