import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { stateFlag } from '../../shared/flags';
import { timeText } from '../../shared/format';
import { Pages, Paging } from '../../shared/paging';
import { milesText, performanceText } from '../../shared/timed';
import { Tooltip } from '../../shared/tooltip';
import { Settled, Track } from '../../shared/track';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import {
    Edition, MEMBER_ORDERS, MemberColumn, Person, Run, Series, SeriesMember, Sort, bestListsOf, courseText, membersOf, namesOf, perMile, placeText, signed,
    sortedOn, yearsText
} from './series';

const EDITIONS_PER_PAGE = 20, MEMBERS_PER_PAGE = 25;
const COLUMNS = ['', 'col-lg-6', 'col-lg-6', 'col-lg-4', 'col-lg-3'];

// One race series: its editions, best performances, and everyone who ran it
@Component({
    selector: 'app-series-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, DecimalPipe, Pages, SiteLink, Tooltip, Track],
    templateUrl: './series-page.html',
    styleUrl: './series-page.scss'
})
export class SeriesPage {
    private readonly site = inject(SITE);
    protected readonly user = inject(USER);

    protected readonly series = signal<Series | null>(null);
    protected readonly problem = signal<'missing' | 'failed' | null>(null);

    protected readonly editions = new Paging<Edition>(computed(() => this.series()?.stats.editions ?? []), EDITIONS_PER_PAGE);
    protected readonly offDistance = computed(() => !!this.series()?.stats.editions.some(edition => edition.offDistance));
    protected readonly bestLists = computed(() => {
        const series = this.series();
        return series ? bestListsOf(series.stats) : [];
    });
    protected readonly bestColumn = computed(() => COLUMNS[this.bestLists().length]);

    protected readonly wanted = signal('');
    protected readonly sort = signal<Sort<MemberColumn>>({ by: 'count', desc: true });
    protected readonly members = computed(() => membersOf(this.series()?.stats.members ?? [], this.wanted(), this.sort()));
    protected readonly paging = new Paging(this.members, MEMBERS_PER_PAGE);
    protected readonly open = signal<ReadonlySet<string>>(new Set());
    // The logged-in runner's row, often pages away, or -1
    protected readonly myRow = computed(() => this.members().findIndex(({ member }) => this.isMe(member)));
    private readonly searches = new Settled();

    protected readonly timeText = timeText;
    protected readonly milesText = milesText;
    protected readonly performanceText = performanceText;
    protected readonly yearsText = yearsText;
    protected readonly namesOf = namesOf;
    protected readonly signed = signed;
    protected readonly courseText = courseText;
    protected readonly placeText = placeText;
    protected readonly perMile = perMile;
    protected readonly stateFlag = stateFlag;

    constructor() {
        void this.load(this.site.param('seriesId')!);
        effect(() => {
            this.wanted();
            this.sort();
            untracked(() => this.paging.go(1));
        });
    }

    protected isMe(person: Person): boolean {
        const me = this.user()?.member;
        return !!me && person._id === (typeof me === 'string' ? me : me._id);
    }
    protected includesMe(people: readonly Person[]): boolean { return people.some(person => this.isMe(person)); }

    protected search(text: string): void {
        this.wanted.set(text);
        // A runner's name: only that the field was used
        this.searches.soon(() => { if (this.wanted().trim().length >= 2) this.site.track('search', { list: 'series_members' }); });
    }

    protected sortOn(column: MemberColumn): void {
        this.sort.update(sort => sortedOn(MEMBER_ORDERS, sort, column));
        this.site.track('sort_list', { list: 'series_members', column, direction: this.sort().desc ? 'desc' : 'asc' });
    }

    protected icon(column: MemberColumn): string {
        const { by, desc } = this.sort();
        return by !== column ? 'fa-sort sd-sort-idle' : desc ? 'fa-sort-desc' : 'fa-sort-asc';
    }

    protected toggle({ member, count }: SeriesMember): void {
        const open = new Set(this.open());
        if (!open.delete(member._id)) {
            open.add(member._id);
            this.site.track('expand_row', { list: 'series_members', runs: count });
        }
        this.open.set(open);
    }

    // Their page, their history open, and their row in view
    protected showMe(event: Event): void {
        event.preventDefault();
        const row = this.myRow();
        this.paging.go(Math.floor(row / MEMBERS_PER_PAGE) + 1);
        this.open.update(open => new Set(open).add(this.members()[row].member._id));
        this.site.track('expand_row', { list: 'series_members', via: 'show_me' });
        setTimeout(() => document.querySelector('.sd-members-table .sd-mine')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
    }

    // Someone who ran an edition more than once: what their other runs were
    protected best({ summary }: Series['stats']): string { return summary.timed ? 'farthest' : 'fastest'; }
    protected otherRuns({ runs, otherTimes = [] }: Run): string {
        return 'Ran it ' + runs + ' times; the best is shown' + (otherTimes.length ? '. Also: ' + otherTimes.map(timeText).join(', ') : '');
    }

    private async load(id: string): Promise<void> {
        try {
            const series = await this.site.oneSeries(id) as Series;
            this.series.set(series);
            this.site.setTitle(series.name);
        } catch (error) {
            this.problem.set((error as { status?: number }).status === 404 ? 'missing' : 'failed');
        }
    }
}
