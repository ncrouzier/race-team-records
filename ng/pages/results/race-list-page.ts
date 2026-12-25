import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnDestroy, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { keep, recall } from '../../shared/kept';
import { Member, membersToPick } from '../../shared/members';
import { Pages } from '../../shared/paging';
import { Track } from '../../shared/track';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { FilterCounts } from './filter-counts';
import { FilterPanel } from './filter-panel';
import { NO_OPTIONS, Tag, optionsOf, sameParams } from './filters';
import { EveryRace } from './every-race';
import { ResultForms } from './forms/result-forms';
import { RaceFilters, matching, noRaceFilters, raceFilterCount, raceParams, raceTags, readRaceFilters } from './race-list';
import { RaceRows } from './race-rows';
import { ResultsSearch } from './results-search';

const KEPT = 'resultsPageSize';

// Every race of the team, with its results: /results. The filters are in the
// address, so that a list can be linked to.
@Component({
    selector: 'app-race-list-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DecimalPipe, FilterPanel, Pages, RaceRows, ResultsSearch, SiteLink, Track],
    templateUrl: './race-list-page.html',
    styleUrl: './race-list-page.scss'
})
export class RaceListPage implements OnDestroy {
    private readonly site = inject(SITE);
    private readonly forms = inject(ResultForms);
    private readonly user = inject(USER);
    protected readonly admin = computed(() => this.user()?.role === 'admin');
    protected readonly counts = new FilterCounts(this.site, 'race_results');

    private readonly data = new EveryRace(this.site);
    protected readonly failed = this.data.failed;
    protected readonly members = signal<Member[]>([]);
    protected readonly options = computed(() => { const races = this.data.races(); return races ? optionsOf(races) : NO_OPTIONS; });
    // Once what the address asks for has been read
    protected readonly ready = signal(false);

    protected readonly filters = signal<RaceFilters>(noRaceFilters());
    protected readonly search = signal(this.site.param('q') ?? '');
    protected readonly panel = signal(false);
    protected readonly count = computed(() => raceFilterCount(this.filters()));
    protected readonly tags = computed(() => raceTags(this.filters(), this.options()));
    protected readonly shown = computed(() => matching(this.data.races() ?? [], this.filters(), this.search()));

    protected readonly sizes = [5, 10, 25, 50, 100];
    protected readonly size = signal(recall<{ pageSize?: number }>(KEPT)?.pageSize ?? 10);

    protected readonly list = viewChild(RaceRows);

    // A link to this list, followed from this list
    private readonly unwatch = this.site.watchParams(() => { if (this.ready() && !this.inAddress()) this.read(); });

    constructor() {
        effect(() => {
            const params = raceParams(this.filters(), this.search());
            if (this.ready() && !untracked(() => this.inAddress())) this.site.setParams(params, true);
        });
        void this.load();
    }

    ngOnDestroy(): void { this.unwatch(); }

    protected find(text: string): void {
        this.search.set(text);
        this.counts.searched(text, () => this.shown().length);
    }
    protected clearSearch(): void {
        this.search.set('');
        this.counts.cleared('search');
    }

    protected change(filters: Partial<RaceFilters>): void { this.filters.update(before => ({ ...before, ...filters })); }
    protected remove(tag: Tag<RaceFilters>): void {
        this.change(tag.off(this.filters()));
        this.counts.cleared(tag.type);
    }
    protected clearAll(): void {
        this.search.set('');
        this.filters.set(noRaceFilters());
        this.counts.cleared('all');
    }

    protected resize(size: number): void {
        this.size.set(size);
        keep(KEPT, { pageSize: size });
    }

    // ---- For admins ----

    protected refresh(races: string[]): void { void this.data.refresh(races); }
    protected async add(): Promise<void> { await this.forms.addResults(null, ({ race }) => this.refresh([race._id])); }

    protected async load(): Promise<void> {
        const members = membersToPick(this.site, 'firstname').then(all => this.members.set(all), error => this.site.reportError(error));
        await Promise.all([this.data.load(), members]);
        if (this.data.races() && !this.ready()) this.read();
    }

    private inAddress(): boolean { return sameParams(raceParams(this.filters(), this.search()), name => this.site.param(name)); }
    private read(): void {
        const again = this.ready();
        this.filters.set(readRaceFilters(name => this.site.param(name), this.options(), this.members()));
        // (or what was typed meanwhile)
        if (again) this.search.set(this.site.param('q') ?? '');
        this.ready.set(true);
    }
}

