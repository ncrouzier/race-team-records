import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormArray, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { AutoFocus, focusFirst } from '../../../shared/auto-focus';
import { DialogContent } from '../../../shared/dialogs';
import { Digits } from '../../../shared/digits';
import { Ranking } from '../../../shared/format';
import { keep } from '../../../shared/kept';
import { MemberSelect } from '../../../shared/member-select';
import { Member, membersToPick } from '../../../shared/members';
import { RaceType } from '../../../shared/race-types';
import { SearchSelect } from '../../../shared/search-select';
import { distanceFrom, isTimed, shortened } from '../../../shared/timed';
import { Api, reason } from '../../../site/api';
import { SITE } from '../../../site/site';
import { ClubFlag } from './club-flag';
import { PresetMenu } from './preset-menu';
import { RaceFields, raceForm } from './race-fields';
import { SeriesChoice, SeriesPicker } from './series-picker';
import { OpenRequest, OpenSubmission, RequestAbove, SubmissionAbove } from './shown-above';
import {
    Clock, Distance, Extra, KEPT, Leg, NO_CLOCK, RaceDraft, ResultDraft, TRIATHLON, clockOf, distanceOf, extraFrom, extraValues, hasPlaces, hundredthsIn, keepForNext, nothingYet,
    raceFrom, raceOfResult, raceValues, unlessSame
} from './values';

const FOCUS_MS = 400;
const PLACES: { label: string; rank: keyof Ranking; total: keyof Ranking }[] = [
    { label: 'Age group', rank: 'agerank', total: 'agetotal' }, { label: 'Gender', rank: 'genderrank', total: 'gendertotal' },
    { label: 'Overall', rank: 'overallrank', total: 'overalltotal' }
];

const CLOCK_PARTS: { name: keyof Clock; label: string; max: number }[] = [
    { name: 'hours', label: 'Hours', max: Infinity }, { name: 'minutes', label: 'Minutes', max: 59 },
    { name: 'seconds', label: 'Seconds', max: 59 }, { name: 'centiseconds', label: 'Centiseconds', max: 99 }
];

interface Warning { level: string; message: string; race?: RaceDraft }
// What was wrong with a form as it was then, and what saving it anyway does
interface Checked { warnings: Warning[]; of: string; another: boolean }
export interface SavedResult { _id: string; race: { _id: string } }

const number = (value: number | null | undefined = null) => new FormControl<number | null>(value ?? null);
const text = (value: string | null | undefined = '') => new FormControl(value ?? '', { nonNullable: true });
const clockForm = (clock: Clock) => new FormGroup({
    hours: number(clock.hours), minutes: number(clock.minutes), seconds: number(clock.seconds), centiseconds: number(clock.centiseconds)
});

// A transition has a name, any other leg a sport and a distance
function legComplete(group: AbstractControl): ValidationErrors | null {
    const { isTransition, legName, legType, miles, meters, distanceName } = (group as FormGroup).getRawValue() as Leg;
    const needed = isTransition ? [legName] : [legType, miles, meters, distanceName];
    return needed.some(value => value === null || value === undefined || String(value).trim() === '') ? { incomplete: true } : null;
}
const legForm = (leg: Leg) => new FormGroup({
    isTransition: new FormControl(!!leg.isTransition, { nonNullable: true }), legName: text(leg.legName), legType: new FormControl<string | null>(leg.legType || null),
    miles: new FormControl<string | number | null>(leg.miles ?? null), meters: new FormControl<string | number | null>(leg.meters ?? null), distanceName: text(leg.distanceName),
    clock: clockForm(leg.time === undefined ? NO_CLOCK : clockOf(leg.time))
}, legComplete);
const withoutBlanks = (leg: Leg): Leg => Object.fromEntries(Object.entries(leg).filter(([, value]) => value !== null && value !== ''));
type LegForm = ReturnType<typeof legForm>;
const optionForm = (option: Partial<Extra>) => {
    const { name, text: words, written } = extraValues(option);
    return new FormGroup({ name: text(name), text: text(words), written: text(written) });
};
const memberField = (member: Member | null) => new FormControl<Member | null>(member, Validators.required);

// A timed race has the distance each one ran
function distanceGiven(group: AbstractControl): ValidationErrors | null {
    const { race, distance } = (group as FormGroup).getRawValue() as { race: RaceDraft; distance: { miles: unknown } };
    return isTimed(race.racetype) && !distanceFrom(distance) ? { distance: true } : null;
}

// Adds a result, or edits one: closes with it once it is saved. Before that,
// the server looks for obvious mistakes (app/resultChecks.js): warnings, which
// "Save anyway" passes over.
@Component({
    selector: 'app-result-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [AutoFocus, ClubFlag, Digits, MemberSelect, PresetMenu, RaceFields, ReactiveFormsModule, RequestAbove, SearchSelect, SeriesPicker, SubmissionAbove],
    templateUrl: './result-dialog.html',
    styleUrl: './result-dialog.scss'
})
export class ResultDialog implements DialogContent<SavedResult>, OnInit {
    readonly from = input.required<ResultDraft>();
    readonly edit = input(false);
    readonly request = input<OpenRequest | null>(null);
    readonly submission = input<OpenSubmission | null>(null);
    // "Save and add another" keeps the form open
    readonly added = input<(saved: SavedResult) => void>(() => {});
    close!: (saved?: SavedResult) => void;

    protected readonly form = new FormGroup({
        race: raceForm(),
        members: new FormArray<FormControl<Member | null>>([]),
        clock: clockForm(NO_CLOCK),
        distance: new FormGroup({ miles: new FormControl<string | number | null>(null), km: new FormControl<string | number | null>(null) }),
        ranking: new FormGroup({ agerank: number(), agetotal: number(), genderrank: number(), gendertotal: number(), overallrank: number(), overalltotal: number() }),
        legs: new FormArray<LegForm>([]),
        comments: text(), resultlink: text(),
        isRecordEligible: new FormControl(true, { nonNullable: true }),
        customOptions: new FormArray<ReturnType<typeof optionForm>>([])
    }, distanceGiven);
    protected readonly types = signal<readonly RaceType[]>([]);
    protected readonly members = signal<readonly Member[]>([]);
    protected readonly places = PLACES;
    protected readonly clockParts = CLOCK_PARTS;
    protected readonly sports = ['swim', 'bike', 'run'];
    protected readonly presets = ['resultIcon', 'resultText'];
    protected readonly more = signal(false);
    protected readonly saving = signal(false);
    protected readonly checking = signal(false);
    protected readonly checked = signal<Checked | null>(null);
    protected readonly seriesChoice = signal<SeriesChoice | null>(null);

    // What is edited is sent with what the form does not show of it
    private before: ResultDraft = nothingYet();
    // As stored, or from the field typed in: the other is rounded
    private distance: Distance | null = null;
    private lasts: number | null = null;
    private readonly changes = toSignal(this.form.valueChanges);
    protected readonly race = computed<RaceDraft>(() => {
        this.changes();
        return raceOfResult(raceFrom(this.form.controls.race.getRawValue(), this.before.race));
    });
    protected readonly timed = computed(() => { this.changes(); return isTimed(this.form.controls.race.controls.racetype.value); });
    private readonly toCheck = computed(() => {
        this.changes();
        const { time, miles, meters, ranking, legs, members } = this.result();
        return {
            resultId: this.edit() ? this.before._id : null, seriesChoice: this.seriesChoice(),
            result: { race: this.race(), members: members.map(({ _id }) => ({ _id })), time, miles, meters, ranking, legs }
        };
    });
    // Changed since the warnings were given
    protected readonly stale = computed(() => {
        const checked = this.checked();
        return !!checked && checked.of !== JSON.stringify(this.toCheck());
    });

    private readonly api = inject(Api);
    private readonly site = inject(SITE);
    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

    ngOnInit(): void {
        this.form.controls.race.controls.racetype.valueChanges.subscribe(() => this.startClock());
        this.fill(this.from());
        this.more.set(this.from().isRecordEligible === false || !!this.from().customOptions.length);
        void this.loadLists();
        // The race is known: the runner is next
        if (this.from().race.racename) setTimeout(() => focusFirst(this.element.nativeElement.querySelector<HTMLElement>('[name=member_0] .select2-choice')), FOCUS_MS);
    }

    private fill(draft: ResultDraft): void {
        this.before = draft;
        const { controls } = this.form;
        controls.race.reset(raceValues(draft.race));
        this.list(controls.members, draft.members.map(memberField));
        controls.clock.reset(draft.time);
        this.startClock();
        this.showDistance(distanceOf(draft));
        controls.ranking.reset(draft.ranking);
        this.list(controls.legs, (draft.legs ?? []).map(legForm));
        this.lockLegs();
        controls.comments.reset(draft.comments ?? '');
        controls.resultlink.reset(draft.resultlink ?? '');
        controls.isRecordEligible.reset(!!draft.isRecordEligible);
        this.list(controls.customOptions, draft.customOptions.map(optionForm));
    }
    private list<C extends AbstractControl>(array: FormArray<C>, controls: C[]): void {
        array.clear();
        controls.forEach(control => array.push(control));
    }

    private async loadLists(): Promise<void> {
        const failed = (error: unknown) => this.site.reportError(error);
        const submission = this.submission();
        void membersToPick(this.site, 'firstname').then(members => {
            this.members.set(members);
            // The runner who submitted it, as the list has them
            const runner = submission && members.find(({ _id }) => _id === submission.submission.member?._id);
            if (runner) this.form.controls.members.at(0).setValue(runner);
        }, failed);
        await this.api.get<RaceType[]>('racetypes', { sort: 'meters' }).then(types => {
            this.types.set(types);
            // Not when joining a race on the site: it may have a distance of its own
            const { racetype, meters, miles } = this.form.controls.race.controls;
            const listed = submission && !submission.race && types.find(({ _id }) => _id === racetype.value?._id);
            if (!listed) return;
            racetype.setValue(listed);
            meters.setValue(listed.meters ?? null);
            miles.setValue(listed.miles ?? null);
        }, failed);
    }

    // ---- Timed races ----

    // The time is how long the race lasts, unless another was typed
    private startClock(): void {
        const type = this.form.controls.race.controls.racetype.value, lasts = isTimed(type) ? type!.duration! : null, { clock } = this.form.controls;
        const time = hundredthsIn(clock.getRawValue());
        if (lasts && !time || lasts !== this.lasts && time === this.lasts) clock.reset(lasts ? clockOf(lasts) : NO_CLOCK);
        this.lasts = lasts;
    }
    private showDistance(distance: Distance | null): void {
        this.distance = distance;
        this.form.controls.distance.reset({ miles: distance && shortened(distance.miles), km: distance && shortened(distance.meters / 1000) });
    }
    protected runTyped(typed: 'miles' | 'km'): void {
        const { miles, km } = this.form.controls.distance.controls;
        this.distance = typed === 'miles' ? distanceFrom({ miles: miles.value }) : distanceFrom({ meters: Number(km.value) * 1000 });
        if (typed === 'miles') km.setValue(this.distance && shortened(this.distance.meters / 1000));
        else miles.setValue(this.distance && shortened(this.distance.miles));
    }

    // ---- Several sports ----

    protected severalToggled(): void {
        if (!this.form.controls.race.controls.isMultisport.value) return this.form.controls.legs.clear();
        this.useMultisport();
        this.list(this.form.controls.legs, [legForm({})]);
    }
    protected triathlon(): void {
        this.useMultisport();
        this.list(this.form.controls.legs, TRIATHLON.map(legForm));
        this.lockLegs();
    }
    private useMultisport(): void {
        const type = this.types().find(({ name }) => name === 'Multisport');
        this.form.controls.race.patchValue({ racetype: type ?? null, meters: type?.meters ?? null, miles: type?.miles ?? null });
    }
    protected addLeg(): void { this.form.controls.legs.push(legForm({})); }
    protected milesTyped({ controls: { miles, meters } }: LegForm): void { meters.setValue(Number(miles.value) * 1609.3440); }
    protected metersTyped({ controls: { miles, meters } }: LegForm): void { miles.setValue(Number(meters.value) * 0.000621371); }
    // A transition has no sport and no distance
    protected lockLegs(): void {
        for (const { controls } of this.form.controls.legs.controls) {
            for (const field of [controls.legType, controls.miles, controls.meters, controls.distanceName]) {
                if (controls.isTransition.value) field.disable(); else field.enable();
            }
        }
    }

    // ---- Runners and options ----

    protected addRunner(): void { this.form.controls.members.push(memberField(null)); }
    protected addOption(): void { this.form.controls.customOptions.push(optionForm({})); }

    protected clear(): void {
        this.fill({ ...nothingYet(), _id: this.before._id });
        for (const key of KEPT) keep(key, null);
    }

    // ---- Saving ----

    private result() {
        const { clock, ranking, legs, members, comments, resultlink, isRecordEligible, customOptions } = this.form.getRawValue();
        const before = this.before, { isMultisport: { value: several }, racetype } = this.form.controls.race.controls, timed = isTimed(racetype.value);
        const places = Object.fromEntries(Object.entries(ranking).map(([place, value]) => [place, unlessSame(value, before.ranking[place as keyof Ranking], null)]));
        return {
            ...before,
            members: members.filter(member => !!member),
            time: hundredthsIn(clock),
            miles: timed ? this.distance?.miles : undefined, meters: timed ? this.distance?.meters : undefined,
            // None at all: nothing kept of it
            ranking: hasPlaces(places) ? { ...before.ranking, ...places } as Ranking : this.edit() ? undefined : {},
            legs: several ? legs.map(({ clock: legClock, ...leg }, order) => ({ ...withoutBlanks(leg), order, time: hundredthsIn(legClock) })) : before.legs?.length ? null : before.legs,
            comments: unlessSame(comments.trim(), before.comments, ''),
            resultlink: unlessSame(resultlink.trim(), before.resultlink, ''),
            isRecordEligible: unlessSame(isRecordEligible, before.isRecordEligible, false),
            customOptions: customOptions.map((option, i) => extraFrom(option, before.customOptions[i]))
        };
    }

    protected async save(another = false): Promise<void> {
        const payload = this.toCheck();
        if (!this.edit()) keepForNext({ ...this.result(), race: this.race() }, { keep });
        this.checking.set(true);
        // The checks are a help: when they fail, saving goes ahead
        const { warnings } = await this.api.post<{ warnings?: Warning[] }>('results/checks', payload).catch(() => ({ warnings: [] }));
        this.checking.set(false);
        this.checked.set(warnings?.length ? { warnings, of: JSON.stringify(payload), another } : null);
        if (!warnings?.length) await this.send(another);
    }
    protected async saveAnyway(): Promise<void> { await this.send(this.checked()!.another); }

    private async send(another: boolean): Promise<void> {
        const edit = this.edit(), result = { ...this.result(), race: this.race(), seriesChoice: this.seriesChoice() ?? undefined };
        this.saving.set(true);
        try {
            const saved = await (edit ? this.api.put<SavedResult>('results/' + this.before._id, result) : this.api.post<SavedResult>('results', result));
            this.site.notify(true, edit ? 'Result edited successfully!' : 'Result created successfully!');
            this.site.track('admin_action', { action: edit ? 'result_edit' : 'result_create' });
            if (!another) return this.close(saved);
            this.added()(saved);
            this.nextRunner();
        } catch (failure) {
            this.site.notify(false, reason(failure, edit ? 'Error while editing result.' : 'Error while creating result.'));
        } finally {
            this.saving.set(false);
        }
    }

    // The same race and size of field
    private nextRunner(): void {
        const { members, clock, ranking, comments } = this.form.controls;
        this.list(members, [memberField(null)]);
        clock.reset(NO_CLOCK);
        this.startClock();
        this.showDistance(null);
        ranking.patchValue({ agerank: null, genderrank: null, overallrank: null });
        comments.reset('');
        this.checked.set(null);
    }

    // One on the site of this name and day: the result joins it, rather than a
    // near copy of it
    protected useRace(race: RaceDraft): void {
        const { racetype } = race, listed = this.types().find(({ _id }) => _id === racetype?._id);
        const values = raceValues({ ...race, racetype: racetype?.isVariable ? racetype : listed ?? racetype });
        this.form.controls.race.patchValue({ ...values, clubRace: this.form.controls.race.controls.clubRace.value });
        this.checked.set(null);
    }
}
