import { RaceType, Result } from '../../shared/result';
import { isTimed } from '../../shared/timed';
import { yearOf } from './figures';

// A member's times and age grades at one distance over the years

export interface RacedType extends RaceType { results: number }
export interface Performance { time: number; agegrade: number | null; date: string; racename: string; year: number }
// One point of the chart: its race, or the best of its year (null: none left)
export interface Point { label: string; time: number | null; agegrade: number | null; race?: Performance; indexes: number[] }

const NOT_RUN = ['open water', 'pool', 'other'];

// Those with something to compare, shortest first
export function typesRaced(results: readonly Result[]): RacedType[] {
    const types = new Map<string, RacedType>();
    for (const { race: { racetype } } of results) {
        if (/odd|multisport/i.test(racetype.name) || isTimed(racetype) || NOT_RUN.includes(racetype.surface)) continue;
        const type = types.get(racetype._id) ?? { ...racetype, results: 0 };
        types.set(racetype._id, type);
        type.results++;
    }
    return [...types.values()].sort((a, b) => a.meters - b.meters);
}

// The one raced most: of two raced as much, the longer
export const mostRaced = (types: readonly RacedType[]): RacedType | null =>
    types.reduce<RacedType | null>((most, type) => most && most.results > type.results ? most : type, null);

export function performancesAt(results: readonly Result[], typeId: string): Performance[] {
    return results.filter(({ race, time }) => race.racetype._id === typeId && time > 0)
        .map(({ race, time, agegrade }) => ({ time, agegrade: agegrade || null, date: race.racedate, racename: race.racename, year: yearOf(race.racedate) }))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}

// hidden: performances taken off the chart, by their place in the list
export function pointsOf(performances: readonly Performance[], bestOnly: boolean, hidden: ReadonlySet<number>): Point[] {
    const all = performances.map((race, index) => ({ race, index }));
    if (!bestOnly) {
        // The year, under its first race
        const seen = new Set<number>();
        return all.filter(({ index }) => !hidden.has(index)).map(({ race, index }) => {
            const label = seen.has(race.year) ? '' : String(race.year);
            seen.add(race.year);
            return { label, time: race.time, agegrade: race.agegrade, race, indexes: [index] };
        });
    }
    return [...new Set(performances.map(({ year }) => year))].map(year => {
        const ofYear = all.filter(({ race }) => race.year === year);
        const shown = ofYear.filter(({ index }) => !hidden.has(index)).map(({ race }) => race);
        const grades = shown.flatMap(({ agegrade }) => agegrade ?? []);
        return {
            label: String(year), indexes: ofYear.map(({ index }) => index),
            time: shown.length ? Math.min(...shown.map(({ time }) => time)) : null,
            agegrade: grades.length ? Math.max(...grades) : null
        };
    });
}
