import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, linkedSignal, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { copyText } from '../../shared/clipboard';
import { dayOf } from '../../shared/days';
import { Highlight } from '../../shared/highlight';
import { SearchSelect } from '../../shared/search-select';
import { milesText } from '../../shared/timed';
import { Tooltip } from '../../shared/tooltip';
import { Api, reason } from '../../site/api';
import { onlyFor } from '../../site/only-for';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { CompForm, CompFormFields, LinkedRace, RaceType, compFormFields, payloadOf, slugTyped, toEdit } from './comp-form';
import { easternDate } from './eastern';
import {
    Column, Group, Response, SORT_METHODS, SortMethod, byColumn, byMethod, clockText, difference, emailsOf, found, genderOf, nameOf, slotsOf
} from './responses';

const COPIED_MS = 2500, LATEST_RACES = 20, SEARCH_FROM = 3;

// Captains and admins: one form, and who gets the free entries
@Component({
    selector: 'app-comp-race-form-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, Highlight, NgTemplateOutlet, ReactiveFormsModule, SearchSelect, SiteLink, Tooltip],
    templateUrl: './comp-race-form-page.html',
    styleUrl: './comp-race-form-page.scss'
})
export class CompRaceFormPage implements OnDestroy {
    private readonly api = inject(Api);
    private readonly site = inject(SITE);
    private readonly id = this.site.param('formId');
    private readonly path = 'comprace-forms/' + this.id;

    protected readonly form = signal<CompForm | null>(null);
    protected readonly responses = signal<Response[]>([]);
    protected readonly loading = signal(true);
    protected readonly error = signal('');

    // The order: by a method, or by a column (then the method is "custom")
    protected readonly methods = SORT_METHODS;
    protected readonly method = signal<SortMethod>('recentAg');
    protected readonly column = signal<{ name: Column; direction: 1 | -1 } | null>(null);
    protected readonly search = signal('');
    private readonly seed = signal(Math.random());
    // Dragging a row changes it, until something else is asked for
    protected readonly shown = linkedSignal(() => {
        const responses = this.responses().filter(response => found(response, this.search()));
        const column = this.column();
        return column ? byColumn(responses, column.name, column.direction) : byMethod(responses, this.method(), this.seed());
    });
    protected readonly slots = computed(() => slotsOf(this.shown(), this.form()!));
    protected readonly byGender = computed(() => !!(this.form()?.splitCompsByGender || this.form()?.splitDiscountsByGender));
    protected readonly anyPlaces = computed(() => {
        const form = this.form()!;
        return !!(form.numComps || form.numDiscounts || form.numCompsMale || form.numCompsFemale || form.numDiscountsMale || form.numDiscountsFemale);
    });
    protected readonly dragged = signal<number | null>(null);
    protected readonly over = signal<number | null>(null);

    protected readonly compGroups: { group: Group; label: string }[] = [
        { group: 'comp', label: 'All comp emails' }, { group: 'comp-first', label: 'First half' }, { group: 'comp-second', label: 'Second half' },
        { group: 'comp-third1', label: 'First third' }, { group: 'comp-third2', label: 'Second third' }, { group: 'comp-third3', label: 'Last third' }
    ];
    protected readonly menuOpen = signal(false);
    protected readonly copied = signal<Group | null>(null);
    private timer?: ReturnType<typeof setTimeout>;

    // Set while editing
    protected readonly fields = signal<CompFormFields | null>(null);
    protected readonly saving = signal(false);
    protected readonly saveError = signal('');
    protected readonly raceTypes = signal<RaceType[] | null>(null);
    private readonly races = signal<LinkedRace[]>([]);
    private readonly raceSearch = signal('');
    // The latest ones, or all those named like this
    protected readonly racesFound = computed(() => {
        const text = this.raceSearch().toLowerCase();
        return text.length < SEARCH_FROM ? this.races().slice(0, LATEST_RACES) : this.races().filter(({ racename }) => racename?.toLowerCase().includes(text));
    });

    protected readonly nameOf = nameOf;
    protected readonly genderOf = genderOf;
    protected readonly clockText = clockText;
    protected readonly milesText = milesText;
    protected readonly difference = difference;
    protected readonly percent = (value: number) => value.toFixed(1) + '%';
    protected readonly easternDate = easternDate;
    protected readonly raceName = (race: LinkedRace) => race.racename;
    protected readonly raceId = (race: LinkedRace) => race._id;

    constructor() {
        const edit = !!this.id && toEdit.id === this.id;
        toEdit.id = null;
        onlyFor(['captain', 'admin'], () => {
            if (this.id) void this.load(edit);
            else this.fail('No form selected.');
            this.site.cached('races').then(races => {
                this.races.set([...races as LinkedRace[]].sort((a, b) => Date.parse(b.racedate!) - Date.parse(a.racedate!)));
                this.nameLinkedRace();
            }, () => {});
        });
    }

    ngOnDestroy(): void { clearTimeout(this.timer); }

    private fail(error: string): void {
        this.error.set(error);
        this.loading.set(false);
    }

    private async load(edit: boolean): Promise<void> {
        try {
            const { form, responses } = await this.api.get<{ form: CompForm; responses: Response[] }>(this.path + '/responses');
            this.form.set(form);
            this.responses.set(responses);
            this.loading.set(false);
            if (edit) this.edit();
        } catch {
            this.fail('Failed to load responses.');
        }
    }

    // ---- The order ----------------------------------------------------------

    protected sortBy(method: string): void {
        this.column.set(null);
        this.method.set(method as SortMethod);
    }

    protected sortByColumn(name: Column): void {
        this.column.update(now => ({ name, direction: now?.name === name && now.direction === 1 ? -1 : 1 }));
        this.method.set('custom');
    }

    protected iconOf(name: Column): string {
        const column = this.column();
        return column?.name !== name ? 'fa-sort' : column.direction === 1 ? 'fa-sort-asc' : 'fa-sort-desc';
    }

    protected reroll(): void { this.seed.set(Math.random()); }

    // The first of those cut, or with a discount: a line is drawn above it
    protected starts(slot: 'cut' | 'discount', i: number): boolean {
        const shown = this.shown(), slots = this.slots();
        return i > 0 && slots.get(shown[i]) === slot && slots.get(shown[i - 1]) !== slot;
    }

    protected dragStart(event: DragEvent, i: number): void {
        if (this.method() !== 'custom') return;
        this.dragged.set(i);
        event.dataTransfer!.effectAllowed = 'move';
        event.dataTransfer!.setData('text/plain', String(i));
    }

    protected dragOver(event: DragEvent, i: number): void {
        if (this.dragged() === null) return;
        event.preventDefault();
        event.dataTransfer!.dropEffect = 'move';
        this.over.set(i);
    }

    protected drop(event: DragEvent, to: number): void {
        const from = this.dragged();
        if (from === null) return;
        event.preventDefault();
        this.dragEnd();
        this.shown.update(shown => {
            const moved = [...shown];
            moved.splice(to, 0, ...moved.splice(from, 1));
            return moved;
        });
    }

    protected dragEnd(): void {
        this.dragged.set(null);
        this.over.set(null);
    }

    protected async copyEmails(group: Group): Promise<void> {
        this.menuOpen.set(false);
        const emails = emailsOf(group, this.shown(), this.form()!);
        if (!emails.length) return alert('No email addresses found for this group.');
        if (!await copyText(emails.join(', '))) return this.site.notify(false, 'Could not copy to the clipboard');
        this.copied.set(group);
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.copied.set(null), COPIED_MS);
    }

    protected async remove(response: Response): Promise<void> {
        if (!confirm('Delete response from ' + nameOf(response) + '? This cannot be undone.')) return;
        try {
            await this.api.delete(this.path + '/responses/' + response._id);
            this.responses.update(responses => responses.filter(({ _id }) => _id !== response._id));
        } catch {
            alert('Failed to delete response.');
        }
    }

    // ---- Editing ------------------------------------------------------------

    protected edit(): void {
        this.fields.set(compFormFields(this.form()!));
        this.nameLinkedRace();
        if (!this.raceTypes()) this.api.get<RaceType[]>('racetypes', { sort: 'name' }).then(types => this.raceTypes.set(types), () => this.raceTypes.set([]));
    }

    protected cancel(): void {
        this.fields.set(null);
        this.saveError.set('');
    }

    // Only its id is in the form
    private nameLinkedRace(): void {
        const control = this.fields()?.controls.linkedRace;
        const race = this.races().find(({ _id }) => _id === control?.value?._id);
        if (control && race) control.setValue(race);
    }

    protected searchRaces(text: string): void { this.raceSearch.set(text); }

    protected linked(race: LinkedRace): void {
        const { racename, racedate, racetypeId } = this.fields()!.controls;
        racename.setValue(race.racename);
        const day = dayOf(race.racedate);
        if (day) racedate.setValue(day);
        const type = this.raceTypes()?.find(({ _id }) => _id === race.racetype?._id);
        if (type) racetypeId.setValue(type._id);
    }

    protected typeId(typed: string): void {
        this.fields()!.controls.uniqueId.setValue(slugTyped(typed));
    }

    protected async save(): Promise<void> {
        const before = this.form()!, type = before.race?.racetype;
        // (its own type, should it no longer be in the list)
        const payload = payloadOf(this.fields()!, [...this.raceTypes() ?? [], ...type ? [type] : []]);
        if (!payload.title) return;
        this.saving.set(true);
        this.saveError.set('');
        try {
            const saved = await this.api.put<CompForm>(this.path, payload);
            this.form.set(saved);
            this.fields.set(null);
            // Then the server works out other age grades, or finds the results
            if ((type?._id ?? '') !== (payload.race.racetype?._id ?? '') || (before.race?.linkedRace ?? '') !== (payload.race.linkedRace ?? '')) {
                this.api.get<{ responses: Response[] }>(this.path + '/responses').then(({ responses }) => this.responses.set(responses), () => {});
            }
        } catch (failure) {
            this.saveError.set(reason(failure, 'Failed to save form.'));
        }
        this.saving.set(false);
    }
}
