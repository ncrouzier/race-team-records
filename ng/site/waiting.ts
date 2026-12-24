import { Injectable, computed, inject, signal } from '@angular/core';
import { Requests } from './requests';

const plural = (count: number, word: string) => count + ' ' + word + (count === 1 ? '' : 's');

// What waits for an admin, for the menus' red dots and counts. The server says
// so with each of its answers to an admin (server.js).
@Injectable({ providedIn: 'root' })
export class Waiting {
    // Activity log entries not seen yet
    readonly activity = signal(0);
    // Race series with suggestions, correction requests, and results and
    // volunteer jobs that were submitted
    readonly series = signal(0);
    readonly corrections = signal(0);
    readonly submissions = signal(0);
    readonly volunteer = signal(0);

    readonly toDo = computed(() => this.series() + this.corrections() + this.submissions() + this.volunteer() > 0);
    // "2 result submissions, 1 correction request waiting"
    readonly text = computed(() => [
        this.submissions() && plural(this.submissions(), 'result submission'),
        this.volunteer() && plural(this.volunteer(), 'volunteer submission'),
        this.corrections() && plural(this.corrections(), 'correction request'),
        this.series() && this.series() + ' race series'
    ].filter(Boolean).join(', ') + ' waiting');

    constructor() {
        const counts = Object.entries({
            'X-Unseen-Activity-Count': this.activity, 'X-Pending-Series-Count': this.series, 'X-Pending-Corrections-Count': this.corrections,
            'X-Pending-Submissions-Count': this.submissions, 'X-Pending-Volunteer-Submissions-Count': this.volunteer
        });
        inject(Requests).follow(({ headers }) => counts.forEach(([name, count]) => {
            const said = headers.get(name);
            if (said !== null) count.set(parseInt(said, 10) || 0);
        }));
    }
}
