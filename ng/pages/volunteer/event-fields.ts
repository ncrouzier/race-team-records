import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { DatePicker } from '../../shared/date-picker';
import { dayOf } from '../../shared/days';
import { Race, RaceSelect } from '../../shared/race-select';
import { EventForm } from './volunteer-job';

// The event and date of a volunteer job, in the add and edit dialogs. Picking
// a race names the event and sets the date to race day, which can still be
// changed: set-up the day before, a packet pickup.
@Component({
    selector: 'app-event-fields',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePicker, DatePipe, RaceSelect, ReactiveFormsModule],
    template: `
        <div class="vj-event-fields" [formGroup]="form()">
            <div class="btn-group btn-group-sm vj-event-type">
                <button type="button" class="btn btn-secondary" [class.active]="isRace()" (click)="form().controls.type.setValue('race')"><i class="fa fa-flag-checkered"></i> At a race</button>
                <button type="button" class="btn btn-secondary" [class.active]="!isRace()" (click)="form().controls.type.setValue('other')"><i class="fa fa-pencil"></i> Other event</button>
            </div>
            <div class="row">
                <div class="col-lg-7">
                    @if (isRace()) {
                        <div class="form-group">
                            <label class="text-start">Race:</label>
                            <app-race-select [control]="form().controls.race" (picked)="useRaceDate($event)" />
                            <p class="form-text vj-help">Only races with team results are listed. For any other
                                event, use <a class="hoverhand" (click)="form().controls.type.setValue('other')">Other event</a>.</p>
                        </div>
                    } @else {
                        <div class="form-group">
                            <label class="text-start">Event Name:</label>
                            <input type="text" class="form-control input-md text-start" formControlName="name" aria-label="Event name"
                                placeholder="e.g. Course measurement, club clinic">
                        </div>
                    }
                </div>
                <div class="col-lg-5">
                    <div class="form-group">
                        <label class="text-start">Job Date:</label>
                        <p appDatePicker formControlName="day" label="Job date"></p>
                        @if (otherDay(); as race) {
                            <p class="form-text vj-help">
                                <i class="fa fa-info-circle"></i> Not race day ({{ race.racedate | date:'mediumDate':'UTC' }}).
                                <a class="hoverhand" (click)="useRaceDate(race)">Use race date</a>
                            </p>
                        }
                    </div>
                </div>
            </div>
        </div>
    `,
    styleUrl: './event-fields.scss'
})
export class EventFields {
    readonly form = input.required<EventForm>();

    protected isRace(): boolean {
        return this.form().controls.type.value === 'race';
    }

    // The race, when the job is on another day
    protected otherDay(): Race | null {
        const { race, day } = this.form().controls;
        return this.isRace() && race.value && day.value !== dayOf(race.value.racedate) ? race.value : null;
    }

    protected useRaceDate(race: Race): void {
        this.form().controls.day.setValue(dayOf(race.racedate));
    }
}
