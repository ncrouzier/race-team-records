import { ChangeDetectionStrategy, Component, OnInit, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { midnight } from '../../shared/days';
import { DialogContent } from '../../shared/dialogs';
import { textField, trimmed, wrong } from '../../shared/fields';
import { MemberSelect } from '../../shared/member-select';
import { Member } from '../../shared/members';
import { EventFields } from './event-fields';
import { VolunteerJob, eventForm, eventOf } from './volunteer-job';

// As PUT /api/volunteerjobs/:id takes it
export interface JobChanges {
    member: { _id: string };
    raceId: string | null;
    eventName: string;
    // Without one, the job keeps its date
    jobDate: string | null;
    description: string;
}

@Component({
    selector: 'app-edit-job-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [EventFields, MemberSelect, ReactiveFormsModule],
    template: `
        <div class="modal-header">
            <h3 class="modal-title">Edit Volunteer Job</h3>
        </div>
        <div class="modal-body" style="overflow: visible;">
            <form [formGroup]="form">
                <div class="row">
                    <div class="col-md-12">
                        <div class="form-group">
                            <label class="control-label text-left">Member:</label>
                            <br>
                            <app-member-select [control]="form.controls.member" [members]="members()" minWidth="300px" />
                        </div>
                    </div>
                </div>
                <app-event-fields [form]="form.controls.event" />
                <div class="row">
                    <div class="col-md-12">
                        <div class="form-group" [class.has-error]="wrong(form.controls.description)">
                            <label class="text-left">Description:</label>
                            <textarea name="description" class="form-control" rows="3" aria-label="Description" formControlName="description"></textarea>
                        </div>
                    </div>
                </div>
            </form>
        </div>
        <div class="modal-footer">
            <button type="submit" class="btn btn-primary" [disabled]="form.invalid" (click)="save()">
                Save Changes
            </button>
            <button type="button" class="btn btn-danger" (click)="close()">Cancel</button>
        </div>
    `
})
export class EditJobDialog implements DialogContent<JobChanges>, OnInit {
    readonly job = input.required<VolunteerJob>();
    readonly members = input.required<readonly Member[]>();
    close!: (result?: JobChanges) => void;

    protected readonly wrong = wrong;
    protected form!: FormGroup<{ member: FormControl<Member | null>; event: ReturnType<typeof eventForm>; description: FormControl<string> }>;

    ngOnInit(): void {
        const job = this.job();
        this.form = new FormGroup({
            member: new FormControl<Member | null>(this.members().find(({ _id }) => _id === job.member._id) ?? job.member, Validators.required),
            event: eventForm(job),
            description: textField(job.description)
        });
    }

    protected save(): void {
        const { member, event, description } = this.form.controls;
        const { raceId, eventName, day } = eventOf(event);
        this.close({ member: { _id: member.value!._id }, raceId, eventName, jobDate: day && midnight(day), description: trimmed(description) });
    }
}
