import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, DefaultUrlSerializer, Route, RouteReuseStrategy, Router, Routes, UrlTree } from '@angular/router';
import { PageHost } from '../frame/page-host';
import { Navigation } from './navigation';
import { SignedIn } from './signed-in';
import { User } from './site';

// Every address of the site, and the page (ng/pages.ts) it shows.
//
// A page stays as it is while its `query` changes (a filter, a tab): it hears
// of it through SITE.watchParams. It is drawn anew when anything else in the
// address does: a member's name, or a name of its `opens`.
export interface Place {
    // The kind of page it is, for the menus, the titles and Google Analytics,
    // whose reports have had these names for years: do not change them
    name: string;
    page: string;
    // In the order they are written in
    query?: readonly string[];
    opens?: readonly string[];
    // What SITE.param('tab') says without one, which the address then leaves out
    tab?: string;
    // Anyone else is sent to Racing Stats
    roles?: readonly User['role'][];
}

type More = Omit<Place, 'name' | 'page'> & Pick<Route, 'canMatch' | 'canActivate'>;

const words = (text: string) => text.split(' ');
const ADMINS = ['admin', 'captain'] as const;

const forRoles: CanActivateFn = async route => {
    const { roles } = route.data as Place, router = inject(Router), signedIn = inject(SignedIn);
    await signedIn.asked;
    const user = signedIn.user();
    return !!user && roles!.includes(user.role) || router.parseUrl('/stats/team');
};

// (a bio had this address once)
const memberInQuery: CanActivateFn = ({ queryParamMap }): boolean | UrlTree => {
    const member = queryParamMap.get('member');
    return member ? inject(Router).createUrlTree(['/members', member, 'bio']) : true;
};

// Whether the last part of an address is a year
const endsWithYear: Route['canMatch'] = [(_route, segments) => /^\d{4}$/.test(segments[segments.length - 1]?.path ?? '')];

// (the name, unless said otherwise, is the address)
function at(path: string, page: string, { name = '/' + path, canMatch, canActivate = [], ...more }: More & { name?: string } = {}): Route {
    const place: Place = { name, page, ...more };
    return {
        path, data: place, canMatch,
        canActivate: place.roles ? [forRoles, ...canActivate] : canActivate,
        canDeactivate: [() => inject(Navigation).mayLeave()],
        component: PageHost
    };
}

// (what one picked for the image to share)
const YEAR_PICKS = words('race place food stat bg');

export const ADDRESSES: Routes = [
    { ...at('', 'home', { name: '/' }), pathMatch: 'full' },

    { ...at('members', 'members', { opens: ['member'], canActivate: [memberInQuery] }), pathMatch: 'full' },
    // An old address, whose page is gone
    { path: 'members/head-to-head/:member/:member2', redirectTo: '/members' },
    { path: 'members/:member', pathMatch: 'full', redirectTo: '/members/:member/bio' },
    at('members/:member/bio', 'member-bio', { name: '/members/member/bio' }),
    at('members/:member/stats', 'member-stats', { name: '/members/member/stats' }),
    at('members/:member/head-to-head', 'head-to-head', { name: '/members/member/head-to-head' }),
    at('members/:member/head-to-head/:member2', 'head-to-head', { name: '/members/member/head-to-head-compare' }),
    // (without a year: the one just finished early in the new year, this one after)
    at('members/:member/year-in-review', 'year-in-review', { name: '/members/member/year-in-review', query: YEAR_PICKS }),
    at('members/:member/year-in-review/:year', 'year-in-review', { name: '/members/member/year-in-review', query: YEAR_PICKS, canMatch: endsWithYear }),
    at('members/:member/records', 'member-records', { name: '/members/member/records' }),
    at('members/:member/volunteer-jobs', 'member-volunteer-jobs', { name: '/members/member/volunteer-jobs' }),

    // The race list (ng/pages/results/race-list.ts):
    //   q                search words
    //   types            race types, name|surface: types=5k|road,1 mile|track
    //   distance         from links: 5k (also 5000m), or "other" (odd distances
    //                    and what is not run); becomes types
    //   from, to         YYYY-MM-DD, both included
    //   minmi, maxmi     agmin, agmax   agemin, agemax: ranges of miles, age
    //                    grades and ages on race day
    //   country, state   codes, with commas between
    //   runner           usernames, each optionally :place (nicolas:1-3)
    //   month, day       one day of every year
    //   missing          (admin) which ranking is missing
    at('results', 'races', { query: words('q types from to minmi maxmi agmin agmax agemin agemax missing distance country state runner month day') }),
    // The results one by one (ng/pages/results/result-list.ts): the above, and
    //   distance, surface   e.g. 5k, marathon; road, track, trail... or several:
    //                    distance=5k,5000m
    //   year, month, day   freely: month=1&day=1 is every January 1
    //   sex              m/f (or men/women)      division   open/master
    //   race             its id                  age        exact, that day
    //   under, atleast   a time: strictly under, at least (16:00, 1:30:00)
    //   variable         1: only odd distances, multisport and swims
    //   eligible         1: only what counts for team standings
    //   win, club        1: only wins (overall or of their gender), club races
    //   sort             date|time|pace|agegrade|place|age|name|race
    //   dir, page        asc|desc; 1, 2...
    //   highlight        a result's id: opens on its page and marks its row
    at('individualresults', 'results', {
        query: words('q types from to minmi maxmi missing distance surface year month day state country sex division race runner age agemin agemax under atleast agmin agmax variable eligible win club sort dir page highlight')
    }),
    at('results/:resultId', 'result', { name: '/results/result' }),
    at('races/:raceId', 'race', { name: '/races' }),
    at('series', 'series-list'),
    at('series/:seriesId', 'series', { name: '/series-detail' }),
    at('records', 'records'),
    at('records/age', 'age-records'),
    at('records/year', 'year-records'),

    at('stats/requirements', 'requirements', { query: words('tab year missing'), tab: 'status' }),
    { path: 'stats', pathMatch: 'full', redirectTo: '/stats/team' },
    {
        path: 'stats',
        loadComponent: () => import('../frame/stats-frame').then(m => m.StatsFrame),
        children: [
            at('team', 'team-stats', { name: '/stats/team' }),
            at('volunteering', 'volunteering-stats', { name: '/stats/volunteering' }),
            at('us-map', 'us-map', { name: '/stats/us-map' }),
            at('world-map', 'world-map', { name: '/stats/world-map' }),
            at('progress-map', 'progress-map', { name: '/stats/progress-map' }),
            at('year-in-review', 'year-in-review', { name: '/stats/year-in-review' }),
            at('year-in-review/:year', 'year-in-review', { name: '/stats/year-in-review', canMatch: endsWithYear }),
            at('awards', 'awards', { name: '/stats/awards' }),
            at('participation', 'participation', { name: '/stats/participation', roles: ADMINS }),
            at('members', 'team-ages', { name: '/stats/members', roles: ADMINS })
        ]
    },

    { path: 'tools', pathMatch: 'full', redirectTo: '/tools/agegrade' },
    { path: 'moist', redirectTo: '/tools/paceAdjustment' },
    at('tools/agegrade', 'age-grade'),
    at('tools/paceAdjustment', 'pace-adjustment'),
    at('tools/result-extractor', 'result-extractor', { name: '/tools/resultExtractor' }),
    { path: 'about', redirectTo: '/about-agegrading' },
    at('about-agegrading', 'about-agegrading'),
    at('gallery', 'gallery'),
    at('contact', 'contact'),
    at('notacult', 'not-a-cult'),
    at('submit-result', 'submit-result'),
    at('submit-volunteer', 'submit-volunteer'),

    at('login', 'login'),
    at('signup', 'signup'),
    at('forgot-password', 'forgot-password'),
    at('reset-password/:token', 'reset-password', { name: '/reset-password' }),
    at('email-login', 'email-login'),
    at('magic-login/:token', 'magic-login', { name: '/magic-login' }),
    at('profile', 'profile'),

    // For captains and admins (each page sends others away, and the server
    // guards the data itself)
    // (manual=1: without the emails the site sent by itself)
    at('email-log', 'email-log', { query: words('kind status from to manual q page'), roles: ADMINS }),
    at('volunteer-jobs', 'volunteer-jobs'),
    at('comp-race-forms', 'comp-race-forms'),
    at('comp-race-forms/detail', 'comp-race-form', { opens: ['formId'] }),
    // (id: opens on that application, and q: the search box filled in; from the Email Log)
    at('applications', 'applications', { opens: ['id'] }),
    at('racetypes', 'race-types'),
    at('users', 'users', { opens: ['q'] }),
    at('banners', 'banners'),
    at('activitylogs', 'activity-log'),
    at('agegrading-tables', 'age-grading-tables'),
    at('hosted-pages', 'hosted-pages'),
    at('report', 'report'),
    at('mcrrcreport', 'email-report', { opens: ['from', 'to'] }),
    at('corrections', 'corrections', { query: ['tab'], tab: 'open' }),
    at('result-submissions', 'result-submissions', { query: ['tab'], tab: 'pending' }),
    at('volunteer-submissions', 'volunteer-submissions', { query: ['tab'], tab: 'pending' }),
    at('race-series', 'race-series', { query: ['tab'], tab: 'review' }),
    at('race-series/:seriesId', 'one-race-series', { name: '/race-series-detail' }),

    { path: '**', redirectTo: '/' }
];

// When a page stays as it is while the address changes: see Place
export class StaysWhileFiltering implements RouteReuseStrategy {
    shouldReuseRoute(next: ActivatedRouteSnapshot, now: ActivatedRouteSnapshot): boolean {
        const { opens = [] } = next.data as Partial<Place>;
        return next.routeConfig === now.routeConfig
            && Object.keys({ ...next.params, ...now.params }).every(name => next.params[name] === now.params[name])
            && opens.every(name => next.queryParamMap.get(name) === now.queryParamMap.get(name));
    }
    shouldDetach(): boolean { return false; }
    store(): void {}
    shouldAttach(): boolean { return false; }
    retrieve(): null { return null; }
}

// An address with a "%" that means nothing (typed by hand, cut short by an
// email) still leads to its page
export class ForgivingUrls extends DefaultUrlSerializer {
    override parse(url: string): UrlTree {
        try {
            decodeURIComponent(url);
        } catch {
            url = url.replace(/%(?![0-9a-f]{2})/gi, '%25');
            try {
                decodeURIComponent(url);
            } catch {
                url = url.replace(/%/g, '%25');
            }
        }
        return super.parse(url);
    }
}
