import { FormControl, FormGroup } from '@angular/forms';
import { Day, dayOf, today } from '../../shared/days';
import { Race } from '../../shared/race-select';

export interface VolunteerJob {
    _id: string;
    member: { _id: string; firstname: string; lastname: string; username: string };
    // None for an event that is not one of the team's races
    race?: Race | null;
    eventName: string;
    jobDate: string;
    description: string;
}

// What a job is at: one of the team's races, or an event typed in
export type EventForm = ReturnType<typeof eventForm>;

export function eventForm(job?: { race?: Race | null; eventName?: string; jobDate?: string } | null) {
    const race = job?.race?._id ? job.race : null;
    return new FormGroup({
        // Most jobs are at a race
        type: new FormControl<'race' | 'other'>(race || !job?.eventName ? 'race' : 'other', { nonNullable: true }),
        race: new FormControl<Race | null>(race),
        name: new FormControl(job?.eventName ?? '', { nonNullable: true }),
        day: new FormControl<Day | null>(job ? dayOf(job.jobDate) : today())
    }, { validators: form => {
        const { type, race, name } = form.getRawValue();
        return (type === 'race' ? race : name.trim()) ? null : { event: true };
    } });
}

// As the API takes it. No raceId (null) unlinks a job from its race.
export function eventOf(form: EventForm): { raceId: string | null; eventName: string; day: Day | null } {
    const { type, race, name, day } = form.getRawValue();
    return type === 'race' && race ? { raceId: race._id, eventName: race.racename, day } : { raceId: null, eventName: name.trim(), day };
}
