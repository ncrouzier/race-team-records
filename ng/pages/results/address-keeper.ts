import { effect, untracked } from '@angular/core';
import type { SiteServices } from '../../site/site';
import { Params, sameParams } from './filters';

// Browsers limit how often a page may change its address: 100 times in 30
// seconds in Safari, which a slider passes in two
const PAUSE = 400;

// Keeps a list's filters in its address: at once, then at most every PAUSE
// while they go on changing, and always the last of them. To be made in a
// constructor; stop() when the page goes.
export class AddressKeeper {
    private timer: ReturnType<typeof setTimeout> | undefined;
    private written = -Infinity;

    constructor(private readonly site: SiteServices, private readonly params: () => Params, private readonly ready: () => boolean) {
        effect(() => {
            this.params();
            if (!this.ready() || this.timer !== undefined) return;
            const wait = this.written + PAUSE - performance.now();
            if (wait > 0) this.timer = setTimeout(() => this.write(), wait);
            else untracked(() => this.write());
        });
    }

    // Whether the address asks for what is shown
    current(): boolean { return untracked(() => sameParams(this.params(), name => this.site.param(name))); }
    stop(): void { clearTimeout(this.timer); }

    private write(): void {
        this.timer = undefined;
        if (this.current()) return;
        this.written = performance.now();
        this.site.setParams(untracked(this.params), true);
    }
}
