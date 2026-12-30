import { ChangeDetectionStrategy, Component, OnInit, input, signal } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { DialogContent } from '../../shared/dialogs';
import { Digits } from '../../shared/digits';
import { SearchSelect } from '../../shared/search-select';
import { RaceType, RaceTypeFields, SURFACES } from './race-type';

const MINUTE = 6000, HOUR = 60 * MINUTE;

// A set length; a set time (../../shared/timed.ts); or a length for each race
type Kind = 'fixed' | 'timed' | 'varies';
const KINDS: { kind: Kind; text: string; icon: string }[] = [
    { kind: 'fixed', text: 'Set distance', icon: 'fa-road' }, { kind: 'timed', text: 'Timed race', icon: 'fa-clock-o' }, { kind: 'varies', text: 'Distance varies', icon: 'fa-random' }
];

// Adds a race type, or edits a copy of the one given: closes with its fields
@Component({
    selector: 'app-race-type-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Digits, ReactiveFormsModule, SearchSelect],
    templateUrl: './race-type-dialog.html',
    styleUrl: './race-type-dialog.scss'
})
export class RaceTypeDialog implements DialogContent<RaceTypeFields>, OnInit {
    readonly raceType = input<RaceType | null>(null);
    close!: (result?: RaceTypeFields) => void;

    protected readonly surfaces = SURFACES;
    protected readonly kinds = KINDS;
    protected readonly kind = signal<Kind>('fixed');
    protected readonly form = new FormGroup({
        name: new FormControl('', { nonNullable: true, validators: Validators.required }),
        surface: new FormControl<string | null>(null, Validators.required),
        hasAgeGradedInfo: new FormControl(false, { nonNullable: true }),
        // How long a timed race lasts
        hours: new FormControl<number | null>(null),
        minutes: new FormControl<number | null>(null),
        // Text fields: what is typed is sent as it is, and the server's model
        // makes a number of it
        meters: new FormControl<string | number | null>(null, Validators.required),
        miles: new FormControl<string | number | null>(null, Validators.required)
    });
    protected autoConvert = true;

    ngOnInit(): void {
        const raceType = this.raceType();
        if (raceType) {
            this.form.reset({
                name: raceType.name,
                surface: raceType.surface,
                hasAgeGradedInfo: !!raceType.hasAgeGradedInfo,
                hours: raceType.duration ? Math.floor(raceType.duration / HOUR) : null,
                minutes: raceType.duration ? Math.round(raceType.duration % HOUR / MINUTE) || null : null,
                meters: raceType.meters ?? null,
                miles: raceType.miles ?? null
            });
        }
        this.choose(!raceType?.isVariable ? 'fixed' : raceType.duration ? 'timed' : 'varies');
    }

    protected wrong(control: AbstractControl): boolean {
        return control.invalid && control.dirty;
    }

    // Each kind asks for its own: a length, or how long it lasts
    protected choose(kind: Kind): void {
        this.kind.set(kind);
        const { meters, miles, hours, minutes } = this.form.controls;
        for (const control of [meters, miles]) control.setValidators(kind === 'fixed' ? Validators.required : null);
        for (const control of [meters, miles]) control.updateValueAndValidity();
        this.form.setValidators(kind === 'timed' ? () => hours.value || minutes.value ? null : { duration: true } : null);
        this.form.updateValueAndValidity();
    }

    protected metersChanged(): void {
        if (this.autoConvert) this.form.controls.miles.setValue(Number(this.form.controls.meters.value) * 0.000621371);
    }

    protected milesChanged(): void {
        if (this.autoConvert) this.form.controls.meters.setValue(Number(this.form.controls.miles.value) * 1609.3440);
    }

    protected save(): void {
        const { name, surface, hasAgeGradedInfo, hours, minutes, meters, miles } = this.form.getRawValue(), kind = this.kind(), fixed = kind === 'fixed';
        this.close({
            // (the age grading standards are by distance)
            name, surface: surface!, hasAgeGradedInfo: hasAgeGradedInfo && kind !== 'timed', isVariable: !fixed,
            meters: fixed ? meters as number : null,
            miles: fixed ? miles as number : null,
            duration: kind === 'timed' ? (hours ?? 0) * HOUR + (minutes ?? 0) * MINUTE : fixed ? undefined : null
        });
    }
}
