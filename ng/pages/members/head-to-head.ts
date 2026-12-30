import { Member } from '../../shared/members';
import { Race, RaceType, Result } from '../../shared/result';
import { isTimed, milesText } from '../../shared/timed';
import { timeText } from '../../shared/format';
import { yearOf } from './figures';
import { resultsOf } from './member-results';

// A member against each of the others

type Run = Pick<Result, '_id' | 'time' | 'agegrade' | 'ranking' | 'miles'>;
export type Winner = 'first' | 'second' | 'tie';

// By time (at a timed race, by distance first), then by place; or by age grade, then by time. Null when there is
// nothing to compare: an age grade is missing, or they ran it together (a relay).
export function winnerOf(first: Run, second: Run, byAgeGrade: boolean, type?: RaceType): Winner | null {
    if (first._id === second._id) return null;
    const lower = (a: number, b: number): Winner => a < b ? 'first' : a > b ? 'second' : 'tie';
    if (byAgeGrade) {
        if (!first.agegrade || !second.agegrade) return null;
        return first.agegrade === second.agegrade ? lower(first.time, second.time) : lower(second.agegrade, first.agegrade);
    }
    if (isTimed(type) && first.miles !== second.miles) return lower(second.miles || 0, first.miles || 0);
    if (first.time !== second.time) return lower(first.time, second.time);
    const a = first.ranking?.overallrank, b = second.ranking?.overallrank;
    return a && b ? lower(a, b) : 'tie';
}

export interface Opponent extends Member {
    // Races together, and those of them with an age grade for both
    count: number;
    gradedCount: number;
    wins: number;
    losses: number;
    ties: number;
    // Of the races compared, in %
    winRate: number;
}

const ranIn = (memberId: string) => ({ members }: Pick<Result, 'members'>) => !!members?.some(({ _id }) => _id === memberId);

// The years they raced in, latest first
export function yearsRaced(races: readonly Race[], memberId: string): number[] {
    const years = races.filter(({ results }) => results?.some(ranIn(memberId))).map(({ racedate }) => yearOf(racedate));
    return [...new Set(years)].sort((a, b) => b - a);
}

export function opponentsOf(races: readonly Race[], memberId: string, members: readonly Member[], byAgeGrade: boolean): Opponent[] {
    const known = new Map(members.map(member => [member._id, member]));
    const opponents = new Map<string, Opponent>();
    for (const { results = [], racetype } of races) {
        const mine = results.find(ranIn(memberId));
        if (!mine) continue;
        for (const result of results) {
            for (const member of result.members ?? []) {
                if (member._id === memberId) continue;
                const opponent = opponents.get(member._id) ??
                    { ...member, memberStatus: known.get(member._id)?.memberStatus, count: 0, gradedCount: 0, wins: 0, losses: 0, ties: 0, winRate: 0 };
                opponents.set(member._id, opponent);
                opponent.count++;
                const winner = winnerOf(mine, result, byAgeGrade, racetype);
                if (!winner) continue;
                if (byAgeGrade) opponent.gradedCount++;
                opponent[winner === 'first' ? 'wins' : winner === 'second' ? 'losses' : 'ties']++;
            }
        }
    }
    return [...opponents.values()].filter(({ gradedCount }) => !byAgeGrade || gradedCount).map(opponent => {
        const compared = opponent.wins + opponent.losses + opponent.ties;
        return { ...opponent, winRate: compared ? opponent.wins / compared * 100 : 0 };
    });
}

export type OpponentColumn = 'name' | 'count' | 'wins' | 'losses' | 'ties' | 'winRate';

export function sortedOpponents(opponents: readonly Opponent[], by: OpponentColumn, up: boolean): Opponent[] {
    const name = ({ firstname, lastname }: Opponent) => firstname + ' ' + lastname;
    const order = by === 'name' ? (a: Opponent, b: Opponent) => name(a).localeCompare(name(b)) : (a: Opponent, b: Opponent) => a[by] - b[by];
    return [...opponents].sort((a, b) => up ? order(a, b) : order(b, a));
}

// ---- Two members ----

// margin: in %, in hundredths of a second, or in miles at a timed race
export interface SharedRace { race: Race; first: Result; second: Result; winner: Winner; margin: number }

// The races of both, latest first: the first result of each in it
export function sharedRaces(firsts: readonly Result[], seconds: readonly Result[], byAgeGrade: boolean): SharedRace[] {
    const theirs = new Map([...seconds].reverse().map(result => [result.race._id, result]));
    const once = new Map([...firsts].reverse().map(result => [result.race._id, result]));
    return firsts.filter(result => once.get(result.race._id) === result).flatMap(first => {
        const second = theirs.get(first.race._id), winner = second && winnerOf(first, second, byAgeGrade, first.race.racetype);
        if (!winner) return [];
        const margin = winner === 'tie' ? 0 : byAgeGrade ? Math.abs(first.agegrade! - second.agegrade!) :
            isTimed(first.race.racetype) ? Math.abs((first.miles || 0) - (second.miles || 0)) : Math.abs(first.time - second.time);
        return { race: first.race, first, second, winner, margin };
    });
}

export const marginText = ({ race, margin }: SharedRace): string => isTimed(race.racetype) ? milesText(margin) : timeText(margin);

export interface Score { wins: number; losses: number; ties: number }

export const scoreOf = (shared: readonly SharedRace[]): Score => ({
    wins: shared.filter(({ winner }) => winner === 'first').length,
    losses: shared.filter(({ winner }) => winner === 'second').length,
    ties: shared.filter(({ winner }) => winner === 'tie').length
});

// Year by year, the first one first
export function scoreByYear(shared: readonly SharedRace[]): (Score & { year: number })[] {
    const years = [...new Set(shared.map(({ race }) => yearOf(race.racedate)))].sort((a, b) => a - b);
    return years.map(year => ({ year, ...scoreOf(shared.filter(({ race }) => yearOf(race.racedate) === year)) }));
}

export const statesOf = (results: readonly Result[]): number =>
    new Set(results.map(({ race }) => race.location).filter(({ country, state }) => country === 'USA' && state).map(({ state }) => state)).size;
export const countriesOf = (results: readonly Result[]): number => new Set(results.map(({ race }) => race.location?.country)).size;

export { resultsOf };
