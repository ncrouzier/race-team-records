import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { DialogContent } from '../../shared/dialogs';
import { Api } from '../../site/api';
import { SiteLink } from '../../site/site-link';
import { Email, EmailSummary, aboutHref, addresses } from './email';
import { EmailFrame } from './email-frame';

// One email in full: who it went to, its status, what it is about, and the
// email itself
@Component({
    selector: 'app-email-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, EmailFrame, SiteLink],
    templateUrl: './email-dialog.html',
    styleUrl: './email-dialog.scss'
})
export class EmailDialog implements DialogContent<void>, OnInit {
    readonly summary = input.required<EmailSummary>();
    readonly kindLabel = input.required<string>();
    close!: () => void;

    private readonly api = inject(Api);
    private readonly loaded = signal<Email | null>(null);
    protected readonly failed = signal(false);
    protected readonly email = computed<Email>(() => this.loaded() ?? this.summary());
    protected readonly loading = computed(() => !this.loaded() && !this.failed());
    protected readonly addresses = addresses;
    protected readonly aboutHref = aboutHref;

    ngOnInit(): void {
        this.api.get<Email>('email-logs/' + this.summary()._id).then(email => this.loaded.set(email), () => this.failed.set(true));
    }
}
