import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import resultSubmissions from '../../../app/resultSubmissions.js';
import { Day, today } from '../../shared/days';
import { Dialogs } from '../../shared/dialogs';
import { placesOf } from '../../shared/flags';
import { distanceFrom, durationText, isTimed, shortened } from '../../shared/timed';
import { Api, Failure } from '../../site/api';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { CorrectionForm, CorrectionStatus } from '../corrections/correction-form';
import { AlreadyDialog, Existing } from './already-dialog';
import { DistancePicker } from './distance-picker';
import { RacePicker } from './race-picker';
import { RunnerPicker } from './runner-picker';
import { showFirstError, toTop } from './sending';
import { Distance, Listed, NOBODY, OTHER, ResultRules, Runner, SiteRace, TimedRun, anyOf, dayLabel, firstNameOf, remember, resultErrors, resultSent, startingRunner } from './submit';

interface FormData {
    members: Listed[]; pastMembers?: Listed[]; myMemberId?: string; races?: SiteRace[];
    racetypes: Distance[]; popularRacetypeIds: string[]; earliestDate: Day;
}
const NOTHING: Existing = { results: [], inRace: [], pending: 0 };

// The server's own rules (app/resultSubmissions.js), in the page already
const rules: ResultRules = resultSubmissions;

const text = (value = '') => new FormControl(value, { nonNullable: true });
const place = () => new FormControl<number | null>(null);
// The message that goes when a field changes, where it is not the field's own
const MESSAGE: Record<string, string> = { racetypeId: 'distance', distanceText: 'distance', km: 'miles' };

// Members report a race result; an admin adds it from the Result Submissions
// page
@Component({
    selector: 'app-submit-result-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DistancePicker, RacePicker, ReactiveFormsModule, RunnerPicker, SiteLink],
    templateUrl: './submit-result-page.html',
    styleUrl: './submit-result-page.scss'
})
export class SubmitResultPage {
    protected readonly QUICK_STATES = ['MD', 'DC', 'VA', 'PA', 'DE'];
    protected readonly PLACES = rules.PLACES;
    protected readonly OTHER = OTHER;
    protected readonly states = placesOf('states');
    protected readonly countries = placesOf('countries').filter(({ code }) => code !== 'USA');

    protected readonly data = signal<FormData | null>(null);
    protected readonly failed = signal(false);
    protected readonly past = computed(() => this.data()?.pastMembers ?? []);

    protected readonly runner = signal<Runner>(NOBODY);
    protected readonly form = new FormGroup({
        racename: text(), racedate: text(), country: text('USA'), state: text('MD'), racetypeId: text(), distanceText: text(), miles: text(), km: text(), time: text(), splits: text(),
        ranking: new FormGroup<Record<string, FormControl<number | null>>>(Object.fromEntries(rules.PLACES.flatMap(({ rank, total }) => [[rank, place()], [total, place()]]))),
        resultlink: text(), noResultLink: new FormControl(false, { nonNullable: true }), photoLink: text(), comments: text(), highlight: text()
    });
    // The race picked from the list
    protected readonly race = signal<SiteRace | null>(null);
    protected readonly errors = signal<Record<string, string>>({});
    protected readonly existing = signal(NOTHING);
    protected readonly correction = signal<CorrectionStatus | null>(null);

    protected readonly submitting = signal(false);
    protected readonly submitted = signal(false);
    protected readonly error = signal('');
    protected readonly firstName = computed(() => firstNameOf(this.runner(), [...this.data()!.members, ...this.past()]));

    private readonly changes = toSignal(this.form.valueChanges);
    protected readonly values = computed(() => { this.changes(); return this.form.getRawValue(); });
    // Of a timed race, the distance run is asked for (as typed: the field of the
    // other unit is rounded)
    private readonly ran = signal<TimedRun['ran']>(null);
    protected readonly timed = computed<TimedRun | null>(() => {
        const type = this.data()?.racetypes.find(({ _id }) => _id === this.values().racetypeId);
        return isTimed(type) ? { duration: type!.duration!, ran: this.ran() } : null;
    });
    protected readonly durationText = durationText;
    protected readonly isToday = computed(() => this.values().racedate === today());
    protected readonly dayLabel = dayLabel;

    private readonly api = inject(Api);
    private readonly corrections = inject(CorrectionForm);
    private readonly dialogs = inject(Dialogs);
    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly injector = inject(Injector);
    private readonly site = inject(SITE);
    private readonly user = inject(USER);

    constructor() {
        this.site.setTitle('Submit a Result');
        const { racedate, time, noResultLink, resultlink, ranking } = this.form.controls;
        for (const [name, control] of Object.entries<AbstractControl>(this.form.controls)) control.valueChanges.subscribe(() => this.fine(MESSAGE[name] ?? name));
        for (const { rank, total } of rules.PLACES) for (const field of [rank, total]) ranking.controls[field].valueChanges.subscribe(() => this.fine(rank));
        time.valueChanges.subscribe(typed => {
            const written = rules.formatTimeDigits(typed);
            if (written !== typed) time.setValue(written);
        });
        racedate.valueChanges.subscribe(day => {
            // A race on another day is another race
            if (day !== this.race()?.racedate) this.race.set(null);
            void this.check();
        });
        noResultLink.valueChanges.subscribe(none => {
            if (none) resultlink.reset({ value: '', disabled: true });
            else resultlink.enable();
        });
        void this.load();
    }

    protected fine(field: string): void { this.errors.update(errors => ({ ...errors, [field]: '' })); }

    // Its date, place and distance come with it
    protected pick(race: SiteRace): void {
        const { country, state } = race.location ?? {}, { racetypes } = this.data()!;
        const listed = racetypes.some(({ _id }) => _id === race.racetypeId);
        this.race.set(race);
        this.form.patchValue({
            racename: race.racename, racedate: race.racedate,
            ...country ? { country, state: country === 'USA' ? state || '' : '' } : {},
            // (one the list does not offer: multisport, an odd distance)
            ...listed ? { racetypeId: race.racetypeId } : race.distance ? { racetypeId: OTHER, distanceText: race.distance } : {}
        });
    }
    protected unlink(): void {
        if (!this.race()) return;
        this.race.set(null);
        void this.check();
    }

    protected ranTyped(typed: 'miles' | 'km'): void {
        const { miles, km } = this.form.controls, ran = distanceFrom(typed === 'miles' ? { miles: miles.value } : { meters: Number(km.value) * 1000 });
        this.ran.set(ran);
        if (typed === 'miles') km.setValue(ran ? String(shortened(ran.meters / 1000)) : '');
        else miles.setValue(ran ? String(shortened(ran.miles)) : '');
    }

    protected setToday(): void { this.form.controls.racedate.setValue(today()); }

    protected setDistance(id: string): void {
        this.form.controls.racetypeId.setValue(id);
        if (id === OTHER) afterNextRender(() => this.element.querySelector<HTMLElement>('#distance-text')?.focus(), { injector: this.injector });
    }

    // What the site has for this runner that day, said before they send it again
    protected async check(): Promise<void> {
        this.existing.set(NOTHING);
        this.correction.set(null);
        const asked = this.asked(), key = JSON.stringify(asked);
        if (!asked) return;
        try {
            const existing = await this.api.get<Existing>('result-submissions/check', asked);
            if (key !== JSON.stringify(this.asked())) return;
            this.existing.set(existing);
            if (existing.inRace?.length) await this.loadCorrection(existing.inRace[0]._id);
        } catch { /* only a help */ }
    }

    protected async suggest(): Promise<void> {
        const id = this.correction()?.resultId;
        if (!id) return;
        await this.loadCorrection(id);
        const status = this.correction();
        if (status?.role !== 'can-send' && status?.role !== 'own-pending') return;
        this.site.track('correction_form_open', { pending: status.role === 'own-pending', from: 'submit_result' });
        await this.corrections.open(status);
        await this.loadCorrection(id);
    }

    protected async submit(): Promise<void> {
        this.error.set('');
        this.errors.set(resultErrors(this.runner(), this.values(), rules, today(), this.data()!.earliestDate, this.timed()));
        if (anyOf(this.errors())) return showFirstError(this.injector);
        // (the button spins while the check runs, as while sending)
        this.submitting.set(true);
        let answer: 'send' | 'correct' | undefined;
        try {
            answer = await this.sure();
            if (answer === 'send') await this.send();
        } finally {
            this.submitting.set(false);
        }
        if (answer === 'correct') await this.suggest();
    }

    // The same runner, a new form (the place stays: often the same area)
    protected another(): void {
        const { country, state } = this.values();
        this.form.reset({ country, state });
        this.ran.set(null);
        this.race.set(null);
        this.errors.set({});
        this.existing.set(NOTHING);
        this.correction.set(null);
        this.submitted.set(false);
        toTop();
    }

    private asked(): object | null {
        const { memberId, notListed } = this.runner(), { racedate } = this.form.getRawValue();
        return notListed || !memberId || !racedate ? null : { memberId, racedate, raceId: this.race()?._id };
    }

    // What the visitor may do about the result already in: suggest a correction
    // (a signed-in member), see one pending, or sign in first
    private async loadCorrection(resultId: string): Promise<void> {
        if (!this.user()) return this.correction.set({ role: 'signed-out', resultId });
        try { this.correction.set(await this.corrections.status(resultId)); } catch { /* as it was */ }
    }

    // Asked again before sending: the note on the page may be from before the
    // last change. A result already in, one sent and waiting, or a runner who
    // wasn't on the team that day: they say whether to send this one anyway.
    private async sure(): Promise<'send' | 'correct' | undefined> {
        const asked = this.asked();
        if (!asked) return 'send';
        // The check failing never blocks a result: the server still refuses an
        // exact copy of one already sent
        const existing = await this.api.get<Existing>('result-submissions/check', asked).then(found => ({ ...NOTHING, ...found }), () => null);
        if (!existing) return 'send';
        this.existing.set(existing);
        const { inRace, results, pending, offTeam } = existing;
        if (!inRace.length && !results.length && !pending && !offTeam) return 'send';
        if (inRace.length && this.correction()?.resultId !== inRace[0]._id) void this.loadCorrection(inRace[0]._id);
        this.site.track('result_submit_already', { in_race: inRace.length > 0, pending: pending || 0, off_team: !!offTeam });
        const inputs = { existing, firstName: this.firstName() || 'you', correction: this.correction };
        return this.dialogs.open<'send' | 'correct', AlreadyDialog>(AlreadyDialog, inputs, { size: null, className: 'srf-already-modal' });
    }

    private async send(): Promise<void> {
        try {
            await this.api.post('result-submissions', resultSent(this.runner(), this.values(), this.race()?._id ?? '', this.timed()));
            remember(this.runner());
            this.submitted.set(true);
            this.site.track('result_submit', { distance: this.values().racetypeId === OTHER ? 'other' : this.timed() ? 'timed' : 'listed', on_roster: !this.runner().notListed });
            toTop();
        } catch (failure) {
            const { field, error } = ((failure as Failure).data ?? {}) as { field?: string; error?: string };
            if (field && field in this.errors()) {
                this.errors.update(errors => ({ ...errors, [field]: error ?? '' }));
                showFirstError(this.injector);
            } else {
                this.error.set(error || 'Your result could not be sent. Please try again.');
            }
        }
    }

    private async load(): Promise<void> {
        try {
            const data = await this.api.get<FormData>('result-submissions/form');
            this.runner.set(startingRunner([...data.members, ...data.pastMembers ?? []], data.myMemberId));
            this.data.set(data);
        } catch {
            this.failed.set(true);
        }
    }
}
