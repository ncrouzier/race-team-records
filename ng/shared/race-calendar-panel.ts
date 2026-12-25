import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CalendarDay, DAY_NUMBERS, LEVELS, RaceCalendar } from './race-calendar';
import { Tooltip } from './tooltip';

// The days of the year raced on, as a grid; a click on one picks it. What it
// holds is said beside the count:
//   <div class="panel-body cal-panel" [appRaceCalendar]="calendar" unit="race" (picked)="open($event)">...</div>
@Component({
    selector: '[appRaceCalendar]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Tooltip],
    host: { '[class.cal-highlight-gaps]': 'calendar().highlightMissing' },
    template: `
        <div class="cal-headline">
            <div class="cal-score"><span class="cal-score-value">{{ calendar().daysRaced }}</span><span class="cal-score-total">/ {{ calendar().totalDays }}</span></div>
            <div class="cal-score-text">
                <strong>calendar days raced</strong>
                <span><ng-content /></span>
            </div>
        </div>
        @if (calendar().showMissing) {
            <div class="cal-todo">
                <span class="cal-todo-label"><i class="fa fa-flag-o"></i> Still to fill:</span>
                @for (day of calendar().missing; track day) { <span class="cal-todo-day">{{ day }}</span> }
            </div>
        }
        <div class="cal-grid-wrap">
            <table class="cal-grid">
                <thead><tr><th class="cal-month-label"></th>@for (n of numbers; track n) {<th>{{ n }}</th>}</tr></thead>
                <tbody>
                    @for (month of calendar().months; track month.short) {
                        <tr>
                            <th class="cal-month-label">{{ month.short }}</th>
                            @for (day of month.days; track $index) {
                                <td class="cal-cell {{ classOf(day) }}" [appTooltip]="day?.title" tooltipClass="cal-tooltip" [delay]="120" (click)="pick(day)"></td>
                            }
                        </tr>
                    }
                </tbody>
            </table>
            <!-- For phones: a column per month and a row per day, so all of it fits -->
            <table class="cal-grid cal-grid-phone">
                <thead><tr><th class="cal-day-label"></th>@for (month of calendar().months; track month.short) {<th>{{ month.short }}</th>}</tr></thead>
                <tbody>
                    @for (row of byDay(); track $index) {
                        <tr>
                            <th class="cal-day-label">{{ $index + 1 }}</th>
                            @for (day of row; track $index) {
                                <td class="cal-cell {{ classOf(day) }}" [appTooltip]="day?.title" tooltipClass="cal-tooltip" [delay]="120" (click)="pick(day)"></td>
                            }
                        </tr>
                    }
                </tbody>
            </table>
        </div>
        <div class="cal-legend">
            <span class="cal-legend-item"><span class="cal-cell cal-blank"></span> never raced</span>
            <span class="cal-legend-scale">
                quieter
                @for (n of levels; track n) { <span class="cal-cell cal-level-{{ n }}"></span> }
                busier
            </span>
            @if (calendar().busiest; as busiest) {
                <span class="cal-legend-item"><span class="cal-cell cal-level-8 cal-busiest"></span>
                    busiest: {{ busiest.label }} ({{ busiest.count }} {{ unit() }}{{ busiest.count === 1 ? '' : 's' }}{{ busiest.ties > 1 ? ' each' : '' }})</span>
            }
            <span class="cal-legend-note">click any day to see those races</span>
        </div>
    `,
    styleUrl: './race-calendar-panel.scss'
})
export class RaceCalendarPanel {
    readonly calendar = input.required<RaceCalendar>({ alias: 'appRaceCalendar' });
    // What the busiest day has: "3 races"
    readonly unit = input('result');
    readonly picked = output<CalendarDay>();

    protected readonly numbers = DAY_NUMBERS;
    protected readonly levels = LEVELS;
    protected readonly byDay = computed(() => DAY_NUMBERS.map((_, i) => this.calendar().months.map(({ days }) => days[i])));

    protected classOf(day: CalendarDay | null): string {
        if (!day) return 'cal-pad';
        return day.count ? 'cal-level-' + day.level + (day.isBusiest ? ' cal-busiest' : '') + ' cal-clickable' : 'cal-blank';
    }

    protected pick(day: CalendarDay | null): void { if (day?.count) this.picked.emit(day); }
}
