import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, afterNextRender, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GuardsCheckEnd, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { TabRow } from '../shared/tab-row';
import { Navigation, placeOf } from '../site/navigation';
import { USER } from '../site/site';
import { MenuLink } from './menu-link';
import { StatsSwipe } from './stats-swipe';

// Around the Stats pages: their row of tabs stays while the pages under it
// change; on a phone the page follows a sideways swipe to the next tab. Laid
// out to match the top of a page's .jumbotron, which goes on under it.
@Component({
    selector: 'stats-frame',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MenuLink, RouterOutlet, TabRow],
    template: `
        <div class="stats-shell" #shell>
            <ul class="nav nav-tabs" appTabRow #row>
                @for (tab of tabs; track tab.name) {
                    @if (!tab.team || user()?.role === 'admin' || user()?.role === 'captain') {
                        <li role="presentation" class="nav-item">
                            <a class="nav-link" [class.active]="place()?.name === tab.name" [menuLink]="tab.name"><i [class]="tab.icon + ' nav-tab-icon'" aria-hidden="true"></i>{{ tab.text }}</a>
                        </li>
                    }
                }
            </ul>
            <!-- A box that stays, for the swipe: the page inside is another each time -->
            <div class="stats-view" #slot><router-outlet /></div>
        </div>
    `,
    styleUrl: './stats-frame.scss'
})
export class StatsFrame implements OnDestroy {
    protected readonly user = inject(USER);
    protected readonly place = inject(Navigation).place;
    protected readonly tabs = [
        { name: '/stats/team', icon: 'fa fa-bar-chart', text: 'Racing Stats' },
        { name: '/stats/volunteering', icon: 'fa fa-heart', text: 'Volunteering Stats' },
        { name: '/stats/us-map', icon: 'nav-tab-icon-usa', text: 'US Races Map' },
        { name: '/stats/world-map', icon: 'fa fa-globe', text: 'World Races Map' },
        { name: '/stats/progress-map', icon: 'fa fa-road', text: 'Progress Map' },
        { name: '/stats/year-in-review', icon: 'fa fa-star', text: 'Year in Review' },
        { name: '/stats/awards', icon: 'fa fa-trophy', text: 'Awards' },
        // For admins and captains
        { name: '/stats/participation', icon: 'fa fa-line-chart', text: 'Participation Stats', team: true },
        { name: '/stats/members', icon: 'fa fa-users', text: 'Team Members Stats', team: true }
    ];

    private readonly shell = viewChild.required<ElementRef<HTMLElement>>('shell');
    private readonly row = viewChild.required<ElementRef<HTMLElement>>('row');
    private readonly arrows = viewChild.required(TabRow);
    private readonly slot = viewChild.required<ElementRef<HTMLElement>>('slot');
    private swipe: StatsSwipe | null = null;

    constructor() {
        const router = inject(Router);
        afterNextRender(() => {
            this.swipe = new StatsSwipe(this.shell().nativeElement, this.row().nativeElement, this.slot().nativeElement,
                (tab, smooth) => this.arrows().center(tab, smooth), () => this.place()?.name ?? '');
        });
        router.events.pipe(takeUntilDestroyed()).subscribe(event => {
            // The page being left is still there, and where one goes is known
            if (event instanceof GuardsCheckEnd && event.shouldActivate) this.swipe?.leaving(placeOf(event.state.root)?.name ?? '');
            else if (event instanceof NavigationEnd) this.swipe?.arrived();
        });
    }

    ngOnDestroy(): void { this.swipe?.stop(); }
}
