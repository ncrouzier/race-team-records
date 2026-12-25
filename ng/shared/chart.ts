import { Directive, ElementRef, OnDestroy, afterRenderEffect, inject, input, signal } from '@angular/core';
import { SITE } from '../site/site';
import { isLoaded, library } from './lazy-load';

interface Drawn { destroy(): void }
type ChartJs = new (canvas: HTMLCanvasElement, config: object) => Drawn;

// Draws a chart (Chart.js, which the first one loads), again whenever its
// config changes; none when null
//   <canvas [appChart]="config()"></canvas>
// in an element that has a height.
@Directive({ selector: 'canvas[appChart]' })
export class Chart implements OnDestroy {
    readonly appChart = input.required<object | null>();
    private readonly site = inject(SITE);
    private readonly ready = signal(isLoaded('chartjs'));
    private drawn: Drawn | null = null;

    constructor() {
        const canvas = inject<ElementRef<HTMLCanvasElement>>(ElementRef).nativeElement;
        afterRenderEffect(() => {
            const config = this.appChart();
            this.drawn?.destroy();
            this.drawn = null;
            if (!config) return;
            if (this.ready()) this.drawn = new (window as unknown as { Chart: ChartJs }).Chart(canvas, config);
            else library('chartjs').then(() => this.ready.set(true), error => this.site.reportError(error));
        });
    }

    ngOnDestroy(): void { this.drawn?.destroy(); }
}
