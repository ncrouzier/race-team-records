import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { DialogContent } from '../../../shared/dialogs';
import { RaceType } from '../../../shared/race-types';
import { PhotoLink } from '../../../shared/result';
import { Api } from '../../../site/api';
import { SITE } from '../../../site/site';
import { PresetMenu } from './preset-menu';
import { RaceFields, raceForm } from './race-fields';
import { RaceResults } from './race-results';
import { SeriesChoice, SeriesPicker } from './series-picker';
import { OpenRequest, RequestAbove } from './shown-above';
import { Extra, RaceDraft, extraFrom, extraValues, raceFrom, raceValues } from './values';

export interface FullRace extends RaceDraft { _id: string; achievements?: Extra[]; customOptions?: Extra[]; photoLinks?: PhotoLink[] }

const text = (value = '') => new FormControl(value, { nonNullable: true });
// before: what it was, for what the form does not show of it
const extraForm = (extra: Partial<Extra> = {}) => {
    const { name, text: words, written } = extraValues(extra, 2);
    return Object.assign(new FormGroup({ name: text(name), text: text(words), written: text(written) }), { before: extra });
};
const photoForm = ({ url, label }: PhotoLink = {}) => new FormGroup({ url: text(url), label: text(label) });

// Edits a race: itself, its results, and what an admin adds to it. Closes with
// the race once it is saved: it may be another one, when the site had one with
// the same details.
@Component({
    selector: 'app-race-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [PresetMenu, RaceFields, RaceResults, ReactiveFormsModule, RequestAbove, SeriesPicker],
    templateUrl: './race-dialog.html',
    styleUrl: './race-dialog.scss'
})
export class RaceDialog implements DialogContent<{ _id: string }>, OnInit {
    readonly from = input.required<FullRace>();
    readonly request = input<OpenRequest | null>(null);
    close!: (saved?: { _id: string }) => void;

    protected readonly form = new FormGroup({
        race: raceForm(),
        photoLinks: new FormArray<ReturnType<typeof photoForm>>([]),
        customOptions: new FormArray<ReturnType<typeof extraForm>>([]),
        achievements: new FormArray<ReturnType<typeof extraForm>>([])
    });
    protected readonly types = signal<readonly RaceType[]>([]);
    protected readonly presets = ['raceIcon', 'raceText'];
    protected readonly photosShown = signal(false);
    protected readonly optionsShown = signal(false);
    protected readonly achievementsShown = signal(false);
    protected readonly saving = signal(false);
    private seriesChoice: SeriesChoice | null = null;

    private readonly results = viewChild.required(RaceResults);
    private readonly changes = toSignal(this.form.valueChanges);
    protected readonly race = computed(() => {
        this.changes();
        const { photoLinks, customOptions, achievements } = this.form.controls;
        return {
            ...raceFrom(this.form.controls.race.getRawValue(), this.from()), photoLinks: photoLinks.getRawValue(),
            customOptions: customOptions.controls.map(one => extraFrom(one.getRawValue(), one.before)), achievements: achievements.controls.map(one => extraFrom(one.getRawValue(), one.before))
        };
    });

    private readonly api = inject(Api);
    private readonly site = inject(SITE);

    ngOnInit(): void {
        const from = this.from(), { controls } = this.form;
        controls.race.reset(raceValues(from));
        from.photoLinks?.forEach(link => controls.photoLinks.push(photoForm(link)));
        from.customOptions?.forEach(option => controls.customOptions.push(extraForm(option)));
        from.achievements?.forEach(achievement => {
            const one = extraForm(achievement);
            // (given by the site itself)
            if (achievement.name === 'newLocation') one.disable();
            controls.achievements.push(one);
        });
        this.photosShown.set(!!from.photoLinks?.length);
        this.optionsShown.set(!!from.customOptions?.length);
        void this.api.get<RaceType[]>('racetypes', { sort: 'meters' }).then(types => this.types.set(types), error => this.site.reportError(error));
    }

    protected chose(choice: SeriesChoice | null): void { this.seriesChoice = choice; }

    // The button is in the heading, which opens and shuts the section
    protected addPhoto(event: Event): void {
        event.stopPropagation();
        this.form.controls.photoLinks.push(photoForm());
        this.photosShown.set(true);
    }
    protected addTo(list: FormArray<ReturnType<typeof extraForm>>, event: Event): void {
        event.stopPropagation();
        list.push(extraForm());
    }

    protected async save(): Promise<void> {
        const race = { ...this.race(), seriesChoice: this.seriesChoice }, { changed, added } = this.results().changes();
        this.saving.set(true);
        try {
            const saved = await this.api.put<{ _id: string }>('races/' + race._id, race).catch(() => null);
            if (!saved) return this.site.notify(false, 'Error while updating race.');
            this.site.notify(true, 'Race updated successfully.');
            this.site.track('admin_action', { action: 'race_edit' });
            const [results] = await Promise.all([
                changed.length ? this.api.put<{ results: object[] }>('results/bulk', { results: changed }) : null,
                added.length ? this.api.post('results/bulk', { results: added, race }) : null
            ]);
            this.close(results ? { ...saved, results: results.results } as { _id: string } : saved);
        } catch {
            // Stays open to try again (and the request it was opened from open)
            this.site.notify(false, 'The race was saved, but its results could not be. Please try again.');
        } finally {
            this.saving.set(false);
        }
    }
}
