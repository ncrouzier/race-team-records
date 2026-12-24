import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { AutoFocus } from '../../../shared/auto-focus';
import { DatePicker } from '../../../shared/date-picker';
import { Day, midnight } from '../../../shared/days';
import { Digits } from '../../../shared/digits';
import { textField, wrong } from '../../../shared/fields';
import { PlaceSelect } from '../../../shared/place-select';
import { RaceTypeSelect } from '../../../shared/race-type-select';
import { RaceType, isOdd } from '../../../shared/race-types';
import { RaceValues } from './values';

const blank = (value: unknown): boolean => value === null || value === undefined || String(value).trim() === '';

// What depends on another field: the type (whose list is off for several
// sports), the distance of a type that has none, the state in the USA
function complete(group: AbstractControl): ValidationErrors | null {
    const { racetype, distanceName, meters, miles, country, state } = (group as FormGroup).getRawValue() as RaceValues;
    const missing = !racetype || isOdd(racetype) && [distanceName, meters, miles].some(blank) || country === 'USA' && !state;
    return missing ? { incomplete: true } : null;
}

export const raceForm = () => new FormGroup({
    racename: textField(),
    racedate: new FormControl<Day | null>(null, Validators.required),
    order: new FormControl<number | null>(null),
    racetype: new FormControl<RaceType | null>(null),
    distanceName: new FormControl('', { nonNullable: true }),
    meters: new FormControl<string | number | null>(null),
    miles: new FormControl<string | number | null>(null),
    country: new FormControl<string | null>(null, Validators.required),
    state: new FormControl<string | null>(null),
    isMultisport: new FormControl(false, { nonNullable: true }),
    clubRace: new FormControl(false, { nonNullable: true })
}, complete);
export type RaceForm = ReturnType<typeof raceForm>;

const OLD_DAYS = 30;

// The race's own fields, the same in both forms. ofResult: in the result form,
// where the date is red for a race of over a month ago (most are entered soon
// after, so it may be the wrong year)
@Component({
    selector: 'app-race-fields',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [AutoFocus, DatePicker, Digits, PlaceSelect, RaceTypeSelect, ReactiveFormsModule],
    host: { style: 'display: contents' },
    templateUrl: './race-fields.html'
})
export class RaceFields implements OnInit {
    readonly form = input.required<RaceForm>();
    readonly types = input.required<readonly RaceType[]>();
    readonly ofResult = input(false);

    protected readonly shortcuts = ['MD', 'DC', 'VA', 'PA', 'DE'];
    protected autoConvert = true;
    protected readonly isOdd = isOdd;
    private readonly destroyed = inject(DestroyRef);

    ngOnInit(): void {
        const { country, state, isMultisport, racetype } = this.form().controls;
        const lock = (field: AbstractControl, locked: boolean) => locked ? field.disable() : field.enable();
        lock(state, country.value !== 'USA');
        lock(racetype, isMultisport.value);
        country.valueChanges.pipe(takeUntilDestroyed(this.destroyed)).subscribe(code => {
            if (code !== 'USA') state.setValue(null);
            lock(state, code !== 'USA');
        });
        isMultisport.valueChanges.pipe(takeUntilDestroyed(this.destroyed)).subscribe(several => lock(racetype, several));
    }

    // (the result form has never marked them)
    protected wrong(field: AbstractControl): boolean { return !this.ofResult() && wrong(field); }
    protected noDistanceName(): boolean {
        const { distanceName, racetype } = this.form().controls;
        return !this.ofResult() && distanceName.dirty && isOdd(racetype.value) && !distanceName.value.trim();
    }
    protected old(): boolean {
        const day = this.form().controls.racedate.value;
        return this.ofResult() && !!day && new Date(midnight(day)).getTime() < Date.now() - OLD_DAYS * 86400000;
    }

    protected typePicked({ meters, miles }: RaceType): void { this.form().patchValue({ meters: meters ?? null, miles: miles ?? null }); }

    protected metersTyped(): void {
        const { meters, miles } = this.form().controls, length = Number(meters.value);
        if (!this.autoConvert) return;
        if (this.ofResult()) miles.setValue(length * 0.000621371);
        else if (length) miles.setValue((length * 0.000621371).toFixed(2));
    }
    protected milesTyped(): void {
        const { meters, miles } = this.form().controls, length = Number(miles.value);
        if (!this.autoConvert) return;
        if (this.ofResult()) meters.setValue(length * 1609.3440);
        else if (length) meters.setValue(Math.round(length * 1609.34));
    }

    protected go(state: string): void {
        this.form().controls.country.setValue('USA');
        this.form().controls.state.setValue(state);
    }
}
