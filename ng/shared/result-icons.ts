import { ChangeDetectionStrategy, Component, booleanAttribute, computed, input } from '@angular/core';
import { Achievement, CustomOption, Race, achievementIcons, addedIcons, raceIcons } from './result';
import { Tooltip } from './tooltip';

const ICONS = `@for (icon of icons(); track $index) {<span class="hoverhand" [class.resultIcons]="icon.custom" [appTooltip]="{ html: icon.tip }" tap="achievement"
        >@if (icon.image) {<img [src]="icon.image" [style.width]="icon.width" [style.height]="icon.height">}
        @else if (icon.box) {<div [class]="icon.box">{{ icon.text }}</div>}
        @else if (icon.custom) {<span>{{ icon.text }}</span>}
        @else {{{ icon.text }}}</span>}`;

// What was special about a result, and about its race when that is given: for
// lists, not for the race's own page. (resultIcon, whose element's name it keeps)
@Component({ selector: 'result-icon', changeDetection: ChangeDetectionStrategy.OnPush, imports: [Tooltip], template: ICONS })
export class ResultIcons {
    readonly result = input.required<{ achievements?: Achievement[]; customOptions?: CustomOption[] }>();
    readonly race = input<Pick<Race, 'racedate' | 'customOptions'>>();
    // Where the page lists them itself
    readonly hideAchievements = input(false, { transform: booleanAttribute });
    protected readonly icons = computed(() => {
        const race = this.race();
        return [...this.hideAchievements() ? [] : achievementIcons(this.result()), ...race ? raceIcons(race) : [], ...addedIcons(this.result(), 'result')];
    });
}

// (raceIcon)
@Component({ selector: 'race-icon', changeDetection: ChangeDetectionStrategy.OnPush, imports: [Tooltip], template: ICONS })
export class RaceIcons {
    readonly race = input.required<Pick<Race, 'racedate' | 'customOptions'>>();
    protected readonly icons = computed(() => raceIcons(this.race()));
}
