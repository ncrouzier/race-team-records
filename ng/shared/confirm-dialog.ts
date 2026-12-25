import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DialogContent } from './dialogs';

// Dialogs.confirm(): the markup of angular-dialog-service's confirm
@Component({
    selector: 'app-confirm-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="modal-header dialog-header-confirm">
            <button type="button" class="btn-close" aria-label="Close" (click)="close(false)">&times;</button>
            <h4 class="modal-title"><span class="fa fa-check-square-o"></span> {{ title() }}</h4>
        </div>
        <div class="modal-body">{{ before() }}@if (bold()) {<strong>{{ bold() }}</strong>}{{ after() }}</div>
        <div class="modal-footer">
            <button type="button" class="btn btn-secondary" (click)="close(true)">Yes</button
            ><button type="button" class="btn btn-primary" (click)="close(false)">No</button>
        </div>
    `
})
export class ConfirmDialog implements DialogContent<boolean> {
    readonly title = input.required<string>();
    readonly before = input.required<string>();
    readonly bold = input('');
    readonly after = input('');
    close!: (result?: boolean) => void;
}
