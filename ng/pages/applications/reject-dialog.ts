import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { DialogContent } from '../../shared/dialogs';
import { Api, reason } from '../../site/api';
import { Application } from './application';

@Component({
    selector: 'app-reject-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DecimalPipe],
    templateUrl: './reject-dialog.html',
    styleUrl: './reject-dialog.scss'
})
export class RejectDialog implements DialogContent<boolean> {
    readonly application = input.required<Application>();
    readonly minAgeGrade = input.required<number>();
    close!: (rejected?: boolean) => void;
    private readonly api = inject(Api);

    protected readonly saving = signal(false);
    protected readonly error = signal('');

    protected async confirm(notes: string): Promise<void> {
        this.error.set('');
        this.saving.set(true);
        try {
            await this.api.post('team-applications/' + this.application()._id + '/reject', { notes: notes.trim() });
            this.close(true);
        } catch (failure) {
            this.error.set(reason(failure, 'Failed to reject application.'));
        }
        this.saving.set(false);
    }
}
