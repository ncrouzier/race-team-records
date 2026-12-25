import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SITE } from '../site/site';
import { START } from '../site/start';
import { Waiting } from '../site/waiting';
import { Tooltip } from '../shared/tooltip';
import { SiteLink } from '../site/site-link';
import { Dropdown, DropdownToggle } from './dropdown';
import { MenuLink, OnPage } from './menu-link';
import { UserAvatar } from './user-avatar';

// The menu of a computer's window; a phone has phone-menu.ts, and every page of
// this one is there too, for the same roles
@Component({
    selector: 'nav[appMainMenu]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Dropdown, DropdownToggle, MenuLink, SiteLink, Tooltip, UserAvatar],
    templateUrl: './main-menu.html',
    styleUrl: './main-menu.scss'
})
export class MainMenu {
    protected readonly user = START.user;
    protected readonly page = new OnPage();
    protected readonly waiting = inject(Waiting);
    private readonly site = inject(SITE);

    protected toIndividualResults(): void { this.site.track('view_switch', { to: 'individual_results', via: 'navbar' }); }
}
