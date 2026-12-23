import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { AutoFocus } from '../../shared/auto-focus';
import { emailField, newPasswordField, textField, tooShort, trimmed, wrong } from '../../shared/fields';
import { Api, reason } from '../../site/api';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';

@Component({
    selector: 'app-signup-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ReactiveFormsModule, AutoFocus, SiteLink],
    templateUrl: './signup-page.html'
})
export class SignupPage {
    private readonly api = inject(Api);
    private readonly site = inject(SITE);

    protected readonly form = new FormGroup({ username: textField(), email: emailField(), password: newPasswordField() });
    protected readonly error = signal('');
    // What the server says once the account is created
    protected readonly done = signal('');
    protected readonly wrong = wrong;
    protected readonly tooShort = tooShort;

    protected async signUp(): Promise<void> {
        if (this.form.invalid) return;
        const { username, email, password } = this.form.controls;
        try {
            const { message } = await this.api.post<{ message: string }>('signup',
                { username: trimmed(username), email: trimmed(email), password: password.value });
            this.error.set('');
            this.done.set(message);
            // Same event as the race form page's sign-up
            this.site.track('sign_up', { method: 'password', page: 'signup' });
        } catch (failure) {
            this.error.set(reason(failure, 'An error occurred.'));
        }
    }
}
