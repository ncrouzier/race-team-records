// Google Analytics (GA4). gtag is only in the page in production
// (views/partials/ga.ejs), so nothing here does anything locally or in tests.
// Never names, usernames or emails: GA's terms forbid personal information, so
// ids and categories only.
interface Google {
    gtag?: (...what: unknown[]) => void;
    // Without the secret of a login or password-reset link (ga.ejs)
    gaPageLocation?: (href: string) => string;
}
const google = window as unknown as Google;
const gtag = (...what: unknown[]) => google.gtag?.(...what);
const locationOf = (href: string) => google.gaPageLocation?.(href) ?? href;

export const event = (name: string, params: object = {}) => gtag('event', name, params);

// One that must go out before the page is left (a log in loads the site again):
// done once Google has it, after a second at most
export function eventThen(name: string, params: object, done: () => void): void {
    if (!google.gtag) return done();
    let called = false;
    const finish = () => {
        if (!called) done();
        called = true;
    };
    google.gtag('event', name, { ...params, event_callback: finish, event_timeout: 1000 });
    setTimeout(finish, 1200);
}

// The page that events belong to from now on
export const setLocation = (href: string) => gtag('set', { page_location: locationOf(href) });

// place: the kind of page ('/results/result', not one result's own address), so
// that every page of a kind can be reported together
export const pageView = (place: string, href: string, title: string) =>
    gtag('event', 'page_view', { page_location: locationOf(href), page_title: title, page_template: place });

export const setRole = (role: string) => gtag('set', 'user_properties', { user_role: role });

// The errors visitors meet, as `exception` events: a few per visit, so that one
// in a loop cannot flood it
let errorsLeft = 5;
export function reportError(error: unknown, source: 'angular' | 'window' | 'promise'): void {
    if (!google.gtag || errorsLeft-- <= 0) return;
    const message = (error as Error | null)?.message || String(error);
    event('exception', { description: message.slice(0, 150), source, fatal: false });
}
