import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { AutoFocus } from '../../shared/auto-focus';
import { emailField, trimmed } from '../../shared/fields';
import { Api, reason } from '../../site/api';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';

@Component({
    selector: 'app-forgot-password-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ReactiveFormsModule, AutoFocus, SiteLink],
    templateUrl: './forgot-password-page.html'
})
export class ForgotPasswordPage {
    private readonly api = inject(Api);
    private readonly site = inject(SITE);

    protected readonly form = new FormGroup({ email: emailField() });
    protected readonly message = signal('');
    protected readonly sent = signal(false);

    protected async send(): Promise<void> {
        if (this.form.invalid) return;
        try {
            const { message } = await this.api.post<{ message: string }>('forgot', { email: trimmed(this.form.controls.email) });
            this.message.set(message);
            this.sent.set(true);
            this.site.track('password_reset_request');
        } catch (failure) {
            this.message.set(reason(failure, 'An error occurred. Please try again.'));
        }
    }
}
