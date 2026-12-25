import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Banner } from '../site/banner';
import { Lists, Row } from '../site/data/lists';
import { Requests } from '../site/requests';
import { SiteLink } from '../site/site-link';
import { START } from '../site/start';
import { Birthdays } from './birthdays';
import { Dropdown, DropdownToggle } from './dropdown';
import { MainMenu } from './main-menu';
import { MenuLink } from './menu-link';
import { PhoneMenu } from './phone-menu';

// What is around the pages: the banner, today's birthdays, the menus, the footer
@Component({
    selector: 'site-frame',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Birthdays, Dropdown, DropdownToggle, MainMenu, MenuLink, PhoneMenu, RouterOutlet, SiteLink],
    templateUrl: './frame.html',
    styleUrl: './frame.scss'
})
export class SiteFrame {
    protected readonly banner = inject(Banner).shown;
    protected readonly picture = computed(() => { const banner = this.banner(); return banner && 'url("' + banner.url + '")'; });
    protected readonly birthdays = signal<readonly Row[]>([]);

    protected readonly version = START.version;
    // When, on the visitor's own clock
    protected readonly built = isNaN(Date.parse(START.built)) ? null : 'built: ' + new Date(START.built).toLocaleString();

    constructor() {
        // In advance, for the pages that show them: the first one opened is then
        // as quick as the others
        const lists = inject(Lists);
        lists.allRaces().catch(() => {});
        lists.members().catch(() => {});

        // (by day and month only. Asked on each visit: a new day is a new question.)
        inject(Requests).get<Row[]>('/api/members', {
            'filters[dateofbirth]': new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
            'filters[memberStatus]': 'current',
            sort: 'dateofbirth'
        }).then(members => this.birthdays.set(members), () => {});
    }
}
