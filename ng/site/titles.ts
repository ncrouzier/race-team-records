import { Injectable, inject } from '@angular/core';
import { Lists } from './data/lists';

const SITE_TITLE = 'MCRRC Racing Team';
export const fullTitle = (title?: string) => title ? title + ' | ' + SITE_TITLE : SITE_TITLE;

// The browser tab's titles by kind of page (Place.name). Without one here, the
// site's alone.
const TITLES: Record<string, string> = {
    '/': 'Home',
    '/members': 'Team Members',
    '/results': 'Race Results',
    '/individualresults': 'Individual Results',
    '/races': 'Race',
    '/series': 'Race Series',
    '/series-detail': 'Race Series',
    '/results/result': 'Result',
    '/about-agegrading': 'About Age Grading',
    '/login': 'Log In',
    '/forgot-password': 'Forgot Password',
    '/reset-password': 'Reset Password',
    '/email-login': 'Email Log In',
    '/magic-login': 'Log In',
    '/signup': 'Sign Up',
    '/profile': 'Profile',
    '/racetypes': 'Race Types',
    '/users': 'Users',
    '/banners': 'Banners',
    '/activitylogs': 'Activity Log',
    '/agegrading-tables': 'Age Grading Tables',
    '/volunteer-jobs': 'Volunteer Jobs',
    '/stats/requirements': 'Team Requirements',
    '/records': 'Records: Best Performances',
    '/records/age': 'Records by Age',
    '/records/year': 'Records by Year',
    '/stats/team': 'Racing Stats',
    '/stats/volunteering': 'Volunteering Stats',
    '/stats/us-map': 'US Map',
    '/stats/world-map': 'World Map',
    '/stats/participation': 'Participation',
    '/stats/members': 'Member Stats',
    '/stats/progress-map': 'Progress Map',
    '/stats/awards': 'Awards',
    '/stats/year-in-review': 'Year in Review',
    '/tools/agegrade': 'Age Grade Calculator',
    '/tools/paceAdjustment': 'Pace Adjustment Calculator',
    '/tools/resultExtractor': 'Result Extractor',
    '/report': 'Report',
    '/gallery': 'Gallery',
    '/contact': 'Contact',
    '/mcrrcreport': 'MCRRC Report',
    '/notacult': 'Not a Cult',
    '/comp-race-forms': 'Competitive Race Forms',
    '/comp-race-forms/detail': 'Competitive Race Form',
    '/applications': 'Team Applications',
    '/hosted-pages': 'Hosted Pages',
    '/corrections': 'Correction Requests',
    '/submit-result': 'Submit a Result',
    '/submit-volunteer': 'Report a Volunteer Job',
    '/result-submissions': 'Result Submissions',
    '/volunteer-submissions': 'Volunteer Submissions'
};

// A member's pages: their name, and what the page shows
const MEMBER_TITLES: Record<string, (name: string, other: string) => string> = {
    '/members/member/bio': name => name,
    '/members/member/stats': name => name + ' – Stats',
    '/members/member/head-to-head': name => name + ' – Head to Head',
    '/members/member/head-to-head-compare': (name, other) => name + ' vs ' + other,
    '/members/member/volunteer-jobs': name => name + ' – Volunteer Jobs'
};

// Pages about one thing, which say their title once they have it (SITE.setTitle)
const SAID_BY_PAGE = new Set(['/races', '/results/result', '/series-detail', '/members/member/year-in-review', '/stats/year-in-review']);
// How long a page view waits for that
const WAIT_MS = 4000;

@Injectable({ providedIn: 'root' })
export class Titles {
    private readonly lists = inject(Lists);
    private latest = 0;
    private said: ((title: string) => void) | null = null;

    // A page opens. Resolves with its title once that is final.
    async open(place: string, params: Record<string, string>): Promise<string> {
        const visit = ++this.latest, title = document.title = fullTitle(TITLES[place]);
        this.said = null;

        if (MEMBER_TITLES[place]) {
            const [name, other] = await Promise.all([params['member'], params['member2']].map(username => this.nameOf(username)));
            const theirs = fullTitle(MEMBER_TITLES[place](name, other));
            // (unless the visitor has moved on)
            if (visit === this.latest) document.title = theirs;
            return theirs;
        }
        if (!SAID_BY_PAGE.has(place)) return title;
        return new Promise(resolve => {
            this.said = resolve;
            setTimeout(() => resolve(visit === this.latest ? document.title : title), WAIT_MS);
        });
    }

    // The page's own
    set(title: string): void {
        document.title = fullTitle(title);
        this.said?.(document.title);
        this.said = null;
    }

    private async nameOf(username?: string): Promise<string> {
        if (!username) return '';
        const members = await this.lists.members().catch(() => []);
        const member = members.find(m => m['username']?.toLowerCase() === username.toLowerCase());
        return member ? member['firstname'] + ' ' + member['lastname'] : username;
    }
}
