import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ordinalSuffix } from './format';

// A place, as 4th with a small raised "th"; the first three in red
// (inline_ordinal_suffix_of)
@Component({
    selector: 'app-ordinal',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<span [class.red]="n() <= 3">{{ n() }}<span style="font-style: italic;vertical-align: super;font-size: 0.6em;">{{ suffix() }}</span></span>`
})
export class Ordinal {
    readonly n = input.required<number>();
    protected readonly suffix = computed(() => ordinalSuffix(this.n()));
}
