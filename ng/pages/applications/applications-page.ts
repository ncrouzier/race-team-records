import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { Dialogs } from '../../shared/dialogs';
import { Tooltip } from '../../shared/tooltip';
import { Api, reason } from '../../site/api';
import { onlyFor } from '../../site/only-for';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { Application, FlagField, Standard, Status, ageOf, clockText, decisionEmail, hasLongRace, nameOf } from './application';
import { ApproveDialog } from './approve-dialog';
import { EmailDialog, EmailType } from './email-dialog';
import { EmailHtml } from './email-html';
import { RejectDialog } from './reject-dialog';
import { TemplatesDialog } from './templates-dialog';

type Tab = Status | 'all';

interface Flag {
    key: string;
    field: FlagField;
    label: string;
    tip: string;
}

interface Answer {
    applications: Application[];
    statusCounts: Record<Status, number>;
    minAgeGrade: number;
    raceCommitment: number;
}

// Captains and admins: who asked to join the team, and what is left to do
// once decided. /applications?id=... (from the Email Log) opens on one.
@Component({
    selector: 'app-applications-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, DecimalPipe, EmailHtml, SiteLink, Tooltip],
    templateUrl: './applications-page.html',
    styleUrl: './applications-page.scss'
})
export class ApplicationsPage {
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly injector = inject(Injector);
    private readonly site = inject(SITE);
    private readonly user = inject(USER);
    private toOpen = this.site.param('id');

    protected readonly isAdmin = computed(() => this.user()?.role === 'admin');
    protected readonly tabs: { key: Tab; label: string; icon: string }[] = [
        { key: 'pending', label: 'Pending', icon: 'fa-hourglass-half' }, { key: 'approved', label: 'Approved', icon: 'fa-check-circle' },
        { key: 'rejected', label: 'Rejected', icon: 'fa-times-circle' }, { key: 'all', label: 'All', icon: 'fa-list' }
    ];
    // Records ticked by hand after an approval (the server's APPLICATION_FLAGS)
    protected readonly flags: Flag[] = [
        { key: 'team-notified', field: 'teamNotified', label: 'Team notified', tip: 'this member has been announced in a team email' },
        { key: 'groups-io', field: 'addedToGroupsIo', label: 'Groups.io', tip: 'this member has been added to the Groups.io list' }
    ];

    protected readonly tab = signal<Tab>(this.toOpen ? 'all' : 'pending');
    protected readonly applications = signal<Application[]>([]);
    protected readonly counts = signal<Partial<Record<Tab, number>>>({});
    protected readonly raceCommitment = signal(8);
    private readonly minAgeGrade = signal(72); // today's, until the list loads
    protected readonly state = signal<'loading' | 'loaded' | 'failed'>('loading');
    protected readonly expanded = signal<ReadonlySet<string>>(new Set());
    protected readonly busy = signal<string | null>(null);
    private latest = 0;

    protected readonly nameOf = nameOf;
    protected readonly ageOf = (application: Application) => ageOf(application);
    protected readonly clockText = clockText;
    protected readonly hasLongRace = hasLongRace;
    protected readonly decisionEmail = decisionEmail;
    protected readonly emailSent = (application: Application) => !!decisionEmail(application)?.sentAt;

    constructor() {
        onlyFor(['captain', 'admin'], () => void this.load());
    }

    private async load(): Promise<void> {
        const mine = ++this.latest, tab = this.tab();
        this.state.set('loading');
        try {
            const answer = await this.api.get<Answer>('team-applications', { _: Date.now(), ...tab === 'all' ? {} : { status: tab } });
            // Not that of a tab left since
            if (mine !== this.latest) return;
            this.applications.set(answer.applications);
            this.counts.set(answer.statusCounts);
            this.minAgeGrade.set(answer.minAgeGrade);
            this.raceCommitment.set(answer.raceCommitment);
            this.state.set('loaded');
            this.openAsked();
        } catch {
            if (mine === this.latest) this.state.set('failed');
        }
    }

    private openAsked(): void {
        const id = this.toOpen;
        this.toOpen = null;
        if (!id || !this.applications().some(({ _id }) => _id === id)) return;
        this.toggle(id);
        afterNextRender(() => document.getElementById('ta-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), { injector: this.injector });
    }

    protected show(tab: Tab): void {
        this.tab.set(tab);
        this.expanded.set(new Set());
        void this.load();
    }

    protected toggle(id: string): void {
        this.expanded.update(expanded => {
            const changed = new Set(expanded);
            if (!changed.delete(id)) changed.add(id);
            return changed;
        });
    }

    protected standardOf({ standard }: Application): Standard {
        return standard ?? { minAgeGrade: this.minAgeGrade(), minLong: 0, longMeters: 5000 };
    }

    private change(id: string, changes: Partial<Application>): void {
        this.applications.update(all => all.map(one => one._id === id ? { ...one, ...changes } : one));
    }

    protected async toggleFlag(application: Application, { key, field }: Flag): Promise<void> {
        this.busy.set(application._id);
        try {
            const { application: saved } = await this.api.put<{ application: Application }>('team-applications/' + application._id + '/flags/' + key, { value: !application[field] });
            const { teamNotified, teamNotifiedAt, teamNotifiedByUsername, addedToGroupsIo, addedToGroupsIoAt, addedToGroupsIoByUsername } = saved;
            this.change(application._id, { teamNotified, teamNotifiedAt, teamNotifiedByUsername, addedToGroupsIo, addedToGroupsIoAt, addedToGroupsIoByUsername });
        } catch (failure) {
            this.site.notify(false, reason(failure, 'Failed to update the application.'));
        }
        this.busy.set(null);
    }

    protected async approve(application: Application): Promise<void> {
        if (await this.dialogs.open<boolean, ApproveDialog>(ApproveDialog, { application })) void this.load();
    }

    protected async reject(application: Application): Promise<void> {
        const { minAgeGrade } = this.standardOf(application);
        if (await this.dialogs.open<boolean, RejectDialog>(RejectDialog, { application, minAgeGrade })) void this.load();
    }

    // The letter, always sent as a step of its own after the decision, or the
    // invitation to the Signal group
    protected async sendEmail(application: Application, type: EmailType): Promise<void> {
        const saved = await this.dialogs.open<Application, EmailDialog>(EmailDialog, { application, type }, { keepOpen: true });
        if (!saved) return;
        const { approvalEmail, rejectionEmail, signalEmail, signalInvited, signalInvitedAt, signalInvitedByUsername } = saved;
        this.change(application._id, { approvalEmail, rejectionEmail, signalEmail, signalInvited, signalInvitedAt, signalInvitedByUsername });
    }

    protected editTemplates(): void {
        void this.dialogs.open<void, TemplatesDialog>(TemplatesDialog, {}, { keepOpen: true });
    }

    protected async reopen(application: Application): Promise<void> {
        if (!await this.dialogs.confirm('Move back to pending', 'Move ' + nameOf(application) + '\'s application back to pending?' +
            (application.member ? ' Any member record already created from it is left in place.' : ''))) return;
        this.busy.set(application._id);
        try {
            await this.api.post('team-applications/' + application._id + '/reopen', {});
            void this.load();
        } catch (failure) {
            this.site.notify(false, reason(failure, 'Failed to reopen application.'));
        }
        this.busy.set(null);
    }

    protected async remove(application: Application): Promise<void> {
        if (!await this.dialogs.confirm('Delete application', 'Delete the application from ' + nameOf(application) + '? This cannot be undone.' +
            (application.member ? ' The member record already created from it is left in place.' : ''))) return;
        try {
            await this.api.delete('team-applications/' + application._id);
            void this.load();
        } catch (failure) {
            this.site.notify(false, reason(failure, 'Failed to delete application.'));
        }
    }
}
