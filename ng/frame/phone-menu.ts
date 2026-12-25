import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { SiteLink } from '../site/site-link';
import { START } from '../site/start';
import { Waiting } from '../site/waiting';
import { MenuLink, OnPage } from './menu-link';
import { UserAvatar } from './user-avatar';

// A phone's menus: the bar at the bottom, the "More" sheet with every other page
// of the computer's menu, and the account sheet. Only shown under 768px
// (.mobile-tabbar in phone-menu.scss).
@Component({
    selector: 'app-phone-menu',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MenuLink, SiteLink, UserAvatar],
    templateUrl: './phone-menu.html',
    styleUrl: './phone-menu.scss'
})
export class PhoneMenu {
    protected readonly user = START.user;
    protected readonly page = new OnPage();
    protected readonly waiting = inject(Waiting);
    protected readonly sheet = signal<'more' | 'account' | null>(null);

    constructor() {
        inject(Router).events.subscribe(event => { if (event instanceof NavigationEnd) this.sheet.set(null); });
        // (the page under it does not scroll)
        effect(() => document.body.classList.toggle('mobile-more-open', !!this.sheet()));
    }

    protected toggle(sheet: 'more' | 'account'): void { this.sheet.update(open => open === sheet ? null : sheet); }
}
