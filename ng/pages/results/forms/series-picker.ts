import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { SearchSelect } from '../../../shared/search-select';
import { Tooltip } from '../../../shared/tooltip';
import { Api } from '../../../site/api';
import { RaceDraft, raceKey } from './values';

interface Series { _id: string; name: string; clubRace?: boolean }
interface Candidate extends Series { racetype: string; total: number; match: 'exact' | 'similar'; reason: string; offDistance?: boolean }
interface Listed extends Series { racetype?: { name: string }; total: number; location?: string }
interface Found {
    // The race itself, when it is on the site
    existing: { clubRace?: boolean; series?: Series & { status: 'suggested' | 'confirmed' } | null } | null;
    candidates: Candidate[];
    // Earlier editions that are in no series yet
    newSeries: { name: string; clubRace?: boolean; races: { _id: string; racename: string; racedate: string }[] } | null;
}
// What the server takes as seriesChoice (app/raceSeriesSync.js)
export type SeriesChoice = { seriesId: string } | { none: true; declined: string[] } | { newSeries: { name: string; raceIds: string[] } };

const PAUSE_MS = 400;
const EXPECTED = ['same name', 'same parkrun', 'current suggestion'];

// Which race series a race is an edition of. Adding results, once the race has
// a name and a distance: the likeliest is picked already, unless the race is on
// the site, in a series. Editing a race (edit): where it is now, and nothing is
// chosen until the admin does. Null leaves the site's own suggestion.
//   <app-series-picker [race]="race()" (choice)="seriesChoice = $event" />
@Component({
    selector: 'app-series-picker',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, ReactiveFormsModule, SearchSelect, Tooltip],
    templateUrl: './series-picker.html',
    styleUrl: './series-picker.scss'
})
export class SeriesPicker {
    readonly race = input.required<RaceDraft>();
    readonly edit = input(false);
    readonly choice = output<SeriesChoice | null>();
    // Whether this makes it a club race: it is one already, or every edition of
    // the series is
    readonly club = output<boolean>();

    protected readonly loading = signal(false);
    protected readonly found = signal<Found | null>(null);
    protected readonly all = signal<readonly Listed[]>([]);
    // A series' id, 'new', 'other', 'none', or nothing yet
    protected readonly picked = signal<string | null>(null);
    protected readonly newName = signal('');
    protected readonly other = new FormControl<Listed | null>(null);
    protected readonly nameOf = (series: Listed) => series.name;
    protected readonly idOf = (series: Listed) => series._id;

    protected readonly current = computed(() => this.found()?.existing?.series ?? null);
    protected readonly locked = computed(() => !this.edit() && this.current()?.status === 'confirmed');
    protected readonly chosen = signal<SeriesChoice | null>(null);
    protected readonly confirming = computed(() => {
        const chosen = this.chosen();
        return !!chosen && 'seriesId' in chosen && chosen.seriesId === this.current()?._id;
    });

    private readonly api = inject(Api);
    private readonly key = computed(() => raceKey(this.race()));
    // By the admin, rather than for them
    private touched = false;
    private latest = 0;
    private askedForAll = false;

    constructor() {
        effect(onCleanup => {
            const known = this.key();
            const timer = setTimeout(() => known ? void this.look() : this.forget(), known ? PAUSE_MS : 0);
            onCleanup(() => clearTimeout(timer));
        });
    }

    // Not the usual name or place, and so worth a look
    protected odd({ match, reason }: Candidate): boolean { return match === 'exact' && !EXPECTED.includes(reason); }

    protected pick(key: string): void {
        this.touched = true;
        this.picked.set(key);
        this.tell();
    }
    protected rename(name: string): void {
        this.newName.set(name);
        this.pick('new');
    }

    private forget(): void {
        this.latest++;
        this.loading.set(false);
        this.found.set(null);
        this.picked.set(null);
        this.newName.set('');
        this.other.setValue(null);
        this.tell();
    }

    private async look(): Promise<void> {
        const mine = ++this.latest, race = untracked(this.race);
        this.loading.set(true);
        try {
            // Adding results, the race is found by its details, as saving does:
            // one copied from another result has that race's id even once its
            // date is another
            const found = await this.api.post<Found>('race-series/candidates', { race: this.edit() ? race : { ...race, _id: undefined } });
            if (mine !== this.latest) return;
            this.found.set(found);
            void this.loadAll();
            if (found.newSeries && !this.newName()) this.newName.set(found.newSeries.name);
            if (!this.touched || !this.offered(this.picked(), found)) {
                this.picked.set(this.likeliest(found));
                this.touched = false;
            }
        } catch {
            if (mine !== this.latest) return;
            this.found.set(null);
        }
        this.loading.set(false);
        this.tell();
    }

    // For "Another series"
    private async loadAll(): Promise<void> {
        if (this.askedForAll) return;
        this.askedForAll = true;
        try { this.all.set(await this.api.get<Listed[]>('race-series')); } catch { this.askedForAll = false; }
    }

    private likeliest({ existing, candidates, newSeries }: Found): string | null {
        if (existing?.series) return existing.series._id;
        if (this.edit()) return null;
        return candidates.find(({ match }) => match === 'exact')?._id ?? (newSeries ? 'new' : candidates.length ? 'none' : null);
    }

    private offered(key: string | null, { candidates, newSeries }: Found): boolean {
        if (key === 'other') return !!this.other.value;
        if (key === 'none') return candidates.length > 0 || !!newSeries;
        if (key === 'new') return !!newSeries;
        return candidates.some(({ _id }) => _id === key);
    }

    private tell(): void {
        const found = this.found(), key = this.picked();
        const chosen = !found || !key || this.locked() || this.edit() && !this.touched ? null : this.choiceOf(key, found);
        this.chosen.set(chosen);
        this.choice.emit(chosen);
        this.club.emit(!!found && !!(found.existing?.clubRace || this.seriesOf(key, found)?.clubRace));
    }

    private choiceOf(key: string, { candidates, newSeries }: Found): SeriesChoice | null {
        if (key === 'none') return { none: true, declined: candidates.map(({ _id }) => _id) };
        if (key === 'new') return { newSeries: { name: this.newName(), raceIds: newSeries!.races.map(({ _id }) => _id) } };
        if (key === 'other') return this.other.value && { seriesId: this.other.value._id };
        return { seriesId: key };
    }

    private seriesOf(key: string | null, { existing, candidates, newSeries }: Found): { clubRace?: boolean } | null | undefined {
        if (this.locked()) return existing?.series;
        if (key === 'new') return newSeries;
        if (key === 'other') return this.other.value;
        return candidates.find(({ _id }) => _id === key) ?? (existing?.series?._id === key ? existing?.series : null);
    }
}
