import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { addDays, makeDay, today } from '../../shared/days';
import { performanceText } from '../../shared/timed';
import { MemberAvatar } from '../../shared/member-avatar';
import { Api } from '../../site/api';
import { USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { Day, Moments, dayOf } from './moments';

// What the team did on today's date in earlier years: one moment picked by
// chance, and the others when asked. Not there on a day with none, except for
// admins, who can go to other days.
@Component({
    selector: 'app-on-this-day',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, DecimalPipe, MemberAvatar, NgTemplateOutlet, SiteLink],
    templateUrl: './on-this-day.html',
    styleUrl: './on-this-day.scss'
})
export class OnThisDay {
    private readonly api = inject(Api);
    private readonly user = inject(USER);
    protected readonly admin = computed(() => this.user()?.role === 'admin');
    protected readonly date = signal(today());
    protected readonly day = signal<Day | null>(null);
    protected readonly open = signal(false);
    protected readonly performanceText = performanceText;

    constructor() { void this.load(); }

    protected toggle(event: Event): void {
        event.preventDefault();
        this.open.update(open => !open);
    }

    protected move(days: number): void {
        this.date.update(date => addDays(date, days));
        void this.load();
    }
    // Of this year, so that "years ago" still counts from now
    protected anyDay(): void {
        const year = new Date().getFullYear(), days = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 864e5;
        this.date.set(addDays(makeDay(year, 1, 1), Math.floor(Math.random() * days)));
        void this.load();
    }

    private async load(): Promise<void> {
        const date = this.date();
        // (without an answer there is no card)
        const answer = await this.api.get<{ moments?: Moments }>('on-this-day', { date }).catch(() => null);
        if (answer && date === this.date()) this.day.set(dayOf(answer.moments ?? {}));
    }
}
