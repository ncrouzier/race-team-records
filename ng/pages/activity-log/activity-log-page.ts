import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, WritableSignal, computed, inject, signal } from '@angular/core';
import { Dialogs } from '../../shared/dialogs';
import { Pager } from '../../shared/pager';
import { SearchBox } from '../../shared/search-box';
import { Api } from '../../site/api';
import { onlyFor } from '../../site/only-for';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { LogEntry, actionLabel, targetHref } from './log-entry';
import { LogEntryDialog } from './log-entry-dialog';

const PER_PAGE = 50;

// Admins: who did what on the site, newest first. New entries are marked
// until opened; the menus show how many there are.
@Component({
    selector: 'app-activity-log-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, DecimalPipe, Pager, SearchBox, SiteLink],
    templateUrl: './activity-log-page.html',
    styleUrl: './activity-log-page.scss'
})
export class ActivityLogPage {
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly site = inject(SITE);

    protected readonly logs = signal<LogEntry[]>([]);
    protected readonly total = signal(0);
    protected readonly page = signal(1);
    protected readonly pages = signal(0);
    protected readonly unseen = signal(0);
    protected readonly actionOptions = signal<string[]>([]);

    // '' for any. The days are both included.
    protected readonly action = signal('');
    protected readonly from = signal('');
    protected readonly to = signal('');
    protected readonly search = signal('');
    protected readonly filtered = computed(() => !!(this.action() || this.from() || this.to() || this.search()));

    protected readonly actionLabel = actionLabel;
    protected readonly targetHref = targetHref;
    private requests = 0;

    constructor() {
        onlyFor(['admin'], () => {
            void this.load(1);
            this.api.get<string[]>('activitylogs/actions').then(actions => this.actionOptions.set([...actions].sort()), () => {});
        });
        inject(DestroyRef).onDestroy(this.site.watchUnseen(count => this.unseen.set(count)));
    }

    protected filter(which: WritableSignal<string>, value: string): void {
        which.set(value);
        void this.load(1);
    }

    protected clear(): void {
        [this.action, this.from, this.to, this.search].forEach(filter => filter.set(''));
        void this.load(1);
    }

    protected goTo(page: number): void {
        void this.load(page);
    }

    protected async markAllSeen(): Promise<void> {
        try {
            await this.api.post('activitylogs/mark-seen', {});
        } catch {
            return this.site.notify(false, 'Error while marking the entries as seen.');
        }
        this.site.setUnseen(0);
        this.logs.update(logs => logs.map(log => ({ ...log, unseen: false })));
    }

    // Opening an entry marks it seen
    protected async view(log: LogEntry): Promise<void> {
        void this.dialogs.open<void, LogEntryDialog>(LogEntryDialog, { log });
        if (!log.unseen) return;
        this.logs.update(logs => logs.map(other => other._id === log._id ? { ...other, unseen: false } : other));
        try {
            await this.api.post('activitylogs/' + log._id + '/seen', {});
            this.site.setUnseen((await this.api.get<{ count: number }>('activitylogs/unseen-count')).count);
        } catch { /* it shows as unseen again next time */ }
    }

    protected async remove({ _id }: LogEntry): Promise<void> {
        if (!await this.dialogs.confirm('Delete Log Entry?', 'Are you sure you want to delete this activity log entry?')) return;
        try {
            await this.api.delete('activitylogs/' + _id);
            this.logs.update(logs => logs.filter(log => log._id !== _id));
            this.total.update(total => total - 1);
        } catch {
            this.site.notify(false, 'Error while deleting the entry.');
        }
    }

    private async load(page: number): Promise<void> {
        const request = ++this.requests;
        const filters = { action: this.action(), username: this.search(), from: this.from(), to: this.to() };
        try {
            const answer = await this.api.get<{ logs: LogEntry[]; total: number; pages: number; page: number }>('activitylogs',
                { page, limit: PER_PAGE, ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) });
            // (the filters may have changed since)
            if (request !== this.requests) return;
            this.logs.set(answer.logs);
            this.total.set(answer.total);
            this.pages.set(answer.pages);
            this.page.set(answer.page);
        } catch {
            if (request === this.requests) this.site.notify(false, 'Error while loading the activity log.');
        }
    }
}
