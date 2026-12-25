import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { clockText } from '../pages/comp-race-forms/responses';
import { event } from '../site/analytics';
import { Api } from '../site/api';
import { refusal } from './refusal';
import { Answers, MANUAL, MyResponse, NONE, RecentResult, answersOf, gradeText, noAnswers, payloadOf, problemOf, resultLabel, sentLabel } from './sign-up-answers';
import { CompFormStart, START } from './start';
import { timeOf } from './typed';

// A member signs up for a race that the team has free entries for, then can
// change the response or take it back while the form is open
@Component({
    selector: 'app-sign-up',
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './sign-up.html',
    styleUrl: './sign-up.scss'
})
export class SignUp {
    private readonly api = inject(Api);
    protected readonly start = inject(START) as CompFormStart;
    private readonly path = 'comprace-forms/' + this.start.uniqueId;

    protected readonly view = signal<'loading' | 'form' | 'sent'>('loading');
    protected readonly editing = signal(false);
    protected readonly sending = signal(false);
    protected readonly error = signal('');
    // As it was sent
    protected readonly response = signal<MyResponse | null>(null);

    protected readonly answers = signal(noAnswers());
    private readonly recent = signal<RecentResult[]>([]);
    // The one already sent too, once it is older than those the server gives
    protected readonly results = computed(() => {
        const recent = this.recent(), sent = this.editing() ? this.response()?.recentResult : null;
        return sent && !sent.isManual && !recent.some(({ _id }) => _id === sent._id) ? [...recent, sent] : recent;
    });
    protected readonly noneOffered = computed(() => !this.results().length || this.answers().picked === NONE);
    protected readonly picked = computed(() => this.results().find(({ _id }) => _id === this.answers().picked));
    protected readonly projectedGrade = signal<number | null>(null);
    private gradeTimer = 0;

    protected readonly MANUAL = MANUAL;
    protected readonly NONE = NONE;
    protected readonly clockText = clockText;
    protected readonly gradeText = gradeText;
    protected readonly resultLabel = resultLabel;
    protected readonly sentLabel = sentLabel;

    constructor() { void this.load(); }

    private async load(): Promise<void> {
        const mine = await this.api.get<{ submitted: boolean; response: MyResponse }>(this.path + '/my-response').catch(() => null);
        if (mine?.submitted) {
            this.response.set(mine.response);
            this.view.set('sent');
        } else {
            await this.startAfresh();
        }
    }

    private async startAfresh(): Promise<void> {
        this.answers.set(noAnswers());
        this.projectedGrade.set(null);
        if (await this.loadResults() && !this.recent().length) this.set({ picked: NONE });
        this.view.set('form');
    }

    private async loadResults(): Promise<boolean> {
        try {
            this.recent.set((await this.api.get<{ results?: RecentResult[] }>('members/me/results', { months: this.start.months })).results ?? []);
            return true;
        } catch {
            this.recent.set([]);
            return false;
        }
    }

    protected set(change: Partial<Answers>): void { this.answers.update(answers => ({ ...answers, ...change })); }

    // The age grade follows half a second after the last key
    protected project(projected: string): void {
        this.set({ projected });
        clearTimeout(this.gradeTimer);
        this.gradeTimer = window.setTimeout(() => void this.grade(projected), 500);
    }

    private async grade(projected: string): Promise<void> {
        const { racedate, racetype: racetype_id } = this.start, timeCentiseconds = timeOf(projected);
        const grade = timeCentiseconds && racedate && racetype_id
            ? await this.api.get<{ agegrade?: number | null }>('agegrade/calculate', { timeCentiseconds, racedate, racetype_id }).catch(() => null)
            : null;
        // (another time may have been typed since)
        if (this.answers().projected === projected) this.projectedGrade.set(grade?.agegrade ?? null);
    }

    protected async send(): Promise<void> {
        const problem = problemOf(this.answers());
        this.error.set(problem);
        if (problem) return;
        this.sending.set(true);
        try {
            const editing = this.editing(), payload = payloadOf(this.answers());
            this.response.set(editing ? await this.api.put<MyResponse>(this.path + '/responses/mine', payload) : await this.api.post<MyResponse>(this.path + '/responses', payload));
            // Key event: a member signs up for a competitive race (or changes their response)
            event('comp_race_signup', { action: editing ? 'update' : 'new' });
            this.close();
        } catch (failure) {
            this.error.set(refusal(failure, 'Submission failed. Please try again.'));
        } finally {
            this.sending.set(false);
        }
    }

    protected async edit(): Promise<void> {
        const response = this.response();
        if (!response) return;
        await this.loadResults();
        clearTimeout(this.gradeTimer);
        this.answers.set(answersOf(response));
        this.projectedGrade.set(response.projectedAgeGrade ?? null);
        this.error.set('');
        this.editing.set(true);
        this.view.set('form');
    }

    protected close(): void {
        this.editing.set(false);
        this.view.set('sent');
    }

    protected async withdraw(): Promise<void> {
        if (!confirm('Withdraw your sign-up? This cannot be undone.')) return;
        try {
            await this.api.delete(this.path + '/responses/mine');
            this.response.set(null);
            await this.startAfresh();
        } catch (failure) {
            alert(refusal(failure, 'Failed to withdraw response.'));
        }
    }
}
