import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Chart } from '../../shared/chart';
import { ageAt, ownMemberId } from '../../shared/members';
import { Tooltip } from '../../shared/tooltip';
import { Api } from '../../site/api';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { ageGradesChart, agesChart } from './age-charts';
import { Status, TeamMember, ageGroups, ageSummary, birthdays, by, byBirth, byFirstName, daysOnTeam, withStatus } from './ages';
import { SortHeader } from './sort-header';
import { Sorting } from './sorting';

// The age grades of the personal bests, without the races they were run in
const FIELDS = '-bio ' + ['race', 'members', 'legs', 'customOptions', 'achievements', 'comments', 'resultlink', 'ranking']
    .map(name => '-personalBests.result.' + name).join(' ');
const METRICS = [{ of: 'best', label: "Members' Best AG" }, { of: 'average', label: "Members' Average AG" }] as const;

// Captains and admins: the members' birthdays, ages and time on the team
@Component({
    selector: 'app-ages-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Chart, DatePipe, DecimalPipe, SiteLink, SortHeader, Tooltip],
    templateUrl: './ages-page.html',
    styleUrl: './ages-page.scss'
})
export class AgesPage {
    private readonly server = inject(Api);
    private readonly site = inject(SITE);
    private readonly user = inject(USER);

    private readonly now = new Date();
    protected readonly loading = signal(true);
    private readonly everyone = signal<TeamMember[]>([]);
    protected readonly statuses: { status: Status; name: string }[] = [{ status: null, name: 'All' }, { status: 'current', name: 'Current' }, { status: 'past', name: 'Past' }];
    protected readonly status = signal<Status>('current');
    protected readonly statusName = computed(() => this.statuses.find(({ status }) => status === this.status())!.name);
    protected readonly members = computed(() => withStatus(this.everyone(), this.status()));
    protected readonly birthdays = computed(() => birthdays(this.members(), this.now));

    protected readonly sizes = [1, 2, 5, 10];
    protected readonly size = signal(1);
    protected readonly groups = computed(() => ageGroups(this.members(), this.size(), this.now));
    protected readonly summary = computed(() => ageSummary(this.members(), this.now));
    protected readonly agesChart = computed(() => agesChart(this.groups(), this.size(), this.summary()));

    protected readonly metrics = METRICS;
    protected readonly metric = signal<(typeof METRICS)[number]>(METRICS[0]);
    protected readonly zoomed = signal(false);
    protected readonly gradesChart = computed(() =>
        ageGradesChart(this.groups(), this.groups().map(group => group[this.metric().of]), this.metric().label, this.zoomed()));

    protected readonly sorting = new Sorting<TeamMember, 'name' | 'age' | 'born' | 'days'>(
        { name: byFirstName, age: byBirth, born: byBirth, days: by(member => this.daysOf(member)) }, 'name');
    protected readonly rows = computed(() => this.sorting.rows(this.members()));
    protected readonly own = computed(() => ownMemberId(this.user()));

    constructor() { void this.load(); }

    protected ageOf({ dateofbirth }: TeamMember): number | string { return dateofbirth ? ageAt(dateofbirth, this.now) : ''; }
    protected daysOf(member: TeamMember): number { return daysOnTeam(member, this.now); }

    private async load(): Promise<void> {
        try {
            this.everyone.set(await this.server.get<TeamMember[]>('members', { sort: 'firstname', select: FIELDS }));
        } catch {
            this.site.notify(false, 'The members could not be loaded.');
        }
        this.loading.set(false);
    }
}
