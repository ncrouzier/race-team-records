import { ChangeDetectionStrategy, Component, booleanAttribute, computed, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { countryName, placesOf, stateName } from './flags';
import { Highlight } from './highlight';
import { SearchSelect } from './search-select';

// Picks a country or a state, by its name or its code, which is the value
//   <app-place-select kind="countries" [control]="form.controls.country" />
@Component({
    selector: 'app-place-select',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Highlight, ReactiveFormsModule, SearchSelect],
    template: `
        <app-search-select [formControl]="control()" [options]="codes()" [text]="nameOf()" [matches]="matches" [style.min-width]="minWidth()" [class]="selectClass()" [clearable]="clearable()"
            [label]="kind() === 'states' ? 'State' : 'Country'" [placeholder]="kind() === 'states' ? 'Select a state' : 'Select a country'">
            <ng-template #chosen let-code><div>{{ nameOf()(code) }}</div></ng-template>
            <ng-template #row let-code let-term="term"><div><div><app-highlight [text]="nameOf()(code) + ' (' + code + ')'" [term]="term" /></div></div></ng-template>
        </app-search-select>
    `
})
export class PlaceSelect {
    readonly kind = input.required<'countries' | 'states'>();
    readonly control = input.required<FormControl<string | null>>();
    readonly minWidth = input('250px');
    readonly selectClass = input('');
    readonly clearable = input(false, { transform: booleanAttribute });

    protected readonly codes = computed(() => placesOf(this.kind()).map(({ code }) => code));
    protected readonly nameOf = computed(() => this.kind() === 'states' ? stateName : countryName);
    protected readonly matches = (code: string, term: string) => [this.nameOf()(code), code].some(text => text.toLowerCase().includes(term));
}
