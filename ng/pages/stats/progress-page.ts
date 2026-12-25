import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { keep, recall } from '../../shared/kept';
import { ownMemberId } from '../../shared/members';
import { Race } from '../../shared/result';
import { SearchSelect } from '../../shared/search-select';
import { Tooltip } from '../../shared/tooltip';
import { Api } from '../../site/api';
import { SITE, USER } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { MeasuredRoute, Route, measured, progressOf } from './progress';
import { RouteMap } from './route-map';
import { ROUTES, RouteChoice } from './routes';
import { yearsSince } from './years';

type Mode = 'races' | 'members';

// How far the miles the team raced in a year take it across the country
@Component({
    selector: 'app-progress-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, DecimalPipe, NgTemplateOutlet, ReactiveFormsModule, RouteMap, SearchSelect, SiteLink, Tooltip],
    templateUrl: './progress-page.html',
    styleUrl: './progress-page.scss'
})
export class ProgressPage {
    private readonly server = inject(Api);
    private readonly site = inject(SITE);
    private readonly user = inject(USER);
    protected readonly own = computed(() => ownMemberId(this.user()));

    protected readonly years = yearsSince();
    protected readonly year = signal(this.years[0]);
    protected readonly yearPicked = new FormControl(this.years[0]);
    protected readonly choices = ROUTES;
    protected readonly choice = signal(ROUTES.find(({ key }) => key === recall('progressMapRouteKey')) ?? ROUTES[0]);
    protected readonly routePicked = new FormControl(this.choice());
    protected readonly routeName = ({ name }: RouteChoice) => name;

    protected readonly loading = signal(true);
    private readonly races = signal<Race[] | null>(null);
    protected readonly route = signal<MeasuredRoute | null>(null);
    private readonly measuredRoutes = new Map<string, MeasuredRoute>();
    protected readonly progress = computed(() => {
        const races = this.races(), route = this.route();
        return races && route && progressOf(races, this.year(), route);
    });

    protected readonly mode = signal<Mode>(recall('progressMapMode') === 'members' ? 'members' : 'races');
    protected readonly byMember = computed(() => this.mode() === 'members');
    protected readonly segments = computed(() => this.progress()?.[this.mode()] ?? []);
    // The latest race first; the members by their miles
    protected readonly rows = computed(() => this.byMember() ? this.segments() : [...this.segments()].reverse());
    protected readonly reached = computed(() => this.progress()?.waypoints.filter(({ reached }) => reached).length ?? 0);
    protected readonly table = signal<'segments' | 'waypoints'>('segments');

    constructor() { void this.load(); }

    protected show(mode: Mode): void {
        this.mode.set(mode);
        this.table.set('segments');
        keep('progressMapMode', mode);
    }

    protected pickRoute(choice: RouteChoice): void {
        this.choice.set(choice);
        keep('progressMapRouteKey', choice.key);
        void this.load();
    }

    protected openRace(race: Race | null): void { if (race) this.site.go('/races/' + race._id); }

    private async load(): Promise<void> {
        const choice = this.choice();
        this.loading.set(true);
        try {
            const [route, races] = await Promise.all([this.routeOf(choice), this.races() ?? this.site.cached('races') as PromiseLike<Race[]>]);
            if (choice !== this.choice()) return;   // (another was picked since)
            this.races.set(races);
            this.route.set(route);
        } catch {
            if (choice !== this.choice()) return;
            this.route.set(null);
            this.site.notify(false, 'The progress map could not be loaded.');
        }
        this.loading.set(false);
    }

    private async routeOf({ key }: RouteChoice): Promise<MeasuredRoute> {
        const route = this.measuredRoutes.get(key) ?? measured(await this.server.get<Route>('/data/routes/' + key + '.json'));
        this.measuredRoutes.set(key, route);
        return route;
    }
}
