import { Injectable, inject } from '@angular/core';
import { Dialogs } from '../../shared/dialogs';
import { Member } from '../../shared/members';
import { Api, reason } from '../../site/api';
import { SITE } from '../../site/site';
import { AddJobsDialog, NewJobs } from './add-jobs-dialog';
import { Submission } from './submission';
import { VolunteerJob } from './volunteer-job';

// Adding volunteer jobs, from the Volunteer Jobs and Volunteer Submissions pages
@Injectable({ providedIn: 'root' })
export class VolunteerJobs {
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly site = inject(SITE);

    // The jobs added: none when cancelled or refused
    async add(members: readonly Member[], start: { from?: VolunteerJob; submission?: Submission } = {}): Promise<VolunteerJob[]> {
        const jobs = await this.dialogs.open<NewJobs, AddJobsDialog>(AddJobsDialog, { members, ...start }, { keepOpen: true });
        if (!jobs) return [];
        try {
            return (await this.api.post<{ jobs: VolunteerJob[] }>('volunteerjobs/batch', jobs)).jobs;
        } catch (failure) {
            this.site.notify(false, reason(failure, 'Error while adding volunteer jobs.'));
            return [];
        }
    }
}
