import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Api, reason } from '../../site/api';
import { SITE, User } from '../../site/site';
import { SiteLink } from '../../site/site-link';

// Deliberately does NOT log in by itself on load: the token is single-use, and
// an email-security link scanner that pre-fetches this page would burn it
// before the real user clicks. Logging in requires an explicit click.
@Component({
    selector: 'app-magic-login-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [SiteLink],
    templateUrl: './magic-login-page.html',
    styleUrl: './magic-login-page.scss'
})
export class MagicLoginPage {
    private readonly api = inject(Api);
    private readonly site = inject(SITE);
    private readonly returnTo = this.site.returnTo();

    protected readonly working = signal(false);
    protected readonly error = signal('');
    // The "request a new link" fallback keeps the destination, so an expired
    // link doesn't strand the user away from wherever they started
    protected readonly newLinkHref = '/email-login' + (this.returnTo ? '?returnTo=' + encodeURIComponent(this.returnTo) : '');

    protected async logIn(): Promise<void> {
        this.working.set(true);
        try {
            const { user } = await this.api.post<{ user: User }>('login/magic/' + encodeURIComponent(this.site.param('token') ?? ''), undefined);
            this.site.loggedIn(user, 'email_link', this.returnTo);
        } catch (failure) {
            this.working.set(false);
            this.error.set(reason(failure, 'This login link is invalid or has expired.'));
        }
    }
}
