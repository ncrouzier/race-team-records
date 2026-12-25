import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Pages, Paging } from '../../shared/paging';
import { Tooltip } from '../../shared/tooltip';
import { Settled, Track } from '../../shared/track';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { LIST_ORDERS, ListColumn, SeriesRow, Sort, listOf, sortedOn, yearsText } from './series';

const ROWS_PER_PAGE = 50;

// Every race series: the same race, year after year
@Component({
    selector: 'app-series-list-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DecimalPipe, Pages, SiteLink, Tooltip, Track],
    templateUrl: './series-list-page.html',
    styleUrl: './series-list-page.scss'
})
export class SeriesListPage {
    private readonly site = inject(SITE);

    private readonly series = signal<SeriesRow[] | null>(null);
    protected readonly failed = signal(false);
    protected readonly loading = computed(() => !this.series() && !this.failed());

    protected readonly text = signal('');
    protected readonly clubOnly = signal(false);
    protected readonly sort = signal<Sort<ListColumn>>({ by: 'editions', desc: true });
    protected readonly rows = computed(() => listOf(this.series() ?? [], this.text(), this.clubOnly(), this.sort()));
    protected readonly paging = new Paging(this.rows, ROWS_PER_PAGE);
    protected readonly first = computed(() => (this.paging.page() - 1) * ROWS_PER_PAGE + 1);
    protected readonly last = computed(() => Math.min(this.paging.page() * ROWS_PER_PAGE, this.rows().length));
    protected readonly ROWS_PER_PAGE = ROWS_PER_PAGE;
    protected readonly yearsText = yearsText;

    private typing?: ReturnType<typeof setTimeout>;
    private readonly searches = new Settled();

    constructor() {
        this.site.setTitle('Race Series');
        void this.load();
        // Another search or order starts from the first page
        effect(() => {
            this.rows();
            untracked(() => this.paging.go(1));
        });
    }

    protected type(text: string): void {
        clearTimeout(this.typing);
        this.typing = setTimeout(() => this.search(text), 150);
    }

    protected search(text: string): void {
        clearTimeout(this.typing);
        this.text.set(text);
        this.searches.soon(() => {
            const wanted = this.text().trim();
            if (wanted.length >= 2) this.site.track('search', { list: 'race_series', search_term: wanted, result_count: this.rows().length });
        });
    }

    protected toggleClub(): void {
        this.clubOnly.update(on => !on);
        this.site.track(this.clubOnly() ? 'filter_apply' : 'filter_clear', { list: 'race_series', filter_type: 'club_race' });
    }

    protected sortOn(column: ListColumn): void {
        this.sort.update(sort => sortedOn(LIST_ORDERS, sort, column));
        this.site.track('sort_list', { list: 'race_series', column, direction: this.sort().desc ? 'desc' : 'asc' });
    }

    protected icon(column: ListColumn): string {
        const { by, desc } = this.sort();
        return by !== column ? 'fa-sort ir-sort-idle' : desc ? 'fa-sort-desc' : 'fa-sort-asc';
    }

    protected open({ _id }: SeriesRow): void {
        this.site.track('select_content', { content_type: 'series', item_id: _id, source: 'series_list_row' });
        this.site.go('/series/' + _id);
    }

    private async load(): Promise<void> {
        try {
            this.series.set(await this.site.series() as SeriesRow[]);
        } catch {
            this.failed.set(true);
        }
    }
}
