import { ChangeDetectionStrategy, Component, OnInit, computed, input, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { DatePicker } from '../../shared/date-picker';
import { Day, today } from '../../shared/days';
import { DialogContent } from '../../shared/dialogs';
import { textField, wrong } from '../../shared/fields';
import { AwardDraft, PRESETS, Stay, detailsOf, toSend } from './details';
import { FullMember } from './member';

const text = (value = '') => new FormControl(value, { nonNullable: true });
const stay = ({ start, end }: Stay) => new FormGroup({ start: new FormControl<Day | null>(start, Validators.required), end: new FormControl<Day | null>(end) });
const award = ({ name, text: words, icon }: AwardDraft) => new FormGroup({ name: text(name), text: text(words), icon: text(icon) });

// A new member's details, or one's to change. Gives back what to send.
@Component({
    selector: 'app-member-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePicker, ReactiveFormsModule],
    host: { '(document:click)': 'presetsOf.set(null)' },
    templateUrl: './member-dialog.html',
    styleUrl: './member-dialog.scss'
})
export class MemberDialog implements DialogContent<object>, OnInit {
    readonly member = input<FullMember | null>(null);
    close!: (details?: object) => void;

    protected readonly form = new FormGroup({
        firstname: textField(), lastname: textField(), username: text(),
        alternateFullNames: new FormControl<string[]>([], { nonNullable: true }),
        dateofbirth: new FormControl<Day | null>(null, Validators.required),
        sex: new FormControl('', { nonNullable: true, validators: Validators.required }),
        bio: text(),
        stays: new FormArray<ReturnType<typeof stay>>([]),
        awards: new FormArray<ReturnType<typeof award>>([])
    });
    private readonly value = toSignal(this.form.valueChanges);
    protected readonly names = computed(() => { this.value(); return this.form.controls.alternateFullNames.value; });
    protected readonly presets = PRESETS;
    protected readonly iconExample = '{"icon":"fa-trophy"}';
    // The award whose menu of presets is open
    protected readonly presetsOf = signal<number | null>(null);
    protected readonly wrong = wrong;

    ngOnInit(): void {
        const { stays, awards, ...rest } = detailsOf(this.member());
        stays.forEach(one => this.form.controls.stays.push(stay(one)));
        awards.forEach(one => this.form.controls.awards.push(award(one)));
        this.form.patchValue(rest);
    }

    protected addName(event: Event, field: HTMLInputElement): void {
        event.preventDefault();
        const name = field.value.trim();
        if (!name) return;
        this.form.controls.alternateFullNames.setValue([...this.names(), name]);
        field.value = '';
    }
    protected removeName(index: number): void { this.form.controls.alternateFullNames.setValue(this.names().filter((_, i) => i !== index)); }

    protected addStay(): void { this.form.controls.stays.push(stay({ start: today(), end: today() })); }
    protected addAward(): void { this.form.controls.awards.push(award({ name: '', text: '', icon: '' })); }

    protected openPresets(event: Event, index: number): void {
        event.stopPropagation();
        this.presetsOf.update(open => open === index ? null : index);
    }
    // Escape closes the menu, not the form around it
    protected escape(event: Event): void {
        if (this.presetsOf() === null) return;
        event.preventDefault();
        this.presetsOf.set(null);
    }

    protected save(): void { this.close(toSend(this.form.getRawValue(), this.member())); }
}
