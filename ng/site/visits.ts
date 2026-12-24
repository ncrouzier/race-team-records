import { Injectable, effect, inject } from '@angular/core';
import * as analytics from './analytics';
import type { Place } from './addresses';
import { Requests } from './requests';
import { SignedIn } from './signed-in';
import { Titles } from './titles';

const EVERY_MINUTE = 60 * 1000;

// What each page opened sets off: its title, a page view in Google Analytics
// (one per page: GA's own must stay off, or every filter would count as one)
// and, for someone signed in, a sign of life for the server
@Injectable({ providedIn: 'root' })
export class Visits {
    private readonly requests = inject(Requests);
    private readonly titles = inject(Titles);
    private readonly signedIn = inject(SignedIn);

    constructor() {
        // An admin's counts come with the answers: also while they stay on a page
        setInterval(() => this.signOfLife(), EVERY_MINUTE);
        // Who is browsing, by role only. Not before the server has said.
        effect(() => { if (this.signedIn.known()) analytics.setRole(this.signedIn.user()?.role || 'anonymous'); });
    }

    opened(place: Place, params: Record<string, string>): void {
        this.signOfLife();
        const { href } = location;
        analytics.setLocation(href);
        void this.titles.open(place.name, params).then(title => analytics.pageView(place.name, href, title));
    }

    private signOfLife(): void {
        if (this.signedIn.user()) this.requests.send('POST', '/api/heartbeat').catch(() => {});
    }
}
