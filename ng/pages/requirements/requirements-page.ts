import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import teamRequirements from '../../../config/teamRequirements.js';
import { Dialogs } from '../../shared/dialogs';
import { Tooltip } from '../../shared/tooltip';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { JobsDialog } from './jobs-dialog';
import {
    Column, FIRST_SORT, Job, RaceWithResults, Requirement, Rules, Sort, Standard, TeamMember, arrowOf, requirementsOf, sortBy, sorted, summaryOf
} from './requirements';

const FIRST_YEAR = 2013;
// The server's own rules (config/teamRequirements.js), in the page already
const rules: Rules = teamRequirements;

// Captains and admins: who meets the team's requirements in a year
@Component({
    selector: 'app-requirements-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DecimalPipe, SiteLink, Tooltip],
    templateUrl: './requirements-page.html'
})
export class RequirementsPage {
    private readonly site = inject(SITE);
    private readonly dialogs = inject(Dialogs);

    private readonly thisYear = new Date().getFullYear();
    protected readonly years = Array.from({ length: this.thisYear - FIRST_YEAR + 1 }, (_, i) => this.thisYear - i);
    protected readonly year = signal(this.thisYear);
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

    constructor() { void this.load(); }

    protected arrow(by: Column): string { return arrowOf(this.sort(), by); }
    protected sortOn(by: Column): void { this.sort.update(sort => sortBy(sort, by)); }

    protected transitionText({ standardRules, next }: Requirement): string {
        return next ? 'On the team before ' + (next.firstYear - 1) + ': judged on ' + rules.describe(standardRules) + ' this year, and on ' +
            rules.describe(next.standardRules) + ' from ' + next.firstYear + '.' : '';
    }

    protected showResults({ member }: Requirement): void {
        this.track('requirements_member');
        this.site.go('/results?' + new URLSearchParams({ runner: member.username, from: this.year() + '-01-01', to: this.year() + '-12-31' }));
    }

    // The member's results that count towards a standard, that year
    protected showQualifying({ member }: Requirement, standard: Standard, isNext = false): void {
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
