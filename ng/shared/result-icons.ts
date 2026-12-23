import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Result, iconsOf } from './result';
import { Tooltip } from './tooltip';

// (resultIcon, whose element's name it keeps)
@Component({
    selector: 'result-icon',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Tooltip],
    template: `@for (icon of icons(); track $index) {<span class="hoverhand" [class.resultIcons]="icon.custom" [appTooltip]="{ html: icon.tip }" tap="achievement"
        >@if (icon.image) {<img [src]="icon.image" [style.width]="icon.width" [style.height]="icon.height">}
        @else if (icon.box) {<div [class]="icon.box">{{ icon.text }}</div>}
        @else if (icon.custom) {<span>{{ icon.text }}</span>}
        @else {{{ icon.text }}}</span>}`
})
export class ResultIcons {
    readonly result = input.required<Result>();
    protected readonly icons = computed(() => iconsOf(this.result(), this.result().race));
}
