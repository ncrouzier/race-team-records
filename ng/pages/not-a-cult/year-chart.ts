import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Chart } from '../../shared/chart';

// What it uses of Chart.js
interface Bar { index: number }
interface HoverEvent { native: { target: HTMLElement } }

@Component({
    selector: 'app-year-chart',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Chart],
    host: { 'style': 'display: block' },
    template: '<div style="position: relative; height: 250px;"><canvas [appChart]="config()"></canvas></div>'
})
export class YearChart {
    readonly years = input.required<{ year: number; count: number }[]>();
    readonly picked = output<number>();

    protected readonly config = computed(() => {
        const years = this.years();
        return {
            type: 'bar',
            data: {
                labels: years.map(({ year }) => year),
                datasets: [{
                    label: 'Parkruns Attended', data: years.map(({ count }) => count),
                    backgroundColor: '#00ceae', borderColor: '#00ceae', borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                onHover: (event: HoverEvent, bars: Bar[]) => { event.native.target.style.cursor = bars.length ? 'pointer' : 'default'; },
                onClick: (_: unknown, bars: Bar[]) => { if (bars.length) this.picked.emit(years[bars[0].index].year); },
                plugins: {
                    legend: { display: false },
                    tooltip: { callbacks: { label: (context: { parsed: { y: number } }) => context.parsed.y + ' parkruns' } }
                },
                scales: { y: { beginAtZero: true, ticks: { stepSize: 1, precision: 0 } } }
            }
        };
    });
}
