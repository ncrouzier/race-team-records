import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, Injector, OnDestroy, afterNextRender, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { Dialogs } from '../../shared/dialogs';
import { Member, membersToPick, ownMemberId } from '../../shared/members';
import { Pages, Paging } from '../../shared/paging';
import { Track } from '../../shared/track';
import { Api } from '../../site/api';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { CellTips } from './cell-tips';
import { EveryRace } from './every-race';
import { FilterCounts } from './filter-counts';
import { FilterPanel } from './filter-panel';
import { ResultForms } from './forms/result-forms';
import { NO_OPTIONS, Params, Tag, countOf, optionsOf, sameParams, wholeOf } from './filters';
import { NEWEST, Row, RowColumn, RowFilters, RowSort, isNewest, matchingRows, noRowFilters, readRows, rowParams, rowTags, rowsOf, sortedOn, sortedRows } from './result-list';
import { ResultsSearch } from './results-search';

const PAGE = 100;

// Every result of the team, a row each: /individualresults. All that shapes
// the list is in the address (listed in ng/site/addresses.ts).
@Component({
    selector: 'app-result-list-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [CellTips, DatePipe, DecimalPipe, FilterPanel, Pages, ResultsSearch, SiteLink, Track],
    host: { '(document:click)': 'menu.set(null)', '(document:keydown.escape)': 'menu.set(null)' },
    templateUrl: './result-list-page.html',
    styleUrl: './result-list-page.scss'
})
export class ResultListPage implements OnDestroy {
    private readonly site = inject(SITE);
    private readonly forms = inject(ResultForms);
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly injector = inject(Injector);
    private readonly user = inject(USER);
    protected readonly admin = computed(() => this.user()?.role === 'admin');
    private readonly me = computed(() => ownMemberId(this.user()));
    protected readonly counts = new FilterCounts(this.site, 'individual_results');

    private readonly data = new EveryRace(this.site);
    protected readonly failed = this.data.failed;
    protected readonly members = signal<Member[]>([]);
    protected readonly options = computed(() => { const races = this.data.races(); return races ? optionsOf(races) : NO_OPTIONS; });
    private readonly all = computed(() => rowsOf(this.data.races() ?? []));
    // Once what the address asks for has been read
    protected readonly ready = signal(false);

    protected readonly filters = signal<RowFilters>(noRowFilters());
    protected readonly search = signal(this.site.param('q') ?? '');
    protected readonly sort = signal<RowSort>(NEWEST);
    protected readonly highlight = signal<string | null>(null);
    protected readonly panel = signal(false);
    protected readonly count = computed(() => countOf(this.filters()));
    protected readonly tags = computed(() => rowTags(this.filters(), this.options(), this.all()));
    // What "Clear" would undo
    protected readonly clearable = computed(() => this.tags().length > 0 || !!this.search() || !!this.highlight() || !isNewest(this.sort()));

    // (just removed: gone before the list is here again)
    private readonly removed = signal<string | null>(null);
    protected readonly rows = computed(() => sortedRows(matchingRows(this.all(), this.filters(), this.search()), this.sort()).filter(({ _id }) => _id !== this.removed()));
    protected readonly paging = new Paging(this.rows, PAGE);
    protected readonly first = computed(() => (this.paging.page() - 1) * PAGE + 1);
    protected readonly last = computed(() => Math.min(this.paging.page() * PAGE, this.rows().length));
    protected readonly PAGE = PAGE;

    // The result a link points at, and where it is among these
    protected readonly pointed = computed(() => this.highlight() ? this.all().find(({ _id }) => _id === this.highlight()) ?? null : null);
    protected readonly pointedAt = computed(() => this.rows().findIndex(({ _id }) => _id === this.highlight()) + 1);
    // The row whose menu is open
    protected readonly menu = signal<string | null>(null);

    // As wide as its heading, "# (8,555)", and no more: a digit is about 7
    // pixels there, a comma 3
    protected readonly numberWidth = computed(() => {
        const digits = String(this.rows().length).length;
        return digits * 7 + Math.floor((digits - 1) / 3) * 3 + 22 + 'px';
    });

    private readonly list = viewChild<ElementRef<HTMLElement>>('list');
    // A link to this list, followed from this list
    private readonly unwatch = this.site.watchParams(() => { if (this.ready() && !this.inAddress()) this.read(); });

    constructor() {
        effect(() => {
            const params = this.params();
            if (this.ready() && !untracked(() => this.inAddress())) this.site.setParams(params, true);
        });
        membersToPick(this.site, 'firstname').then(members => this.members.set(members), error => this.site.reportError(error));
        void this.data.load().then(() => { if (this.data.races()) this.read(); });
    }

    ngOnDestroy(): void { this.unwatch(); }

    protected find(text: string): void {
        this.search.set(text);
        this.paging.go(1);
        this.counts.searched(text, () => this.rows().length);
    }
    protected change(filters: Partial<RowFilters>): void {
        this.filters.update(before => ({ ...before, ...filters }));
        this.paging.go(1);
    }
    protected remove(tag: Tag<RowFilters>): void {
        this.change(tag.off(this.filters()));
        this.counts.cleared(tag.type);
    }
    protected clearAll(): void {
        this.search.set('');
        this.highlight.set(null);
        this.sort.set(NEWEST);
        this.change(noRowFilters());
        this.counts.cleared('all');
    }

    protected sortOn(by: RowColumn): void {
        this.sort.update(sort => sortedOn(sort, by));
        this.paging.go(1);
        this.site.track('sort_list', { list: 'individual_results', column: by, direction: this.sort().down ? 'desc' : 'asc' });
    }
    protected icon(by: RowColumn): string { return this.sort().by !== by ? 'fa-sort ir-sort-idle' : this.sort().down ? 'fa-sort-desc' : 'fa-sort-asc'; }

    protected showPointed(): void {
        if (!this.pointedAt()) return;
        this.paging.go(Math.ceil(this.pointedAt() / PAGE));
        const show = () => this.list()?.nativeElement.querySelector('.ir-highlight')?.scrollIntoView({ block: 'center' });
        // (a frame later: on arrival the browser first brings the search
        // field, which has the autofocus, into view)
        afterNextRender(() => requestAnimationFrame(show), { injector: this.injector });
    }

    // Another page is read from its top
    protected toTop(): void {
        const list = this.list()?.nativeElement;
        if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    protected isMine({ runners }: Row): boolean { return !!this.me() && runners.some(({ _id }) => _id === this.me()); }
    protected open({ _id }: Row): void {
        this.site.track('select_content', { content_type: 'result', item_id: _id, source: 'individual_results_row' });
        this.site.go('/results/' + _id);
    }

    // ---- For admins ----

    // (inside the row, which opens the result)
    protected toggleMenu(event: Event, { _id }: Row): void {
        event.stopPropagation();
        this.menu.update(open => open === _id ? null : _id);
    }

    // Places, bests and records may move with it: all of them again
    protected async edit({ _id, race }: Row): Promise<void> {
        const saved = await this.forms.editResult(_id);
        if (saved) await this.data.refresh([race._id, saved.race._id]);
    }

    protected async delete({ _id, names, race }: Row): Promise<void> {
        if (!await this.dialogs.confirm('Delete result?', 'Delete ' + names + "'s result at " + race.name + '? This cannot be undone.')) return;
        try {
            await this.api.delete('results/' + _id);
        } catch {
            return this.site.notify(false, 'Error while deleting result!');
        }
        this.site.notify(true, 'Result deleted successfully!');
        this.site.track('admin_action', { action: 'result_delete' });
        this.removed.set(_id);
        await this.data.refresh([race._id]);
    }

    // ---- The address ----

    private params(): Params { return rowParams({ filters: this.filters(), search: this.search(), sort: this.sort(), highlight: this.highlight() }, this.paging.page()); }
    private inAddress(): boolean { return sameParams(this.params(), name => this.site.param(name)); }

    private read(): void {
        const param = (name: string) => this.site.param(name);
        const { filters, search, sort, highlight } = readRows(param, this.options(), this.all());
        this.filters.set(filters);
        // (or what was typed meanwhile)
        if (this.ready()) this.search.set(search);
        this.sort.set(sort);
        this.highlight.set(highlight);
        this.paging.go(1);
        this.paging.go(Math.min(wholeOf(param('page')) ?? 1, this.paging.last()));
        this.ready.set(true);
        this.showPointed();
    }
}
