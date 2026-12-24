import { ApplicationRef, ErrorHandler, createComponent, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { PAGES } from './pages';
import type { ResultForms } from './pages/results/forms/result-forms';
import { Dialogs } from './shared/dialogs';
import { SITE, SiteBridge, USER, USER_KNOWN, User } from './site/site';

// Loaded by <ng-page> (public/js/services/ngSite.js) the first time
// a page moved to Angular is opened: other pages never download Angular.

let app: Promise<ApplicationRef> | undefined;

// One Angular application for the whole visit, whatever pages come and go
function start(site: SiteBridge): Promise<ApplicationRef> {
    const user = signal<User | null>(null);
    const known = signal(false);
    site.watchUser((value, isKnown) => {
        user.set(value);
        known.set(isKnown);
    });
    return createApplication({
        providers: [
            { provide: SITE, useValue: site },
            { provide: USER, useValue: user.asReadonly() },
            { provide: USER_KNOWN, useValue: known.asReadonly() },
            // The console and Google Analytics, like AngularJS's own errors
            { provide: ErrorHandler, useValue: { handleError: (error: unknown) => site.reportError(error) } }
        ]
    });
}

// Draws a page inside an element; gives back what removes it
async function mount(name: string, element: HTMLElement, site: SiteBridge): Promise<() => void> {
    if (!PAGES[name]) throw new Error('No Angular page named "' + name + '"');
    app ??= start(site);
    const [appRef, page] = await Promise.all([app, PAGES[name]()]);
    const host = element.appendChild(document.createElement('div'));
    const ref = createComponent(page, { environmentInjector: appRef.injector, hostElement: host });
    appRef.attachView(ref.hostView);
    ref.changeDetectorRef.detectChanges();
    return () => {
        appRef.injector.get(Dialogs).closeAll();
        ref.destroy();
        host.remove();
    };
}

// The other way round, while Home is still AngularJS: opens one of the forms
// for results and races from there
async function open(form: keyof ResultForms, args: unknown[], site: SiteBridge): Promise<unknown> {
    app ??= start(site);
    const [appRef, { ResultForms }] = await Promise.all([app, import('./pages/results/forms/result-forms')]);
    const forms = appRef.injector.get(ResultForms);
    return (forms[form] as (...args: unknown[]) => Promise<unknown>).apply(forms, args);
}
const closeDialogs = () => void app?.then(({ injector }) => injector.get(Dialogs).closeAll());

(window as unknown as { mcrrcAngular: object }).mcrrcAngular = { mount, open, closeDialogs };
