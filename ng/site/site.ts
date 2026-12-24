import { InjectionToken, Signal } from '@angular/core';

// What the pages use of the site around them. the-site.ts is where it is done.

export interface User {
    username: string;
    email?: string;
    role: 'user' | 'captain' | 'admin';
    // Their member page's, or only its id
    member?: string | { _id: string; username: string; firstname: string; dateofbirth?: string; sex?: string };
}

export interface RequestOptions {
    params?: object;
    data?: unknown;
    headers?: Record<string, string>;
    responseType?: 'blob';
    // In milliseconds; then it fails, with status -1
    timeout?: number;
}

// What the site's header shows (frame/frame.ts)
export interface HeaderBanner {
    url: string;
    // Which side of the photo the site's name is on: 'right' unless said otherwise
    titlePosition?: string;
    copyright?: { name?: string; url?: string; color?: string } | null;
}

export type KeptList = 'members' | 'membersWithAwards' | 'membersWithPhotos' | 'volunteerJobs' | 'races' | 'latestRaces';

export interface SiteServices {
    // The one way to the server (requests.ts), so that the loading bar, the
    // menus' counts and the kept lists know of every request
    request(method: string, url: string, options: RequestOptions): PromiseLike<unknown>;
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
    // The lists this browser keeps (data/lists.ts), as copies: whatever
    // is done to them stays in the page. Except the races, every one with its
    // results: too many to copy, so never change anything in them. latestRaces:
    // those of the last 60 days.
    cached(list: KeptList): PromiseLike<unknown>;
    // The admin's count of activity log entries not seen yet, which the menus
    // show too. Calls back now and at each change, until the function it gives
    // back is called.
    watchUnseen(callback: (count: number) => void): () => void;
    setUnseen(count: number): void;
    // One race with its results (fresh: not as this browser keeps it, after a
    // change), and one result with where it stands; null when there is none.
    // Never change anything in them.
    race(id: string, fresh?: boolean): PromiseLike<unknown>;
    resultDetail(id: string): PromiseLike<unknown>;
    // The series a race is an edition of, or null
    seriesOfRace(id: string): PromiseLike<unknown>;
    // The race series that visitors see (data/series.ts); one that is not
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
    // not say enough (titles.ts)
    setTitle(title: string): void;
    // Shows this banner at the top of the site, for this visit
    showBanner(banner: HeaderBanner): void;
    // Asked before each move to another page of the site: null to let it go, or
    // a question whose answer decides. Until the function it gives back is called.
    beforeLeaving(ask: () => Promise<boolean> | null): () => void;
    // Who just logged in, and how: reloads the site at that page, or at home
    loggedIn(user: User, method: string, returnTo: string | null): void;
    // Google Analytics (analytics.ts): never names or emails
    track(event: string, params?: Record<string, string | number | boolean>): void;
    notify(successful: boolean, text: string): void;
    reportError(error: unknown): void;
}

export const SITE = new InjectionToken<SiteServices>('SITE');
export const USER = new InjectionToken<Signal<User | null>>('USER');
// Whether USER is certain yet: null may also be "not known yet"
export const USER_KNOWN = new InjectionToken<Signal<boolean>>('USER_KNOWN');
