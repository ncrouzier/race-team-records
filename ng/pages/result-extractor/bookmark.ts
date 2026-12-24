import { Directive, ElementRef, inject } from '@angular/core';
import { Api } from '../../site/api';
import { bookmarkAddress } from './extractor';

const FILE = '/bookmarklets/results.js';

// The link to drag to the bookmarks bar: its address is the script in FILE, set
// by hand since Angular puts no javascript: address in a page
@Directive({ selector: 'a[appBookmark]', host: { '(click)': 'explain($event)' } })
export class Bookmark {
    private ready = false;

    constructor() {
        const link = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
        inject(Api).get<unknown>(FILE).then(script => {
            const address = bookmarkAddress(script, window.location.origin);
            if (!address) return;
            link.setAttribute('href', address);
            this.ready = true;
        }, () => { /* explain() says so */ });
    }

    // A click here would run it on this page
    protected explain(event: Event): void {
        event.preventDefault();
        alert(this.ready
            ? 'Drag this link to your bookmarks bar, then click it on a race\'s results page (mcrrc.org, Athlinks, RunSignUp, parkrun, Boston/Chicago/Berlin/London and other mika:timing sites, or any other). On mika:timing sites it asks for the race date and gets that day\'s team from this site.'
            : 'The bookmark could not be loaded from ' + FILE + ' (is this version of the site deployed?).');
    }
}
