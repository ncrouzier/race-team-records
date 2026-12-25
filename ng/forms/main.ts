import { Type } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { failed, reportErrors } from '../site/errors';
import { LoadingBar } from '../site/loading-bar';
import { Requests } from '../site/requests';
import { SITE } from '../site/site';
import { AccountPanel } from './account-panel';
import { ApplicationForm } from './application-form';
import { SignUp } from './sign-up';
import { START, readStart } from './start';

// The forms people reach from a link, in pages of their own, without the
// site's menus: the server sends the page (views/) and this draws the form in
// it. Built apart from the site, to load quickly (angular.json, "forms").
const FORMS: Record<string, Type<unknown>> = { 'app-account-panel': AccountPanel, 'app-application-form': ApplicationForm, 'app-sign-up': SignUp };

const form = Object.keys(FORMS).find(name => document.querySelector(name));
if (form) {
    bootstrapApplication(FORMS[form], {
        providers: [
            { provide: START, useFactory: readStart },
            // Of the site's services, only the requests; and no loading bar
            { provide: SITE, useFactory: (requests: Requests) => ({ request: requests.send.bind(requests) }), deps: [Requests] },
            { provide: LoadingBar, useValue: { begin: () => {}, end: () => {} } },
            reportErrors()
        ]
    }).catch(failed);
}
