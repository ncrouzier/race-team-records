import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { Day, addDays, addMonths, daysInMonth, makeDay, parts, today, weekNumber, weeksOf } from './days';

type Mode = 'day' | 'month' | 'year';

interface Cell {
    day: Day;
    label: string;
    selected: boolean;
    active: boolean;
    // Today, this month or this year
    current: boolean;
    // Of the month before or after
    secondary: boolean;
}

const MODES: Mode[] = ['day', 'month', 'year'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_PER_ROW = 3, YEARS_PER_ROW = 5, YEARS = 20;

let ids = 0;

// The calendar a date field opens (date-picker.ts), with the markup, classes
// and keys of UI Bootstrap's. The title goes from days to months to years.
@Component({
    selector: 'app-calendar',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { '(click)': '$event.stopPropagation()' },
    template: `
        <ul role="presentation" class="uib-datepicker-popup dropdown-menu">
            <li>
                <div class="uib-datepicker" role="application" aria-label="Calendar">
                    <div [class]="'uib-' + mode() + 'picker'" tabindex="0" (keydown)="key($event)">
                        <table role="grid" [attr.aria-labelledby]="id + '-title'" [attr.aria-activedescendant]="id + '-active'">
                            <thead>
                                <tr>
                                    <th><button type="button" class="btn btn-default btn-sm pull-left uib-left" tabindex="-1" (click)="move(-1)"><i aria-hidden="true" class="glyphicon glyphicon-chevron-left"></i><span class="sr-only">previous</span></button></th>
                                    <th [attr.colspan]="titleSpan()"><button type="button" class="btn btn-default btn-sm uib-title" tabindex="-1" aria-live="assertive" aria-atomic="true"
                                        [id]="id + '-title'" [disabled]="mode() === 'year'" (click)="changeMode(1)"><strong>{{ title() }}</strong></button></th>
                                    <th><button type="button" class="btn btn-default btn-sm pull-right uib-right" tabindex="-1" (click)="move(1)"><i aria-hidden="true" class="glyphicon glyphicon-chevron-right"></i><span class="sr-only">next</span></button></th>
                                </tr>
                                @if (mode() === 'day') {
                                    <tr>
                                        <th class="text-center"></th>
                                        @for (name of weekdays; track name) {
                                            <th class="text-center"><small [attr.aria-label]="name">{{ name.slice(0, 3) }}</small></th>
                                        }
                                    </tr>
                                }
                            </thead>
                            <tbody>
                                @for (row of rows(); track $index) {
                                    <tr role="row" [class]="'uib-' + mode() + 's'">
                                        @if (mode() === 'day') {
                                            <td class="text-center h6"><em>{{ week(row) }}</em></td>
                                        }
                                        @for (cell of row; track cell.day) {
                                            <td role="gridcell" [class]="'text-center uib-' + mode()" [id]="cell.active ? id + '-active' : null" [attr.aria-selected]="cell.selected">
                                                <button type="button" class="btn btn-default" tabindex="-1" [class.btn-sm]="mode() === 'day'" [class.btn-info]="cell.selected" [class.active]="cell.active"
                                                    (click)="choose(cell.day)"><span [class.text-muted]="cell.secondary" [class.text-info]="cell.current">{{ cell.label }}</span></button>
                                            </td>
                                        }
                                    </tr>
                                }
                            </tbody>
                        </table>
                    </div>
                </div>
            </li>
            <li class="uib-button-bar">
                <span class="btn-group pull-left">
                    <button type="button" class="btn btn-sm btn-info uib-datepicker-current" (click)="picked.emit(today)">Today</button>
                    <button type="button" class="btn btn-sm btn-info uib-datepicker-current" (click)="picked.emit(firstOfYear)">Jan 1st</button>
                    <button type="button" class="btn btn-sm btn-danger uib-clear" (click)="picked.emit(null)">Clear</button>
                </span>
                <button type="button" class="btn btn-sm btn-success pull-right uib-close" (click)="closed.emit()">Close</button>
            </li>
        </ul>
    `,
    styleUrl: './calendar.scss'
})
export class Calendar {
    readonly value = input<Day | null>(null);
    // A day, or null to clear the field
    readonly picked = output<Day | null>();
    readonly closed = output<void>();
    // Another size: days, months or years
    readonly resized = output<void>();

    protected readonly id = 'calendar-' + ids++;
    protected readonly today = today();
    protected readonly firstOfYear = makeDay(parts(this.today).year, 1, 1);
    protected readonly weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    protected readonly mode = signal<Mode>('day');
    // Where the arrow keys are
    private readonly active = linkedSignal<Day>(() => this.value() ?? this.today);

    protected readonly title = computed(() => {
        const { year, month } = parts(this.active());
        if (this.mode() === 'day') return MONTHS[month - 1] + ' ' + year;
        return this.mode() === 'month' ? String(year) : firstYear(year) + ' - ' + (firstYear(year) + YEARS - 1);
    });
    protected readonly titleSpan = computed(() => ({ day: 6, month: 1, year: YEARS_PER_ROW - 2 })[this.mode()]);
    protected readonly rows = computed<Cell[][]>(() => {
        const { year, month } = parts(this.active());
        switch (this.mode()) {
            case 'day':
                return weeksOf(this.active()).map(week => week.map(day =>
                    this.cell(day, day.slice(8), parts(day).month !== month)));
            case 'month':
                return rowsOf(MONTHS.map((name, i) => this.cell(makeDay(year, i + 1, 1), name)), MONTHS_PER_ROW);
            case 'year':
                return rowsOf(Array.from({ length: YEARS }, (_, i) => makeDay(firstYear(year) + i, 1, 1))
                    .map(day => this.cell(day, day.slice(0, 4))), YEARS_PER_ROW);
        }
    });

    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

    focus(): void {
        this.element.nativeElement.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
    }

    protected week(row: Cell[]): number {
        return weekNumber(row[4].day);
    }

    // The arrows on each side of the title
    protected move(direction: number): void {
        const { year, month } = parts(this.active());
        this.active.set(this.mode() === 'day' ? makeDay(year, month + direction, 1)
            : makeDay(year + direction * (this.mode() === 'month' ? 1 : YEARS), month, 1));
    }

    protected changeMode(direction: number): void {
        const mode = MODES[MODES.indexOf(this.mode()) + direction];
        if (!mode) return;
        this.mode.set(mode);
        this.resized.emit();
        this.focus();
    }

    protected choose(day: Day): void {
        if (this.mode() === 'day') return this.picked.emit(day);
        this.active.set(day);
        this.changeMode(-1);
    }

    protected key(event: KeyboardEvent): void {
        if (event.shiftKey || event.altKey) return;
        if (event.key === 'Enter' || event.key === ' ') {
            this.choose(this.active());
        } else if (event.ctrlKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
            this.changeMode(event.key === 'ArrowUp' ? 1 : -1);
        } else {
            const next = this.next(event.key);
            if (!next) return;
            this.active.set(next);
        }
        event.preventDefault();
        event.stopPropagation();
    }

    private next(key: string): Day | null {
        const day = this.active();
        const { year, month } = parts(day);
        if (this.mode() === 'day') {
            switch (key) {
                case 'ArrowLeft': return addDays(day, -1);
                case 'ArrowRight': return addDays(day, 1);
                case 'ArrowUp': return addDays(day, -7);
                case 'ArrowDown': return addDays(day, 7);
                case 'PageUp': return addMonths(day, -1);
                case 'PageDown': return addMonths(day, 1);
                case 'Home': return makeDay(year, month, 1);
                case 'End': return makeDay(year, month, daysInMonth(year, month));
            }
        } else if (this.mode() === 'month') {
            switch (key) {
                case 'ArrowLeft': return addMonths(day, -1);
                case 'ArrowRight': return addMonths(day, 1);
                case 'ArrowUp': return addMonths(day, -MONTHS_PER_ROW);
                case 'ArrowDown': return addMonths(day, MONTHS_PER_ROW);
                case 'PageUp': return addMonths(day, -12);
                case 'PageDown': return addMonths(day, 12);
                case 'Home': return addMonths(day, 1 - month);
                case 'End': return addMonths(day, 12 - month);
            }
        } else {
            switch (key) {
                case 'ArrowLeft': return addMonths(day, -12);
                case 'ArrowRight': return addMonths(day, 12);
                case 'ArrowUp': return addMonths(day, -12 * YEARS_PER_ROW);
                case 'ArrowDown': return addMonths(day, 12 * YEARS_PER_ROW);
                case 'PageUp': return addMonths(day, -12 * YEARS);
                case 'PageDown': return addMonths(day, 12 * YEARS);
                case 'Home': return addMonths(day, 12 * (firstYear(year) - year));
                case 'End': return addMonths(day, 12 * (firstYear(year) + YEARS - 1 - year));
            }
        }
        return null;
    }

    private cell(day: Day, label: string, secondary = false): Cell {
        // The same day, month or year
        const length = { day: 10, month: 7, year: 4 }[this.mode()];
        const same = (other: Day | null) => !!other && other.slice(0, length) === day.slice(0, length);
        return { day, label, secondary, selected: same(this.value()), active: same(this.active()), current: same(this.today) };
    }
}

// 2021 for 2021 to 2040
function firstYear(year: number): number {
    return Math.floor((year - 1) / YEARS) * YEARS + 1;
}

function rowsOf(cells: Cell[], length: number): Cell[][] {
    return Array.from({ length: Math.ceil(cells.length / length) }, (_, i) => cells.slice(i * length, (i + 1) * length));
}
