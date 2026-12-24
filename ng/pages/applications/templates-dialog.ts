import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { DialogContent } from '../../shared/dialogs';
import { Tooltip } from '../../shared/tooltip';
import { Api, reason } from '../../site/api';
import { EmailHtml } from './email-html';

interface Template {
    key: string;
    type: string;
    label: string;
    subject: string;
    body: string;
    isCustom: boolean;
    updatedByUsername?: string;
    updatedAt?: string;
}

interface Preview {
    subject: string;
    body: string;
    sampleApplicant?: string;
    unknownTokens?: string[];
}

// The wording that each email to an applicant starts from
@Component({
    selector: 'app-templates-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, EmailHtml, Tooltip],
    templateUrl: './templates-dialog.html',
    styleUrl: './templates-dialog.scss'
})
export class TemplatesDialog implements DialogContent<void> {
    close!: () => void;
    private readonly api = inject(Api);
    private readonly source = viewChild<ElementRef<HTMLTextAreaElement>>('source');

    protected readonly templates = signal<Template[]>([]);
    protected readonly placeholders = signal<{ token: string; description: string }[]>([]);
    protected readonly current = signal<Template | null>(null);
    protected readonly subject = signal('');
    protected readonly body = signal('');
    protected readonly tab = signal<'edit' | 'preview'>('edit');
    protected readonly preview = signal<Preview | null>(null);
    protected readonly unknown = computed(() => this.preview()?.unknownTokens ?? []);
    protected readonly loading = signal(true);
    protected readonly saving = signal(false);
    protected readonly previewLoading = signal(false);
    protected readonly error = signal('');
    protected readonly saved = signal('');
    protected readonly changed = computed(() => {
        const current = this.current();
        return !!current && (this.subject().trim() !== current.subject.trim() || this.body().trim() !== current.body.trim());
    });
    protected readonly braces = (token: string) => '{{' + token + '}}';
    private latestPreview = 0;

    constructor() { void this.load(); }

    private async load(): Promise<void> {
        try {
            const { templates, placeholders } = await this.api.get<{ templates?: Template[]; placeholders?: { token: string; description: string }[] }>('email-templates');
            this.templates.set(templates ?? []);
            this.placeholders.set(placeholders ?? []);
            if (templates?.length) this.select(templates[0]);
        } catch (failure) {
            this.error.set(reason(failure, 'Could not load the templates.'));
        }
        this.loading.set(false);
    }

    protected select(template: Template): void {
        this.edit(template);
        this.tab.set('edit');
        this.saved.set('');
        this.error.set('');
        this.latestPreview++;
        this.preview.set(null);
    }

    private edit(template: Template): void {
        this.current.set(template);
        this.subject.set(template.subject);
        this.body.set(template.body);
    }

    protected type(field: 'subject' | 'body', text: string): void {
        this[field].set(text);
        this.saved.set('');
        // An outdated preview is worse than none
        if (this.tab() === 'preview') void this.refresh();
    }

    protected showPreview(): void {
        this.tab.set('preview');
        void this.refresh();
    }

    // Filled in by the server, as when it sends one
    private async refresh(): Promise<void> {
        const mine = ++this.latestPreview;
        this.previewLoading.set(true);
        try {
            const preview = await this.api.post<Preview>('email-templates/' + this.current()!.type + '/preview', { subject: this.subject(), body: this.body() });
            if (mine === this.latestPreview) this.preview.set(preview);
        } catch (failure) {
            this.error.set(reason(failure, 'Could not render the preview.'));
        }
        if (mine === this.latestPreview) this.previewLoading.set(false);
    }

    // Where the cursor is, or at the end
    protected insert(token: string): void {
        const field = this.source()!.nativeElement, text = this.braces(token);
        if (this.tab() !== 'edit') return this.type('body', this.body() + text);
        field.setRangeText(text, field.selectionStart, field.selectionEnd, 'end');
        field.focus();
        this.type('body', field.value);
    }

    protected async save(): Promise<void> {
        const { type } = this.current()!;
        await this.store(this.api.put('email-templates/' + type, { subject: this.subject().trim(), body: this.body().trim() }),
            'Template saved. New ' + type + ' emails will use it.', 'Could not save the template.');
    }

    protected async reset(): Promise<void> {
        const { type, isCustom } = this.current()!;
        if (!isCustom || !confirm('Discard the edited ' + type + ' template and go back to the built-in wording?')) return;
        await this.store(this.api.delete('email-templates/' + type), 'Back to the built-in template.', 'Could not reset the template.');
    }

    private async store(saving: Promise<unknown>, done: string, otherwise: string): Promise<void> {
        this.error.set('');
        this.saved.set('');
        this.saving.set(true);
        try {
            const template = await saving as Template;
            this.templates.update(templates => templates.map(one => one.key === template.key ? template : one));
            this.edit(template);
            this.saved.set(done);
        } catch (failure) {
            this.error.set(reason(failure, otherwise));
        }
        this.saving.set(false);
    }
}
