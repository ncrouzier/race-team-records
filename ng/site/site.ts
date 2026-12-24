import { InjectionToken, Signal } from '@angular/core';

// What the pages moved to Angular use of the site around them, which is still
// AngularJS (docs/ANGULAR_MIGRATION.md). The AngularJS side is
// public/js/directives/ngPageDirective.js: the two must agree.

export interface User {
    username: string;
    email?: string;
    role: 'user' | 'captain' | 'admin';
    // Their member page's, or only its id
    member?: string | { _id: string; dateofbirth?: string; sex?: string };
}

export interface SavedThing {
    _id: string;
    // Of a result: its race, maybe another one now
    race?: string;
}

export interface RequestOptions {
    params?: object;
    data?: unknown;
    headers?: Record<string, string>;
    responseType?: 'blob';
}

// What the site's header shows (views/index.ejs)
export interface HeaderBanner {
    url: string;
    titlePosition: string;
    copyright: object | null;
}

export interface SiteBridge {
    // Through AngularJS's $http, so that its interceptors (the admin menu's
    // counts, the cached data) and the loading bar see every request
    request(method: string, url: string, options: RequestOptions): PromiseLike<unknown>;
    // Calls back now, and again after a log in or out. known: false until the
    // server has said who is signed in, if anyone
    watchUser(callback: (user: User | null, known: boolean) => void): void;
    // From the page's address: /reset-password/:token, or ?returnTo=
    param(name: string): string | null;
    // The address's returnTo, if it is a path on this site (config/returnPath.js)
    returnTo(): string | null;
    // To another page of the site, without loading it all again
    go(path: string): void;
    // The same, without leaving this page to come Back to
    replaceWith(path: string): void;
    // Changes the page's own address (?tab=done) and nothing else. replace: Back
    // does not return to the address before
    setParams(params: Record<string, string | null>, replace?: boolean): void;
    // Called when a link or Back changes them while the page stays (not when
    // setParams does), until the function it gives back is called
    watchParams(callback: () => void): () => void;
    // The lists this browser keeps (DataCacheService.js), as copies: whatever
    // is done to them stays in the page. Except the races, every one with its
    // results: too many to copy, so never change anything in them.
    cached(list: 'members' | 'membersWithAwards' | 'membersWithPhotos' | 'volunteerJobs' | 'races'): PromiseLike<unknown>;
    // The admin's count of activity log entries not seen yet, which the menus
    // show too. Calls back now and at each change, until the function it gives
    // back is called.
    watchUnseen(callback: (count: number) => void): () => void;
    setUnseen(count: number): void;
    // The result and race forms, still AngularJS (ResultsService.js): what was
    // saved, or nothing when cancelled. A request or submission is shown above
    // the form, whose tick boxes write in it (keepOpen, addPhotoLink).
    editResult(id: string, request?: object): PromiseLike<SavedThing | null>;
    editRace(id: string, request?: object): PromiseLike<SavedThing | null>;
    addResult(submission: object): PromiseLike<SavedThing | null>;
    // Another result of the same race, or several: whether any was added
    addResultLike(id: string): PromiseLike<boolean>;
    // A result of any race, or of the same race as this one, or several of them:
    // added is called for each
    addResults(likeId: string | null, added: (saved: SavedThing) => void): PromiseLike<void>;
    // The form to suggest a correction, from what GET /api/results/:id/correction
    // answered: 'sent', 'withdrawn', 'stale' when the result changed meanwhile,
    // or nothing when cancelled
    suggestCorrection(status: object): PromiseLike<string | null>;
    // One race with its results (fresh: not as this browser keeps it, after a
    // change), and one result with where it stands; null when there is none.
    // Never change anything in them.
    race(id: string, fresh?: boolean): PromiseLike<unknown>;
    resultDetail(id: string): PromiseLike<unknown>;
    // The series a race is an edition of, or null
    seriesOfRace(id: string): PromiseLike<unknown>;
    // The race series that visitors see (SeriesService.js); one that is not
    // there fails with status 404
    series(): PromiseLike<unknown>;
    oneSeries(id: string): PromiseLike<unknown>;
    // The team's most loyal racers, best times and so on over every series, with
    // or without parkruns; and who ran the most club races, in a year or ever
    teamSeriesStats(noParkruns: boolean): PromiseLike<unknown>;
    clubRaces(year: number | null): PromiseLike<unknown>;
    // The small photo of a member, or null
    photoOf(memberId: string): PromiseLike<string | null>;
    // The browser tab's title, until the page is left, where its address does
    // not say enough (PageTitleService.js)
    setTitle(title: string): void;
    // Two parts still AngularJS, drawn in an element of the page's
    podium(element: HTMLElement): { show(percent: number | null, sex: string | null): void; remove(): void };
    weatherMap(element: HTMLElement, picked: (lat: number, lon: number) => void): { show(weather: object): void; remove(): void };
    // Shows this banner at the top of the site, for this visit
    showBanner(banner: HeaderBanner): void;
    // Asked before each move to another page of the site: null to let it go, or
    // a question whose answer decides. Until the function it gives back is called.
    beforeLeaving(ask: () => Promise<boolean> | null): () => void;
    // Who just logged in, and how: reloads the site at that page, or at home
    loggedIn(user: User, method: string, returnTo: string | null): void;
    // Google Analytics (AnalyticsService.js): never names or emails
    track(event: string, params?: Record<string, string | number | boolean>): void;
    notify(successful: boolean, text: string): void;
    reportError(error: unknown): void;
}

export const SITE = new InjectionToken<SiteBridge>('SITE');
export const USER = new InjectionToken<Signal<User | null>>('USER');
// Whether USER is certain yet: null may also be "not known yet"
export const USER_KNOWN = new InjectionToken<Signal<boolean>>('USER_KNOWN');
