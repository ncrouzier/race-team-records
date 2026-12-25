import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnDestroy, inject, signal } from '@angular/core';
import { copyText } from '../../shared/clipboard';
import { Dialogs } from '../../shared/dialogs';
import { Tooltip } from '../../shared/tooltip';
import { Api, reason } from '../../site/api';
import { onlyFor } from '../../site/only-for';
import { SITE } from '../../site/site';
import { CompForm, toEdit } from './comp-form';
import { NewFormDialog } from './new-form-dialog';

const COPIED_MS = 2000, PREVIEW_LENGTH = 50;

// Captains and admins: the forms where members ask for a race's free entries.
// Members fill them at /form/... (views/compRaceForm.ejs).
@Component({
    selector: 'app-comp-race-forms-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, Tooltip],
    templateUrl: './comp-race-forms-page.html',
    styleUrl: './comp-race-forms-page.scss'
})
export class CompRaceFormsPage implements OnDestroy {
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly site = inject(SITE);

    protected readonly forms = signal<CompForm[]>([]);
    protected readonly state = signal<'loading' | 'loaded' | 'failed'>('loading');
    protected readonly copied = signal<string | null>(null);
    private timer?: ReturnType<typeof setTimeout>;

    constructor() {
        onlyFor(['captain', 'admin'], () => {
            this.api.get<CompForm[]>('comprace-forms', { _: Date.now() }).then(forms => {
                this.forms.set(forms);
                this.state.set('loaded');
            }, () => this.state.set('failed'));
        });
    }

    ngOnDestroy(): void { clearTimeout(this.timer); }

    protected preview({ description }: CompForm): string {
        const text = (description ?? '').replace(/<[^>]+>/g, '');
        return text.length > PREVIEW_LENGTH ? text.slice(0, PREVIEW_LENGTH) + '…' : text;
    }

    protected addressOf({ uniqueId }: CompForm): string {
        return window.location.origin + '/form/' + uniqueId;
    }

    protected show(form: CompForm, edit = false): void {
        toEdit.id = edit ? form._id : null;
        this.site.go('/comp-race-forms/detail?formId=' + form._id);
    }

    protected async create(): Promise<void> {
        const form = await this.dialogs.open<CompForm, NewFormDialog>(NewFormDialog);
        if (form) this.forms.update(forms => [form, ...forms]);
    }

    protected async toggleOpen(form: CompForm): Promise<void> {
        try {
            const { isOpen } = await this.api.put<CompForm>('comprace-forms/' + form._id, { isOpen: !form.isOpen });
            this.forms.update(forms => forms.map(one => one._id === form._id ? { ...one, isOpen } : one));
        } catch (failure) {
            this.site.notify(false, reason(failure, 'The form could not be changed.'));
        }
    }

    protected async copy(form: CompForm): Promise<void> {
        if (!await copyText(this.addressOf(form))) return this.site.notify(false, 'Could not copy to the clipboard');
        this.copied.set(form._id);
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.copied.set(null), COPIED_MS);
    }

    protected async remove(form: CompForm): Promise<void> {
        if (!confirm('Delete "' + form.title + '" and all its responses? This cannot be undone.')) return;
        try {
            await this.api.delete('comprace-forms/' + form._id);
            this.forms.update(forms => forms.filter(one => one._id !== form._id));
        } catch {
            alert('Failed to delete form.');
        }
    }
}
