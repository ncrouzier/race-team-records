import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, effect, input, output, viewChild } from '@angular/core';

// Chart.js, which every page of the site loads (views/index.ejs)
interface Bar { index: number }
interface HoverEvent { native: { target: HTMLElement } }
declare const Chart: new (context: CanvasRenderingContext2D, config: object) => { destroy(): void };

@Component({
    selector: 'app-year-chart',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { 'style': 'display: block' },
    template: '<div style="position: relative; height: 250px;"><canvas #canvas></canvas></div>'
})
export class YearChart implements OnDestroy {
    readonly years = input.required<{ year: number; count: number }[]>();
    readonly picked = output<number>();

    private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
    private chart: { destroy(): void } | null = null;

    constructor() {
        effect(() => {
            const years = this.years();
            this.chart?.destroy();
            this.chart = new Chart(this.canvas().nativeElement.getContext('2d')!, {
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
            });
        });
    }

    ngOnDestroy(): void { this.chart?.destroy(); }
}
