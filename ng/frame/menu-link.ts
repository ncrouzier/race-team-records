import { Directive, HostListener, computed, inject, input } from '@angular/core';
import { Navigation } from '../site/navigation';

// A link of the menus. To the page one is on it does nothing, so that its
// filters stay; anew: it opens it without them.
//   <a menuLink="/results">
@Directive({ selector: 'a[menuLink]', host: { '[attr.href]': 'menuLink()' } })
export class MenuLink {
    readonly menuLink = input.required<string>();
    readonly anew = input(false);
    private readonly navigation = inject(Navigation);

    @HostListener('click', ['$event'])
    protected follow(event: MouseEvent): void {
        // To a new tab or window: the browser's own business
        if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (this.anew() || this.navigation.place()?.name !== this.menuLink()) this.navigation.go(this.menuLink());
    }
}

// Which entries of the menus are the page one is on
export class OnPage {
    private readonly name = computed(() => this.place()?.name ?? '');
    private readonly place = inject(Navigation).place;

    on(...names: string[]): boolean { return names.includes(this.name()); }
    readonly results = computed(() => this.on('/results', '/races', '/individualresults', '/series', '/series-detail'));
    readonly series = computed(() => this.on('/series', '/series-detail'));
    readonly tools = computed(() => this.on('/tools/agegrade', '/tools/paceAdjustment'));
    // (the team's requirements are not one of the Stats pages)
    readonly stats = computed(() => this.name().startsWith('/stats/') && !this.on('/stats/requirements'));
}
