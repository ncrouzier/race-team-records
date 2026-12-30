import { DecimalPipe, NgTemplateOutlet, formatDate, formatNumber } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { DistancePie, Slice } from '../../shared/distance-pie';
import { countryFlag, countryName, stateFlag, stateName } from '../../shared/flags';
import { Pages, Paging } from '../../shared/paging';
import { CalendarDay, raceCalendar } from '../../shared/race-calendar';
import { RaceCalendarPanel } from '../../shared/race-calendar-panel';
import { Race, Result } from '../../shared/result';
import { racesPath, resultsPath } from '../../shared/results-lists';
import { performanceText } from '../../shared/timed';
import { Tooltip } from '../../shared/tooltip';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { isOwn, memberOfPage } from './member';
import { MemberHeader, MemberTabs } from './member-header';
import { resultsOf } from './member-results';
import { OTHER, PersonalBest, Place, SURFACES, bestsOn, daysOnTeam, distancesOf, levelOf, longTimeText, placesOf, statsOf, teammatesOf } from './member-stats';
import { PerformanceChart } from './performance-chart';
import { Standard, checkOf, countingFilter, describe } from './team-requirements';

const PAGES = [0, 1];
// Between the pages of tiles: $stat-carousel-gap in member-stats-page.scss
const GAP = 30;
const FEET_PER_MILE = 5280, FOOTBALL_FIELD = 360, BLUE_WHALE = 82;
const PER_PAGE = 10;

const whole = (n: number) => formatNumber(n, 'en-US', '1.0-0');
const day = (date: string, format = 'M/d/y') => formatDate(date, format, 'en-US', 'UTC');

// What a member did on the team, in figures and charts: most open the results
// they count
@Component({
    selector: 'app-member-stats-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DecimalPipe, DistancePie, MemberHeader, MemberTabs, NgTemplateOutlet, Pages, PerformanceChart, RaceCalendarPanel, SiteLink, Tooltip],
    templateUrl: './member-stats-page.html',
    styleUrl: './member-stats-page.scss'
})
export class MemberStatsPage {
    private readonly site = inject(SITE);
    private readonly user = inject(USER);

    private readonly page = memberOfPage();
    protected readonly member = this.page.member;
    private readonly races = signal<Race[] | null>(null);
    protected readonly failed = signal(false);
    protected readonly results = computed<Result[] | null>(() => {
        const id = this.member()?._id, races = this.races();
        return id && races ? resultsOf(races, id) : null;
    });
    protected readonly stats = computed(() => {
        const results = this.results();
        return results && statsOf(results, new Date().getFullYear());
    });
    protected readonly days = computed(() => whole(daysOnTeam(this.member()?.membershipDates)) + ' days on the team!');

    // ---- The tiles, on two pages ----
    protected readonly tilePages = PAGES;
    protected readonly tilePage = signal(0);
    protected readonly offset = computed(() => 'translateX(calc(' + -100 * this.tilePage() + '% - ' + GAP * this.tilePage() + 'px))');
    // What the team requires, for themselves and admins. Without these two
    // tiles, two others move up from the second page.
    protected readonly requirement = computed(() => {
        const member = this.member(), user = this.user();
        if (!member?.teamRequirementStats || !user) return null;
        return user.role === 'admin' || isOwn(user, member) ? checkOf(member.teamRequirementStats) : null;
    });
    protected readonly woman = computed(() => (this.member()?.sex ?? '').toLowerCase().startsWith('f'));
    protected readonly milesTip = computed(() => {
        const feet = (this.stats()?.totalMiles ?? 0) * FEET_PER_MILE;
        return "That's like " + whole(feet / FOOTBALL_FIELD) + ' football fields, or ' + whole(feet / BLUE_WHALE) + ' adult blue whales!';
    });
    protected readonly streakTip = computed(() => {
        const streak = this.stats()?.streak;
        return 'Longest run of consecutive weeks with at least one race' + (streak ? ' (' + day(streak.from) + ' - ' + day(streak.to) + ')' : '');
    });

    // ---- The panels ----
    protected readonly bests = computed(() => SURFACES.map(surface => ({ surface, bests: bestsOn(this.member()?.personalBests, surface) })).filter(({ bests }) => bests.length));
    protected readonly surface = linkedSignal<ReturnType<typeof this.bests>, string | undefined>({
        source: this.bests, computation: (all, before) => (all.find(({ surface }) => surface === before?.value) ?? all[0])?.surface
    });
    protected readonly distances = computed(() => distancesOf(this.results() ?? []));
    protected readonly places = new Paging(computed(() => placesOf(this.results() ?? []).map(place => ({
        ...place, flag: place.state ? stateFlag(place.state) : countryFlag(place.country), name: place.state ? stateName(place.state) : countryName(place.country)
    }))), PER_PAGE);
    protected readonly teammates = new Paging(computed(() => teammatesOf(this.races() ?? [], this.member()?._id ?? '')), PER_PAGE);
    protected readonly calendar = computed(() => raceCalendar((this.results() ?? []).map(({ race }) => ({ date: race.racedate, count: 1, name: race.racename })), null));

    protected readonly performanceText = performanceText;
    protected readonly longTimeText = longTimeText;
    protected readonly levelOf = levelOf;
    protected readonly describe = describe;

    constructor() { void this.loadRaces(); }

    protected async reload(): Promise<void> { await Promise.all([this.page.reload(), this.loadRaces()]); }

    protected turn(by: number): void { this.tilePage.update(page => (page + by + PAGES.length) % PAGES.length); }

    protected track(panel: string, value?: string): void { this.site.track('stats_drilldown', value === undefined ? { panel } : { panel, value }); }

    // Their results, one per row
    protected openResults(panel: string, filters: Parameters<typeof resultsPath>[0] = {}): void {
        this.track(panel);
        this.site.go(resultsPath({ runner: this.member()!.username, ...filters }));
    }
    protected openYear(panel: string, year?: number | null): void { this.openResults(panel, { year }); }
    protected openThisYear(): void { this.openYear('activity_this_year', new Date().getFullYear()); }
    protected openStreak(): void {
        const streak = this.stats()?.streak;
        if (streak) this.openResults('activity_streak', { from: day(streak.from, 'yyyy-MM-dd'), to: day(streak.to, 'yyyy-MM-dd') });
    }
    protected openCounting(panel: string, standard: Standard): void { this.openResults(panel, { year: this.requirement()!.year, ...countingFilter(standard) }); }
    // (a tile within a tile)
    protected openCountingNext(event: Event): void {
        event.stopPropagation();
        this.openCounting('activity_age_grade_requirement_next', this.requirement()!.next.standardRules);
    }
    protected openDay({ month, day }: CalendarDay): void { this.openResults('member_calendar', { month: month + 1, day }); }

    // The same results as the slice counts
    protected openSlice({ name }: Slice): void {
        this.track('member_distance_pie', name);
        const also: Record<string, string> = { '5k': ',5000m', '10k': ',10000m' };
        this.site.go(resultsPath({ runner: this.member()!.username, ...name === OTHER ? { variable: '1' } : { distance: name.toLowerCase() + (also[name] ?? '') } }));
    }
    protected placePath({ state, country }: Place): string {
        return resultsPath({ runner: this.member()!.username, ...state ? { state } : { country } });
    }

    // Races, one per row: their own of some places, or those with someone else
    protected openRanked(panel: string, places: string): void {
        this.track(panel);
        this.site.go(racesPath({ runner: this.member()!.username + ':' + places }));
    }
    protected openTogether(other: string): void {
        this.track('raced_with');
        this.site.go(racesPath({ runner: this.member()!.username + ',' + other }));
    }

    protected openBestAgeGrade(): void {
        this.track('highlights_best_age_grade');
        const best = this.stats()?.bestAgeGradeResult;
        if (best) this.site.go('/results/' + best._id);
    }

    // The result; or its race, for one whose result is not on file
    protected bestPath({ result }: PersonalBest): string { return result._id ? '/results/' + result._id : '/races/' + result.race._id; }
    protected bestTip({ result: { race } }: PersonalBest): string { return race.racename + ' (' + day(race.racedate) + ')'; }

    private async loadRaces(): Promise<void> {
        try {
            this.races.set(await this.site.cached('races') as Race[]);
            this.failed.set(false);
        } catch (error) {
            this.failed.set(true);
            this.site.reportError(error);
        }
    }
}
