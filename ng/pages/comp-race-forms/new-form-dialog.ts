import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { AutoFocus } from '../../shared/auto-focus';
import { DialogContent } from '../../shared/dialogs';
import { Tooltip } from '../../shared/tooltip';
import { Api, reason } from '../../site/api';
import { CompForm, RaceType, compFormFields, payloadOf, slug, slugTyped } from './comp-form';

@Component({
    selector: 'app-new-form-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [AutoFocus, ReactiveFormsModule, Tooltip],
    templateUrl: './new-form-dialog.html'
})
export class NewFormDialog implements DialogContent<CompForm> {
    close!: (form?: CompForm) => void;
    private readonly api = inject(Api);

    protected readonly fields = compFormFields();
    protected readonly raceTypes = signal<RaceType[] | null>(null);
    protected readonly saving = signal(false);
    protected readonly error = signal('');
    // Until then it follows the name of the race
    private ownId = false;

    constructor() {
        this.api.get<RaceType[]>('racetypes', { sort: 'name' }).then(types => this.raceTypes.set(types), () => this.raceTypes.set([]));
        this.fields.controls.racename.valueChanges.subscribe(name => {
            if (!this.ownId) this.fields.controls.uniqueId.setValue(slug(name));
        });
    }

    protected typeId(typed: string): void {
        this.ownId = !!typed.trim();
        this.fields.controls.uniqueId.setValue(slugTyped(typed));
    }

    protected async submit(): Promise<void> {
        const form = payloadOf(this.fields, this.raceTypes() ?? []);
        if (!form.title) return this.error.set('Title is required.');
        if (!form.race.racename) return this.error.set('Race name is required.');
        this.error.set('');
        this.saving.set(true);
        try {
            this.close(await this.api.post<CompForm>('comprace-forms', form));
        } catch (failure) {
            this.error.set(reason(failure, 'Failed to create form.'));
        }
        this.saving.set(false);
    }
}
