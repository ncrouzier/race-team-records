import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { ordinalSuffix } from '../../shared/format';
import { MemberAvatar } from '../../shared/member-avatar';
import { Paging } from '../../shared/paging';
import { isTimed, performanceText, resultText } from '../../shared/timed';
import { Tooltip } from '../../shared/tooltip';
import { Track } from '../../shared/track';
import { Api } from '../../site/api';
import { SITE, USER, USER_KNOWN } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { Check, checkOf, describe } from '../members/team-requirements';
import { EveryRace } from '../results/every-race';
import type { RaceWithResults } from '../results/race';
import { RaceRows } from '../results/race-rows';
import { FeedPager } from './feed-pager';
import { Change, LATEST_RACES, Latest, PER_PAGE, TeamMember, achievedAt, changesAmong, latestOf, reviewYear } from './home';
import { OnThisDay } from './on-this-day';

@Component({
    selector: 'app-home-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, FeedPager, MemberAvatar, OnThisDay, RaceRows, SiteLink, Tooltip, Track],
    templateUrl: './home-page.html',
    styleUrl: './home-page.scss'
})
export class HomePage {
    private readonly site = inject(SITE);
    private readonly api = inject(Api);
    private readonly user = inject(USER);
    protected readonly known = inject(USER_KNOWN);
    protected readonly me = computed(() => {
        const member = this.user()?.member;
        return typeof member === 'object' ? member : null;
    });
    protected readonly year = new Date().getFullYear();
    protected readonly reviewYear = reviewYear(new Date());

    // Those of the last 60 days: far fewer than all of them
    protected readonly data = new EveryRace(this.site, 'latestRaces');
    protected readonly latestRaces = computed(() => (this.data.races() ?? []).slice(0, LATEST_RACES));
    protected readonly achieved = computed(() => achievedAt(this.data.races() ?? []));
    protected readonly achievedPaging = new Paging(this.achieved, PER_PAGE);

    // null until known
    protected readonly changes = signal<Change[] | null>(null);
    protected readonly changesPaging = new Paging(computed(() => this.changes() ?? []), PER_PAGE);

    // Their latest result: null when they have none, undefined until known
    protected readonly latest = signal<Latest | null | undefined>(undefined);
    protected readonly check = signal<Check | null>(null);

    protected readonly performanceText = performanceText;
    protected readonly isTimed = isTimed;
    protected readonly resultText = resultText;
    protected readonly ordinalSuffix = ordinalSuffix;
    protected readonly describe = describe;

    constructor() {
        void this.data.load();
        this.site.cached('membersWithPhotos').then(
            members => this.changes.set(changesAmong(members as TeamMember[], new Date())), error => this.site.reportError(error));
        effect(() => {
            const me = this.me();
            if (!me) return;
            void this.loadCheck(me.username);
            void this.loadLatest(me._id);
        });
    }

    protected refresh(races: string[]): void { void this.data.refresh(races); }

    private async loadCheck(username: string): Promise<void> {
        // (without them the card shows the latest race only)
        const member = await this.api.get<{ teamRequirementStats?: object } | null>('members/' + username).catch(() => null);
        if (member?.teamRequirementStats) this.check.set(checkOf(member.teamRequirementStats));
    }

    // Among every race, as it may be long ago
    private async loadLatest(memberId: string): Promise<void> {
        try {
            this.latest.set(latestOf(memberId, await this.site.cached('races') as RaceWithResults[]));
        } catch (error) {
            this.site.reportError(error);
        }
    }
}
