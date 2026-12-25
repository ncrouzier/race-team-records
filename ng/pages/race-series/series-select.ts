import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { SearchSelect } from '../../shared/search-select';
import { SeriesSummary } from './series';

// Picks one of the series, by name
@Component({
    selector: 'app-series-select',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ReactiveFormsModule, SearchSelect],
    host: { style: 'display: contents' },
    template: `
        <app-search-select class="stats-year-select rs-picker" [formControl]="control()" [options]="series()" [text]="nameOf" [key]="idOf" [limit]="50"
            label="Series" [placeholder]="placeholder()">
            <ng-template #chosen let-one>{{ one.name }}</ng-template>
            <ng-template #row let-one>{{ one.name }} <small class="text-muted">{{ one.racetype?.name }} · {{ one.total }} races</small></ng-template>
        </app-search-select>
    `,
    styleUrl: './series-select.scss'
})
export class SeriesSelect {
    readonly control = input.required<FormControl<SeriesSummary | null>>();
    readonly series = input.required<readonly SeriesSummary[]>();
    readonly placeholder = input('');
    protected readonly nameOf = (series: SeriesSummary) => series.name;
    protected readonly idOf = (series: SeriesSummary) => series._id;
}
