import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, input, signal } from '@angular/core';
import { DialogContent } from '../../shared/dialogs';
import { Api, Failure, reason } from '../../site/api';
import { Banner, Card } from './banner';
import { BannerStage } from './banner-stage';
import { Crop, Draft, roundedCrop, sameCrop } from './framing';
import { MAX_BYTES, pastedPhoto, refused, shrinkIfNeeded } from '../../shared/photo';

const NAME_DELAY_MS = 250;
const PREVIEW_KEY = 'bannerEditorPreview'; // (kept in this browser)

interface NameState {
    ok: boolean;
    cls: string;
    icon: string;
    text: string;
}

const badName = (text: string, icon = 'fa-times'): NameState => ({ ok: false, cls: 'is-bad', icon, text });

function lastMode(): 'narrow' | 'wide' {
    try { return localStorage.getItem(PREVIEW_KEY) === 'wide' ? 'wide' : 'narrow'; } catch { return 'narrow'; }
}

// Makes a banner: upload a photo (step 1), then frame it behind the title and
// fade, name it, and save (step 2). The server keeps the photo as a draft only
// while this is open: saving or leaving deletes it.
@Component({
    selector: 'app-banner-editor-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [BannerStage],
    host: { '(document:paste)': 'pasted($event)' },
    templateUrl: './editor-dialog.html',
    styleUrl: './editor-dialog.scss'
})
export class EditorDialog implements DialogContent<Banner>, OnDestroy {
    // The banner whose photo is replaced, or none for a new one
    readonly replacing = input<Card | null>(null);
    close!: (saved?: Banner) => void;
    private readonly api = inject(Api);

    protected readonly draft = signal<Draft | null>(null);
    protected readonly crop = signal<Crop>({ x: 0, y: 0, width: 1 });
    protected readonly uploading = signal(false);
    protected readonly saving = signal(false);
    protected readonly previewing = signal(false);
    protected readonly error = signal('');
    protected readonly over = signal(false);
    protected readonly name = signal('');
    protected readonly nameState = signal<NameState>({ ok: false, cls: '', icon: '', text: '' });
    protected readonly mode = signal(lastMode());
    protected readonly showTitle = signal(true);
    protected readonly preview = signal<{ url: string; crop: Crop } | null>(null);
    protected readonly previewStale = computed(() => {
        const preview = this.preview();
        return !!preview && !sameCrop(roundedCrop(this.crop()), preview.crop);
    });
    protected readonly isAutomatic = computed(() => sameCrop(this.crop(), this.draft()!.autoCrop));

    private inside = 0; // (dragenter and dragleave come for what is inside too)
    private nameTimer?: ReturnType<typeof setTimeout>;
    private nameChecks = 0;
    private gone = false;
    private saved = false; // (the server has deleted the draft)

    ngOnDestroy(): void {
        this.gone = true;
        clearTimeout(this.nameTimer);
        this.forgetPreview();
        if (!this.saved) this.discard();
    }

    // ---- Step 1: the photo ----

    protected chosen(field: HTMLInputElement): void {
        const file = field.files?.[0];
        field.value = ''; // (or choosing the same one again would do nothing)
        if (file) void this.take(file);
    }

    protected pasted(event: ClipboardEvent): void {
        const file = this.draft() ? null : pastedPhoto(event);
        if (!file) return;
        event.preventDefault();
        void this.take(file);
    }

    protected dragged(event: DragEvent): void {
        if (!event.dataTransfer?.types.includes('Files')) return;
        if (event.type === 'dragover' || event.type === 'drop') event.preventDefault();
        if (event.type === 'dragenter') this.inside++;
        if (event.type === 'dragleave') this.inside = Math.max(0, this.inside - 1);
        if (event.type === 'drop') {
            this.inside = 0;
            const file = event.dataTransfer.files[0];
            if (file) void this.take(file);
        }
        this.over.set(this.inside > 0);
    }

    private async take(file: File): Promise<void> {
        if (this.uploading()) return;
        this.error.set(refused(file));
        if (this.error()) return;
        this.uploading.set(true);
        try {
            const photo = await shrinkIfNeeded(file);
            if (photo.size > MAX_BYTES) {
                this.error.set('This photo is over 20 MB. Try a smaller one.');
            } else {
                const draft = await this.api.upload<Draft>('admin/banner-drafts', photo, { name: file.name });
                this.draft.set(draft);
                if (this.gone) return this.discard();
                this.crop.set(draft.crop);
                this.name.set(this.replacing()?.filename.replace(/\.jpg$/i, '') ?? draft.suggestedName);
                void this.checkName();
            }
        } catch (failure) {
            this.error.set(this.words(failure, 'The photo could not be uploaded.'));
        }
        this.uploading.set(false);
    }

    protected startOver(): void {
        this.discard();
        this.error.set('');
        this.forgetPreview();
    }

    private discard(): void {
        const draft = this.draft();
        this.draft.set(null);
        if (draft) this.api.delete('admin/banner-drafts/' + draft.draftId).catch(() => {});
    }

    // ---- Step 2: name and framing ----

    protected typeName(name: string): void {
        this.name.set(name);
        clearTimeout(this.nameTimer);
        this.nameTimer = setTimeout(() => void this.checkName(), NAME_DELAY_MS);
    }

    private async checkName(): Promise<void> {
        const mine = ++this.nameChecks, name = this.name().trim();
        if (!name) return this.nameState.set(badName('Give the banner a name.', 'fa-exclamation-circle'));
        this.nameState.set({ ok: false, cls: '', icon: 'fa-spinner fa-spin', text: 'Checking…' });
        let state: NameState;
        try {
            const answer = await this.api.get<{ available: boolean; name: string; reason: string }>('admin/banners/name-available', { name, bannerId: this.replacing()?._id });
            state = answer.available ? { ok: true, cls: 'is-ok', icon: 'fa-check', text: 'Saved as ' + answer.name + '.jpg' } : badName(answer.reason);
        } catch {
            state = badName('Could not check the name.');
        }
        if (mine === this.nameChecks) this.nameState.set(state);
    }

    protected setMode(mode: 'narrow' | 'wide'): void {
        this.mode.set(mode);
        try { localStorage.setItem(PREVIEW_KEY, mode); } catch { /* no storage */ }
    }

    protected async renderPreview(): Promise<void> {
        this.previewing.set(true);
        this.error.set('');
        const crop = roundedCrop(this.crop());
        try {
            const picture = await this.api.picture('admin/banner-drafts/' + this.draft()!.draftId + '/preview', { crop });
            this.forgetPreview();
            if (!this.gone && this.draft()) this.preview.set({ url: URL.createObjectURL(picture), crop });
        } catch {
            this.error.set('The preview could not be made.');
        }
        this.previewing.set(false);
    }

    private forgetPreview(): void {
        const preview = this.preview();
        if (preview) URL.revokeObjectURL(preview.url);
        this.preview.set(null);
    }

    protected async save(): Promise<void> {
        this.saving.set(true);
        this.error.set('');
        try {
            const saved = await this.api.post<Banner>('admin/banner-drafts/' + this.draft()!.draftId + '/save',
                { crop: roundedCrop(this.crop()), name: this.name().trim(), bannerId: this.replacing()?._id });
            this.saved = true;
            this.close(saved);
        } catch (failure) {
            this.saving.set(false);
            this.error.set(this.words(failure, 'The banner could not be saved.'));
            if ((failure as Failure).status === 409) this.nameState.set(badName(this.error()));
        }
    }

    private words(failure: unknown, otherwise: string): string {
        return reason(failure, (failure as Failure).status === 413 ? 'The file is too large.' : otherwise);
    }
}
