import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { dayOf } from '../../shared/days';
import { Dialogs } from '../../shared/dialogs';
import { Member, membersToPick, nameOf } from '../../shared/members';
import { Pages, Paging } from '../../shared/paging';
import { SearchBox } from '../../shared/search-box';
import { Api, reason } from '../../site/api';
import { onlyFor } from '../../site/only-for';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { EditJobDialog, JobChanges } from './edit-job-dialog';
import { VolunteerJob } from './volunteer-job';
import { VolunteerJobs } from './volunteer-jobs';

const ALL = 'All';
const yearOf = (job: VolunteerJob) => (dayOf(job.jobDate) ?? '').slice(0, 4);

@Component({
    selector: 'app-volunteer-jobs-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, Pages, SearchBox, SiteLink],
    templateUrl: './volunteer-jobs-page.html',
    styleUrl: './volunteer-jobs-page.scss'
})
export class VolunteerJobsPage {
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly site = inject(SITE);
    private readonly user = inject(USER);
    private readonly volunteerJobs = inject(VolunteerJobs);

    private readonly thisYear = String(new Date().getFullYear());
    private readonly members = signal<Member[]>([]);

    protected readonly isAdmin = computed(() => this.user()?.role === 'admin');
    protected readonly jobs = signal<VolunteerJob[] | null>(null);
    protected readonly year = signal(this.thisYear);
    protected readonly search = signal('');
    protected readonly yearOptions = computed(() =>
        [ALL, ...[...new Set([this.thisYear, ...(this.jobs() ?? []).map(yearOf)])].sort().reverse()]);
    // The latest first
    protected readonly shown = computed(() => {
        const year = this.year(), search = this.search().toLowerCase();
        return (this.jobs() ?? [])
            .filter(job => year === ALL || yearOf(job) === year)
            .filter(job => [nameOf(job.member), job.eventName, job.description].some(text => (text || '').toLowerCase().includes(search)))
            .sort((a, b) => b.jobDate.localeCompare(a.jobDate));
    });
    protected readonly paging = new Paging(this.shown, 25);
    // From the members: the list of jobs is public, and leaves it out
    protected readonly sexes = computed(() => new Map(this.members().map(member => [member._id, member.sex])));

    constructor() {
        // (every member may read the list, which the race pages show too)
        onlyFor(['admin', 'captain']);
        this.site.cached('volunteerJobs').then(jobs => this.jobs.set(jobs as VolunteerJob[]), () => {
            this.site.notify(false, 'Error while loading volunteer jobs.');
        });
        membersToPick(this.site).then(members => this.members.set(members), () => {
            this.site.notify(false, 'Error while loading members.');
        });
    }

    // Empty, or at the same event as another job
    protected async add(from?: VolunteerJob): Promise<void> {
        const added = await this.volunteerJobs.add(this.members(), { from });
        this.jobs.update(jobs => [...jobs ?? [], ...added]);
    }

    protected async edit(job: VolunteerJob): Promise<void> {
        const changes = await this.dialogs.open<JobChanges, EditJobDialog>(EditJobDialog, { job, members: this.members() }, { keepOpen: true });
        if (!changes) return;
        try {
            const saved = (await this.api.put<{ job: VolunteerJob }>('volunteerjobs/' + job._id, changes)).job;
            this.jobs.update(jobs => (jobs ?? []).map(other => other._id === saved._id ? saved : other));
        } catch (failure) {
            this.site.notify(false, reason(failure, 'Error while saving the volunteer job.'));
        }
    }

    protected async remove(job: VolunteerJob): Promise<void> {
        if (!await this.dialogs.confirm('Remove Volunteer Job?', 'Are you sure you want to remove this volunteer job?')) return;
        try {
            await this.api.delete('volunteerjobs/' + job._id);
            this.jobs.update(jobs => (jobs ?? []).filter(other => other._id !== job._id));
        } catch (failure) {
            this.site.notify(false, reason(failure, 'Error while removing the volunteer job.'));
        }
    }
}
