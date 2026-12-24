import { Directive, ElementRef, OnDestroy, effect, inject, input } from '@angular/core';
import { library } from '../../shared/lazy-load';
import { racesPath } from '../../shared/results-lists';
import { SITE } from '../../site/site';
import { PlaceCount, PlaceKind } from './places';

// What of Datamaps and d3 (version 3) is used here
interface Shape { id: string; properties: { name: string }; fillColor?: string }
interface Selection {
    attr(name: string, value: string): Selection;
    style(name: string, value: string): Selection;
    on(event: string, listener: () => void): Selection;
    selectAll(selector: string): Selection;
    each(each: (this: Element, shape: Shape) => void): Selection;
    call(behavior: unknown): Selection;
}
interface Drawn { svg: Selection; resize(): void }
interface Libraries {
    Datamap: new (options: object) => Drawn;
    d3: {
        select(element: Element): Selection;
        scale: { log(): { domain(ends: number[]): { range(colors: string[]): (n: number) => string } } };
        behavior: { zoom(): { on(event: 'zoom', listener: () => void): unknown } };
        event: { translate: number[]; scale: number };
    };
}

const FEWEST = '#007196', MOST = 'red', NONE = '#afafaf';

// The US or the world, each state or country the redder the more races were
// run there; a click on one opens them
//   <div appRaceMap="state" [counts]="counts()" runner="robinashdown" style="min-height:700px;"></div>
@Directive({ selector: 'div[appRaceMap]', host: { 'class': 'race-map', '(window:resize)': 'map?.resize()' } })
export class RaceMap implements OnDestroy {
    readonly appRaceMap = input.required<PlaceKind>();
    // null until known: nothing is drawn
    readonly counts = input.required<readonly PlaceCount[] | null>();
    // Whose races, when not the team's
    readonly runner = input<string | null>(null);

    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly site = inject(SITE);
    protected map: Drawn | null = null;
    private gone = false;

    constructor() {
        effect(() => {
            const counts = this.counts(), kind = this.appRaceMap(), runner = this.runner();
            if (!counts) return;
            library('datamaps').then(() => {
                if (!this.gone && counts === this.counts()) this.draw(kind, counts, runner);
            }, error => this.site.reportError(error));
        });
    }

    ngOnDestroy(): void { this.gone = true; }

    private draw(kind: PlaceKind, places: readonly PlaceCount[], runner: string | null): void {
        const { Datamap, d3 } = window as unknown as Libraries;
        const all = places.map(({ count }) => count), fewest = Math.min(...all), most = Math.max(...all);
        // (a scale needs two different ends)
        const colorOf = fewest < most ? d3.scale.log().domain([fewest, most]).range([FEWEST, MOST]) : () => FEWEST;
        const races = new Map(places.map(({ code, count }) => [code, count]));

        this.element.replaceChildren();
        this.map = new Datamap({
            element: this.element,
            scope: kind === 'state' ? 'usa' : 'world',
            projection: kind === 'state' ? 'albersUsa' : 'mercator',
            responsive: true,
            fills: { defaultFill: NONE },
            data: Object.fromEntries(places.map(({ code, count }) => [code, { count, fillColor: colorOf(count) }])),
            geographyConfig: {
                highlightBorderWidth: 2, highlightBorderColor: MOST,
                highlightFillColor: ({ fillColor }: Shape) => fillColor || NONE,
                popupTemplate: ({ properties }: Shape, data: { count: number } | null) => {
                    const count = data?.count ?? 0;
                    return '<div class="hoverinfo"><strong>' + count + (count === 1 ? ' race' : ' races') + ' ran in ' + properties.name + '</strong></div>';
                }
            },
            done: ({ svg }: Drawn) => {
                svg.call(d3.behavior.zoom().on('zoom', () => {
                    svg.selectAll('g').attr('transform', 'translate(' + d3.event.translate + ')scale(' + d3.event.scale + ')');
                }));
                const open = (code: string) => this.site.go(racesPath({ [kind]: code, runner }));
                svg.selectAll('.datamaps-subunit').each(function ({ id }) {
                    if (races.get(id)) d3.select(this).style('cursor', 'pointer').on('click', () => open(id));
                });
            }
        });
    }
}
