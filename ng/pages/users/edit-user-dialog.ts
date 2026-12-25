import { ChangeDetectionStrategy, Component, OnInit, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { DialogContent } from '../../shared/dialogs';
import { emailField, textField, trimmed, wrong } from '../../shared/fields';
import { MemberSelect } from '../../shared/member-select';
import { Member } from '../../shared/members';
import { Account, ROLES, Role } from './account';

// As PUT /api/users/:id takes it
export interface AccountChanges {
    username: string;
    email: string;
    role: Role;
    enabled: boolean;
    member: string | null;
    // Email them that their account is now active
    notifyUser: boolean;
}

@Component({
    selector: 'app-edit-user-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MemberSelect, ReactiveFormsModule],
    templateUrl: './edit-user-dialog.html',
    styleUrl: './edit-user-dialog.scss'
})
export class EditUserDialog implements DialogContent<AccountChanges>, OnInit {
    readonly account = input.required<Account>();
    readonly members = input.required<readonly Member[]>();
    close!: (result?: AccountChanges) => void;

    protected readonly roles = ROLES;
    protected readonly wrong = wrong;
    protected readonly trimmed = trimmed;
    protected readonly form = new FormGroup({
        username: textField(), email: emailField(),
        role: new FormControl<Role>('user', { nonNullable: true }),
        enabled: new FormControl(false, { nonNullable: true }),
        // Approving a disabled account: tell them, unless unticked
        notifyUser: new FormControl(true, { nonNullable: true }),
        member: new FormControl<Member | null>(null)
    });

    ngOnInit(): void {
        const { username, email, role, enabled, member } = this.account();
        this.form.patchValue({
            username, email, role, enabled: !!enabled,
            member: member ? this.members().find(({ _id }) => _id === member._id) ?? member : null
        });
    }

    protected approving(): boolean {
        return !this.account().enabled && this.form.controls.enabled.value;
    }

    protected save(): void {
        const { username, email, role, enabled, notifyUser, member } = this.form.controls;
        this.close({
            username: trimmed(username), email: trimmed(email), role: role.value, enabled: enabled.value,
            member: member.value?._id ?? null, notifyUser: this.approving() && notifyUser.value
        });
    }
}
