import { signal } from '@angular/core';
import { SiteServices } from '../../site/site';
import { RaceWithResults } from './race';

// Every race with its results (or those of the last 60 days), as this browser keeps them, and again after an
// admin's change: first the races that changed, then all of them, since places
// and records elsewhere may move with it.
export class EveryRace {
    // Null until they are here. Never change anything in them.
    readonly races = signal<readonly RaceWithResults[] | null>(null);
    readonly failed = signal(false);
    private latest = 0;

    constructor(private readonly site: SiteServices, private readonly list: 'races' | 'latestRaces' = 'races') {}

    async load(): Promise<void> {
        const load = ++this.latest;
        this.failed.set(false);
        try {
            const races = await this.site.cached(this.list) as RaceWithResults[];
            if (load === this.latest) this.races.set(races);
        } catch (error) {
            // (those already on screen stay)
            if (!this.races()) this.failed.set(true);
            this.site.reportError(error);
        }
    }

    async refresh(ids: readonly string[]): Promise<void> {
        const changed = await Promise.all([...new Set(ids)].map(async id => ({ id, race: await this.site.race(id, true) as RaceWithResults | null })));
        this.races.update(races => {
            const others = (races ?? []).filter(({ _id }) => !ids.includes(_id));
            const now = changed.flatMap(({ race }) => race?.results?.length ? [race] : []);
            return [...now, ...others].sort((a, b) => a.racedate < b.racedate ? 1 : a.racedate > b.racedate ? -1 : 0);
        });
        await this.load();
    }
}
