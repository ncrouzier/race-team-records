import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import teamRequirements from '../../../config/teamRequirements.js';
import { Dialogs } from '../../shared/dialogs';
import { Tooltip } from '../../shared/tooltip';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { JobsDialog } from './jobs-dialog';
import { FIRST_READY_SORT, GROUPS, Group, ReadyColumn, goalOf, readinessOf, sortReady, sortedReady } from './readiness';
import {
    Column, FIRST_SORT, Job, RaceWithResults, Requirement, Rules, Sort, Standard, TeamMember, arrowOf, requirementsOf, sortBy, sorted, summaryOf
} from './requirements';

const FIRST_YEAR = 2013;
// The server's own rules (config/teamRequirements.js), in the page already
const rules: Rules = teamRequirements;

// Captains and admins: who meets the team's requirements in a year. A second
// tab, until the transition to the new standard is over: who would meet that one.
@Component({
    selector: 'app-requirements-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DecimalPipe, SiteLink, Tooltip],
    templateUrl: './requirements-page.html',
    styleUrl: './requirements-page.scss'
})
export class RequirementsPage {
    private readonly site = inject(SITE);
    private readonly dialogs = inject(Dialogs);

    protected readonly thisYear = new Date().getFullYear();
    protected readonly years = Array.from({ length: this.thisYear - FIRST_YEAR + 1 }, (_, i) => this.thisYear - i);
    protected readonly year = signal(this.thisYear);
    protected readonly tab = signal<'status' | 'ready'>('status');
    protected readonly loading = signal(true);
    private readonly data = signal<{ members: TeamMember[]; races: RaceWithResults[]; jobs: Job[] } | null>(null);

    protected readonly requirements = computed(() => {
        const data = this.data();
        return data && requirementsOf(rules, data.members, data.races, data.jobs, this.year());
    });
    protected readonly summary = computed(() => {
        const list = this.requirements();
        return list && summaryOf(list);
    });
    protected readonly sort = signal<Sort>(FIRST_SORT);
    protected readonly rows = computed(() => sorted(this.requirements() ?? [], this.sort()));
    protected readonly standards = computed(() => rules.standardsInYear(this.year()));

    protected readonly minRaceCount = rules.minRaceCount;
    protected readonly describe = (standard: Standard) => rules.describe(standard);
    protected readonly columns: { by: Column; title: string }[] = [
        { by: 'lastname', title: 'Member' }, { by: 'raceCount', title: 'Races' }, { by: 'qualifyingCount', title: 'Qualifying' },
        { by: 'maxAgeGrade', title: 'Best Age Grade' }, { by: 'volunteerJobCount', title: 'Volunteer Jobs' }, { by: 'statusValue', title: 'Status' }
    ];
    protected readonly statuses = [
        { name: 'status-incomplete', text: 'Incomplete (0/2)' }, { name: 'status-partial', text: 'Partial (1/2)' }, { name: 'status-complete', text: 'Complete' }
    ];

    // The other tab
    protected readonly goal = goalOf(rules);
    protected readonly hasReady = this.thisYear < this.goal.year;
    private readonly readiness = computed(() => {
        const data = this.data(), list = this.requirements();
        return data && list && readinessOf(rules, list, data.races, this.year());
    });
    protected readonly groups = computed(() => GROUPS.map(one => ({ ...one, count: this.readiness()?.filter(({ group }) => group === one.group).length ?? 0 })));
    protected readonly group = signal<Group | null>(null);
    protected readonly readySort = signal(FIRST_READY_SORT);
    protected readonly readyRows = computed(() => {
        const group = this.group();
        return sortedReady((this.readiness() ?? []).filter(one => !group || one.group === group), this.readySort());
    });
    protected readonly readyColumns: { by: ReadyColumn; title: string }[] = [
        { by: 'lastname', title: 'Member' }, { by: 'raceCount', title: 'Races' }, { by: 'qualifyingCount', title: this.goal.standard.minAgeGrade + '%+ results' },
        { by: 'missing', title: 'Still missing' }
    ];
    protected readonly tints: Record<Group, string> = { ready: 'status-complete', races: 'status-partial', agegrade: 'status-partial', both: 'status-incomplete' };

    constructor() {
        this.readAddress();
        inject(DestroyRef).onDestroy(this.site.watchParams(() => this.readAddress()));
        void this.load();
    }

    protected show(event: Event, tab: 'status' | 'ready'): void {
        event.preventDefault();
        this.tab.set(tab);
        this.writeAddress();
        if (tab === 'ready') this.track('requirements_ready');
    }
    protected chooseYear(year: number): void {
        this.year.set(year);
        this.writeAddress();
    }
    // Only them, or everyone again
    protected choose(group: Group): void {
        this.group.update(chosen => chosen === group ? null : group);
        this.writeAddress();
    }

    protected readyArrow(by: ReadyColumn): string { return this.readySort().by !== by ? '' : this.readySort().up ? 'fa-sort-up' : 'fa-sort-down'; }
    protected sortReadyOn(by: ReadyColumn): void { this.readySort.update(sort => sortReady(sort, by)); }

    // So that Back from someone's results finds the tab as it was
    private readAddress(): void {
        const ready = this.hasReady && this.site.param('tab') === 'ready', year = Number(this.site.param('year')), missing = this.site.param('missing');
        this.tab.set(ready ? 'ready' : 'status');
        this.year.set(this.years.includes(year) ? year : this.thisYear);
        this.group.set(ready ? GROUPS.find(({ group }) => group === missing)?.group ?? null : null);
    }
    private writeAddress(): void {
        const ready = this.tab() === 'ready';
        this.site.setParams({ tab: ready ? 'ready' : null, year: this.year() === this.thisYear ? null : String(this.year()), missing: ready ? this.group() : null }, true);
    }

    protected arrow(by: Column): string { return arrowOf(this.sort(), by); }
    protected sortOn(by: Column): void { this.sort.update(sort => sortBy(sort, by)); }

    protected transitionText({ standardRules, next }: Requirement): string {
        return next ? 'On the team before ' + (next.firstYear - 1) + ': judged on ' + rules.describe(standardRules) + ' this year, and on ' +
            rules.describe(next.standardRules) + ' from ' + next.firstYear + '.' : '';
    }

    protected showResults({ member }: { member: TeamMember }): void {
        this.track('requirements_member');
        this.site.go('/results?' + new URLSearchParams({ runner: member.username, from: this.year() + '-01-01', to: this.year() + '-12-31' }));
    }

    // The member's results that count towards a standard, that year
    protected showQualifying({ member }: { member: TeamMember }, standard: Standard, isNext = false): void {
        this.track(isNext ? 'requirements_qualifying_next' : 'requirements_qualifying');
        const { agmin, minmi } = rules.qualifyingFilter(standard);
        const params = new URLSearchParams({ runner: member.username, year: String(this.year()), agmin });
        if (minmi) params.set('minmi', minmi);
        this.site.go('/individualresults?' + params);
    }

    protected showJobs({ member }: Requirement): void {
        void this.dialogs.open(JobsDialog, { member, year: this.year() });
    }

    private track(panel: string): void { this.site.track('stats_drilldown', { panel }); }

    private async load(): Promise<void> {
        try {
            const [members, races, jobs] = await Promise.all([this.site.cached('members'), this.site.cached('races'), this.site.cached('volunteerJobs')]);
            this.data.set({ members: members as TeamMember[], races: races as RaceWithResults[], jobs: jobs as Job[] });
        } catch {
            this.site.notify(false, 'The requirements could not be loaded.');
        }
        this.loading.set(false);
    }
}
