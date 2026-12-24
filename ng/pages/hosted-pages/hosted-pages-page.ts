import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Dialogs } from '../../shared/dialogs';
import { Tooltip } from '../../shared/tooltip';
import { Api, reason } from '../../site/api';
import { onlyFor } from '../../site/only-for';
import { ACCESS_LEVELS, HostedPage, formatSize } from './hosted-page';
import { HostedPageEditor } from './hosted-page-editor';

const COPIED_MS = 1500;

// Admins: standalone HTML pages, uploaded here and served at /pages/<address>
// with an access level, a draft or published state and, unless trusted, in a
// browser sandbox (see app/routes.js, /pages/:slug).
@Component({
    selector: 'app-hosted-pages-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, HostedPageEditor, Tooltip],
    templateUrl: './hosted-pages-page.html',
    styleUrl: './hosted-pages-page.scss'
})
export class HostedPagesPage {
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);

    protected readonly pages = signal<HostedPage[] | null>(null);
    protected readonly failed = signal(false);
    protected readonly error = signal('');
    // null for a new page, undefined when the form is not open
    protected readonly editing = signal<HostedPage | null | undefined>(undefined);
    // The page whose link was just copied
    protected readonly copied = signal<string | null>(null);
    protected readonly formatSize = formatSize;

    constructor() {
        onlyFor(['admin'], () => void this.load());
    }

    protected levelOf({ access }: HostedPage) {
        return ACCESS_LEVELS.find(({ key }) => key === access) ?? ACCESS_LEVELS[0];
    }

    protected saved(): void {
        this.editing.set(undefined);
        void this.load();
    }

    protected async togglePublished({ _id, published }: HostedPage): Promise<void> {
        await this.change(this.api.put('hosted-pages/' + _id, { published: !published }), 'The page could not be updated.');
    }

    protected async remove({ _id, title, slug }: HostedPage): Promise<void> {
        const message = 'Delete "' + title + '"? Its link (/pages/' + slug + ') will stop working. This cannot be undone.';
        if (!await this.dialogs.confirm('Delete page', message)) return;
        await this.change(this.api.delete('hosted-pages/' + _id), 'The page could not be deleted.');
    }

    protected async copyLink({ _id, slug }: HostedPage): Promise<void> {
        const link = window.location.origin + '/pages/' + slug;
        try {
            await navigator.clipboard.writeText(link);
        } catch {
            // (no clipboard without https, or not allowed)
            window.prompt('Copy this link:', link);
            return;
        }
        this.copied.set(_id);
        setTimeout(() => { if (this.copied() === _id) this.copied.set(null); }, COPIED_MS);
    }

    private async change(saving: Promise<unknown>, otherwise: string): Promise<void> {
        this.error.set('');
        try {
            await saving;
        } catch (failure) {
            return this.error.set(reason(failure, otherwise));
        }
        await this.load();
    }

    private async load(): Promise<void> {
        try {
            this.pages.set(await this.api.get<HostedPage[]>('hosted-pages') ?? []);
            this.failed.set(false);
        } catch {
            this.failed.set(true);
        }
    }
}
