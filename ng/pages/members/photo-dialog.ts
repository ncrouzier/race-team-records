import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { DialogContent } from '../../shared/dialogs';
import { nameOf } from '../../shared/members';
import { MAX_BYTES, refused, shrinkIfNeeded } from '../../shared/photo';
import { Api, Failure, reason } from '../../site/api';
import { FullMember } from './member';
import { Square, sameSquare } from './thumbnail';
import { ThumbnailCropper } from './thumbnail-cropper';

const sizeText = (bytes: number) => bytes >= 1024 * 1024 ? (bytes / 1024 / 1024).toFixed(1) + ' MB' : Math.round(bytes / 1024) + ' KB';

// A member's photo: choose one, or remove it (step 1), then the round picture
// cut from it (step 2). It saves by itself; gives back whether anything changed.
@Component({
    selector: 'app-photo-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ThumbnailCropper],
    templateUrl: './photo-dialog.html',
    styleUrl: './photo-dialog.scss'
})
export class PhotoDialog implements DialogContent<boolean>, OnInit, OnDestroy {
    readonly member = input.required<FullMember>();
    close!: (changed?: boolean) => void;
    private readonly api = inject(Api);

    protected readonly step = signal<'photo' | 'thumb'>('photo');
    protected readonly current = signal('');
    protected readonly chosen = signal<{ photo: Blob; url: string; name: string; size: string } | null>(null);
    protected readonly removing = signal(false);
    protected readonly busy = signal(false);
    protected readonly error = signal('');
    // The photo is saved whatever happens in step 2
    protected readonly justUploaded = signal(false);
    protected readonly name = computed(() => nameOf(this.member()));

    // Where the round picture is now, null if nobody knows; and where to
    private readonly before = signal<Square | null>(null);
    protected readonly square = signal<Square | null>(null);
    protected readonly moved = computed(() => {
        const square = this.square(), before = this.before();
        return !!square && !(before && sameSquare(square, before));
    });

    private get path(): string { return 'members/' + this.member()._id; }

    ngOnInit(): void { this.current.set(this.member().pictureLink || ''); }

    ngOnDestroy(): void { this.forget(); }

    protected async choose(field: HTMLInputElement): Promise<void> {
        const file = field.files?.[0];
        field.value = ''; // (or choosing the same one again would do nothing)
        if (!file) return;
        this.removing.set(false);
        this.error.set(refused(file, ' (see the tips below)'));
        if (this.error()) return;
        this.busy.set(true);
        const photo = await shrinkIfNeeded(file);
        this.busy.set(false);
        if (photo.size > MAX_BYTES) {
            this.error.set('This photo is over 20 MB. Try a smaller one.');
            return;
        }
        this.forget();
        this.chosen.set({ photo, url: URL.createObjectURL(photo), name: file.name, size: sizeText(photo.size) + (photo === file ? '' : ' after resizing') });
    }

    protected save(): Promise<void> {
        return this.send(async () => {
            const { pictureLink, thumbCrop } = await this.api.put<{ pictureLink: string; thumbCrop: Square | null }>(this.path + '/photo', this.chosen()!.photo);
            this.forget();
            this.current.set(pictureLink);
            this.justUploaded.set(true);
            this.adjust(thumbCrop);
        }, 'The photo could not be saved. Try again.');
    }

    protected remove(): Promise<void> {
        return this.send(async () => {
            await this.api.delete(this.path + '/photo');
            this.close(true);
        }, 'The photo could not be removed. Try again.');
    }

    // Without another photo
    protected async adjustOnly(): Promise<void> {
        this.busy.set(true);
        const { crop } = await this.api.get<{ crop: Square | null }>(this.path + '/thumbnail-crop').catch(() => ({ crop: null }));
        this.busy.set(false);
        this.adjust(crop);
    }

    // Left where it is, there is nothing to send
    protected async done(): Promise<void> {
        if (!this.moved()) return this.close(this.justUploaded());
        const { left, top, size } = this.square()!;
        await this.send(async () => {
            await this.api.put(this.path + '/thumbnail-crop', { crop: { left, top, size } });
            this.close(true);
        }, 'The thumbnail could not be saved.');
    }

    protected back(): void {
        this.error.set('');
        this.step.set('photo');
    }

    private adjust(crop: Square | null): void {
        this.before.set(crop);
        this.square.set(crop);
        this.error.set('');
        this.step.set('thumb');
    }

    private async send(request: () => Promise<void>, otherwise: string): Promise<void> {
        this.busy.set(true);
        this.error.set('');
        try {
            await request();
        } catch (failure) {
            this.error.set(reason(failure, (failure as Failure).status === 413 ? 'The file is too large.' : otherwise));
        }
        this.busy.set(false);
    }

    private forget(): void {
        const chosen = this.chosen();
        if (chosen) URL.revokeObjectURL(chosen.url);
        this.chosen.set(null);
    }
}
