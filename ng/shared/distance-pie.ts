import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

export interface Slice { name: string; count: number; percentage: number }

const WIDTH = 350, HEIGHT = 250, RADIUS = HEIGHT / 2;
const COLORS = [
    '#007bff', '#28a745', '#ffc107', '#fd7e14', '#e83e8c', '#dc3545', '#6f42c1', '#6c757d',
    '#20c997', '#17a2b8', '#ff6b6b', '#4ecdc4', '#45b7d1', '#96ceb4', '#feca57', '#ff9ff3',
    '#54a0ff', '#5f27cd', '#00d2d3', '#ff9f43', '#10ac84', '#ee5a24', '#0abde3', '#48dbfb',
    '#2ecc71', '#9b59b6', '#f39c12', '#1abc9c', '#34495e', '#e67e22', '#3498db', '#8e44ad',
    '#16a085', '#c0392b', '#d35400', '#27ae60', '#2980b9', '#f1c40f', '#7f8c8d', '#95a5a6'
];
// The legend's height, by its rows of three
const legendHeight = (slices: number) => Math.ceil(slices / 3) * 20 + 30;

// The slice between two shares of the whole, from the top and clockwise
function piece(from: number, to: number): string {
    const at = (share: number) => [Math.sin(share * 2 * Math.PI) * RADIUS, -Math.cos(share * 2 * Math.PI) * RADIUS].join(',');
    const arc = 'A' + RADIUS + ',' + RADIUS + ' 0 ';
    if (to - from > 0.999999) return 'M0,' + RADIUS + arc + '1,1 0,' + -RADIUS + arc + '1,1 0,' + RADIUS + 'Z';
    return 'M' + at(from) + arc + (to - from > 0.5 ? 1 : 0) + ',1 ' + at(to) + 'L0,0Z';
}

// The distances raced, as a pie with its legend; a click on either picks one.
// (d3PieChart in otherDirectives.js, without d3)
@Component({
    selector: 'app-distance-pie',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="d3-pie-chart-container" style="display: flex; flex-direction: column; align-items: center; width: 100%;">
            <div class="d3-pie-svg"><svg [attr.width]="width" [attr.height]="height()" [attr.viewBox]="'0 0 ' + width + ' ' + height()" style="overflow: visible;">
                <g [attr.transform]="'translate(' + width / 2 + ',' + height() / 2 + ')'">
                    @for (piece of pieces(); track $index) {
                        <g class="slice" style="cursor: pointer;"><path [attr.d]="piece" [attr.fill]="colors[$index % colors.length]" stroke="#fff" stroke-width="2" style="transition: all 0.3s ease;"
                            [attr.transform]="lit() === $index ? 'scale(1.10)' : 'scale(1)'" [style.opacity]="lit() === $index ? 0.85 : 1"
                            (mouseenter)="point($event, $index)" (mouseleave)="unpoint()" (click)="picked.emit(slices()[$index])" /></g>
                    }
                </g>
            </svg></div>
            <div class="d3-pie-legend" [style.height.px]="legend()" style="display: flex; flex-flow: wrap; justify-content: left; align-items: flex-start; overflow-y: visible; margin-top: 8px; padding: 15px;
                background-color: #f8f9fa; border-radius: 6px; border: 1px solid #dee2e6; min-height: 120px; min-width: 200px; max-width: 500px;">
                @for (slice of slices(); track $index) {
                    <div class="legend-item" style="display: flex; align-items: center; margin: 4px 0; cursor: pointer; transition: all 0.2s ease;"
                        [style.padding]="lit() === $index ? '2px 4px' : '2px 0'" [style.border-radius]="lit() === $index ? '4px' : '0'"
                        [style.background-color]="lit() === $index ? 'rgba(0, 123, 255, 0.1)' : 'transparent'"
                        (mouseenter)="lit.set($index)" (mouseleave)="unpoint()" (click)="picked.emit(slice)"
                        ><span style="display: inline-block; width: 14px; height: 14px; margin-left: 5px; border: 1px solid #fff; border-radius: 2px;" [style.background-color]="colors[$index % colors.length]"></span
                        ><span style="font-size: 12px; color: black; font-weight: 500;">{{ short(slice.name) }} ({{ slice.count }})</span></div>
                }
            </div>
        </div>
        @if (tip(); as tip) {
            <div class="d3-tooltip" style="position: fixed; background: rgba(0, 0, 0, 0.8); color: white; padding: 8px; border-radius: 4px; font-size: 12px; pointer-events: none; z-index: 1000;"
                [style.left.px]="tip.left" [style.top.px]="tip.top"><strong>{{ tip.slice.name }}</strong><br>{{ tip.slice.count }} races ({{ tip.slice.percentage }}%)</div>
        }
    `
})
export class DistancePie {
    readonly slices = input.required<readonly Slice[]>();
    readonly picked = output<Slice>();

    protected readonly width = WIDTH;
    protected readonly colors = COLORS;
    protected readonly legend = computed(() => legendHeight(this.slices().length));
    protected readonly height = computed(() => Math.max(HEIGHT, this.legend()));
    protected readonly pieces = computed(() => {
        const total = this.slices().reduce((sum, { count }) => sum + count, 0);
        let before = 0;
        return this.slices().map(({ count }) => piece(before / total, (before += count) / total));
    });
    // The one pointed at, on the pie or in the legend
    protected readonly lit = signal<number | null>(null);
    protected readonly tip = signal<{ slice: Slice; left: number; top: number } | null>(null);

    protected short(name: string): string { return name.length > 16 ? name.slice(0, 16) + '...' : name; }

    protected point({ clientX, clientY }: MouseEvent, index: number): void {
        this.lit.set(index);
        this.tip.set({ slice: this.slices()[index], left: clientX + 10, top: clientY - 10 });
    }

    protected unpoint(): void {
        this.lit.set(null);
        this.tip.set(null);
    }
}
