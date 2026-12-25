import { Directive, inject, input } from '@angular/core';
import { SITE } from './site';

// A link to another page of the site, like ui-sref: without it, the browser
// would load the whole site again.
//   <a siteLink href="/login">
@Directive({ selector: 'a[siteLink]', host: { '[attr.href]': 'href()', '(click)': 'follow($event)' } })
export class SiteLink {
    readonly href = input.required<string>();
    private readonly site = inject(SITE);

    protected follow(event: MouseEvent): void {
        // To a new tab or window: the browser's own business
        if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        this.site.go(this.href());
    }
}
