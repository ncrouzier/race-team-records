import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { event, eventThen } from '../site/analytics';
import { Api } from '../site/api';
import { refusal } from './refusal';

const PAGE = { page: 'comp_race_form' };

// For a visitor who is not logged in: log in here, by password or by a link in
// an email that comes back to this form, or ask for an account
@Component({
    selector: 'app-account-panel',
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './account-panel.html',
    // (the card is laid out by the page)
    styles: ':host { display: contents; }'
})
export class AccountPanel {
    private readonly api = inject(Api);

    protected readonly tab = signal<'login' | 'link' | 'register'>('login');
    protected readonly busy = signal(false);
    protected readonly linkSent = signal(false);
    protected readonly error = signal('');
    protected readonly success = signal('');

    protected readonly email = signal('');
    protected readonly password = signal('');
    protected readonly newName = signal('');
    protected readonly newEmail = signal('');
    protected readonly newPassword = signal('');

    protected show(tab: 'login' | 'link' | 'register'): void {
        this.tab.set(tab);
        this.linkSent.set(false);
        this.say('', '');
    }

    protected logIn(): Promise<void> {
        return this.send('login', { email: this.email(), password: this.password() }, 'Login failed.',
            () => eventThen('login', { method: 'password', ...PAGE }, () => location.reload()));
    }

    protected sendLink(): Promise<void> {
        return this.send('login/magic', { email: this.email(), returnTo: location.pathname }, 'Something went wrong. Please try again.', message => {
            this.success.set(message || 'If an account with that email exists, a login link has been sent.');
            this.linkSent.set(true);
        });
    }

    protected register(): Promise<void> {
        return this.send('signup', { email: this.newEmail(), password: this.newPassword(), username: this.newName() }, 'Registration failed.', message => {
            event('sign_up', { method: 'password', ...PAGE });
            this.success.set(message || 'Account created! You\'ll receive an email once an admin activates it.');
            for (const field of [this.newName, this.newEmail, this.newPassword]) field.set('');
        });
    }

    private async send(path: string, data: object, otherwise: string, done: (message?: string) => void): Promise<void> {
        this.say('', '');
        this.busy.set(true);
        try {
            done((await this.api.post<{ message?: string } | null>(path, data))?.message);
        } catch (failure) {
            this.say(refusal(failure, otherwise), '');
        } finally {
            this.busy.set(false);
        }
    }

    private say(error: string, success: string): void {
        this.error.set(error);
        this.success.set(success);
    }
}
