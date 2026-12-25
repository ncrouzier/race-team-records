import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { typedTime } from '../shared/clock-text';
import { event } from '../site/analytics';
import { Api } from '../site/api';
import { Applicant, Problems, Race, applicationOf, daysFor, distanceOf, emptyApplicant, emptyRace, lacksLongRace, offered, problemsOf } from './application-answers';
import { refusal } from './refusal';
import { ApplicationStart, START } from './start';
import { timeOf } from './typed';

// Someone asks to join the team: who they are, two recent races with the age
// grade each is worth, and whether they can commit
@Component({
    selector: 'app-application-form',
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './application-form.html',
    styleUrl: './application-form.scss'
})
export class ApplicationForm {
    private readonly api = inject(Api);
    private readonly injector = inject(Injector);
    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    protected readonly start = inject(START) as ApplicationStart;
    protected readonly days = daysFor(this.start.rules.maxAgeDays);

    protected readonly applicant = signal(emptyApplicant());
    // (examples: what the empty fields show)
    protected readonly races = [
        { value: signal(emptyRace()), example: { racename: 'e.g. Kensington 8K', time: 'e.g. 32:10' } },
        { value: signal(emptyRace()), example: { racename: 'e.g. Riley\'s Rumble Half Marathon', time: 'e.g. 1:25:00' } }
    ].map(race => ({ ...race, grade: signal<number | null>(null), grading: signal(false), timer: 0, asked: 0 }));
    private readonly raceValues = computed(() => this.races.map(({ value }) => value()));

    protected readonly distances = this.races.map((_, i) => computed(() => offered(this.start.distances, this.races[1 - i].value())));
    protected readonly lowGrade = computed(() => this.races.some(({ grade }) => this.isLow(grade())));
    protected readonly noLongRace = computed(() => lacksLongRace(this.raceValues(), this.start.distances, this.start.rules));

    protected readonly problems = signal<Problems>({});
    protected readonly error = signal('');
    protected readonly sending = signal(false);
    protected readonly sent = signal(false);

    protected isLow(grade: number | null): boolean { return grade !== null && grade < this.start.rules.minAgeGrade; }

    protected set(change: Partial<Applicant>): void { this.applicant.update(applicant => ({ ...applicant, ...change })); }

    protected setRace(i: number, change: Partial<Race>): void { this.races[i].value.update(race => ({ ...race, ...change })); }

    protected pickDistance(i: number, racetype: string): void {
        this.setRace(i, { racetype });
        const other = this.races[1 - i], { distances } = this.start;
        // (the same one was there: it is no longer offered)
        if (racetype && distanceOf(racetype, distances)?.meters === distanceOf(other.value().racetype, distances)?.meters) {
            this.setRace(1 - i, { racetype: '' });
            void this.grade(1 - i);
        }
        void this.grade(i);
    }

    // The number keys of a phone have no colon: they appear as the digits are
    // typed. The age grade follows half a second after the last one.
    protected typeTime(i: number, field: HTMLInputElement): void {
        const race = this.races[i], time = typedTime(field.value.replace(/\D/g, ''));
        field.value = time;
        this.setRace(i, { time });
        clearTimeout(race.timer);
        race.timer = window.setTimeout(() => void this.grade(i), 500);
    }

    protected gradeAll(): void { this.races.forEach((_, i) => void this.grade(i)); }

    protected async grade(i: number): Promise<void> {
        const race = this.races[i], { racedate, racetype: racetype_id, time } = race.value(), { sex, dateofbirth } = this.applicant();
        const timeCentiseconds = timeOf(time), asked = ++race.asked;
        let grade: number | null = null;
        if (timeCentiseconds && racedate && racetype_id && sex && dateofbirth) {
            race.grading.set(true);
            const answer = await this.api.get<{ agegrade?: number | null }>('team-applications/agegrade', { sex, dateofbirth, racetype_id, racedate, timeCentiseconds }).catch(() => null);
            grade = answer?.agegrade ?? null;
        }
        // (asked again since, for something else)
        if (asked !== race.asked) return;
        race.grading.set(false);
        race.grade.set(grade);
    }

    protected async send(): Promise<void> {
        this.error.set('');
        this.problems.set(problemsOf(this.applicant(), this.raceValues(), this.start.distances, this.start.rules, this.days));
        if (Object.keys(this.problems()).length) return this.showFirstProblem();
        this.sending.set(true);
        try {
            await this.api.post('team-applications', applicationOf(this.applicant(), this.raceValues()));
            this.sent.set(true);
            // Key event: an application to the team
            event('generate_lead', { form: 'team_application' });
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (failure) {
            this.error.set(refusal(failure, 'Submission failed. Please try again.'));
        } finally {
            this.sending.set(false);
        }
    }

    private showFirstProblem(): void {
        afterNextRender({ read: () => {
            const field = this.element.querySelector<HTMLElement>('.is-invalid');
            field?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            field?.focus();
        } }, { injector: this.injector });
    }
}
