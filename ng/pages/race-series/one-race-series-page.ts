import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Dialogs } from '../../shared/dialogs';
import { Tooltip } from '../../shared/tooltip';
import { Api, Failure, reason } from '../../site/api';
import { onlyFor } from '../../site/only-for';
import { SITE } from '../../site/site';
import { SiteLink } from '../../site/site-link';
import { Edition, RaceType, Series, SeriesSummary, Ungrouped, toggled } from './series';
import { SeriesSelect } from './series-select';

const SEARCH_DELAY_MS = 300, MOST_FOUND = 30;

// Admins: one race series and its editions
@Component({
    selector: 'app-one-race-series-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, ReactiveFormsModule, SeriesSelect, SiteLink, Tooltip],
    templateUrl: './one-race-series-page.html',
    styleUrl: './one-race-series-page.scss'
})
export class OneRaceSeriesPage implements OnDestroy {
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly site = inject(SITE);
    private readonly id = this.site.param('seriesId')!;
    private readonly path = 'race-series/' + this.id;

    protected readonly series = signal<Series | null>(null);
    protected readonly loadError = signal('');
    protected readonly error = signal('');
    protected readonly saved = signal(false);
    protected readonly raceTypes = signal<RaceType[]>([]);
    protected readonly others = signal<SeriesSummary[]>([]);
    protected readonly selected = signal<ReadonlySet<string>>(new Set());
    protected readonly newName = signal('');
    protected readonly found = signal<Ungrouped | null>(null);
    protected readonly toAdd = signal<ReadonlySet<string>>(new Set());
    protected readonly search = signal('');

    protected readonly details = new FormGroup({
        name: new FormControl('', { nonNullable: true }),
        racetypeId: new FormControl<string | undefined>(undefined, { nonNullable: true })
    });
    protected readonly target = new FormControl<SeriesSummary | null>(null);
    protected readonly targetChosen = toSignal(this.target.valueChanges, { initialValue: null });
    protected readonly source = new FormControl<SeriesSummary | null>(null);
    protected readonly sourceChosen = toSignal(this.source.valueChanges, { initialValue: null });

    private readonly editions = computed(() => this.series()?.races ?? []);
    protected readonly pending = computed(() => this.editions().filter(({ status }) => status === 'suggested').length);
    protected readonly results = computed(() => this.editions().reduce((sum, { results }) => sum + results, 0));
    protected readonly allClub = computed(() => this.editions().length > 0 && this.editions().every(({ race }) => race.clubRace));
    protected readonly racesFound = computed(() => this.found()?.races.slice(0, MOST_FOUND) ?? []);
    protected readonly toggled = toggled;
    private searching?: ReturnType<typeof setTimeout>;
    private latestSearch = 0;

    constructor() {
        onlyFor(['admin'], () => {
            void this.load();
            this.api.get<RaceType[]>('racetypes', { sort: 'meters' }).then(types => this.raceTypes.set(types), () => {});
            this.api.get<SeriesSummary[]>('race-series').then(all => this.others.set(all.filter(({ _id }) => _id !== this.id)), () => {});
        });
    }

    ngOnDestroy(): void { clearTimeout(this.searching); }

    private async load(): Promise<void> {
        try {
            const series = await this.api.get<Series>(this.path);
            this.series.set(series);
            this.details.setValue({ name: series.name, racetypeId: series.racetype?._id });
            this.selected.set(new Set());
        } catch (failure) {
            this.loadError.set((failure as Failure).status === 404 ? 'This series no longer exists.' : 'The series could not be loaded.');
        }
    }

    protected select(event: Event, which: 'all' | 'suggested' | 'none'): void {
        event.preventDefault();
        this.selected.set(new Set(this.editions().filter(({ status }) => which === 'all' || status === which).map(({ race }) => race._id)));
    }

    protected async saveDetails(): Promise<void> {
        this.saved.set(false);
        const { name, racetypeId } = this.details.getRawValue();
        if (await this.change(this.api.put(this.path, { name: name.trim(), racetypeId }), 'The series could not be saved.')) this.saved.set(true);
    }

    protected async confirm(raceIds: Iterable<string>): Promise<void> {
        await this.change(this.api.post(this.path + '/confirm', { raceIds: [...raceIds] }), 'Those races could not be confirmed.');
    }

    protected async confirmPending(): Promise<void> {
        await this.confirm(this.editions().filter(({ status }) => status === 'suggested').map(({ race }) => race._id));
    }

    protected async reject(raceIds: Iterable<string>): Promise<void> {
        await this.change(this.api.post(this.path + '/reject', { raceIds: [...raceIds] }), 'Those races could not be removed.');
    }

    // Saved at once, like off-distance
    protected async setAllClub(event: Event, clubRace: boolean): Promise<void> {
        event.preventDefault();
        await this.setClub({ clubRace });
    }

    protected async setOneClub({ race }: Edition, box: HTMLInputElement): Promise<void> {
        if (!await this.setClub({ clubRace: !race.clubRace, raceIds: [race._id] })) box.checked = !!race.clubRace;
    }

    private setClub(data: object): Promise<boolean> {
        return this.change(this.api.post(this.path + '/club-race', data), 'The club race mark could not be saved.');
    }

    protected async toggleOffDistance({ race, offDistance }: Edition): Promise<void> {
        await this.change(this.api.put(this.path + '/races/' + race._id, { offDistance: !offDistance }), 'That could not be changed.');
    }

    protected async move(to: { name: string } | { targetId: string }): Promise<void> {
        await this.change(this.api.post(this.path + '/move', { raceIds: [...this.selected()], ...to }), 'Those races could not be moved.', () => {
            this.target.setValue(null);
            this.newName.set('');
        });
    }

    protected async mergeIn(): Promise<void> {
        const { _id, name, total } = this.source.value!;
        if (!await this.dialogs.confirm('Merge series', 'Move all ' + total + ' races of "' + name + '" into this series and delete "' + name + '"?')) return;
        await this.change(this.api.post(this.path + '/merge', { sourceId: _id }), 'The series could not be merged.', () => {
            this.source.setValue(null);
            this.others.update(others => others.filter(other => other._id !== _id));
        });
    }

    protected searchFor(text: string): void {
        this.search.set(text);
        clearTimeout(this.searching);
        this.searching = setTimeout(() => void this.findUngrouped(text.trim()), SEARCH_DELAY_MS);
    }

    private async findUngrouped(q: string): Promise<void> {
        const mine = ++this.latestSearch;
        if (!q) return this.found.set(null);
        const found = await this.api.get<Ungrouped>('race-series/ungrouped', { q }).catch(() => null);
        // Not the answer to an earlier search that took longer
        if (found && mine === this.latestSearch) this.found.set(found);
    }

    protected async addSelected(): Promise<void> {
        await this.change(this.api.post(this.path + '/add', { raceIds: [...this.toAdd()] }), 'Those races could not be added.', () => {
            this.search.set('');
            this.found.set(null);
            this.toAdd.set(new Set());
        });
    }

    protected async remove(): Promise<void> {
        if (!await this.dialogs.confirm('Delete series', 'Delete "' + this.series()!.name + '"? Its races stay as they are, just no longer grouped.')) return;
        this.error.set('');
        try {
            await this.api.delete(this.path);
            this.site.go('/race-series?tab=all');
        } catch (failure) {
            this.error.set(reason(failure, 'The series could not be deleted.'));
        }
    }

    // A change that empties the series deletes it: on to where its races went,
    // or back to the list
    private async change(saving: Promise<unknown>, otherwise: string, done: () => void = () => {}): Promise<boolean> {
        this.error.set('');
        try {
            const answer = await saving as { deleted?: boolean; targetId?: string } | null;
            done();
            if (answer?.deleted) this.site.go('/race-series' + (answer.targetId ? '/' + answer.targetId : ''));
            else await this.load();
            return true;
        } catch (failure) {
            this.error.set(reason(failure, otherwise));
            return false;
        }
    }
}
