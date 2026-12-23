import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DialogContent } from '../../shared/dialogs';
import { LogEntry, detailsOf } from './log-entry';

// One entry in full, with what it changed
@Component({
    selector: 'app-log-entry-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe],
    templateUrl: './log-entry-dialog.html'
})
export class LogEntryDialog implements DialogContent<void> {
    readonly log = input.required<LogEntry>();
    close!: () => void;

    protected readonly details = computed(() => detailsOf(this.log()));
}
