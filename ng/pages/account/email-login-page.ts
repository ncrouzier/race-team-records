import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AutoFocus } from '../../shared/auto-focus';
import { emailField, trimmed } from '../../shared/fields';
import { Api, Failure, reason } from '../../site/api';
import { SITE, User } from '../../site/site';
import { SiteLink } from '../../site/site-link';

@Component({
    selector: 'app-email-login-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ReactiveFormsModule, AutoFocus, SiteLink],
    templateUrl: './email-login-page.html',
    styleUrl: './email-login-page.scss'
})
export class EmailLoginPage {
    private readonly api = inject(Api);
    private readonly site = inject(SITE);
    // Set when arriving via a link like /email-login?returnTo=/form/xyz (e.g.
    // an expired comp-form magic link) so the reissued link sends the user
    // back to where they started instead of the homepage.
    private readonly returnTo = this.site.returnTo();

    protected readonly form = new FormGroup({ email: emailField() });
    protected readonly codeForm = new FormGroup({
        code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[0-9 -]*$/)] })
    });
    protected readonly message = signal('');
    protected readonly sent = signal(false);
    protected readonly codeError = signal('');
    protected readonly checking = signal(false);

    protected async send(): Promise<void> {
        if (this.form.invalid) return;
        try {
            const { message } = await this.api.post<{ message: string }>('login/magic',
                { email: trimmed(this.form.controls.email), returnTo: this.returnTo });
            this.message.set(message);
            this.sent.set(true);
            this.codeError.set('');
        } catch (failure) {
            this.message.set(reason(failure, 'An error occurred. Please try again.'));
        }
    }

    // The code in the same email: for where the link would open in another
    // browser (the site saved to an iPhone's home screen), app/loginCodes.js
    protected async submitCode(): Promise<void> {
        if (this.codeForm.invalid || this.checking()) return;
        const { code } = this.codeForm.controls;
        this.codeError.set('');
        this.checking.set(true);
        try {
            const { user } = await this.api.post<{ user: User }>('login/magic-code',
                { email: trimmed(this.form.controls.email), code: trimmed(code) });
            this.site.loggedIn(user, 'email_code', this.returnTo);
        } catch (failure) {
            this.checking.set(false);
            this.codeError.set(reason(failure, 'This code did not work. Please try again.'));
            // Cancelled after too many tries: back to asking for a new email
            if (((failure as Failure).data as { cancelled?: boolean } | null)?.cancelled) {
                this.sendAgain();
                code.setValue('');
            }
        }
    }

    protected sendAgain(): void {
        this.sent.set(false);
        this.message.set('');
    }
}
