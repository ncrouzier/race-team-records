import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { DialogContent } from '../../shared/dialogs';
import { dayOf } from '../../shared/days';
import { Api, reason } from '../../site/api';
import { Application } from './application';

interface Match {
    _id: string;
    firstname: string;
    lastname: string;
    sex?: string;
    memberStatus: string;
    dateofbirth?: string;
    membershipDates?: { start: string; end?: string | null }[];
    alternateFullNames?: string[];
    matchedOn: string;
    matchedAlternateName?: string;
}

// Someone back on the team keeps their old record, rather than get a second
// one: members of the same name are offered first
@Component({
    selector: 'app-approve-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe],
    templateUrl: './approve-dialog.html',
    styleUrl: './approve-dialog.scss'
})
export class ApproveDialog implements DialogContent<boolean>, OnInit {
    readonly application = input.required<Application>();
    close!: (approved?: boolean) => void;
    private readonly api = inject(Api);

    protected readonly matches = signal<Match[]>([]);
    // A member's id, or 'new'. None to begin with when there is a choice.
    protected readonly choice = signal<string | null>(null);
    protected readonly loading = signal(true);
    protected readonly saving = signal(false);
    protected readonly error = signal('');

    ngOnInit(): void { void this.load(); }

    private async load(): Promise<void> {
        const { matches } = await this.api.get<{ matches?: Match[] }>('team-applications/' + this.application()._id + '/member-matches').catch(() => ({ matches: [] }));
        this.matches.set(matches ?? []);
        if (!matches?.length) this.choice.set('new');
        this.loading.set(false);
    }

    // Another date of birth is the best hint that it is someone else
    protected sameBirthday({ dateofbirth }: Match): boolean {
        const { dateofbirth: applicants } = this.application();
        return !dateofbirth || !applicants || dayOf(dateofbirth) === dayOf(applicants);
    }

    protected async confirm(): Promise<void> {
        const choice = this.choice();
        if (!choice) return this.error.set('Please choose whether this is a returning member or a new one.');
        this.error.set('');
        this.saving.set(true);
        try {
            await this.api.post('team-applications/' + this.application()._id + '/approve', choice === 'new' ? {} : { existingMemberId: choice });
            this.close(true);
        } catch (failure) {
            this.error.set(reason(failure, 'Failed to approve application.'));
        }
        this.saving.set(false);
    }
}
