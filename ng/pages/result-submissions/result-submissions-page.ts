import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Tooltip } from '../../shared/tooltip';
import { Api } from '../../site/api';
import { onlyFor } from '../../site/only-for';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { ResultForms } from '../results/forms/result-forms';
import { isTimed, milesRun, milesText } from '../../shared/timed';
import { ResultSubmission, SameDayRace, rules } from './result-submission';

type Tab = 'pending' | 'done';

// Admins: results runners submitted on /submit-result. Each opens the usual
// "Add result" form filled in from the submission, on its own race or one
// already on the site that day; saving it marks the submission added.
@Component({
    selector: 'app-result-submissions-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, SiteLink, Tooltip],
    templateUrl: './result-submissions-page.html',
    styleUrl: './result-submissions-page.scss'
})
export class ResultSubmissionsPage {
    private readonly api = inject(Api);
    private readonly site = inject(SITE);
    private readonly forms = inject(ResultForms);

    protected readonly tab = signal<Tab>(this.site.param('tab') === 'done' ? 'done' : 'pending');
    protected readonly submissions = signal<ResultSubmission[] | null>(null);
    protected readonly failed = signal(false);
    // The one being dismissed, asking for a reason
    protected readonly dismissing = signal<string | null>(null);
    private readonly opened = signal<ReadonlySet<string>>(new Set());

    protected readonly rules = rules;
    protected readonly outcomes = {
        added: { text: 'Added', tag: 'site-tag-success' },
        already: { text: 'Already entered', tag: 'site-tag-info' },
        dismissed: { text: 'Dismissed', tag: 'site-tag-danger' },
        pending: { text: 'pending', tag: '' }
    };

    constructor() {
        onlyFor(['admin'], () => void this.load());
    }

    protected show(event: Event, tab: Tab): void {
        event.preventDefault();
        this.site.track('view_switch', { from: 'submissions_' + this.tab(), to: 'submissions_' + tab });
        this.tab.set(tab);
        this.submissions.set(null);
        this.site.setParams({ tab });
        void this.load();
    }

    protected isOpen(submission: ResultSubmission): boolean {
        return this.tab() !== 'done' || this.opened().has(submission._id);
    }

    // A click on the heading, not on its links and buttons (View, Reopen)
    protected toggle({ _id }: ResultSubmission, event: Event): void {
        if (this.tab() !== 'done' || (event.target as Element).closest('a, button')) return;
        this.opened.update(opened => {
            const next = new Set(opened);
            if (!next.delete(_id)) next.add(_id);
            return next;
        });
    }

    // "88.5 mi", at a timed race
    protected milesOf({ miles, racetype }: ResultSubmission): string { const ran = milesRun({ miles }, racetype ?? {}); return ran ? milesText(ran) : ''; }
    // (a time of its own: they stopped before the end)
    protected timeShown({ time, racetype }: ResultSubmission): boolean { return !isTimed(racetype) || time < racetype!.duration!; }

    // Null when none was given
    protected placesOf({ ranking }: ResultSubmission): { label: string; text: string }[] | null {
        const places = rules.PLACES.map(({ rank, label }) => ({ label, text: rules.placeText(ranking, rank) })).filter(({ text }) => text);
        return places.length ? places : null;
    }

    // race: one already on the site that day, or nothing for the submission's
    // own (or the one the runner picked, if they did)
    protected async addResult(submission: ResultSubmission, race = this.linkedRace(submission)): Promise<void> {
        const existing_race = !!race;
        this.track('submission_add_open', { existing_race });
        // The form shows it, with a box to add the photo link, which sets addPhotoLink
        const shown = { submission, race, addPhotoLink: !!submission.photoLink };
        const saved = await this.forms.addSubmitted(shown);
        if (!saved) return;
        this.track('submission_added', { existing_race });
        await this.close(submission, 'added', { resultId: saved._id, addPhotoLink: !!shown.addPhotoLink });
    }

    // Entered by hand, or sent twice: done, not dismissed
    protected async markAlready(submission: ResultSubmission): Promise<void> {
        this.track('submission_already');
        await this.close(submission, 'already');
    }

    protected async dismiss(event: Event, submission: ResultSubmission, reason: string): Promise<void> {
        event.preventDefault();
        this.dismissing.set(null);
        this.track('submission_dismiss', { with_reason: !!reason.trim() });
        await this.close(submission, 'dismiss', { reason: reason.trim() });
    }

    protected async reopen(submission: ResultSubmission): Promise<void> {
        this.track('submission_reopen');
        await this.close(submission, 'reopen');
    }

    // The race on the site the runner picked, when it is one of that day's
    private linkedRace({ race, sameDayRaces }: ResultSubmission): SameDayRace | null {
        return race?._id && sameDayRaces?.find(({ _id }) => _id === race._id) || null;
    }

    private track(action: string, params: Record<string, string | boolean> = {}): void {
        this.site.track('admin_action', { action, ...params });
    }

    // Refused when another admin closed it meanwhile: the list just catches up
    private async close({ _id }: ResultSubmission, how: string, data: object = {}): Promise<void> {
        await this.api.post('result-submissions/' + _id + '/' + how, data).catch(() => {});
        await this.load();
    }

    private async load(): Promise<void> {
        const tab = this.tab();
        this.failed.set(false);
        try {
            const submissions = await this.api.get<ResultSubmission[]>('result-submissions', { status: tab });
            // (the other tab may have been opened since)
            if (tab === this.tab()) this.submissions.set(submissions);
        } catch {
            if (tab === this.tab()) this.failed.set(true);
        }
    }
}
