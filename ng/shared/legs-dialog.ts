import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DialogContent } from './dialogs';
import { bikeSpeed, paceText, swimPaceText, timeText } from './format';
import { HoverLit } from './hover-lit';
import { Leg, Race, Result, sportsOf } from './result';
import { RaceIcons } from './result-icons';
import { ResultNames } from './result-names';

// The legs of a triathlon, one by one:
//   dialogs.open(LegsDialog, { race, result })
@Component({
    selector: 'app-legs-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, HoverLit, RaceIcons, ResultNames],
    templateUrl: './legs-dialog.html',
    styleUrl: './legs-dialog.scss'
})
export class LegsDialog implements DialogContent<void> {
    readonly race = input.required<Race>();
    readonly result = input.required<Omit<Result, 'race'>>();
    close!: () => void;

    protected readonly legs = computed(() => [...this.result().legs ?? []].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
    protected readonly sports = computed(() => sportsOf(this.race(), this.race().results?.[0]?.legs));
    protected readonly timeText = timeText;

    protected paceOf({ legType, time = 0, meters = 0, miles = 0 }: Leg): { value: string | number; unit: string } | null {
        switch (legType) {
            case 'swim': return { value: swimPaceText(time, meters), unit: '/100m' };
            case 'bike': return { value: bikeSpeed(time, miles), unit: 'mph' };
            case 'run': return { value: paceText(time, miles), unit: '/mi' };
            default: return null;
        }
    }
}
