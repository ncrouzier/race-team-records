import { Directive, inject, input } from '@angular/core';
import { SITE } from '../site/site';

// Counts a click, for Google Analytics (the site's track-event)
//   <a track="select_content" [trackParams]="{ content_type: 'race' }">
@Directive({ selector: '[track]', host: { '(click)': 'count()' } })
export class Track {
    readonly track = input.required<string>();
    readonly trackParams = input<Record<string, string | number | boolean>>();
    private readonly site = inject(SITE);

    protected count(): void { this.site.track(this.track(), this.trackParams()); }
}

// For what changes as it is typed: one event once it settles, not one per key
export class Settled {
    private timer?: ReturnType<typeof setTimeout>;
    soon(count: () => void): void {
        clearTimeout(this.timer);
        this.timer = setTimeout(count, 1500);
    }
}
