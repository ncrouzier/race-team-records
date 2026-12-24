import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Api } from '../../site/api';
import { onlyFor } from '../../site/only-for';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { ResultForms } from '../results/forms/result-forms';
import { CorrectionRequest, Kind, rules } from './correction';

type Tab = 'open' | 'done';

// Admins: members' correction requests. Each opens the usual result or race
// form with the request shown above it; saving from it closes the request,
// unless kept open for a second edit.
@Component({
    selector: 'app-corrections-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, SiteLink],
    templateUrl: './corrections-page.html',
    styleUrl: './corrections-page.scss'
})
export class CorrectionsPage {
    private readonly api = inject(Api);
    private readonly site = inject(SITE);
    private readonly forms = inject(ResultForms);

    protected readonly tab = signal<Tab>(this.site.param('tab') === 'done' ? 'done' : 'open');
    protected readonly requests = signal<CorrectionRequest[] | null>(null);
    protected readonly failed = signal(false);
    // The one being dismissed, asking for a reason
    protected readonly dismissing = signal<string | null>(null);

    protected readonly rules = rules;
    protected readonly outcomes = {
        open: { text: 'open', tag: 'site-tag-muted' },
        handled: { text: 'Handled', tag: 'site-tag-success' },
        declined: { text: 'Declined', tag: 'site-tag-danger' },
        withdrawn: { text: 'Withdrawn by the member', tag: 'site-tag-muted' }
    };

    constructor() {
        onlyFor(['admin'], () => void this.load());
    }

    protected show(event: Event, tab: Tab): void {
        event.preventDefault();
        this.site.track('view_switch', { from: 'corrections_' + this.tab(), to: 'corrections_' + tab });
        this.tab.set(tab);
        this.requests.set(null);
        this.site.setParams({ tab });
        void this.load();
    }

    protected async edit(request: CorrectionRequest, kind: Kind): Promise<void> {
        this.track('correction_edit_open', { kind });
        // The form shows it, with a "keep this request open" box that sets keepOpen
        const shown = { ...request, keepOpen: rules.keepOpenDefault(request, kind) };
        const saved = await (kind === 'result' ? this.forms.editResult(request.result, shown) : this.forms.editRace(request.race._id, shown));
        if (!saved) return;
        this.track('correction_saved', { kind, kept_open: !!shown.keepOpen });
        await this.close(request, 'saved', { kind, keepOpen: !!shown.keepOpen });
    }

    protected async dismiss(event: Event, request: CorrectionRequest, reason: string): Promise<void> {
        event.preventDefault();
        this.dismissing.set(null);
        this.track('correction_dismiss', { with_reason: !!reason.trim() });
        await this.close(request, 'dismiss', { reason: reason.trim() });
    }

    private track(action: string, params: Record<string, string | boolean> = {}): void {
        this.site.track('admin_action', { action, ...params });
    }

    // Refused when it was closed meanwhile (another admin, or the member
    // withdrew it): the list just catches up
    private async close({ _id }: CorrectionRequest, how: 'saved' | 'dismiss', data: object): Promise<void> {
        await this.api.post('corrections/' + _id + '/' + how, data).catch(() => {});
        await this.load();
    }

    private async load(): Promise<void> {
        const tab = this.tab();
        this.failed.set(false);
        try {
            const requests = await this.api.get<CorrectionRequest[]>('corrections', { status: tab });
            // (the other tab may have been opened since)
            if (tab === this.tab()) this.requests.set(requests);
        } catch {
            if (tab === this.tab()) this.failed.set(true);
        }
    }
}
