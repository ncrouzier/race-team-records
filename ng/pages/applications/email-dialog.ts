import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { DialogContent } from '../../shared/dialogs';
import { Api, reason } from '../../site/api';
import { Application } from './application';
import { EmailHtml } from './email-html';

export type EmailType = 'approval' | 'rejection' | 'signal';

interface Draft {
    subject: string;
    body: string;
    previouslySentAt?: string | null;
    copy?: { mode: 'Cc' | 'Bcc'; address: string } | null;
}

// The email to an applicant, as it will be sent: opens on the preview, as most
// go out unchanged
@Component({
    selector: 'app-email-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, EmailHtml],
    templateUrl: './email-dialog.html'
})
export class EmailDialog implements DialogContent<Application>, OnInit {
    readonly application = input.required<Application>();
    readonly type = input.required<EmailType>();
    close!: (saved?: Application) => void;
    private readonly api = inject(Api);

    protected readonly tab = signal<'edit' | 'preview'>('preview');
    protected readonly loading = signal(true);
    protected readonly sending = signal(false);
    protected readonly error = signal('');
    protected readonly subject = signal('');
    protected readonly body = signal('');
    protected readonly draft = signal<Draft | null>(null);

    private get path(): string { return 'team-applications/' + this.application()._id; }

    ngOnInit(): void { void this.load(); }

    private async load(): Promise<void> {
        try {
            const draft = await this.api.get<Draft>(this.path + '/email-template', { type: this.type() });
            this.draft.set(draft);
            this.subject.set(draft.subject);
            this.body.set(draft.body);
        } catch (failure) {
            this.error.set(reason(failure, 'Could not load the email template.'));
        }
        this.loading.set(false);
    }

    protected async send(): Promise<void> {
        const subject = this.subject().trim(), body = this.body().trim();
        if (!subject || !body) return this.error.set('The email needs both a subject and a message.');
        await this.save(this.api.post(this.path + '/send-email', { type: this.type(), subject, body }), 'Failed to send the email.');
    }

    // Done without sending, when the invitation went out some other way
    protected async setSignalDone(value: boolean): Promise<void> {
        await this.save(this.api.put(this.path + '/flags/signal', { value }), 'Failed to update the application.');
    }

    private async save(saving: Promise<unknown>, otherwise: string): Promise<void> {
        this.error.set('');
        this.sending.set(true);
        try {
            this.close((await saving as { application: Application }).application);
        } catch (failure) {
            this.error.set(reason(failure, otherwise));
        }
        this.sending.set(false);
    }
}
