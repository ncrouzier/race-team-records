import { ChangeDetectionStrategy, Component, Injector, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Day, today } from '../../shared/days';
import { Dialogs } from '../../shared/dialogs';
import { Api, Failure } from '../../site/api';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { OffTeamDialog } from './off-team-dialog';
import { RacePicker } from './race-picker';
import { RunnerPicker } from './runner-picker';
import { showFirstError, toTop } from './sending';
import { Listed, NOBODY, OffTeam, Runner, SiteRace, anyOf, dayLabel, firstNameOf, hasJob, jobErrors, remember, startingRunner, toggled, whoSent } from './submit';

interface FormData { members: Listed[]; pastMembers?: Listed[]; myMemberId?: string; races: SiteRace[]; commonJobs: string[]; earliestDate: Day }
// What the site has of theirs that day
interface Existing { jobs: { eventName: string; description: string }[]; pending: number; offTeam?: OffTeam }
const NOTHING: Existing = { jobs: [], pending: 0 };

const text = () => new FormControl('', { nonNullable: true });

// Members report a volunteer job; an admin adds it from the Volunteer
// Submissions page
@Component({
    selector: 'app-submit-volunteer-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RacePicker, ReactiveFormsModule, RunnerPicker, SiteLink],
    templateUrl: './submit-volunteer-page.html',
    styleUrl: './submit-volunteer-page.scss'
})
export class SubmitVolunteerPage {
    protected readonly data = signal<FormData | null>(null);
    protected readonly failed = signal(false);
    protected readonly past = computed(() => this.data()?.pastMembers ?? []);

    protected readonly runner = signal<Runner>(NOBODY);
    protected readonly form = new FormGroup({ eventName: text(), jobDate: text(), description: text() });
    // The race picked from the list
    protected readonly race = signal<SiteRace | null>(null);
    protected readonly errors = signal<Record<string, string>>({});
    protected readonly existing = signal(NOTHING);

    protected readonly submitting = signal(false);
    protected readonly submitted = signal(false);
    protected readonly error = signal('');
    protected readonly firstName = computed(() => firstNameOf(this.runner(), [...this.data()!.members, ...this.past()]));

    private readonly changes = toSignal(this.form.valueChanges);
    private readonly values = computed(() => { this.changes(); return this.form.getRawValue(); });
    protected readonly isToday = computed(() => this.values().jobDate === today());
    protected readonly notRaceDay = computed(() => !!this.race() && !!this.values().jobDate && this.values().jobDate !== this.race()!.racedate);
    protected readonly dayLabel = dayLabel;

    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly injector = inject(Injector);
    private readonly site = inject(SITE);

    constructor() {
        this.site.setTitle('Report a Volunteer Job');
        const { eventName, jobDate, description } = this.form.controls;
        eventName.valueChanges.subscribe(() => this.fine('event'));
        jobDate.valueChanges.subscribe(() => { this.fine('jobDate'); void this.check(); });
        description.valueChanges.subscribe(() => this.fine('description'));
        void this.load();
    }

    protected fine(field: string): void { this.errors.update(errors => ({ ...errors, [field]: '' })); }

    // The race's day is the job's day, unless they say otherwise
    protected pick(race: SiteRace): void {
        this.race.set(race);
        this.form.patchValue({ eventName: race.racename, jobDate: race.racedate });
    }
    protected setDay(day: Day): void { this.form.controls.jobDate.setValue(day); }
    protected setToday(): void { this.setDay(today()); }

    protected has(job: string): boolean { return hasJob(this.values().description, job); }
    protected toggle(job: string): void { this.form.controls.description.setValue(toggled(this.values().description, job)); }

    protected async check(): Promise<void> {
        this.existing.set(NOTHING);
        const asked = this.asked(), key = JSON.stringify(asked);
        if (!asked) return;
        try {
            const existing = await this.api.get<Existing>('volunteer-submissions/check', asked);
            if (key === JSON.stringify(this.asked())) this.existing.set(existing);
        } catch { /* only a help */ }
    }

    protected async submit(): Promise<void> {
        this.error.set('');
        this.errors.set(jobErrors(this.runner(), this.values(), today(), this.data()!.earliestDate));
        if (anyOf(this.errors())) return showFirstError(this.injector);
        // (the button spins while the check runs, as while sending)
        this.submitting.set(true);
        try { if (await this.sure()) await this.send(); } finally { this.submitting.set(false); }
    }

    // The same volunteer and event (often several jobs there), a new job
    protected another(): void {
        this.form.controls.description.setValue('');
        this.errors.set({});
        this.submitted.set(false);
        void this.check();
        toTop();
    }

    private asked(): object | null {
        const { memberId, notListed } = this.runner(), { jobDate } = this.form.getRawValue();
        return notListed || !memberId || !jobDate ? null : { memberId, jobDate };
    }

    // Whether they were on the team that day, asked again: the note on the page
    // may be from before the last change
    private async sure(): Promise<boolean> {
        const asked = this.asked();
        if (!asked) return true;
        // The check failing never blocks a job
        const existing = await this.api.get<Existing>('volunteer-submissions/check', asked).catch(() => null);
        if (!existing) return true;
        this.existing.set(existing);
        if (!existing.offTeam) return true;
        this.site.track('volunteer_submit_offteam', {});
        return !!await this.dialogs.open<boolean, OffTeamDialog>(OffTeamDialog, { offTeam: existing.offTeam }, { size: null, className: 'srf-already-modal' });
    }

    private async send(): Promise<void> {
        const { eventName, jobDate, description } = this.values(), raceId = this.race()?._id ?? '';
        try {
            await this.api.post('volunteer-submissions', { ...whoSent(this.runner()), raceId, eventName: eventName.trim(), jobDate, description: description.trim() });
            remember(this.runner());
            this.submitted.set(true);
            this.site.track('volunteer_submit', { at_race: !!raceId, on_roster: !this.runner().notListed });
            toTop();
        } catch (failure) {
            const { field, error } = ((failure as Failure).data ?? {}) as { field?: string; error?: string };
            if (field && field in this.errors()) {
                this.errors.update(errors => ({ ...errors, [field]: error ?? '' }));
                showFirstError(this.injector);
            } else {
                this.error.set(error || 'Your volunteer job could not be sent. Please try again.');
            }
        }
    }

    private async load(): Promise<void> {
        try {
            const data = await this.api.get<FormData>('volunteer-submissions/form');
            this.runner.set(startingRunner([...data.members, ...data.pastMembers ?? []], data.myMemberId));
            this.data.set(data);
        } catch {
            this.failed.set(true);
        }
    }
}
