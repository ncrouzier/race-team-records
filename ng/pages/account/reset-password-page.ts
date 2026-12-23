import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { mismatch, newPasswordField, passwordField, tooShort, wrong } from '../../shared/fields';
import { Api, reason } from '../../site/api';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';

@Component({
    selector: 'app-reset-password-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ReactiveFormsModule, SiteLink],
    templateUrl: './reset-password-page.html'
})
export class ResetPasswordPage {
    private readonly api = inject(Api);
    private readonly site = inject(SITE);
    private readonly url = 'reset/' + encodeURIComponent(this.site.param('token') ?? '');

    protected readonly form = new FormGroup({ password: newPasswordField(), again: passwordField() });
    protected readonly expired = signal(false);
    protected readonly message = signal('');
    protected readonly done = signal(false);
    protected readonly wrong = wrong;
    protected readonly tooShort = tooShort;
    protected readonly mismatch = mismatch;

    constructor() {
        this.api.get(this.url).catch(() => {
            this.expired.set(true);
            this.site.track('password_reset', { status: 'link_invalid' });
        });
    }

    protected async reset(): Promise<void> {
        const { password, again } = this.form.controls;
        if (this.form.invalid || password.value !== again.value) return;
        try {
            const { message } = await this.api.post<{ message: string }>(this.url, { password: password.value });
            this.message.set(message);
            this.done.set(true);
            this.site.track('password_reset', { status: 'done' });
        } catch (failure) {
            const message = reason(failure, 'An error occurred. Please try again.');
            this.message.set(message);
            if (message.includes('expired')) this.expired.set(true);
        }
    }
}
