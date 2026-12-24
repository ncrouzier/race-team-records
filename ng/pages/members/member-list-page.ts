import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { Dialogs } from '../../shared/dialogs';
import { keep, recall } from '../../shared/kept';
import { ownMemberId } from '../../shared/members';
import { Tooltip } from '../../shared/tooltip';
import { Api, reason } from '../../site/api';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { MemberDialog } from './member-dialog';
import { GROUPS, ListedMember, Options, Section, Status, View, listingOf } from './member-list';
import { TeamRequirements, checkOf } from './team-requirements';

const KEPT = 'members.options', SEARCH_DELAY_MS = 100;

// The team: by category, as cards, or A to Z
@Component({
    selector: 'app-member-list-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [NgTemplateOutlet, SiteLink, TeamRequirements, Tooltip],
    templateUrl: './member-list-page.html',
    styleUrl: './member-list-page.scss'
})
export class MemberListPage implements OnDestroy {
    private readonly site = inject(SITE);
    private readonly user = inject(USER);
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    protected readonly admin = computed(() => this.user()?.role === 'admin');
    private readonly myId = computed(() => ownMemberId(this.user()));

    protected readonly options = signal<Options>({ memberStatus: 'current', view: 'sections', group: 'all', ...recall<Partial<Options>>(KEPT) });
    protected readonly search = signal('');
    private searching?: ReturnType<typeof setTimeout>;
    protected readonly members = signal<ListedMember[] | null>(null);
    protected readonly failed = signal(false);
    protected readonly listing = computed(() => listingOf(this.members() ?? [], this.options(), this.search()));
    protected readonly requirements = computed(() => this.admin() && !!this.options().showTeamRequirementProgress);

    protected readonly groups = GROUPS;
    protected readonly statuses: { value: Status; title: string }[] = [{ value: 'current', title: 'Current' }, { value: 'past', title: 'Past' }, { value: 'all', title: 'All' }];
    protected readonly views: { value: View; icon: string; title: string }[] = [
        { value: 'sections', icon: 'fa-th-list', title: 'By category' }, { value: 'cards', icon: 'fa-th-large', title: 'Cards' },
        { value: 'az', icon: 'fa-sort-alpha-asc', title: 'A–Z' }
    ];

    constructor() {
        effect(() => keep(KEPT, this.options()));
        void this.load();
    }

    ngOnDestroy(): void { clearTimeout(this.searching); }

    protected choose(options: Partial<Options>): void { this.options.update(before => ({ ...before, ...options })); }

    protected type(text: string): void {
        clearTimeout(this.searching);
        this.searching = setTimeout(() => this.search.set(text), SEARCH_DELAY_MS);
    }
    protected clear(): void {
        clearTimeout(this.searching);
        this.search.set('');
    }

    protected open(member: ListedMember): void { this.site.go('/members/' + member.username + '/bio'); }
    protected isMe(member: ListedMember): boolean { return member._id === this.myId(); }
    protected initials({ firstname, lastname }: ListedMember): string { return ((firstname || '').charAt(0) + (lastname || '').charAt(0)).toUpperCase(); }

    // Of everyone in the group, whoever the search shows
    protected meeting({ everyone }: Section): number {
        return everyone.filter(({ teamRequirementStats }) => teamRequirementStats && checkOf(teamRequirementStats).meetsAll).length;
    }
    protected meetingText(section: Section): string {
        return (this.meeting(section) * 100 / section.everyone.length).toFixed(2) + '% have all of team requirements fulfilled';
    }

    protected hide(event: Event): void { (event.target as HTMLElement).style.display = 'none'; }

    protected scrollTo(event: Event, letter: string): void {
        event.preventDefault();
        document.getElementById('members-letter-' + letter)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    protected async add(): Promise<void> {
        const details = await this.dialogs.open<object, MemberDialog>(MemberDialog, {}, { keepOpen: true });
        if (!details) return;
        try {
            // (what is wrong with it comes with a status that says all is well)
            const answer = await this.api.post<{ success?: string }>('members', details);
            if (!answer.success) throw new Error('Refused');
            await this.load();
        } catch (error) {
            this.site.notify(false, reason(error, 'The member could not be added.'));
        }
    }

    private async load(): Promise<void> {
        try {
            this.members.set(await this.site.cached('membersWithPhotos') as ListedMember[]);
            this.failed.set(false);
        } catch (error) {
            this.failed.set(true);
            this.site.reportError(error);
        }
    }
}
