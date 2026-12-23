import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Api } from '../site/api';
import { SITE } from '../site/site';
import { Highlight } from './highlight';
import { SearchSelect } from './search-select';

export interface Race {
    _id: string;
    racename: string;
    racedate: string;
    location?: { state?: string; country?: string };
}

const SOON_DAYS = 30, LIMIT = 25;

// Picks one of the races on the site. An empty search lists the latest ones,
// which is where nearly everything is; typing searches all of them by name.
//   <app-race-select [control]="form.controls.race" (picked)="..." />
@Component({
    selector: 'app-race-select',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, Highlight, ReactiveFormsModule, SearchSelect],
    template: `
        <app-search-select [formControl]="control()" [options]="races()" [text]="nameOf" [key]="idOf" keepAll appendToBody style="width: 100%;"
            label="Race" placeholder="Search for a race" (searched)="search($event)" (picked)="picked.emit($event)">
            <ng-template #chosen let-race>{{ race.racename }}
                <small class="text-muted">{{ race.racedate | date:'mediumDate':'UTC' }}</small>
            </ng-template>
            <ng-template #row let-race let-term="term">
                <div><app-highlight [text]="race.racename" [term]="term" /></div>
                <small>{{ race.racedate | date:'mediumDate':'UTC' }}
                    @if (race.location?.state || race.location?.country; as place) {<span> &middot; {{ place }}</span>}
                </small>
            </ng-template>
        </app-search-select>
    `
})
export class RaceSelect {
    readonly control = input.required<FormControl<Race | null>>();
    readonly picked = output<Race>();

    protected readonly races = signal<Race[]>([]);
    protected readonly nameOf = (race: Race) => race.racename;
    protected readonly idOf = (race: Race) => race._id;

    private readonly api = inject(Api);
    private readonly site = inject(SITE);
    private latest = 0;

    protected async search(term: string): Promise<void> {
        const mine = ++this.latest;
        // Escaped: the server makes a pattern of the name
        const filters = term ? { racename: term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }
            : { dateTo: new Date(Date.now() + SOON_DAYS * 86400000).toISOString() };
        try {
            const races = await this.api.get<Race[]>('races', { filters: JSON.stringify(filters), sort: '-racedate', limit: LIMIT });
            // Not the answer to an earlier search that took longer
            if (mine === this.latest) this.races.set(races);
        } catch {
            this.site.notify(false, 'Error while loading the races.');
        }
    }
}
