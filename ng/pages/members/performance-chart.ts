import { ChangeDetectionStrategy, Component, computed, effect, input, linkedSignal, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Chart } from '../../shared/chart';
import { timeText } from '../../shared/format';
import { Highlight } from '../../shared/highlight';
import { Result } from '../../shared/result';
import { SearchSelect } from '../../shared/search-select';
import { Tooltip } from '../../shared/tooltip';
import { Point, RacedType, mostRaced, performancesAt, pointsOf, typesRaced } from './performances';

const TIME = '#3498db', AGE_GRADE = '#e74c3c';
const LEVELS = [
    { from: 70, label: 'Regional Level (70%)', color: '#cd7f32' }, { from: 80, label: 'National Level (80%)', color: '#c0c0c0' },
    { from: 90, label: 'World Level (90%)', color: '#ffd700' }
];

// (without the hundredths)
const wholeTime = (hundredths: number) => hundredths > 0 ? timeText(Math.floor(hundredths / 100) * 100) : 'No data';
const dayOf = (date: string) => new Date(date).toLocaleDateString(undefined, { timeZone: 'UTC' });

// What of Chart.js's the options below use
interface Item { dataIndex: number; datasetIndex: number; label: string; parsed: { y: number | null }; dataset: Line }
interface Line { label: string; yAxisID: 'y' | 'y1'; level?: boolean }
interface Drawn {
    data: { datasets: Line[] };
    options: { scales: Record<'y' | 'y1', { display: boolean }> };
    getDatasetMeta(index: number): { hidden: boolean };
    update(): void;
}

// The faster, the higher, beside the age grades; what the pointer is over is
// told, and a click takes it off
function chartOf(name: string, points: readonly Point[], bestOnly: boolean, levels: boolean, takeOff: (point: Point) => void): object {
    const grades = points.flatMap(({ agegrade }) => agegrade ?? []);
    const from = grades.length ? Math.floor(Math.max(0, Math.min(...grades) - 10)) : 0;
    const line = (label: string, color: string, yAxisID: string, data: (number | null)[]) => ({
        label: name + label, data, yAxisID, borderColor: color, backgroundColor: color + '20', borderWidth: 2, fill: false, tension: 0.1,
        pointRadius: 4, pointHoverRadius: 6, spanGaps: false
    });
    const lines = [line(bestOnly ? ' Best Time' : ' Time', TIME, 'y', points.map(({ time }) => time))];
    if (grades.length) lines.push(line(bestOnly ? ' Max Age Grade' : ' Age Grade', AGE_GRADE, 'y1', points.map(({ agegrade }) => agegrade)));
    const levelLines = LEVELS.filter(level => levels && grades.length && level.from >= from).map(({ from, label, color }) => ({
        label, data: points.map(() => from), yAxisID: 'y1', level: true, borderColor: color, backgroundColor: 'transparent', borderWidth: 1, borderDash: [5, 1],
        fill: false, tension: 0, pointRadius: 0, pointHoverRadius: 0
    }));

    return {
        type: 'line',
        data: { labels: points.map(({ label }) => label), datasets: [...lines, ...levelLines] },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: {
                title: { display: true, text: 'Performance by Year - ' + name, font: { size: 16, weight: 'bold' } },
                legend: { display: true, position: 'top', labels: { usePointStyle: true, padding: 20 }, onClick: toggleLine },
                tooltip: {
                    mode: 'index', intersect: false,
                    filter: ({ dataset }: Item) => !dataset.level,
                    callbacks: {
                        title: ([{ dataIndex, label }]: Item[]) => {
                            const race = points[dataIndex]?.race;
                            return race ? race.racename + ' - ' + dayOf(race.date) : 'Year: ' + label;
                        },
                        label: ({ dataset, parsed: { y } }: Item) => {
                            if (y === null) return dataset.label + ': No data';
                            const time = dataset.yAxisID === 'y';
                            return (bestOnly ? dataset.label : time ? 'Time' : 'Age Grade') + ': ' + (time ? wholeTime(y) : y.toFixed(2) + '%');
                        }
                    }
                }
            },
            scales: {
                x: { display: true, title: { display: true, text: 'Year' } },
                y: {
                    type: 'linear', display: true, position: 'left', reverse: true,
                    title: { display: true, text: 'Time', color: TIME }, ticks: { callback: wholeTime, color: TIME }
                },
                y1: {
                    type: 'linear', display: grades.length > 0, position: 'right', min: from, max: 100,
                    title: { display: true, text: 'Age Grade (%)', color: AGE_GRADE }, ticks: { callback: (value: number) => value + '%', color: AGE_GRADE },
                    grid: { drawOnChartArea: false }
                }
            },
            interaction: { mode: 'nearest', axis: 'x', intersect: false },
            onClick: (_: unknown, [on]: { datasetIndex: number; index: number }[]) => {
                if (on && on.datasetIndex < lines.length) takeOff(points[on.index]);
            }
        }
    };
}

// A click in the legend hides a line and its axis; the levels go with the age grades
function toggleLine(_: unknown, { datasetIndex }: { datasetIndex: number }, { chart }: { chart: Drawn }): void {
    const meta = (index: number) => chart.getDatasetMeta(index), lines = chart.data.datasets;
    meta(datasetIndex).hidden = !meta(datasetIndex).hidden;
    for (const axis of ['y', 'y1'] as const) {
        chart.options.scales[axis].display = lines.some((line, index) => line.yAxisID === axis && !line.level && !meta(index).hidden);
    }
    lines.forEach((line, index) => { if (line.level) meta(index).hidden = !chart.options.scales.y1.display; });
    chart.update();
}

// A member's times at a distance over the years (memberBestTimeChart)
@Component({
    selector: 'app-performance-chart',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Chart, Highlight, ReactiveFormsModule, SearchSelect, Tooltip],
    template: `
        <div class="chart-container"><canvas [appChart]="config()"></canvas></div>
        <div class="best-time-chart-controls">
            <div class="best-time-chart-race">
                <label>Race type</label>
                <app-search-select class="stats-year-select best-time-race-select" [formControl]="type" [options]="types()" [text]="textOf" [key]="idOf"
                    label="Race type" placeholder="Select a race type...">
                    <ng-template #chosen let-type><span class="surface-track">{{ type.name }} <span class="{{ colorOf(type) }}">({{ type.surface }})</span> - {{ countOf(type) }}</span></ng-template>
                    <ng-template #row let-type let-term="term"><div><app-highlight [text]="type.name" [term]="term" /> <span class="{{ colorOf(type) }}">(<app-highlight [text]="type.surface" [term]="term" />)</span> - {{ countOf(type) }}</div></ng-template>
                </app-search-select>
                <button type="button" class="mcrrc-btn" aria-label="Reload Graph" appTooltip="Reload Graph" side="right" (click)="restore()"><i class="fa fa-refresh"></i></button>
            </div>
            <div class="best-time-chart-options">
                <label class="best-time-chart-check">
                    <input #box type="checkbox" [checked]="levels()" (change)="levels.set(box.checked)">
                    Show Age Grade Levels
                </label>
                <span class="best-time-chart-mode">
                    <button type="button" class="mcrrc-btn" [class.is-on]="bestOnly()" (click)="bestOnly.set(true)">Best per Year</button>
                    <button type="button" class="mcrrc-btn" [class.is-on]="!bestOnly()" (click)="bestOnly.set(false)">All Performances</button>
                </span>
            </div>
        </div>
    `,
    styleUrl: './performance-chart.scss'
})
export class PerformanceChart {
    readonly results = input.required<readonly Result[]>();

    protected readonly types = computed(() => typesRaced(this.results()));
    protected readonly type = new FormControl<RacedType | null>(null);
    private readonly picked = toSignal(this.type.valueChanges, { initialValue: null });
    protected readonly levels = signal(true);
    protected readonly bestOnly = signal(false);
    private readonly performances = computed(() => this.picked() ? performancesAt(this.results(), this.picked()!._id) : []);
    // Taken off the chart, until something else is shown
    private readonly hidden = linkedSignal<unknown, ReadonlySet<number>>({
        source: () => [this.performances(), this.bestOnly(), this.levels()], computation: () => new Set()
    });
    protected readonly config = computed(() => {
        const type = this.picked(), hidden = this.hidden();
        return type && chartOf(type.name, pointsOf(this.performances(), this.bestOnly(), hidden), this.bestOnly(), this.levels(),
            ({ indexes }) => this.hidden.set(new Set([...hidden, ...indexes])));
    });

    protected readonly textOf = ({ name, surface }: RacedType) => name + ' ' + surface;
    protected readonly idOf = ({ _id }: RacedType) => _id;
    protected readonly colorOf = ({ surface }: RacedType) => surface.replace(/ /g, '') + '-col';
    protected readonly countOf = ({ results }: RacedType) => results + ' result' + (results === 1 ? '' : 's');

    constructor() {
        // The distance raced most, until another is picked
        effect(() => {
            const types = this.types(), before = untracked(this.picked);
            this.type.setValue(types.find(({ _id }) => _id === before?._id) ?? mostRaced(types));
        });
    }

    protected restore(): void { this.hidden.set(new Set()); }
}
