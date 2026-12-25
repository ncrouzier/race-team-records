import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { timeText } from '../../shared/format';
import { TipLine, Tooltip } from '../../shared/tooltip';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import {
    Best, Bests, DistanceGroup, GridRace, Holding, Sexes, Surface, bestsOf, byAge, byYear, colorOf, gridOf, groupsOf, holdersOf, initialsOf, isSurface
} from './record-grid';

// What this browser remembers of the choices, under the names it always had
type Kept = 'customDistances' | 'surfaceFilter' | 'customFilterCollapsed' | 'sexFilter' | 'valueMode';

interface Cell { holding: Holding; value: string; initials: string; color: string; tip: TipLine[] }

@Component({
    selector: 'app-record-grid',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [SiteLink, Tooltip],
    host: { 'style': 'display: block' },
    templateUrl: './record-grid-page.html',
    styleUrl: './record-grid-page.scss'
})
export class RecordGrid implements OnInit {
    readonly by = input.required<'age' | 'year'>();

    private readonly site = inject(SITE);
    private readonly user = inject(USER);

    private readonly bests = signal<Bests | null>(null);
    protected readonly loading = computed(() => !this.bests());
    protected readonly sexes = signal<Sexes>('Both');
    protected readonly surface = signal<Surface>('Road');
    protected readonly best = signal<Best>('time');
    protected readonly folded = signal(false);
    // The distances picked under "Custom": every one, until some are
    private readonly picked = signal<ReadonlySet<string> | null>(null);
    protected readonly selected = signal<string | null>(null);
    protected readonly me = computed(() => {
        const member = this.user()?.member;
        return (typeof member === 'string' ? member : member?._id) ?? null;
    });

    protected readonly allSexes: Sexes[] = ['Men', 'Women', 'Both'];
    protected readonly surfaces: Surface[] = ['Road', 'Track', 'Trail', 'Ultra', 'Custom'];
    protected readonly allBests: { value: Best; text: string }[] = [{ value: 'time', text: 'Time' }, { value: 'agegrade', text: 'Age Grade' }];

    protected readonly grid = computed(() => {
        const bests = this.bests();
        return bests && gridOf(bests, this.surface(), this.sexes(), this.best(), this.by() === 'year');
    });
    protected readonly groups = computed(() => this.surface() === 'Custom' ? groupsOf(this.grid()?.distances ?? []) : []);
    protected readonly distances = computed(() => {
        const all = this.grid()?.distances ?? [];
        return this.surface() === 'Custom' ? all.filter(distance => this.isPicked(distance.key)) : all;
    });
    protected readonly rows = computed(() => {
        const grid = this.grid(), distances = this.distances();
        if (!grid) return [];
        const cells = (of: ReadonlyMap<string, Holding>) => distances.map(({ key }) => ({ key, cell: this.cell(of.get(key)) }));
        return [{ label: 'ALL', allTime: true, cells: cells(grid.allTime) },
            ...grid.rows.map(row => ({ label: String(row), allTime: false, cells: cells(grid.cells.get(row)!) }))];
    });
    protected readonly holders = computed(() => {
        const grid = this.grid();
        return grid ? holdersOf(grid, this.distances()) : [];
    });
    protected readonly colorOf = colorOf;

    ngOnInit(): void {
        this.recall();
        void this.load();
    }

    protected chooseSexes(sexes: Sexes): void {
        this.selected.set(null);
        this.sexes.set(sexes);
        this.keep('sexFilter', sexes);
    }

    protected chooseSurface(surface: Surface): void {
        this.selected.set(null);
        this.surface.set(surface);
        this.keep('surfaceFilter', surface);
    }

    protected chooseBest(best: Best): void {
        this.best.set(best);
        this.keep('valueMode', best);
    }

    protected fold(): void {
        this.folded.update(folded => !folded);
        this.keep('customFilterCollapsed', JSON.stringify(this.folded()));
    }

    protected isPicked(key: string): boolean { return this.picked()?.has(key) ?? true; }

    protected pick(keys: readonly string[], wanted: boolean): void {
        const picked = new Set(this.picked() ?? this.grid()?.distances.map(distance => distance.key));
        keys.forEach(key => wanted ? picked.add(key) : picked.delete(key));
        this.setPicked(picked);
    }
    protected pickAll(): void { this.pick(this.groups().flatMap(group => this.keysOf(group)), true); }
    protected pickNone(): void { this.setPicked(new Set()); }
    protected keysOf(group: DistanceGroup): string[] { return group.distances.map(distance => distance.key); }

    protected toggle(holder: string): void { this.selected.update(selected => selected === holder ? null : holder); }
    protected ring(holder: string): string | null { return this.selected() === holder ? '0 0 0 2px ' + colorOf(holder) : null; }

    protected open(holding: Holding): void { this.site.go('/races/' + holding.raceId); }

    private cell(holding: Holding | undefined): Cell | null {
        if (!holding) return null;
        const { member, holder, agegrade, time } = holding;
        return {
            holding, initials: initialsOf(member), color: colorOf(holder),
            value: this.best() === 'time' ? timeText(time) : agegrade ? agegrade.toFixed(1) + '%' : '',
            tip: [
                { name: 'tt-name', text: member.firstname + ' ' + member.lastname },
                { name: 'tt-race', text: holding.racename },
                { name: 'tt-date', text: new Date(holding.racedate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }) },
                { name: 'tt-time', text: timeText(time) },
                ...(agegrade ? [{ name: 'tt-ag', text: 'AG: ' + agegrade + '%' }] : []),
                { name: 'tt-age', text: (this.by() === 'age' ? 'Age ' : 'Year ') + holding.row }
            ]
        };
    }

    private setPicked(picked: ReadonlySet<string>): void {
        this.picked.set(picked);
        this.keep('customDistances', JSON.stringify([...picked]));
    }

    private async load(): Promise<void> {
        try {
            this.bests.set(bestsOf(await this.site.cached('races') as GridRace[], this.by() === 'age' ? byAge : byYear));
        } catch (error) {
            this.site.reportError(error);
        }
    }

    private nameOf(kept: Kept): string { return 'mcrrcApp.' + this.by() + 'Records.' + kept; }

    // (a browser may refuse to keep anything)
    private keep(kept: Kept, value: string): void {
        try { localStorage.setItem(this.nameOf(kept), value); } catch { /* not kept */ }
    }

    private recall(): void {
        try {
            const kept = (name: Kept) => localStorage.getItem(this.nameOf(name));
            const surface = kept('surfaceFilter'), sexes = kept('sexFilter'), best = kept('valueMode');
            if (isSurface(surface)) this.surface.set(surface);
            if (sexes === 'Men' || sexes === 'Women' || sexes === 'Both') this.sexes.set(sexes);
            if (best === 'time' || best === 'agegrade') this.best.set(best);
            this.folded.set(JSON.parse(kept('customFilterCollapsed') ?? 'false') === true);
            const picked = JSON.parse(kept('customDistances') ?? 'null');
            if (Array.isArray(picked)) this.picked.set(new Set(picked));
        } catch { /* nothing kept, or nothing readable */ }
    }
}

@Component({
    selector: 'app-age-records-page', changeDetection: ChangeDetectionStrategy.OnPush, imports: [RecordGrid], template: '<app-record-grid by="age" />'
})
export class AgeRecordsPage {}

@Component({
    selector: 'app-year-records-page', changeDetection: ChangeDetectionStrategy.OnPush, imports: [RecordGrid], template: '<app-record-grid by="year" />'
})
export class YearRecordsPage {}
