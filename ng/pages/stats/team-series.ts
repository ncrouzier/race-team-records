import { ChangeDetectionStrategy, Component, Injectable, computed, effect, inject, input, signal } from '@angular/core';
import { timeText } from '../../shared/format';
import { HoverLit } from '../../shared/hover-lit';
import { Member, nameOf, ownMemberId } from '../../shared/members';
import { resultsPath } from '../../shared/results-lists';
import { Tooltip } from '../../shared/tooltip';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { RankedMembers } from './ranked-members';

// The panels of the team's stats about the race series (app/raceSeriesStats.js)

type Person = Pick<Member, '_id' | 'firstname' | 'lastname' | 'username'>;
interface Series { _id: string; name: string }
interface Course { series: Series; results: number; diff: number }
interface BestTime { series: Series; distance: string; time: number; year: number; resultId: string }
interface Holder { member: Person; count: number; records: BestTime[] }
type Sex = 'all' | 'men' | 'women';
interface TeamSeriesStats {
    mostEditions: { member: Person; series: Series; count: number }[];
    recordHolders: Record<Sex, Holder[]>;
    fastestCourses: Course[];
    toughestCourses: Course[];
}
interface ClubRaces { clubRaces: number; runners: number; members: { member: Person; races: number }[] }

const rowOf = (member: Person) => ({ id: member._id, name: nameOf(member), username: member.username });

// With and without parkruns, each asked for once, by whichever panel needs it first
@Injectable()
export class TeamSeries {
    private readonly site = inject(SITE);
    private readonly asked = new Set<boolean>();
    private readonly loaded = signal<ReadonlyMap<boolean, TeamSeriesStats>>(new Map());
    readonly failed = signal(false);

    stats(noParkruns: boolean): TeamSeriesStats | null { return this.loaded().get(noParkruns) ?? null; }

    async load(noParkruns: boolean): Promise<void> {
        if (this.asked.has(noParkruns)) return;
        this.asked.add(noParkruns);
        try {
            const stats = await this.site.teamSeriesStats(noParkruns) as TeamSeriesStats;
            this.loaded.update(loaded => new Map(loaded).set(noParkruns, stats));
        } catch {
            this.failed.set(true);
        }
    }
}

abstract class SeriesPanel {
    protected readonly series = inject(TeamSeries);
    protected readonly noParkruns = signal(false);
    protected readonly stats = computed(() => this.series.stats(this.noParkruns()));
    protected readonly loading = computed(() => !this.stats() && !this.series.failed());

    constructor() { effect(() => { void this.series.load(this.noParkruns()); }); }
}

@Component({
    selector: 'div[appLoyalRacers]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RankedMembers, SiteLink, Tooltip],
    template: `
        <div class="panel panel-default">
            <div class="panel-heading most-races-heading">
                <h4>Most Loyal Racers
                    <i class="fa fa-info-circle series-stats-info" tooltipClass="tooltip-wrap" appTooltip="The most editions of a single race, counting each member's most-run race."></i></h4>
                <span class="series-stats-toggle">
                    <label class="checkbox-inline series-stats-filter"><input #no type="checkbox" (change)="noParkruns.set(no.checked)"> No parkruns</label>
                </span>
            </div>
            <div class="panel-body" style="padding: 0;">
                @if (loading()) {<p class="text-muted series-stats-note"><i class="fa fa-spinner fa-spin"></i> Loading…</p>}
                @if (series.failed()) {<p class="text-muted series-stats-note">Could not load the race series stats.</p>}
                @if (rows(); as rows) {
                    <ul [appRankedMembers]="rows">
                        <ng-template #under let-row><a siteLink [href]="'/series/' + row.series._id">{{ row.series.name }}</a></ng-template>
                        <ng-template #beside let-row>{{ row.count }} editions</ng-template>
                    </ul>
                }
            </div>
        </div>
    `
})
export class LoyalRacers extends SeriesPanel {
    protected readonly rows = computed(() => this.stats()?.mostEditions.map(({ member, series, count }) => ({ ...rowOf(member), series, count })));
}

@Component({
    selector: 'div[appCourses]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [HoverLit, SiteLink, Tooltip],
    template: `
        <div class="panel panel-default">
            <div class="panel-heading most-races-heading">
                <h4>Fastest &amp; Toughest Courses
                    <i class="fa fa-info-circle series-stats-info" tooltipClass="tooltip-wrap" appTooltip="Members' age grade at the race against their usual at the same distance and surface elsewhere. Races with at least 10 comparable results; results 20 or more points below a member's usual are left out (not raced)."></i></h4>
                <span class="series-stats-toggle">
                    <button type="button" class="mcrrc-btn" [class.is-on]="!toughest()" (click)="toughest.set(false)">Fastest</button>
                    <button type="button" class="mcrrc-btn" [class.is-on]="toughest()" (click)="toughest.set(true)">Toughest</button>
                    <label class="checkbox-inline series-stats-filter"><input #no type="checkbox" (change)="noParkruns.set(no.checked)"> No parkruns</label>
                </span>
            </div>
            <div class="panel-body" style="padding: 0;">
                @if (loading()) {<p class="text-muted series-stats-note"><i class="fa fa-spinner fa-spin"></i> Loading…</p>}
                @if (stats(); as stats) {
                    <ul class="list-group" style="margin: 0; border: none;">
                        @for (course of toughest() ? stats.toughestCourses : stats.fastestCourses; track course.series._id) {
                            <li class="list-group-item text-left" style="border: none;" appHoverLit>
                                <div class="row">
                                    <div class="col-sm-8">
                                        <strong>{{ $index + 1 }}. <a siteLink [href]="'/series/' + course.series._id">{{ course.series.name }}</a></strong>
                                        <br><small>{{ course.results }} results</small>
                                    </div>
                                    <div class="col-sm-4 text-right" [appTooltip]="course.diff > 0 ? 'Members run better here than usual' : 'Members run worse here than usual'">
                                        {{ signed(course.diff) }}
                                    </div>
                                </div>
                            </li>
                        }
                    </ul>
                }
            </div>
        </div>
    `
})
export class Courses extends SeriesPanel {
    protected readonly toughest = signal(false);
    protected readonly signed = (points: number) => (points > 0 ? '+' : '') + points.toFixed(1);
}

@Component({
    selector: 'div[appBestTimes]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [HoverLit, SiteLink, Tooltip],
    template: `
        <div class="panel panel-default">
            <div class="panel-heading most-races-heading">
                <h4>Team Best Times
                    <i class="fa fa-info-circle series-stats-info" tooltipClass="tooltip-wrap" appTooltip="The fastest time by a team member at each race series, men and women apart, at its usual distance and from runners on their own. Members by the number of races they hold it at."></i></h4>
                <span class="series-stats-toggle">
                    @for (one of sexes; track one.sex) {
                        <button type="button" class="mcrrc-btn" [class.is-on]="sex() === one.sex" (click)="sex.set(one.sex)">{{ one.name }}</button>
                    }
                    <label class="checkbox-inline series-stats-filter"><input #no type="checkbox" (change)="noParkruns.set(no.checked)"> No parkruns</label>
                </span>
            </div>
            <div class="panel-body" style="padding: 0;">
                @if (loading()) {<p class="text-muted series-stats-note"><i class="fa fa-spinner fa-spin"></i> Loading…</p>}
                @if (stats(); as stats) {
                    <ul class="list-group" style="margin: 0; border: none;">
                        @for (holder of stats.recordHolders[sex()]; track holder.member._id) {
                            <li class="list-group-item text-left hoverhand" style="border: none;" appHoverLit [class.my-member-row]="holder.member._id === own()" (click)="toggle(holder)">
                                <div class="row">
                                    <div class="col-sm-8">
                                        <strong>{{ $index + 1 }}. <a siteLink [href]="'/members/' + holder.member.username" (click)="$event.stopPropagation()">{{ nameOf(holder.member) }}</a></strong>
                                        <br>@if (!isOpen(holder)) {<small>{{ first(holder) }}@if (holder.records.length > 3) {<span> and {{ holder.records.length - 3 }} more</span>}</small>}
                                    </div>
                                    <div class="col-sm-4 text-right">{{ holder.count }} {{ holder.count === 1 ? 'race' : 'races' }}</div>
                                </div>
                                <!-- Every race this member holds the team's best time at -->
                                @if (isOpen(holder)) {
                                    <div class="best-times" (click)="$event.stopPropagation()">
                                        <table class="table table-condensed">
                                            <thead>
                                                <tr><th>Race</th><th>Distance</th><th class="text-right">Time</th><th class="text-right">Year</th></tr>
                                            </thead>
                                            <tbody>
                                                @for (best of holder.records; track best.resultId) {
                                                    <tr>
                                                        <td><a siteLink [href]="'/series/' + best.series._id">{{ best.series.name }}</a></td>
                                                        <td class="text-muted">{{ best.distance }}</td>
                                                        <td class="text-right best-times-time">
                                                            <a siteLink [href]="'/results/' + best.resultId" title="Open this result">{{ timeText(best.time) }}</a>
                                                        </td>
                                                        <td class="text-right text-muted">{{ best.year }}</td>
                                                    </tr>
                                                }
                                            </tbody>
                                        </table>
                                    </div>
                                }
                            </li>
                        }
                    </ul>
                }
            </div>
        </div>
    `
})
export class BestTimes extends SeriesPanel {
    protected readonly sexes: { sex: Sex; name: string }[] = [{ sex: 'all', name: 'All' }, { sex: 'men', name: 'Men' }, { sex: 'women', name: 'Women' }];
    protected readonly sex = signal<Sex>('all');
    private readonly opened = signal<ReadonlySet<string>>(new Set());
    private readonly user = inject(USER);
    protected readonly own = computed(() => ownMemberId(this.user()));

    protected readonly nameOf = nameOf;
    protected readonly timeText = timeText;
    protected first({ records }: Holder): string { return records.slice(0, 3).map(({ series }) => series.name).join(', '); }
    protected isOpen({ member }: Holder): boolean { return this.opened().has(member._id); }
    protected toggle({ member: { _id } }: Holder): void {
        this.opened.update(opened => new Set(opened.has(_id) ? [...opened].filter(id => id !== _id) : [...opened, _id]));
    }
}

@Component({
    selector: 'div[appClubRaces]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RankedMembers, SiteLink, Tooltip],
    template: `
        <div class="panel panel-default">
            <div class="panel-heading most-races-heading">
                <h4><img class="club-mark" src="/images/mcrrc_logo_256.png" alt=""> Club Race Participation
                    <i class="fa fa-info-circle series-stats-info" tooltipClass="tooltip-wrap" [appTooltip]="about()"></i></h4>
            </div>
            <div class="panel-body" style="padding: 0;">
                @if (!club() && !failed()) {<p class="text-muted series-stats-note"><i class="fa fa-spinner fa-spin"></i> Loading…</p>}
                @if (failed()) {<p class="text-muted series-stats-note">Could not load club race participation.</p>}
                @if (club() && !rows().length) {<p class="text-muted series-stats-note">No club race results for this period.</p>}
                @if (rows().length) {
                    <ul [appRankedMembers]="rows()">
                        <ng-template #beside let-row>
                            <a class="hoverhandandunderline" siteLink [href]="pathOf(row.username)" (click)="track()" side="left"
                                [appTooltip]="'View these results for ' + row.name">{{ row.races }} club {{ row.races === 1 ? 'race' : 'races' }}</a>
                        </ng-template>
                    </ul>
                }
            </div>
        </div>
    `
})
export class ClubRacesPanel {
    // null for all of them
    readonly year = input.required<number | null>({ alias: 'appClubRaces' });

    private readonly site = inject(SITE);
    private readonly loaded = signal<ReadonlyMap<number | null, ClubRaces>>(new Map());
    protected readonly failed = signal(false);
    protected readonly club = computed(() => this.loaded().get(this.year()) ?? null);
    protected readonly rows = computed(() => (this.club()?.members ?? []).map(({ member, races }) => ({ ...rowOf(member), races })));
    protected readonly about = computed(() => {
        const club = this.club(), year = this.year();
        return 'Races run at MCRRC club races' + (year ? ' in ' + year : '') +
            (club ? ': ' + club.clubRaces + ' club races, run by ' + club.runners + ' members' : '') + '. A relay counts for each of its runners.';
    });

    constructor() {
        const asked = new Set<number | null>();
        effect(() => {
            const year = this.year();
            if (!asked.has(year)) void this.load(year);
            asked.add(year);
        });
    }

    protected pathOf(runner: string): string { return resultsPath({ runner, club: '1', year: this.year() }); }
    protected track(): void { this.site.track('stats_drilldown', { panel: 'club_races' }); }

    private async load(year: number | null): Promise<void> {
        try {
            const club = await this.site.clubRaces(year) as ClubRaces;
            this.loaded.update(loaded => new Map(loaded).set(year, club));
        } catch {
            this.failed.set(true);
        }
    }
}
