import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { select } from 'd3-selection';
import { ZoomBehavior, zoom, zoomIdentity } from 'd3-zoom';
import { racesPath } from '../../shared/results-lists';
import { Api } from '../../site/api';
import { SITE } from '../../site/site';
import { MapFile, Shape, colorsOf, shapesOf } from './map-shapes';
import { PlaceCount, PlaceKind } from './places';

// The US or the world, each state or country the redder the more races were
// run there; a click on one opens them. Dragged, and zoomed with the wheel, two
// fingers or a double click.
//   <div appRaceMap="state" [counts]="counts()" runner="robinashdown" style="min-height:700px;"></div>
@Component({
    selector: 'div[appRaceMap]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { 'class': 'race-map', '(window:resize)': 'measure()' },
    template: `
        <svg #svg>
            <g [attr.transform]="moved()">
                @for (shape of shapes(); track shape.code) {
                    <path [attr.data-code]="shape.code" [attr.d]="shape.path" [style.fill]="colors().get(shape.code)" [class.has-races]="races().get(shape.code)"
                        (mouseenter)="point(shape, $event)" (mousemove)="point(shape, $event)" (mouseleave)="over.set(null)" (click)="open(shape)"></path>
                }
                <!-- The one pointed at, over its neighbors -->
                @if (over(); as at) {<path class="is-over" [attr.d]="at.shape.path" [style.fill]="colors().get(at.shape.code)"></path>}
            </g>
        </svg>
        @if (over(); as at) {<div class="race-map-tip" [style.left.px]="at.x" [style.top.px]="at.y"><strong>{{ tip() }}</strong></div>}
    `,
    styleUrl: './race-map.scss'
})
export class RaceMap {
    readonly appRaceMap = input.required<PlaceKind>();
    // null until known: nothing is drawn
    readonly counts = input.required<readonly PlaceCount[] | null>();
    // Whose races, when not the team's
    readonly runner = input<string | null>(null);

    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
    private readonly server = inject(Api);
    private readonly site = inject(SITE);

    private readonly map = signal<{ kind: PlaceKind; file: MapFile } | null>(null);
    private readonly size = signal({ width: 0, height: 0 });
    protected readonly shapes = computed(() => {
        const map = this.map(), { width, height } = this.size();
        return map && width && this.counts() ? shapesOf(map.file, map.kind, width, height) : [];
    });
    protected readonly races = computed(() => new Map((this.counts() ?? []).map(({ code, count }) => [code, count])));
    protected readonly colors = computed(() => colorsOf(this.counts() ?? []));

    protected readonly moved = signal(String(zoomIdentity));
    private zooming: ZoomBehavior<SVGSVGElement, unknown> | null = null;

    protected readonly over = signal<{ shape: Shape; x: number; y: number } | null>(null);
    protected readonly tip = computed(() => {
        const { code, name } = this.over()!.shape, count = this.races().get(code) ?? 0;
        return count + (count === 1 ? ' race' : ' races') + ' ran in ' + name;
    });

    constructor() {
        effect(() => void this.load(this.appRaceMap()));
        // Another's map starts whole
        afterRenderEffect(() => {
            if (this.counts()) untracked(() => {
                this.measure();
                this.whole();
            });
        });
    }

    protected measure(): void {
        const { offsetWidth: width, offsetHeight: height } = this.element;
        // (a phone's bars coming and going resize the window too)
        if (width === this.size().width) return;
        this.size.set({ width, height });
        this.whole();
    }

    protected point(shape: Shape, { clientX, clientY }: MouseEvent): void {
        const { left, top } = this.element.getBoundingClientRect();
        this.over.set({ shape, x: clientX - left, y: clientY - top + 30 });
    }

    protected open({ code }: Shape): void {
        if (this.races().get(code)) this.site.go(racesPath({ [this.appRaceMap()]: code, runner: this.runner() }));
    }

    private async load(kind: PlaceKind): Promise<void> {
        try {
            const file = await this.server.get<MapFile>('/data/maps/' + kind + '.json');
            if (kind === this.appRaceMap()) this.map.set({ kind, file });
        } catch (error) {
            this.site.reportError(error);
        }
    }

    private whole(): void {
        const svg = select(this.svg().nativeElement);
        this.zooming ??= zoom<SVGSVGElement, unknown>().on('zoom', ({ transform }) => this.moved.set(String(transform)));
        svg.call(this.zooming).call(this.zooming.transform, zoomIdentity);
    }
}
