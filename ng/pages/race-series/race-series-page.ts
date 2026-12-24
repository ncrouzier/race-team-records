import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Dialogs } from '../../shared/dialogs';
import { Pages, Paging } from '../../shared/paging';
import { Tooltip } from '../../shared/tooltip';
import { Api, reason } from '../../site/api';
import { onlyFor } from '../../site/only-for';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { Pair, RaceRow, SeriesSummary, Ungrouped, matches, seriesNameFor, toggled, yearsOf } from './series';
import { SeriesSelect } from './series-select';

type Tab = 'review' | 'all' | 'ungrouped' | 'merges';

const SEARCH_DELAY_MS = 300;

// Admins: race series, the same race across editions. The matcher only suggests
// links (app/raceSeriesMatcher.js); everything here is an admin confirming,
// rejecting or regrouping them (API: app/raceSeriesRoutes.js).
@Component({
    selector: 'app-race-series-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, Pages, ReactiveFormsModule, SeriesSelect, SiteLink, Tooltip],
    templateUrl: './race-series-page.html',
    styleUrl: './race-series-page.scss'
})
export class RaceSeriesPage implements OnDestroy {
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly site = inject(SITE);

    protected readonly tabs: { key: Tab; label: string }[] = [
        { key: 'review', label: 'To review' }, { key: 'all', label: 'All series' },
        { key: 'ungrouped', label: 'Ungrouped races' }, { key: 'merges', label: 'Possible merges' }
    ];
    protected readonly tab = signal((this.site.param('tab') || 'review') as Tab);

    // To review, and all
    protected readonly series = signal<SeriesSummary[]>([]);
    protected readonly state = signal<'loading' | 'loaded' | 'failed'>('loading');
    protected readonly error = signal('');
    protected readonly busy = signal<ReadonlySet<string>>(new Set());
    protected readonly bulkBusy = signal(false);
    protected readonly text = signal('');
    protected readonly onlyFlagged = signal(false);
    protected readonly allText = signal('');
    protected readonly clubOnly = signal(false);

    private readonly pending = computed(() => this.series().filter(({ pending }) => pending > 0));
    protected readonly pendingTotal = computed(() => this.pending().length);
    protected readonly toReview = computed(() =>
        this.pending().filter(one => (!this.onlyFlagged() || one.flagged > 0) && matches(one, this.text().trim())));
    // The bulk of them: every edition has exactly the same name and distance
    protected readonly clean = computed(() => this.toReview().filter(({ flagged }) => flagged === 0));
    protected readonly all = computed(() =>
        this.series().filter(one => (!this.clubOnly() || one.clubRace) && matches(one, this.allText().trim())));
    protected readonly reviewPaging = new Paging(this.toReview, 25);
    protected readonly allPaging = new Paging(this.all, 50);
    protected readonly yearsOf = yearsOf;

    // Ungrouped races
    protected readonly ungrouped = signal<Ungrouped | null>(null);
    protected readonly ungroupedLoading = signal(false);
    protected readonly search = signal('');
    protected readonly selected = signal<ReadonlySet<string>>(new Set());
    protected readonly newName = signal('');
    protected readonly target = new FormControl<SeriesSummary | null>(null);
    protected readonly targetChosen = toSignal(this.target.valueChanges, { initialValue: null });
    protected readonly groupError = signal('');
    private searching?: ReturnType<typeof setTimeout>;
    private latestSearch = 0;

    // Possible merges
    protected readonly pairs = signal<Pair[] | null>(null);
    protected readonly pairsLoading = signal(false);
    protected readonly pairsError = signal('');
    protected readonly busyPairs = signal<ReadonlySet<Pair>>(new Set());
    protected readonly pairErrors = signal<ReadonlyMap<Pair, string>>(new Map());

    constructor() {
        onlyFor(['admin'], () => {
            void this.load();
            this.loadTab();
        });
    }

    ngOnDestroy(): void { clearTimeout(this.searching); }

    protected show(event: Event, tab: Tab): void {
        event.preventDefault();
        this.tab.set(tab);
        this.site.setParams({ tab });
        this.loadTab();
    }

    private loadTab(): void {
        if (this.tab() === 'merges' && !this.pairs()) void this.loadPairs();
        if (this.tab() === 'ungrouped' && !this.ungrouped()) void this.loadUngrouped();
    }

    // ---- Series -------------------------------------------------------------

    private async load(): Promise<void> {
        try {
            this.series.set(await this.api.get<SeriesSummary[]>('race-series'));
            this.state.set('loaded');
        } catch {
            this.state.set('failed');
        }
    }

    private change(ids: string[], changes: Partial<SeriesSummary>): void {
        this.series.update(series => series.map(one => ids.includes(one._id) ? { ...one, ...changes } : one));
    }

    // Marks or unmarks every edition at once: ticked only when all are club races
    protected async setClubRace(one: SeriesSummary, box: HTMLInputElement): Promise<void> {
        const clubRace = !one.clubRace;
        this.busy.update(busy => toggled(busy, one._id));
        try {
            await this.api.post('race-series/' + one._id + '/club-race', { clubRace });
            this.change([one._id], { clubRace, clubRaces: clubRace ? one.total : 0 });
        } catch (failure) {
            box.checked = one.clubRace;
            this.error.set(reason(failure, 'The races could not be updated.'));
        }
        this.busy.update(busy => toggled(busy, one._id));
    }

    protected async confirmAll({ _id }: SeriesSummary): Promise<void> {
        this.busy.update(busy => toggled(busy, _id));
        try {
            await this.api.post('race-series/' + _id + '/confirm', { all: true });
            this.change([_id], { pending: 0, flagged: 0 });
        } catch (failure) {
            this.error.set(reason(failure, 'The series could not be confirmed.'));
        }
        this.busy.update(busy => toggled(busy, _id));
    }

    protected async confirmClean(): Promise<void> {
        const seriesIds = this.clean().map(({ _id }) => _id);
        if (!await this.dialogs.confirm('Confirm series',
            'Confirm all suggestions in ' + seriesIds.length + ' series? Every edition in these has the same name and distance.')) return;
        this.bulkBusy.set(true);
        try {
            await this.api.post('race-series/confirm', { seriesIds });
            this.change(seriesIds, { pending: 0 });
        } catch (failure) {
            this.error.set(reason(failure, 'The series could not be confirmed.'));
        }
        this.bulkBusy.set(false);
    }

    // ---- Ungrouped races ----------------------------------------------------

    protected searchFor(text: string): void {
        this.search.set(text.trim());
        clearTimeout(this.searching);
        this.searching = setTimeout(() => void this.loadUngrouped(), SEARCH_DELAY_MS);
    }

    private async loadUngrouped(): Promise<void> {
        const mine = ++this.latestSearch;
        this.ungroupedLoading.set(true);
        const found = await this.api.get<Ungrouped>('race-series/ungrouped', { q: this.search() }).catch(() => null);
        // Not the answer to an earlier search that took longer
        if (mine !== this.latestSearch) return;
        if (found) this.ungrouped.set(found);
        this.ungroupedLoading.set(false);
    }

    // The first race picked suggests the series name
    protected toggleRace(race: RaceRow): void {
        this.selected.update(selected => toggled(selected, race._id));
        if (this.selected().has(race._id) && !this.newName()) this.newName.set(seriesNameFor(race));
    }

    protected async createSeries(): Promise<void> {
        await this.group('race-series', { name: this.newName().trim() }, 'The series could not be created.');
    }

    protected async addToSeries(): Promise<void> {
        await this.group('race-series/' + this.target.value!._id + '/add', {}, 'The races could not be added.');
    }

    private async group(path: string, data: object, otherwise: string): Promise<void> {
        this.groupError.set('');
        try {
            await this.api.post(path, { ...data, raceIds: [...this.selected()] });
        } catch (failure) {
            return this.groupError.set(reason(failure, otherwise));
        }
        this.selected.set(new Set());
        this.newName.set('');
        this.target.setValue(null);
        void this.loadUngrouped();
        void this.load();
    }

    // ---- Possible merges ----------------------------------------------------

    private async loadPairs(): Promise<void> {
        this.pairsLoading.set(true);
        try {
            this.pairs.set(await this.api.get<Pair[]>('race-series/possible-merges'));
        } catch (failure) {
            this.pairsError.set(reason(failure, 'The possible merges could not be loaded.'));
        }
        this.pairsLoading.set(false);
    }

    // Two series: the second goes into the first. A series and a race: the race does.
    protected async merge(pair: Pair): Promise<void> {
        const { first, second } = pair;
        const isSeries = second.type === 'series';
        const merged = await this.settle(pair, this.api.post('race-series/' + first._id + (isSeries ? '/merge' : '/add'),
            isSeries ? { sourceId: second._id } : { raceIds: [second._id] }), 'That could not be merged.');
        if (!merged) return;
        // The series that is gone may be in other pairs too
        if (isSeries) void this.loadPairs();
        else this.drop(pair);
        void this.load();
    }

    protected async notSame(pair: Pair): Promise<void> {
        const { first, second } = pair;
        const isSeries = second.type === 'series';
        if (await this.settle(pair, this.api.post('race-series/' + first._id + (isSeries ? '/distinct' : '/reject'),
            isSeries ? { otherId: second._id } : { raceIds: [second._id] }), 'That could not be saved.')) this.drop(pair);
    }

    // Its buttons stay off once done: it is about to go
    private async settle(pair: Pair, saving: Promise<unknown>, otherwise: string): Promise<boolean> {
        this.busyPairs.update(busy => toggled(busy, pair));
        try {
            await saving;
            return true;
        } catch (failure) {
            this.busyPairs.update(busy => toggled(busy, pair));
            this.pairErrors.update(errors => new Map(errors).set(pair, reason(failure, otherwise)));
            return false;
        }
    }

    private drop(pair: Pair): void {
        this.pairs.update(pairs => pairs && pairs.filter(one => one !== pair));
    }
}
