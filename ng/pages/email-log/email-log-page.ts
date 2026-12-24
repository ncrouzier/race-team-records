import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { parseDay } from '../../shared/days';
import { Dialogs } from '../../shared/dialogs';
import { Pager } from '../../shared/pager';
import { SearchBox } from '../../shared/search-box';
import { Tooltip } from '../../shared/tooltip';
import { Api } from '../../site/api';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { EmailSummary, aboutHref, addresses } from './email';
import { EmailDialog } from './email-dialog';

// As in the address: '' for any
interface Filters {
    kind: string;
    status: string;
    from: string;
    to: string;
    // '1': without the emails the site sends by itself (notices, confirmations)
    manual: string;
    q: string;
}
const NONE: Filters = { kind: '', status: '', from: '', to: '', manual: '', q: '' };

// The emails the site sent, newest first. Captains see the ones about their
// duties (team applications, comp race forms), admins all of them; the server
// decides (app/emailLogRoutes.js). The filters live in the address, so a
// filtered list can be linked to.
@Component({
    selector: 'app-email-log-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, DecimalPipe, Pager, SearchBox, SiteLink, Tooltip],
    templateUrl: './email-log-page.html',
    styleUrl: './email-log-page.scss'
})
export class EmailLogPage {
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly site = inject(SITE);

    protected readonly user = inject(USER);
    protected readonly emails = signal<EmailSummary[]>([]);
    protected readonly total = signal(0);
    protected readonly pages = signal(1);
    protected readonly loading = signal(true);
    protected readonly failed = signal(false);

    protected readonly filters = signal<Filters>({
        kind: this.site.param('kind') ?? '',
        status: this.site.param('status') ?? '',
        from: parseDay(this.site.param('from') ?? '') ?? '',
        to: parseDay(this.site.param('to') ?? '') ?? '',
        manual: this.site.param('manual') === '1' ? '1' : '',
        q: this.site.param('q') ?? ''
    });
    protected readonly page = signal(Math.max(1, parseInt(this.site.param('page') ?? '', 10) || 1));
    protected readonly filtered = computed(() => Object.values(this.filters()).some(value => value));

    protected readonly kindOptions = signal<{ kind: string; label: string }[]>([]);
    protected readonly statusOptions = [
        { key: 'sent', label: 'Sent' },
        { key: 'failed', label: 'Failed' },
        { key: 'off', label: 'Not sent (email off)' }
    ];
    protected readonly addresses = addresses;
    protected readonly aboutHref = aboutHref;
    private requests = 0;

    constructor() {
        void this.load();
    }

    protected kindLabel(kind: string): string {
        return this.kindOptions().find(option => option.kind === kind)?.label || kind;
    }

    // Starts again from the first page
    protected filter(change: Partial<Filters>): void {
        this.filters.update(filters => ({ ...filters, ...change }));
        this.goTo(1);
    }

    protected clear(): void {
        this.filter(NONE);
    }

    protected goTo(page: number): void {
        this.page.set(page);
        void this.load();
    }

    protected open(email: EmailSummary): void {
        void this.dialogs.open<void, EmailDialog>(EmailDialog, { summary: email, kindLabel: this.kindLabel(email.kind) }, { className: 'email-log-modal' });
    }

    private async load(): Promise<void> {
        const request = ++this.requests;
        const page = this.page();
        const params = Object.fromEntries(Object.entries({ ...this.filters(), page: page > 1 ? String(page) : '' }).map(([key, value]) => [key, value || null]));
        this.site.setParams(params, true);
        this.loading.set(true);
        try {
            const answer = await this.api.get<{ emails: EmailSummary[]; total: number; pageSize: number; kinds: { kind: string; label: string }[] }>('email-logs', params);
            // (the filters may have changed since)
            if (request !== this.requests) return;
            this.emails.set(answer.emails);
            this.total.set(answer.total);
            this.pages.set(Math.max(1, Math.ceil(answer.total / answer.pageSize)));
            this.kindOptions.set(answer.kinds);
            this.failed.set(false);
        } catch {
            if (request === this.requests) this.failed.set(true);
        }
        if (request === this.requests) this.loading.set(false);
    }
}
