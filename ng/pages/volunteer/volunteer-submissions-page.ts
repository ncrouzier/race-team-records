import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Member, membersToPick } from '../../shared/members';
import { Tooltip } from '../../shared/tooltip';
import { Api } from '../../site/api';
import { onlyFor } from '../../site/only-for';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { Submission, volunteerOf } from './submission';
import { VolunteerJobs } from './volunteer-jobs';

type Tab = 'pending' | 'done';

// Admins: volunteer jobs members reported on /submit-volunteer. Each opens the
// add dialog of the Volunteer Jobs page filled in; saving it marks the
// submission added. Built like the Result Submissions page.
@Component({
    selector: 'app-volunteer-submissions-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, SiteLink, Tooltip],
    templateUrl: './volunteer-submissions-page.html'
})
export class VolunteerSubmissionsPage {
    private readonly api = inject(Api);
    private readonly site = inject(SITE);
    private readonly volunteerJobs = inject(VolunteerJobs);

    protected readonly tab = signal<Tab>(this.site.param('tab') === 'done' ? 'done' : 'pending');
    protected readonly submissions = signal<Submission[] | null>(null);
    protected readonly failed = signal(false);
    // For the add dialog
    protected readonly members = signal<Member[] | null>(null);
    // The one being dismissed, asking for a reason
    protected readonly dismissing = signal<string | null>(null);
    private readonly opened = signal<ReadonlySet<string>>(new Set());

    protected readonly volunteerOf = volunteerOf;
    protected readonly outcomes = {
        added: { text: 'Added', tag: 'site-tag-success' },
        already: { text: 'Already entered', tag: 'site-tag-info' },
        dismissed: { text: 'Dismissed', tag: 'site-tag-danger' },
        pending: { text: 'pending', tag: '' }
    };

    constructor() {
        onlyFor(['admin'], () => {
            void this.load();
            membersToPick(this.site).then(members => this.members.set(members), () => {
                this.site.notify(false, 'Error while loading members.');
            });
        });
    }

    protected show(event: Event, tab: Tab): void {
        event.preventDefault();
        this.site.track('view_switch', { from: 'volunteer_submissions_' + this.tab(), to: 'volunteer_submissions_' + tab });
        this.tab.set(tab);
        this.submissions.set(null);
        this.site.setParams({ tab });
        void this.load();
    }

    protected isOpen(submission: Submission): boolean {
        return this.tab() !== 'done' || this.opened().has(submission._id);
    }

    // A click on the heading, not on its links and buttons (View, Reopen)
    protected toggle({ _id }: Submission, event: Event): void {
        if (this.tab() !== 'done' || (event.target as Element).closest('a, button')) return;
        this.opened.update(opened => {
            const next = new Set(opened);
            if (!next.delete(_id)) next.add(_id);
            return next;
        });
    }

    protected async createJob(submission: Submission): Promise<void> {
        this.track('volunteer_submission_add_open');
        const jobs = await this.volunteerJobs.add(this.members() ?? [], { submission });
        if (!jobs.length) return;
        this.track('volunteer_submission_added', { jobs: String(jobs.length) });
        await this.close(submission, 'added', { jobId: jobs[0]._id });
    }

    // Entered by hand, or sent twice: done, not dismissed
    protected async markAlready(submission: Submission): Promise<void> {
        this.track('volunteer_submission_already');
        await this.close(submission, 'already');
    }

    protected startDismiss(submission: Submission): void {
        this.dismissing.set(submission._id);
    }

    protected async dismiss(event: Event, submission: Submission, reason: string): Promise<void> {
        event.preventDefault();
        this.dismissing.set(null);
        this.track('volunteer_submission_dismiss', { with_reason: String(!!reason.trim()) });
        await this.close(submission, 'dismiss', { reason: reason.trim() });
    }

    protected async reopen(submission: Submission): Promise<void> {
        this.track('volunteer_submission_reopen');
        await this.close(submission, 'reopen');
    }

    private track(action: string, params: Record<string, string> = {}): void {
        this.site.track('admin_action', { action, ...params });
    }

    // Refused when another admin closed it meanwhile: the list just catches up
    private async close(submission: Submission, how: string, data: object = {}): Promise<void> {
        await this.api.post('volunteer-submissions/' + submission._id + '/' + how, data).catch(() => {});
        await this.load();
    }

    private async load(): Promise<void> {
        const tab = this.tab();
        this.failed.set(false);
        try {
            const submissions = await this.api.get<Submission[]>('volunteer-submissions', { status: tab });
            // (the other tab may have been opened since)
            if (tab === this.tab()) this.submissions.set(submissions);
        } catch {
            if (tab === this.tab()) this.failed.set(true);
        }
    }
}
