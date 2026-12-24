import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, Directive, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { timeText } from '../../shared/format';
import { SITE } from '../../site/site';
import { Parkruns, Race, Runner, parkrunsOf } from './parkruns';
import { YearChart } from './year-chart';

const PLACES_PER_PAGE = 10;

// A row marked while the pointer is on it
@Directive({
    selector: '.parkrun-list-item', host: { '[class.hoverlistbg]': 'on()', '(mouseenter)': 'on.set(true)', '(mouseleave)': 'on.set(false)' }
})
export class HoverRow { protected readonly on = signal(false); }

// The team's parkruns
@Component({
    selector: 'app-not-a-cult-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, HoverRow, YearChart],
    templateUrl: './not-a-cult-page.html',
    // (in parkrun's colours, not the site's)
    styleUrl: './not-a-cult-page.css',
    encapsulation: ViewEncapsulation.None
})
export class NotACultPage {
    private readonly site = inject(SITE);

    protected readonly loading = signal(true);
    protected readonly stats = signal<Parkruns | null>(null);
    protected readonly timeText = timeText;

    protected readonly page = signal(1);
    protected readonly pages = computed(() => Math.ceil((this.stats()?.places.length ?? 0) / PLACES_PER_PAGE));
    protected readonly before = computed(() => (this.page() - 1) * PLACES_PER_PAGE);
    protected readonly places = computed(() => this.stats()?.places.slice(this.before(), this.before() + PLACES_PER_PAGE) ?? []);

    protected readonly womenOnly = signal(false);
    protected readonly fastest = computed(() =>
        (this.stats()?.fastest ?? []).filter(runner => !this.womenOnly() || runner.sex === 'Female').slice(0, 10));

    constructor() { void this.load(); }

    protected openMember({ username }: Runner): void { this.site.go('/members/' + username + '/bio'); }
    protected openRace(race: Race): void { this.site.go('/races/' + race._id); }

    // The race list, searched: the filters are in its address (ng/pages/results/filters.ts)
    protected openResults(search: { q: string; runner?: string; from?: string; to?: string }): void {
        this.site.go('/results?' + new URLSearchParams(search));
    }
    protected openYear(year: number): void { this.openResults({ q: 'parkrun', from: year + '-01-01', to: year + '-12-31' }); }

    private async load(): Promise<void> {
        try {
            this.stats.set(parkrunsOf(await this.site.cached('races') as Race[]));
        } catch (error) {
            this.site.reportError(error);
        } finally {
            this.loading.set(false);
        }
    }
}
