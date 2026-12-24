import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { emailField, mismatch, newPasswordField, passwordField, textField, tooShort, trimmed, wrong } from '../../shared/fields';
import { Api, reason } from '../../site/api';
import { User } from '../../site/site';

interface Message {
    good: boolean;
    text: string;
}

@Component({
    selector: 'app-profile-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ReactiveFormsModule],
    templateUrl: './profile-page.html',
    styleUrl: './profile-page.scss'
})
export class ProfilePage {
    private readonly api = inject(Api);

    protected readonly user = signal<User | null>(null);
    protected readonly editing = signal(false);
    protected readonly profileError = signal('');
    protected readonly profile = new FormGroup({ username: textField(), email: emailField() });
    protected readonly password = new FormGroup({ current: passwordField(), next: newPasswordField(), again: passwordField() });
    protected readonly passwordMessage = signal<Message | null>(null);
    protected readonly wrong = wrong;
    protected readonly tooShort = tooShort;
    protected readonly mismatch = mismatch;

    constructor() {
        // (refused when not logged in: the page stays empty)
        this.api.get<{ user: User }>('profile').then(({ user }) => this.user.set(user), () => {});
    }

    protected edit(): void {
        const user = this.user();
        if (!user) return;
        this.profile.reset({ username: user.username, email: user.email });
        this.profileError.set('');
        this.editing.set(true);
    }

    protected async save(): Promise<void> {
        if (this.profile.invalid) return;
        const { username, email } = this.profile.controls;
        try {
            this.user.set(await this.api.put<User>('profile', { username: trimmed(username), email: trimmed(email) }));
            this.editing.set(false);
        } catch (failure) {
            this.profileError.set(reason(failure, 'An error occurred.'));
        }
    }

    protected async changePassword(): Promise<void> {
        const { current, next, again } = this.password.controls;
        if (this.password.invalid || next.value !== again.value) return;
        try {
            const { message } = await this.api.post<{ message: string }>('profile/change-password',
                { currentPassword: current.value, newPassword: next.value });
            this.passwordMessage.set({ good: true, text: message });
            this.password.reset();
        } catch (failure) {
            this.passwordMessage.set({ good: false, text: reason(failure, 'An error occurred.') });
        }
    }
}
