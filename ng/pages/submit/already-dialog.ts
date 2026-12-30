import { ChangeDetectionStrategy, Component, Signal, computed, input } from '@angular/core';
import { AutoFocus } from '../../shared/auto-focus';
import { DialogContent } from '../../shared/dialogs';
import { SiteLink } from '../../site/site-link';
import { CorrectionStatus } from '../corrections/correction-form';
import { OffTeam } from './submit';

// miles: "88.5 mi", at a timed race
export interface OnSite { _id: string; racename: string; distance?: string; time: string; miles?: string }
// What the site has of theirs that day: any result; the one in the race they
// picked; how many sent already, waiting for an admin
export interface Existing { results: OnSite[]; inRace: OnSite[]; pending: number; offTeam?: OffTeam }

// Before sending a result the site may have already, or for a runner who wasn't
// on the team that day: 'send' it anyway, 'correct' the one there, or nothing
@Component({
    selector: 'app-already-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [AutoFocus, SiteLink],
    templateUrl: './already-dialog.html',
    styleUrl: './already-dialog.scss'
})
export class AlreadyDialog implements DialogContent<'send' | 'correct'> {
    readonly existing = input.required<Existing>();
    readonly firstName = input.required<string>();
    // (known a moment after the dialog opens, sometimes)
    readonly correction = input.required<Signal<CorrectionStatus | null>>();
    close!: (answer?: 'send' | 'correct') => void;

    protected readonly list = computed(() => this.existing().inRace.length ? this.existing().inRace : this.existing().results);
    protected readonly role = computed(() => this.correction()()?.role);

    protected correct(event: Event): void {
        event.preventDefault();
        this.close('correct');
    }
}
