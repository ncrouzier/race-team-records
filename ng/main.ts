import { ErrorHandler } from '@angular/core';
import { REMOVE_STYLES_ON_COMPONENT_DESTROY, bootstrapApplication } from '@angular/platform-browser';
import { RouteReuseStrategy, UrlSerializer, provideRouter, withRouterConfig } from '@angular/router';
import { SiteFrame } from './frame/frame';
import { ADDRESSES, ForgivingUrls, StaysWhileFiltering } from './site/addresses';
import { reportError } from './site/analytics';
import { SignedIn } from './site/signed-in';
import { SITE, USER, USER_KNOWN } from './site/site';
import { TheSite } from './site/the-site';

// Angular's errors come through its ErrorHandler, everything else (libraries,
// promises nobody waits for) through the window
window.addEventListener('error', event => reportError(event.error || event.message, 'window'));
window.addEventListener('unhandledrejection', event => reportError(event.reason, 'promise'));

bootstrapApplication(SiteFrame, {
    providers: [
        // (computed: Back to a page that a question kept open puts the address right)
        provideRouter(ADDRESSES, withRouterConfig({ canceledNavigationResolution: 'computed' })),
        { provide: UrlSerializer, useClass: ForgivingUrls },
        { provide: RouteReuseStrategy, useClass: StaysWhileFiltering },
        { provide: SITE, useExisting: TheSite },
        { provide: USER, useFactory: (signedIn: SignedIn) => signedIn.user.asReadonly(), deps: [SignedIn] },
        { provide: USER_KNOWN, useFactory: (signedIn: SignedIn) => signedIn.known.asReadonly(), deps: [SignedIn] },
        // A page's styles stay once loaded: the Stats swipe shows copies of pages already left
        { provide: REMOVE_STYLES_ON_COMPONENT_DESTROY, useValue: false },
        {
            provide: ErrorHandler, useValue: {
                handleError: (error: unknown) => {
                    console.error(error);
                    reportError(error, 'angular');
                }
            }
        }
    ]
}).catch(error => {
    console.error(error);
    reportError(error, 'angular');
});
