import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { DialogContent } from '../../shared/dialogs';
import { PlaceSelect } from '../../shared/place-select';
import { Api, Failure } from '../../site/api';
import { SITE } from '../../site/site';
import type { CorrectionStatus, Outcome } from './correction-form';
import { Suggestion, Values, clockFrom, rules, timeFrom, was } from './suggestion';

const text = () => new FormControl<string | null>('');
const number = (min: number, max = Infinity) => new FormControl<number | null>(null, [Validators.min(min), Validators.max(max)]);
// Typed as hours, minutes, seconds and hundredths, like the admin's form. One
// out of range is not corrected: they are told.
const clockForm = () => new FormGroup({ hours: number(0), minutes: number(0, 59), seconds: number(0, 59), centiseconds: number(0, 99) });
const legForm = () => new FormGroup({ distance: text(), time: clockForm() });

// Where a member suggests a correction to a result. It starts from the result
// as stored, or from their request waiting for an admin, and marks each change
// as the server will record it.
@Component({
    selector: 'app-suggestion-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [NgTemplateOutlet, PlaceSelect, ReactiveFormsModule],
    templateUrl: './suggestion-dialog.html',
    styleUrl: './suggestion-dialog.scss'
})
export class SuggestionDialog implements DialogContent<Outcome>, OnInit {
    readonly status = input.required<CorrectionStatus & Suggestion>();
    close!: (outcome?: Outcome) => void;

    protected readonly SURFACES = rules.SURFACES;
    protected readonly MAX = rules.MAX_TEXT;
    protected readonly PLACES = [
        { name: 'Overall', rank: 'overallrank', total: 'overalltotal' },
        { name: 'Gender', rank: 'genderrank', total: 'gendertotal' },
        { name: 'Age group', rank: 'agerank', total: 'agetotal' }
    ] as const;

    protected readonly form = new FormGroup({
        racename: text(), racedate: text(), country: text(), state: text(), distance: text(), surface: text(), resultlink: text(), comments: text(), miles: number(0.01), time: clockForm(),
        overallrank: number(1), overalltotal: number(1), genderrank: number(1), gendertotal: number(1), agerank: number(1), agetotal: number(1),
        legs: new FormArray<ReturnType<typeof legForm>>([])
    });
    // The distance they ran, which only the results of timed races have
    protected readonly timed = computed(() => 'miles' in this.status().values);
    protected readonly note = new FormControl('', { nonNullable: true });

    private readonly typed = toSignal(this.form.valueChanges);
    protected readonly noted = toSignal(this.note.valueChanges, { initialValue: '' });
    protected readonly pending = computed(() => this.status().request);
    protected readonly comments = computed(() => { this.typed(); return this.form.controls.comments.value ?? ''; });
    protected readonly invalid = computed(() => { this.typed(); return this.form.invalid; });
    protected readonly changes = computed(() => { this.typed(); return rules.changesBetween(this.status().values, this.suggested()); });
    // "was 15:57", by what changed: 'time', 'leg:0:time'
    protected readonly changed = computed(() => new Map(this.changes().map(change => [rules.changeKey(change), was(change)])));
    protected readonly canSend = computed(() => !this.sending() && !this.blocked() && !this.invalid() && (this.changes().length > 0 || !!this.noted().trim()));

    protected readonly sending = signal(false);
    protected readonly error = signal('');
    // Whose request got there first
    protected readonly blocked = signal('');

    private readonly api = inject(Api);
    private readonly site = inject(SITE);

    ngOnInit(): void {
        const { values, request } = this.status(), from = request ? rules.applyChanges(values, request.changes) : values;
        const { country, state, legs } = this.form.controls;
        const onlyInUsa = (code: string | null) => code === 'USA' ? state.enable() : state.disable();
        country.valueChanges.subscribe(onlyInUsa);
        for (const _ of from.legs) legs.push(legForm());
        this.form.reset({ ...from, time: clockFrom(from.time), legs: from.legs.map(({ distance, time }) => ({ distance, time: clockFrom(time) })) });
        this.note.setValue(request?.note ?? '');
    }

    protected async send(): Promise<void> {
        const changes = this.changes(), note = this.note.value.trim(), { resultId } = this.status();
        if (!this.canSend()) return;
        this.sending.set(true);
        this.error.set('');
        try {
            // Only the changes: the server puts them on the result as stored, so a
            // field left alone never undoes an edit made meanwhile
            await this.api.post('results/' + resultId + '/correction', { values: rules.changedValues(changes), note });
            this.site.track('correction_send', {
                update: !!this.pending(), changes: changes.length, race_wide: changes.filter(({ raceWide }) => raceWide).length, with_note: !!note
            });
            this.close('sent');
        } catch (failure) {
            const { status, data } = failure as Failure;
            // Not an error; what was typed stays until the form is closed
            if (status === 409) this.blocked.set((data as { by?: string } | null)?.by || 'A teammate');
            else this.error.set('Your suggestion could not be sent. Please try again.');
        } finally {
            this.sending.set(false);
        }
    }

    protected async withdraw(): Promise<void> {
        this.sending.set(true);
        try {
            await this.api.delete('corrections/' + this.pending()!._id);
            this.site.track('correction_withdraw');
            this.close('withdrawn');
        } catch (failure) {
            // An admin handled or declined it meanwhile: nothing to withdraw
            if ([404, 409].includes((failure as Failure).status)) return this.close('stale');
            this.error.set('Your request could not be withdrawn. Please try again.');
        } finally {
            this.sending.set(false);
        }
    }

    private suggested(): Values {
        const { time, legs, miles, ...values } = this.form.getRawValue(), before = this.status().values;
        return {
            ...values, ...this.timed() ? { miles } : {}, time: timeFrom(time), surface: values.surface,
            legs: legs.map((leg, i) => ({ ...before.legs[i], distance: leg.distance, time: timeFrom(leg.time) }))
        };
    }
}
