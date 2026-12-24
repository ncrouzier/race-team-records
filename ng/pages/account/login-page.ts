import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { AutoFocus } from '../../shared/auto-focus';
import { trimmed } from '../../shared/fields';
import { Api, reason } from '../../site/api';
import { SITE, User } from '../../site/site';
import { SiteLink } from '../../site/site-link';

@Component({
    selector: 'app-login-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ReactiveFormsModule, AutoFocus, SiteLink],
    templateUrl: './login-page.html',
    styleUrl: './login-page.scss'
})
export class LoginPage {
    private readonly api = inject(Api);
    private readonly site = inject(SITE);
    // Where to go after logging in, e.g. /login?returnTo=/pages/handbook when a
    // members-only page sent the visitor here
    private readonly returnTo = this.site.returnTo();

    protected readonly form = new FormGroup({
        email: new FormControl('', { nonNullable: true }),
        password: new FormControl('', { nonNullable: true })
    });
    protected readonly message = signal('');
    // The email-link option keeps the same destination
    protected readonly emailLoginHref = '/email-login' + (this.returnTo ? '?returnTo=' + encodeURIComponent(this.returnTo) : '');

    constructor() {
        this.api.get<{ message?: string }>('login').then(({ message }) => this.message.set(message ?? ''), () => {});
    }

    protected async logIn(): Promise<void> {
        const { email, password } = this.form.controls;
        try {
            const { user } = await this.api.post<{ user: User }>('login', { email: trimmed(email), password: password.value });
            this.site.loggedIn(user, 'password', this.returnTo);
        } catch (failure) {
            this.message.set(reason(failure, 'An error occurred. Please try again.'));
        }
    }
}
