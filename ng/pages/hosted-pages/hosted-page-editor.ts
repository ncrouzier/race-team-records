import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { trimmed } from '../../shared/fields';
import { Api, reason } from '../../site/api';
import { ACCESS_LEVELS, HostedPage, formatSize, slugify, titleOf } from './hosted-page';

const MAX_BYTES = 10 * 1024 * 1024;
const text = () => new FormControl('', { nonNullable: true });
const box = (checked: boolean) => new FormControl(checked, { nonNullable: true });

// The form to upload a page, or to edit the one given
//   <div class="hp-editor" appHostedPageEditor [page]="page" (saved)="..." (cancelled)="..."></div>
@Component({
    selector: 'div[appHostedPageEditor]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ReactiveFormsModule],
    templateUrl: './hosted-page-editor.html',
    styleUrl: './hosted-page-editor.scss'
})
export class HostedPageEditor implements OnInit {
    readonly page = input<HostedPage | null>(null);
    readonly saved = output<void>();
    readonly cancelled = output<void>();

    private readonly api = inject(Api);

    protected readonly form = new FormGroup({
        title: text(), slug: text(), description: text(), access: new FormControl('members', { nonNullable: true }),
        published: box(false), trusted: box(false), showBanner: box(true)
    });
    // The file chosen; without one, a page keeps the file it has
    protected readonly file = signal<{ name: string; html: string } | null>(null);
    protected readonly saving = signal(false);
    protected readonly error = signal('');
    protected readonly levels = ACCESS_LEVELS;
    protected readonly formatSize = formatSize;
    // The address follows the title until it is edited by hand
    private ownSlug = false;

    ngOnInit(): void {
        const page = this.page();
        if (!page) return;
        const { title, slug, description = '', access, published, trusted, showBanner } = page;
        this.form.setValue({ title, slug, description, access, published, trusted, showBanner: showBanner !== false });
        this.ownSlug = true;
    }

    protected titleChanged(): void {
        if (!this.ownSlug) this.form.controls.slug.setValue(slugify(trimmed(this.form.controls.title)));
    }

    protected slugChanged(): void {
        this.ownSlug = true;
    }

    // Read here; nothing is sent until saved
    protected async choose(file: File | undefined): Promise<void> {
        if (!file) return;
        this.error.set('');
        if (file.size > MAX_BYTES) return this.error.set('The file is larger than 10 MB.');
        const html = await file.text();
        this.file.set({ name: file.name, html });
        const { title } = this.form.controls;
        if (!this.page() && !trimmed(title)) {
            title.setValue(titleOf(html, file.name));
            this.titleChanged();
        }
    }

    protected async save(): Promise<void> {
        const page = this.page(), file = this.file();
        this.error.set('');
        if (!page && !file) return this.error.set('Choose an HTML file to upload.');
        const { title, slug, description } = this.form.controls;
        const data = {
            ...this.form.getRawValue(), title: trimmed(title), slug: trimmed(slug), description: trimmed(description),
            ...(file && { html: file.html, filename: file.name })
        };
        this.saving.set(true);
        try {
            await (page ? this.api.put('hosted-pages/' + page._id, data) : this.api.post('hosted-pages', data));
            this.saved.emit();
        } catch (failure) {
            this.error.set(reason(failure, 'The page could not be saved.'));
        }
        this.saving.set(false);
    }
}
