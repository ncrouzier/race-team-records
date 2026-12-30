import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Dialogs } from '../../shared/dialogs';
import { durationText } from '../../shared/timed';
import { Api } from '../../site/api';
import { SITE, USER } from '../../site/site';
import { RaceType, RaceTypeFields } from './race-type';
import { RaceTypeDialog } from './race-type-dialog';

const DIALOG = { size: null, className: 'race-type-window' };

@Component({
    selector: 'app-race-types-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DecimalPipe],
    templateUrl: './race-types-page.html',
    styleUrl: './race-types-page.scss'
})
export class RaceTypesPage {
    private readonly api = inject(Api);
    private readonly dialogs = inject(Dialogs);
    private readonly site = inject(SITE);
    private readonly user = inject(USER);

    private readonly loaded = signal<RaceType[] | null>(null);

    protected readonly isAdmin = computed(() => this.user()?.role === 'admin');
    // Shortest first; those with no distance last
    protected readonly raceTypes = computed(() =>
        [...this.loaded() ?? []].sort((a, b) => Number(a.meters ?? Infinity) === Number(b.meters ?? Infinity) ? 0 : Number(a.meters ?? Infinity) - Number(b.meters ?? Infinity)));
    // Nothing until the list is there, rather than a 0
    protected readonly count = computed(() => this.loaded()?.length);
    protected readonly ageGraded = computed(() => this.raceTypes().filter(type => type.hasAgeGradedInfo === true).length);
    // Most used first
    protected readonly surfaces = computed(() => {
        const counts = new Map<string, number>();
        for (const { surface } of this.loaded() ?? []) {
            if (surface) counts.set(surface, (counts.get(surface) ?? 0) + 1);
        }
        return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
    });

    constructor() {
        this.api.get<RaceType[]>('racetypes', { sort: 'meters' }).then(types => this.loaded.set(types), () => {
            this.site.notify(false, 'Error while loading race types.');
        });
    }

    protected readonly durationText = durationText;
    protected surfaceClass(surface: string | undefined): string {
        return surface ? 'surface-' + surface.toLowerCase().replace(/\s+/g, '-') : '';
    }

    protected async add(): Promise<void> {
        const fields = await this.dialogs.open<RaceTypeFields, RaceTypeDialog>(RaceTypeDialog, {}, DIALOG);
        if (!fields) return;
        try {
            const created = await this.api.post<RaceType>('racetypes', fields);
            this.loaded.update(types => [...types ?? [], created]);
        } catch {
            this.site.notify(false, 'Error while creating race type.');
        }
    }

    protected async edit(raceType: RaceType): Promise<void> {
        const fields = await this.dialogs.open<RaceTypeFields, RaceTypeDialog>(RaceTypeDialog, { raceType }, DIALOG);
        if (!fields) return;
        try {
            await this.api.put('racetypes/' + raceType._id, fields);
            // (typed in text fields: numbers again, to sort by)
            const number = (value: unknown) => value === null || value === undefined ? null : Number(value);
            const saved = { ...raceType, ...fields, meters: number(fields.meters), miles: number(fields.miles) };
            this.loaded.update(types => (types ?? []).map(type => type._id === saved._id ? saved : type));
        } catch {
            this.site.notify(false, 'Error while saving race type.');
        }
    }

    protected async remove(raceType: RaceType): Promise<void> {
        if (!await this.dialogs.confirm('Remove RaceType?', 'Are you sure you want to remove this racetype?')) return;
        try {
            await this.api.delete('racetypes/' + raceType._id);
            this.loaded.update(types => (types ?? []).filter(type => type._id !== raceType._id));
        } catch {
            this.site.notify(false, 'Error while removing race type.');
        }
    }
}
