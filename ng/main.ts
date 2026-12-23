import { ApplicationRef, ErrorHandler, createComponent, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { PAGES } from './pages';
import { Dialogs } from './shared/dialogs';
import { SITE, SiteBridge, USER, USER_KNOWN, User } from './site/site';

// Loaded by <ng-page> (public/js/directives/ngPageDirective.js) the first time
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

(window as unknown as { mcrrcAngular: object }).mcrrcAngular = { mount };
