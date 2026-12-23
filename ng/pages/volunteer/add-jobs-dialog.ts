import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, input } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { midnight } from '../../shared/days';
import { DialogContent } from '../../shared/dialogs';
import { textField, trimmed } from '../../shared/fields';
import { MemberSelect } from '../../shared/member-select';
import { Member } from '../../shared/members';
import { EventFields } from './event-fields';
import { VolunteerJob, eventForm, eventOf } from './volunteer-job';
import { Submission, volunteerOf } from './submission';

// As POST /api/volunteerjobs/batch takes it
export interface NewJobs {
    raceId: string | null;
    eventName: string | null;
    jobDate: string;
    jobs: { memberId: string; description: string }[];
}

// Adds jobs at one event for any number of volunteers: empty, from a job to
// repeat, or from what a member submitted
@Component({
    selector: 'app-add-jobs-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, EventFields, MemberSelect, ReactiveFormsModule],
    templateUrl: './add-jobs-dialog.html'
})
export class AddJobsDialog implements DialogContent<NewJobs>, OnInit {
    readonly members = input.required<readonly Member[]>();
    readonly from = input<VolunteerJob | null>(null);
    readonly submission = input<Submission | null>(null);
    close!: (result?: NewJobs) => void;

    protected readonly volunteerOf = volunteerOf;
    protected readonly rows = new FormArray([volunteerRow()]);
    protected form!: FormGroup<{ event: ReturnType<typeof eventForm>; rows: AddJobsDialog['rows'] }>;

    ngOnInit(): void {
        const submission = this.submission();
        const event = eventForm(submission ?? this.from());
        event.controls.day.addValidators(Validators.required);
        event.controls.day.updateValueAndValidity();
        if (submission) {
            const member = this.members().find(({ _id }) => _id === submission.member?._id) ?? null;
            this.rows.controls[0].setValue({ member, description: submission.description || '' });
        }
        this.form = new FormGroup({ event, rows: this.rows });
    }

    protected addRow(): void {
        this.rows.push(volunteerRow());
    }

    protected save(): void {
        const { raceId, eventName, day } = eventOf(this.form.controls.event);
        this.close({
            raceId,
            eventName: raceId ? null : eventName,
            jobDate: midnight(day!),
            jobs: this.rows.controls.map(({ controls }) => ({ memberId: controls.member.value!._id, description: trimmed(controls.description) }))
        });
    }
}

function volunteerRow() {
    return new FormGroup({ member: new FormControl<Member | null>(null, Validators.required), description: textField() });
}
