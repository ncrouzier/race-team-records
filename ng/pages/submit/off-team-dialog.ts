import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AutoFocus } from '../../shared/auto-focus';
import { DialogContent } from '../../shared/dialogs';
import { OffTeam } from './submit';

// Before sending a job for a volunteer who wasn't on the team that day: closes
// with true to send it anyway
@Component({
    selector: 'app-off-team-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [AutoFocus],
    template: `
        <div class="modal-header">
            <h4 class="modal-title">
                <i class="fa fa-exclamation-triangle srf-already-icon"></i>
                {{ offTeam().firstname }} wasn't on the team that day
            </h4>
        </div>
        <div class="modal-body">
            <p class="srf-offteam">
                <strong>{{ offTeam().firstname }} wasn't on the team on {{ offTeam().on }}</strong>
                (member {{ offTeam().membership }}). Only jobs done while on the team count for the team:
                check the name and the date.
            </p>
            <p class="srf-already-question"><strong>Send it anyway?</strong></p>
        </div>
        <div class="modal-footer">
            <button type="button" class="btn btn-secondary" (click)="close()" autoFocus>Don't send</button>
            <button type="button" class="btn btn-primary" (click)="close(true)">
                <i class="fa fa-paper-plane"></i> Send anyway
            </button>
        </div>
    `
})
export class OffTeamDialog implements DialogContent<boolean> {
    readonly offTeam = input.required<OffTeam>();
    close!: (send?: boolean) => void;
}
