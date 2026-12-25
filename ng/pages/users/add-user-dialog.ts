import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { DialogContent } from '../../shared/dialogs';
import { emailField, newPasswordField, textField, tooShort, trimmed, wrong } from '../../shared/fields';
import { MemberSelect } from '../../shared/member-select';
import { Member } from '../../shared/members';
import { ROLES, Role } from './account';

// As POST /api/users takes it
export interface NewAccount {
    username: string;
    email: string;
    password: string;
    role: Role;
    member?: string;
}

@Component({
    selector: 'app-add-user-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MemberSelect, ReactiveFormsModule],
    templateUrl: './add-user-dialog.html',
    styleUrl: './add-user-dialog.scss'
})
export class AddUserDialog implements DialogContent<NewAccount> {
    readonly members = input.required<readonly Member[]>();
    close!: (result?: NewAccount) => void;

    protected readonly roles = ROLES;
    protected readonly wrong = wrong;
    protected readonly tooShort = tooShort;
    protected readonly form = new FormGroup({
        username: textField(), email: emailField(), password: newPasswordField(),
        role: new FormControl<Role>('user', { nonNullable: true }),
        member: new FormControl<Member | null>(null)
    });

    protected create(): void {
        const { username, email, password, role, member } = this.form.controls;
        this.close({
            username: trimmed(username), email: trimmed(email), password: password.value, role: role.value,
            ...(member.value && { member: member.value._id })
        });
    }
}
