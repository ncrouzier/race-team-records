import { paceText, timeText } from '../../shared/format';
import { nameOf } from '../../shared/members';
import { Race, RaceType, Result } from '../../shared/result';

// The results a member ran in, latest first
export function resultsOf(races: readonly Race[], memberId: string): Result[] {
    return races.flatMap(race => (race.results ?? []).filter(({ members }) => members?.some(({ _id }) => _id === memberId))
        .map(result => ({ ...result, race })))
        .sort((a, b) => new Date(b.race.racedate).getTime() - new Date(a.race.racedate).getTime());
}

// The race types among them, shortest first
export function typesOf(results: readonly Result[]): RaceType[] {
    return [...new Map(results.map(({ race }) => [race.racetype._id, race.racetype])).values()].sort((a, b) => a.meters - b.meters);
}

// Found by the race's name, distance or surface, by a runner, by the start of
// a time, or by a pace (resultSuperFilter)
export function matching(results: readonly Result[], query: string, type: RaceType | null): Result[] {
    const wanted = query.trim().toLowerCase();
    return results.filter(({ race, members, time }) => {
        if (type && race.racetype._id !== type._id) return false;
        return !wanted ||
            [race.racename, race.racetype.name, race.racetype.surface, ...members.map(member => nameOf(member) + ', '), paceText(time, race.racetype.miles)]
                .some(text => text.toLowerCase().includes(wanted)) ||
            timeText(time).startsWith(wanted);
    });
}

// ---- Sorting: on a second click, the other way ----

export type Column = 'date' | 'pace' | 'time' | 'agegrade';
export interface Sort { by: Column; up: boolean }

export const sortOn = (sort: Sort, by: Column): Sort => ({ by, up: sort.by === by ? !sort.up : true });

const pace = ({ time, race }: Result) => time / race.racetype.miles;
const compare = (a: string | number, b: string | number) => a < b ? -1 : a > b ? 1 : 0;
const ORDERS: Record<Column, (a: Result, b: Result) => number> = {
    date: (a, b) => compare(a.race.racedate, b.race.racedate) || (a.race.order ?? 0) - (b.race.order ?? 0) ||
        compare(a.race.racename, b.race.racename) || a.time - b.time,
    pace: (a, b) => compare(pace(a), pace(b)),
    time: (a, b) => a.time - b.time,
    agegrade: (a, b) => a.agegrade! - b.agegrade!
};
// Last, whichever way: there is nothing to compare
const LACKS: Partial<Record<Column, (result: Result) => boolean>> = {
    pace: ({ race }) => !!race.isMultisport,
    agegrade: ({ agegrade }) => agegrade == null
};

export function sorted(results: readonly Result[], { by, up }: Sort): Result[] {
    const lacks = LACKS[by] ?? (() => false), order = ORDERS[by];
    return [...results].sort((a, b) => Number(lacks(a)) - Number(lacks(b)) || (lacks(a) ? 0 : up ? order(a, b) : order(b, a)));
}

// ---- What a row shows ----

const SPORTS: Record<string, string> = { swim: '🏊', bike: '🚴', run: '🏃' };

// (resultSportIcons)
export function sportsOf({ race, legs }: Result): { icon: string; title: string }[] {
    if (race.isMultisport) {
        return (legs ?? []).filter(({ legType }) => SPORTS[legType]).map(({ legType, distanceName }) => ({ icon: SPORTS[legType], title: legType + ' (' + distanceName + ')' }));
    }
    const sport = race.racetype.name === 'Swim' ? 'swim' : race.racetype.name === 'Cycling' ? 'bike' : null;
    return sport ? [{ icon: SPORTS[sport], title: sport }] : [];
}
