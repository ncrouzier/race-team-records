import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { DialogContent } from '../../shared/dialogs';
import { Api } from '../../site/api';
import { SiteLink } from '../../site/site-link';
import { Job, TeamMember, inYear } from './requirements';

// The volunteer jobs a member did in a year
@Component({
    selector: 'app-jobs-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, SiteLink],
    template: `
        <div class="modal-header">
            <h3 class="modal-title">Volunteer Jobs - {{ member().firstname }} {{ member().lastname }} ({{ year() }})</h3>
        </div>
        <div class="modal-body">
            @if (!jobs() && !failed()) {
                <div class="text-center">
                    <i class="fa fa-spinner fa-spin fa-3x"></i>
                    <p>Loading volunteer jobs...</p>
                </div>
            }
            @if (failed()) {<div class="text-center text-muted">The volunteer jobs could not be loaded.</div>}
            @if (jobs()?.length === 0) {
                <div class="text-center text-muted">
                    <i class="fa fa-info-circle"></i> No volunteer jobs found for {{ year() }}.
                </div>
            }
            @if (jobs()?.length) {
                <table class="table table-striped table-hover">
                    <thead>
                        <tr>
                            <th>Date</th>
                            <th>Event Name</th>
                            <th>Description</th>
                        </tr>
                    </thead>
                    <tbody>
                        @for (job of jobs(); track job._id) {
                            <tr>
                                <td>{{ job.jobDate | date:'yyyy-MM-dd':'UTC' }}</td>
                                <td>
                                    @if (job.race?._id) {<a siteLink [href]="'/races/' + job.race!._id" title="Open race">{{ job.eventName }}</a>}
                                    @else {<span>{{ job.eventName }}</span>}
                                </td>
                                <td>{{ job.description }}</td>
                            </tr>
                        }
                    </tbody>
                </table>
            }
        </div>
        <div class="modal-footer">
            <button class="btn btn-primary" (click)="close()">Close</button>
        </div>
    `
})
export class JobsDialog implements DialogContent<void>, OnInit {
    readonly member = input.required<TeamMember>();
    readonly year = input.required<number>();
    close: () => void = () => {};

    protected readonly jobs = signal<Job[] | null>(null);
    protected readonly failed = signal(false);
    private readonly api = inject(Api);

    ngOnInit(): void { void this.load(); }

    private async load(): Promise<void> {
        try {
            // Latest first
            const jobs = await this.api.get<Job[]>('members/' + this.member()._id + '/volunteerjobs', { sort: '-jobDate' });
            this.jobs.set(jobs.filter(({ jobDate }) => inYear(jobDate, this.year())));
        } catch {
            this.failed.set(true);
        }
    }
}
