import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { emailField, textField, trimmed } from '../../shared/fields';
import { Api, Failure, reason } from '../../site/api';

@Component({
    selector: 'app-contact-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ReactiveFormsModule],
    templateUrl: './contact-page.html'
})
export class ContactPage {
    private readonly api = inject(Api);

    protected readonly form = new FormGroup({ name: textField(), email: emailField(), message: textField() });
    protected readonly sending = signal(false);
    protected readonly sent = signal(false);
    protected readonly error = signal('');

    protected async send(): Promise<void> {
        if (this.form.invalid || this.sending()) return;
        const { name, email, message } = this.form.controls;
        this.sent.set(false);
        this.error.set('');
        this.sending.set(true);
        try {
            await this.api.post('/sendEmail', { name: trimmed(name), from: trimmed(email), body: trimmed(message) });
            this.sent.set(true);
            this.form.reset();
        } catch (failure) {
            const text = 'An error occurred while trying to send the message.';
            // 429: too many messages (the limit is in server.js)
            this.error.set((failure as Failure).status === 429 ? reason(failure, text) : text);
        } finally {
            this.sending.set(false);
        }
    }
}
