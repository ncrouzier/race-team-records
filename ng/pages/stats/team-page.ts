import { DecimalPipe, formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DistancePie, Slice } from '../../shared/distance-pie';
import { HoverLit } from '../../shared/hover-lit';
import { Member, ownMemberId } from '../../shared/members';
import { CalendarDay, raceCalendar } from '../../shared/race-calendar';
import { RaceCalendarPanel } from '../../shared/race-calendar-panel';
import { Race } from '../../shared/result';
import { racesPath, resultsPath } from '../../shared/results-lists';
import { SearchSelect } from '../../shared/search-select';
import { Tooltip } from '../../shared/tooltip';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { MilestoneRow, MilestoneView, Tier, clockText, milestones } from './milestones';
import { RankedMembers } from './ranked-members';
import { BestTimes, ClubRacesPanel, Courses, LoyalRacers, TeamSeries } from './team-series';
import { RACE_KINDS, distancesRaced, inYear, mostRacesOf, teamStats } from './team-stats';
import { ALL_TIME, yearsSince } from './years';

// What the team did, in a year or since the beginning: most of it opens the
// results it counts
@Component({
    selector: 'app-team-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        BestTimes, ClubRacesPanel, Courses, DecimalPipe, DistancePie, HoverLit, LoyalRacers, RaceCalendarPanel, RankedMembers,
        ReactiveFormsModule, SearchSelect, SiteLink, Tooltip
    ],
    providers: [TeamSeries],
    templateUrl: './team-page.html',
    styleUrl: './team-page.scss'
})
export class TeamPage {
    private readonly site = inject(SITE);
    private readonly user = inject(USER);

    private readonly data = signal<{ races: Race[]; roster: Member[] } | null>(null);
    protected readonly failed = signal(false);

    protected readonly years = [ALL_TIME, ...yearsSince()];
    protected readonly yearPicked = new FormControl<string | number>(ALL_TIME);
    // null for all of them
    protected readonly year = signal<number | null>(null);
    private readonly races = computed(() => inYear(this.data()?.races ?? [], this.year()));
    protected readonly stats = computed(() => this.data() && teamStats(this.races()));
    protected readonly distances = computed(() => distancesRaced(this.races()));
    protected readonly calendar = computed(() => raceCalendar(
        this.races().map(({ racedate, racename, results }) => ({ date: racedate, count: results?.length ?? 0, name: racename })), this.year()));

    protected readonly kinds = RACE_KINDS;
    protected readonly kind = signal('');
    protected readonly mostRaces = computed(() =>
        this.kind() ? mostRacesOf(this.races(), this.kind()) : { members: this.stats()?.mostRaces ?? [], types: '' });

    // Opens on the visitor's own side of the table, when known
    protected readonly views: { view: MilestoneView; name: string }[] = [{ view: 'Male', name: 'Men' }, { view: 'Female', name: 'Women' }, { view: 'AgeGrade', name: 'Age grade' }];
    protected readonly viewPicked = signal<MilestoneView | null>(null);
    private readonly me = computed(() => {
        const member = this.user()?.member;
        return typeof member === 'object' ? member : null;
    });
    protected readonly view = computed<MilestoneView>(() => this.viewPicked() ?? (this.me()?.sex === 'Female' ? 'Female' : 'Male'));
    private readonly milestones = computed(() => milestones(this.races(), this.data()?.roster ?? []));
    protected readonly milestoneRows = computed(() => this.milestones()[this.view()]);

    constructor() { void this.load(); }

    protected pickYear(year: string | number): void { this.year.set(typeof year === 'number' ? year : null); }

    protected dayText(date: string): string { return formatDate(date, 'yyyy-MM-dd', 'en-US', 'UTC'); }

    // The hardest the visitor cleared. Times count on their own side only.
    protected myTier(row: MilestoneRow): number {
        const id = ownMemberId(this.user());
        return (id && (this.view() === 'AgeGrade' || this.view() === this.me()?.sex) ? row.bestTier.get(id) : undefined) ?? -1;
    }
    protected tierTip({ distance }: MilestoneRow, { percent, achievers, memberTotal, label }: Tier): string {
        const [who, did] = { Male: ['men', 'gone'], Female: ['women', 'gone'], AgeGrade: ['members', 'age graded'] }[this.view()];
        return percent + '% of all ' + who + ' who have ever been on the team (' + achievers + ' of ' + memberTotal + ') have ' + did + ' ' + label + ' at ' + distance;
    }

    // ---- What opens the results ----

    protected track(panel: string, value?: string): void { this.site.track('stats_drilldown', value === undefined ? { panel } : { panel, value }); }

    protected openRace(panel: string, { _id }: Race): void {
        this.track(panel);
        this.site.go('/races/' + _id);
    }
    protected openMemberRaces(runner: string): void {
        this.track('most_races', this.kind() || 'all');
        this.site.go(resultsPath({ runner, types: this.mostRaces().types, year: this.year() }));
    }
    // First overall, or among their own sex
    protected openWins(runner: string): void {
        this.track('most_wins');
        this.site.go(resultsPath({ runner, win: '1', year: this.year() }));
    }
    // The very results the tile counts, best first
    protected openTier({ racetype, surfaces }: MilestoneRow, { count, maxTime, minAgeGrade }: Tier): void {
        if (!count) return;
        this.track('milestones');
        this.site.go(resultsPath({
            distance: racetype.toLowerCase(), surface: surfaces.join(','), sex: { Male: 'm', Female: 'f', AgeGrade: null }[this.view()], eligible: '1',
            under: maxTime && clockText(maxTime), agmin: minAgeGrade, sort: minAgeGrade ? 'agegrade' : 'time', year: this.year()
        }));
    }
    protected openSlice({ name }: Slice): void {
        this.track('team_distance_pie', name);
        this.site.go(racesPath({ distance: name.toLowerCase(), ...this.dates() }));
    }
    protected openDay({ month, day }: CalendarDay): void {
        this.track('team_calendar');
        this.site.go(racesPath({ month: month + 1, day, ...this.dates() }));
    }

    private dates(): { from?: string; to?: string } {
        const year = this.year();
        return year ? { from: year + '-01-01', to: year + '-12-31' } : {};
    }

    private async load(): Promise<void> {
        try {
            const [races, roster] = await Promise.all([this.site.cached('races'), this.site.cached('members')]);
            this.data.set({ races: races as Race[], roster: roster as Member[] });
        } catch (error) {
            this.failed.set(true);
            this.site.reportError(error);
        }
    }
}
