import { Directive, ElementRef, OnDestroy, afterRenderEffect, inject, input, signal } from '@angular/core';
import { SITE } from '../site/site';

// Chart.js, with the parts the site's charts use (chart-js.ts): its own file,
// which the first chart loads
type ChartJs = typeof import('./chart-js').ChartJs;
let chartJs: ChartJs | null = null;
const loadChartJs = async () => { chartJs = (await import('./chart-js')).ChartJs; };

// Draws a chart, again whenever its config changes; none when null
//   <canvas [appChart]="config()"></canvas>
// in an element that has a height.
@Directive({ selector: 'canvas[appChart]' })
export class Chart implements OnDestroy {
    readonly appChart = input.required<object | null>();
    private readonly site = inject(SITE);
    private readonly ready = signal(!!chartJs);
    private drawn: InstanceType<ChartJs> | null = null;

    constructor() {
        const canvas = inject<ElementRef<HTMLCanvasElement>>(ElementRef).nativeElement;
        afterRenderEffect(() => {
            const config = this.appChart();
            this.drawn?.destroy();
            this.drawn = null;
            if (!config) return;
            if (this.ready()) this.drawn = new chartJs!(canvas, config as ConstructorParameters<ChartJs>[1]);
            else loadChartJs().then(() => this.ready.set(true), error => this.site.reportError(error));
        });
    }

    ngOnDestroy(): void { this.drawn?.destroy(); }
}
