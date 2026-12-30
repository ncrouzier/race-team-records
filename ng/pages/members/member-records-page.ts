import { DatePipe, DecimalPipe, NgTemplateOutlet, formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import { timeText } from '../../shared/format';
import { nameOf } from '../../shared/members';
import { performanceText } from '../../shared/timed';
import { Tooltip } from '../../shared/tooltip';
import { Api } from '../../site/api';
import { SITE, USER, USER_KNOWN } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { memberOfPage } from './member';
import { MemberHeader, MemberTabs } from './member-header';
import { Distance, MemberRecords, ageGridOf, allHeld, behindRecord, bestCompared, comparedWith, formerOf, groupsOf, teamNames } from './records';

// The records a member holds, and how close they are to the team's
@Component({
    selector: 'app-member-records-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, DecimalPipe, MemberHeader, MemberTabs, NgTemplateOutlet, SiteLink, Tooltip],
    templateUrl: './member-records-page.html',
    styleUrl: './member-records-page.scss'
})
export class MemberRecordsPage {
    private readonly site = inject(SITE);
    private readonly api = inject(Api);

    private readonly page = memberOfPage(member => this.site.setTitle(nameOf(member) + ' – Records'));
    protected readonly member = this.page.member;
    protected readonly data = signal<MemberRecords | null>(null);
    protected readonly failed = signal(false);

    protected readonly groups = computed(() => groupsOf(this.data()?.records.distances ?? []));
    // The surface picked, or null for all
    protected readonly surface = linkedSignal<ReturnType<typeof this.groups>, string | null>({
        source: () => this.groups(),
        computation: (groups, before) => groups.some(({ surface }) => surface === before?.value) ? before!.value : null
    });
    protected readonly shown = computed(() => this.groups().filter(({ surface }) => !this.surface() || surface === this.surface()));
    protected readonly count = computed(() => this.shown().reduce((sum, { distances }) => sum + distances.length, 0));
    protected readonly ages = computed(() => ageGridOf(this.data()?.records.ageRecords ?? []));
    protected readonly former = computed(() => formerOf(this.data()?.records.teamRecords ?? []));
    protected readonly showFormer = signal(false);

    protected readonly timeText = timeText;
    protected readonly nameOf = nameOf;
    protected readonly comparedWith = comparedWith;
    protected readonly allHeld = allHeld;
    protected readonly behindRecord = behindRecord;
    protected readonly bestCompared = bestCompared;
    protected readonly performanceText = performanceText;
    protected readonly teamNames = teamNames;

    constructor() {
        // The age parts come only for the member, captains and admins: asked
        // again when the login changes
        const user = inject(USER), known = inject(USER_KNOWN);
        const who = computed(() => user() ? user()!.username + '|' + user()!.role : '');
        effect(() => {
            who();
            if (known()) untracked(() => void this.load());
        });
    }

    protected async reload(): Promise<void> { await Promise.all([this.page.reload(), this.load()]); }

    protected toggleFormer(event: Event): void {
        event.preventDefault();
        this.showFormer.update(shown => !shown);
    }

    protected bestTitle({ best }: Distance): string {
        const { race, team } = best!;
        return race.racename + ', ' + formatDate(race.racedate, 'mediumDate', 'en-US', 'UTC') + (team ? ': ' + teamNames(team) : '');
    }

    private async load(): Promise<void> {
        try {
            this.data.set(await this.api.get<MemberRecords>('members/' + encodeURIComponent(this.member()?.username ?? this.site.param('member')!) + '/records'));
            this.failed.set(false);
        } catch {
            this.failed.set(true);
        }
    }
}
