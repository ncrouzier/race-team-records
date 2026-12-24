import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

// What a column's header has in it
//   <th class="age-column pc-sortable" appSortHeader="Age" icon="fa-birthday-cake" [arrow]="sorting.arrow('age')" (sort)="sorting.by('age')"></th>
@Component({
    selector: 'th[appSortHeader]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <a href="" class="sortable-header" (click)="$event.preventDefault(); sort.emit()">
            <i class="fa {{ icon() }}"></i> {{ appSortHeader() }}
            @if (arrow()) {<i class="fa sort-icon {{ arrow() }}"></i>}
        </a>
    `
})
export class SortHeader {
    readonly appSortHeader = input.required<string>();
    readonly icon = input.required<string>();
    readonly arrow = input('');
    readonly sort = output<void>();
}
