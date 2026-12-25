import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { countryFlag, countryName, stateFlag, stateName } from '../../shared/flags';
import { nameOf } from '../../shared/members';
import { Race } from '../../shared/result';
import { racesPath } from '../../shared/results-lists';
import { SearchSelect } from '../../shared/search-select';
import { Tooltip } from '../../shared/tooltip';
import { Api } from '../../site/api';
import { SITE } from '../../site/site';
import { PlaceCount, PlaceKind, Traveler, placeWord, teamPlaces, travelers } from './places';
import { RaceMap } from './race-map';

// Where the team raced, or one member: on a map, and in a table
@Component({
    selector: 'app-place-map',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RaceMap, ReactiveFormsModule, SearchSelect, Tooltip],
    template: `
        <div class="jumbotron racing-stats-page map-stats-page">

            <!-- One member's map: members with the most places first -->
            <div class="member-card map-picker-card">
                <span class="map-picker-label">Map for</span>
                <app-search-select class="stats-year-select map-member-select" [formControl]="picked" [options]="members()" [text]="nameOf" [key]="idOf"
                    label="Member" placeholder="The whole team (pick a member)" (picked)="member.set($event)">
                    <ng-template #row let-member>
                        <div class="map-member-choice">
                            <strong>{{ nameOf(member) }}</strong>
                            <small>{{ placesText(member) }}</small>
                        </div>
                    </ng-template>
                </app-search-select>
                @if (member(); as member) {
                    <span class="member-results-count">{{ placesText(member) }}</span>
                    <button type="button" class="mcrrc-btn map-picker-reset" (click)="showTeam()">
                        <i class="fa fa-users"></i> Whole team
                    </button>
                }
            </div>

            <div class="member-card map-card">
                <div [appRaceMap]="kind()" [counts]="member()?.places ?? team()" [runner]="member()?.username ?? null" style="min-height:700px;"></div>
            </div>
            <div class="row text-left" style="margin-top: 20px;">
                <div class="col-md-8 col-md-offset-2">
                    <div class="panel panel-default">
                        <div class="panel-heading">
                            <h4><i class="fa" [class.fa-list]="kind() === 'state'" [class.fa-globe]="kind() === 'country'"></i> {{ title() }}</h4>
                        </div>
                        <div class="panel-body">
                            <table class="table member-table">
                                <thead>
                                    <tr>
                                        <th style="width:30px;">#</th>
                                        <th>{{ kind() === 'state' ? 'State' : 'Country' }}</th>
                                        <th style="width:100px;"># Races</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    @for (place of places(); track place.code) {
                                        <tr>
                                            <td>{{ $index + 1 }}</td>
                                            <td>@if (kind() === 'country') {<span style="font-size: 16px;">{{ place.flag }}</span>}
                                                @else if (place.flag) {<img #flag [src]="place.flag" alt="State flag" style="width: 20px; height: 15px;" (error)="flag.style.display = 'none'">}
                                                {{ place.name }} ({{ place.code }})</td>
                                            <td><a class="hoverhandandunderline" side="left" [appTooltip]="'View all results in ' + place.name" (click)="open(place)">{{ place.count }}</a></td>
                                        </tr>
                                    }
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `,
    styleUrl: './place-map-page.scss'
})
export class PlaceMap implements OnInit {
    readonly kind = input.required<PlaceKind>();

    private readonly server = inject(Api);
    private readonly site = inject(SITE);

    private readonly races = signal<Race[]>([]);
    // The server's own count, sooner there than every race
    protected readonly team = signal<PlaceCount[] | null>(null);
    protected readonly members = computed(() => travelers(this.races(), this.kind(), this.named()));
    protected readonly picked = new FormControl<Traveler | null>(null);
    protected readonly member = signal<Traveler | null>(null);

    private readonly named = computed(() => this.kind() === 'state' ? stateName : countryName);
    protected readonly places = computed(() => (this.member()?.places ?? teamPlaces(this.races(), this.kind())).map(place => ({
        ...place, name: this.named()(place.code), flag: this.kind() === 'state' ? stateFlag(place.code) : countryFlag(place.code)
    })));
    protected readonly title = computed(() => {
        const member = this.member(), many = placeWord(this.kind(), 2);
        return member ? member.firstname + "'s " + many : (this.kind() === 'state' ? 'States' : 'Countries') + ' with Races';
    });

    protected readonly nameOf = nameOf;
    protected readonly idOf = ({ _id }: Traveler) => _id;
    protected readonly placesText = ({ places, races }: Traveler) =>
        places.length + ' ' + placeWord(this.kind(), places.length) + ' · ' + races + ' race' + (races === 1 ? '' : 's');

    ngOnInit(): void {
        void this.loadTeam();
        void this.loadRaces();
    }

    protected showTeam(): void {
        this.picked.setValue(null);
        this.member.set(null);
    }

    protected open({ code }: PlaceCount): void {
        this.site.track('stats_drilldown', { panel: this.kind() === 'state' ? 'us_map_state' : 'world_map_country', value: code });
        this.site.go(racesPath({ [this.kind()]: code, runner: this.member()?.username }));
    }

    private async loadTeam(): Promise<void> {
        try {
            const counts = await this.server.get<[string, number][]>('locations', { type: this.kind() });
            this.team.set(counts.map(([code, count]) => ({ code, count })));
        } catch (error) {
            this.site.reportError(error);
        }
    }

    private async loadRaces(): Promise<void> {
        try {
            this.races.set(await this.site.cached('races') as Race[]);
        } catch {
            this.site.notify(false, 'The races could not be loaded.');
        }
    }
}

@Component({ selector: 'app-us-map-page', changeDetection: ChangeDetectionStrategy.OnPush, imports: [PlaceMap], template: '<app-place-map kind="state" />' })
export class UsMapPage {}

@Component({ selector: 'app-world-map-page', changeDetection: ChangeDetectionStrategy.OnPush, imports: [PlaceMap], template: '<app-place-map kind="country" />' })
export class WorldMapPage {}
