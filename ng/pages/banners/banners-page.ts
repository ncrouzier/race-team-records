import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { Dialogs } from '../../shared/dialogs';
import { Member, nameOf } from '../../shared/members';
import { MultiSelect } from '../../shared/multi-select';
import { Api, reason } from '../../site/api';
import { onlyFor } from '../../site/only-for';
import { SITE } from '../../site/site';
import { Banner, Card, Copyright, Edits, Filter, TitlePosition, cardOf, changed, editsOf, formerMembers, matches, membersWithoutBanner, missingCredit, sameEdits } from './banner';
import { EditorDialog } from './editor-dialog';

interface Rename {
    name: string;
    error: string;
    busy: boolean;
}

// Admins: the pictures at the top of the site. Who is on them, the photo's
// credit, where the title goes, which ones show; and making new ones.
@Component({
    selector: 'app-banners-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MultiSelect],
    templateUrl: './banners-page.html',
    styleUrl: './banners-page.scss'
})
export class BannersPage implements OnDestroy {
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly site = inject(SITE);

    protected readonly cards = signal<Card[]>([]);
    protected readonly everyone = signal<Member[]>([]);
    protected readonly activeId = signal<string | null>(null);
    protected readonly savingAll = signal(false);
    protected readonly untaggedOpen = signal(false);
    protected readonly renaming = signal<Record<string, Rename | null>>({});
    // The last save of each card. An error lasts until the card is edited.
    private readonly saves = signal<Record<string, { state: 'saving' | 'saved' | 'error'; sent: Edits }>>({});

    protected readonly filter = signal<Filter>({ text: '', formerOnly: false, noCreditOnly: false });
    protected readonly narrowed = computed(() => !!(this.filter().text || this.filter().formerOnly || this.filter().noCreditOnly));
    protected readonly shown = computed(() => this.cards().filter(card => matches(card, this.filter())));
    protected readonly dirty = computed(() => this.cards().some(changed));
    protected readonly missingFiles = computed(() => this.cards().filter(card => card.fileMissing).map(card => card.filename).join(', '));
    // Counted on the cards as saved, like the filter
    protected readonly formerCount = computed(() => this.cards().filter(card => formerMembers(card.saved).length).length);
    protected readonly missingCreditCount = computed(() => this.cards().filter(card => missingCredit(card.saved)).length);
    protected readonly untagged = computed(() => membersWithoutBanner(this.cards(), this.everyone()));

    protected readonly titlePositions: { value: TitlePosition; label: string; icon: string }[] = [
        { value: 'left', label: 'Left', icon: 'fa-align-left' },
        { value: 'center', label: 'Center', icon: 'fa-align-center' },
        { value: 'right', label: 'Right', icon: 'fa-align-right' }
    ];
    protected readonly nameOf = nameOf;
    protected readonly namesOf = (members: Member[]) => members.map(nameOf).join(', ');
    protected readonly idOf = (member: Member) => member._id;
    protected readonly formerMembers = formerMembers;
    protected readonly missingCredit = missingCredit;

    private readonly stopAsking = this.site.beforeLeaving(() => this.askToLeave());

    constructor() {
        onlyFor(['admin'], async () => {
            this.everyone.set(await this.site.cached('members') as Member[]);
            await this.load();
        });
    }

    ngOnDestroy(): void { this.stopAsking(); }

    private async load(): Promise<void> {
        try {
            const banners = await this.api.get<Banner[]>('admin/banners');
            this.cards.set(banners.map(banner => cardOf(banner, this.everyone())));
            this.saves.set({});
        } catch (failure) {
            this.site.notify(false, reason(failure, 'Could not load the banners'));
        }
    }

    protected reset(): void { void this.load(); }

    private askToLeave(): Promise<boolean> | null {
        if (!this.dirty()) return null;
        return this.dialogs.confirm('Unsaved changes', 'You have unsaved changes. Leave without saving?').then(leave => {
            if (leave) this.stopAsking();
            return leave;
        });
    }

    protected narrow(change: Partial<Filter>): void {
        this.filter.update(filter => ({ ...filter, ...change }));
    }

    // ---- A card's fields ----

    private update(id: string, change: (card: Card) => Card): void {
        this.cards.update(cards => cards.map(card => card._id === id ? change(card) : card));
    }

    protected edit(card: Card, edits: Partial<Edits>): void {
        this.update(card._id, now => ({ ...now, ...edits }));
    }

    protected setCredit(card: Card, copyright: Copyright): void {
        this.edit(card, { copyright: { ...card.copyright, ...copyright } });
    }

    // Away from the runner, or centred over a group shot
    protected place(card: Card, titlePosition: TitlePosition): void {
        this.edit(card, { titlePosition });
        if (this.activeId() === card._id) this.showInHeader({ ...card, titlePosition });
    }

    protected showInHeader({ _id, url, titlePosition, copyright }: Card): void {
        this.activeId.set(_id);
        this.site.showBanner({ url, titlePosition, copyright: Object.keys(copyright).length ? copyright : null });
    }

    // ---- Saving ----

    protected saveButton(card: Card): { text: string; icon: string; style: string; busy: boolean } {
        const save = this.saves()[card._id];
        if (save?.state === 'saving') return { text: 'Saving…', icon: 'fa-spinner fa-spin', style: 'crf-chip-primary', busy: true };
        if (save?.state === 'error' && sameEdits(card, save.sent)) return { text: 'Error', icon: 'fa-times', style: 'ta-chip-rejected', busy: false };
        if (save?.state === 'saved' && !changed(card)) return { text: 'Saved', icon: 'fa-check', style: 'crf-chip-open', busy: false };
        return { text: 'Save', icon: 'fa-save', style: 'crf-chip-primary', busy: false };
    }

    // Whether it was saved
    protected async save(card: Card): Promise<boolean> {
        const { name = '', url = '' } = card.copyright;
        const sent: Edits = { ...editsOf(card), copyright: { ...card.copyright, name: name.trim(), url: url.trim() } };
        const now = (state: 'saving' | 'saved' | 'error') => this.saves.update(saves => ({ ...saves, [card._id]: { state, sent: editsOf(card) } }));
        now('saving');
        try {
            const { pinned, disabled, titlePosition, copyright } = sent;
            const banner = await this.api.put<Banner>('admin/banners/' + card._id,
                { pinned, disabled, titlePosition, copyright, members: sent.tagged.map(member => member._id) });
            // What was edited meanwhile stays, to be saved again
            this.update(card._id, latest => {
                const fresh = { ...cardOf(banner, this.everyone()), tagged: sent.tagged, saved: { ...editsOf(cardOf(banner, this.everyone())), tagged: sent.tagged } };
                return sameEdits(latest, card) ? fresh : { ...fresh, ...editsOf(latest) };
            });
            now('saved');
            return true;
        } catch {
            now('error');
            return false;
        }
    }

    protected async saveAll(): Promise<void> {
        this.savingAll.set(true);
        const saved = await Promise.all(this.cards().map(card => this.save(card)));
        this.savingAll.set(false);
        if (saved.every(Boolean)) this.site.notify(true, 'All banners saved');
        else this.site.notify(false, 'Some banners failed to save');
    }

    // ---- Making, renaming and deleting banners ----

    protected async openEditor(card: Card | null = null): Promise<void> {
        const saved = await this.dialogs.open<Banner, EditorDialog>(EditorDialog, { replacing: card },
            { size: null, className: 'banner-editor-window', keepOpen: true, noEscape: true });
        if (!saved) return;
        const made = cardOf(saved, this.everyone());
        if (card) {
            // The card's unsaved edits stay, but for the title: a new photo has it on the right
            const { filename, url, fileMissing, titlePosition } = made;
            this.update(card._id, now => ({ ...now, filename, url, fileMissing, titlePosition, saved: { ...now.saved, titlePosition } }));
        } else {
            this.cards.update(cards => [...cards, made].sort((a, b) => a.filename.localeCompare(b.filename)));
        }
        this.site.notify(true, (card ? 'New photo saved for ' : 'Banner saved: ') + saved.filename);
        this.showInHeader(this.cards().find(one => one._id === saved._id) || made);
    }

    protected startRename(card: Card): void {
        this.setRename(card, { name: card.filename.replace(/\.jpg$/i, ''), error: '', busy: false });
    }

    protected setRename(card: Card, rename: Rename | null): void {
        this.renaming.update(all => ({ ...all, [card._id]: rename }));
    }

    // (the file is renamed with it)
    protected async saveRename(card: Card, name: string): Promise<void> {
        if (this.renaming()[card._id]?.busy) return;
        this.setRename(card, { name, error: '', busy: true });
        try {
            const { filename, url, fileMissing } = await this.api.put<Banner>('admin/banners/' + card._id, { name: name.trim() });
            this.update(card._id, now => ({ ...now, filename, url, fileMissing: !!fileMissing }));
            this.setRename(card, null);
            const renamed = this.cards().find(one => one._id === card._id);
            if (renamed && this.activeId() === card._id) this.showInHeader(renamed);
        } catch (failure) {
            this.setRename(card, { name, error: reason(failure, 'Could not rename it'), busy: false });
        }
    }

    protected async remove(card: Card): Promise<void> {
        if (!await this.dialogs.confirm('Delete banner', 'Delete "' + card.filename + '"? The banner image is deleted from the server, with its members, ' +
            'credit and settings; this cannot be undone. To stop showing it but keep it, set it to Disabled instead.')) return;
        try {
            await this.api.delete('admin/banners/' + card._id);
            this.cards.update(cards => cards.filter(one => one._id !== card._id));
            if (this.activeId() === card._id) this.activeId.set(null);
        } catch (failure) {
            this.site.notify(false, reason(failure, 'Failed to delete banner'));
        }
    }
}
