import { ChangeDetectionStrategy, Component, OnInit, input } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { DialogContent } from '../../shared/dialogs';
import { SearchSelect } from '../../shared/search-select';
import { RaceType, RaceTypeFields, SURFACES } from './race-type';

// Adds a race type, or edits a copy of the one given: closes with its fields
@Component({
    selector: 'app-race-type-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ReactiveFormsModule, SearchSelect],
    templateUrl: './race-type-dialog.html'
})
export class RaceTypeDialog implements DialogContent<RaceTypeFields>, OnInit {
    readonly raceType = input<RaceType | null>(null);
    close!: (result?: RaceTypeFields) => void;

    protected readonly surfaces = SURFACES;
    protected readonly form = new FormGroup({
        name: new FormControl('', { nonNullable: true, validators: Validators.required }),
        surface: new FormControl<string | null>(null, Validators.required),
        hasAgeGradedInfo: new FormControl(false, { nonNullable: true }),
        isVariable: new FormControl(false, { nonNullable: true }),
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
                isVariable: !!raceType.isVariable,
                meters: raceType.meters ?? null,
                miles: raceType.miles ?? null
            });
        }
        this.requireDistance();
    }

    protected wrong(control: AbstractControl): boolean {
        return control.invalid && control.dirty;
    }

    protected toggle(control: FormControl<boolean>): void {
        control.setValue(!control.value);
        this.requireDistance();
    }

    protected metersChanged(): void {
        if (this.autoConvert) this.form.controls.miles.setValue(Number(this.form.controls.meters.value) * 0.000621371);
    }

    protected milesChanged(): void {
        if (this.autoConvert) this.form.controls.meters.setValue(Number(this.form.controls.miles.value) * 1609.3440);
    }

    protected save(): void {
        const { name, surface, hasAgeGradedInfo, isVariable, meters, miles } = this.form.getRawValue();
        this.close({
            name, surface: surface!, hasAgeGradedInfo, isVariable,
            meters: isVariable ? null : meters as number,
            miles: isVariable ? null : miles as number
        });
    }

    // Only a race type whose distance does not vary has one
    private requireDistance(): void {
        const { meters, miles, isVariable } = this.form.controls;
        for (const control of [meters, miles]) {
            control.setValidators(isVariable.value ? null : Validators.required);
            control.updateValueAndValidity();
        }
    }
}
