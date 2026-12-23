import { Directive, ElementRef, OnDestroy, afterRenderEffect, inject, input } from '@angular/core';

type Drawn = { destroy(): void };
// Chart.js 3, which the site loads itself (views/index.ejs)
const library = () => (window as unknown as { Chart: new (canvas: HTMLCanvasElement, config: object) => Drawn }).Chart;

// Draws a chart, again whenever its config changes; none when null
//   <canvas [appChart]="config()"></canvas>
// in an element that has a height.
@Directive({ selector: 'canvas[appChart]' })
export class Chart implements OnDestroy {
    readonly appChart = input.required<object | null>();
    private drawn: Drawn | null = null;

    constructor() {
        const canvas = inject<ElementRef<HTMLCanvasElement>>(ElementRef).nativeElement;
        afterRenderEffect(() => {
            const config = this.appChart();
            this.drawn?.destroy();
            this.drawn = config && new (library())(canvas, config);
        });
    }

    ngOnDestroy(): void { this.drawn?.destroy(); }
}
