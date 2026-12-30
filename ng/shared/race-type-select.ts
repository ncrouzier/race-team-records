import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Highlight } from './highlight';
import { RaceType } from './race-types';
import { SearchSelect } from './search-select';
import { durationText } from './timed';

// Picks a race type, by its name or surface
//   <app-race-type-select [control]="form.controls.racetype" [types]="types()" />
@Component({
    selector: 'app-race-type-select',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DecimalPipe, Highlight, ReactiveFormsModule, SearchSelect],
    template: `
        <app-search-select [formControl]="control()" [options]="types()" [text]="nameOf" [matches]="matches" [key]="idOf" [style.min-width]="minWidth()" [class]="selectClass()"
            label="Race type" placeholder="Select a race type" (picked)="picked.emit($event)">
            <ng-template #chosen let-type><div>{{ type.name }} <span [class]="surfaceClass(type)">({{ type.surface }})</span></div></ng-template>
            <ng-template #row let-type let-term="term">
                <div [class]="ROWS.includes(type.surface) ? type.surface + 'surface' : ''">
                    <div><app-highlight [text]="type.name" [term]="term" /> <span [class]="surfaceClass(type)">(<app-highlight [text]="type.surface" [term]="term" />)</span></div>
                    @if (type.duration) {<span><small>Distance run in {{ durationText(type.duration) }}, for each result</small></span>}
                    @else if (type.isVariable) {<span><small>Specify distance for each race result</small></span>}
                    @else {
                        <span>
                            <small>length in meters: {{ type.meters | number }} m</small>
                            <br>
                            <small>length in miles: {{ type.miles | number }} miles</small>
                        </span>
                    }
                </div>
            </ng-template>
        </app-search-select>
    `
})
export class RaceTypeSelect {
    readonly control = input.required<FormControl<RaceType | null>>();
    readonly types = input.required<readonly RaceType[]>();
    readonly minWidth = input('280px');
    readonly selectClass = input('');
    // What the surface's color is named after it: road-col, or roadsurface
    readonly color = input<'-col' | 'surface'>('-col');
    readonly picked = output<RaceType>();

    protected readonly ROWS = ['track', 'trail', 'road', 'ultra', 'other'];
    protected readonly durationText = durationText;
    protected readonly nameOf = (type: RaceType) => type.name;
    protected readonly idOf = (type: RaceType) => type._id;
    protected readonly matches = (type: RaceType, term: string) => [type.name, type.surface].some(text => text.toLowerCase().includes(term));
    protected surfaceClass({ surface }: RaceType): string { return surface.replace(/ /g, '') + this.color(); }
}
