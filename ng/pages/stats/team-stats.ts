import type { Slice } from '../../shared/distance-pie';
import { Member, nameOf } from '../../shared/members';
import { Race, RaceType, Result } from '../../shared/result';
import { milesOf, yearOf } from '../members/figures';
import { distanceOf } from '../members/member-stats';

// The team's statistics, over some of its races (the old StatsService)

const TOP = 10;

type TeamResult = NonNullable<Race['results']>[number];
export interface MemberTotals {
    id: string;
    name: string;
    username: string;
    races: number;
    parkruns: number;
    miles: number;
    milesPerRace: number;
    wins: number;
    avgAgeGrade: number;
    bestAgeGrade: number;
    bestAgeGradeRace: Race | null;
    bestAgeGradeResultId: string | null;
    years: number;
    racesPerYear: number;
    states: number;
    // Outside the US
    otherCountries: number;
    locations: number;
}
export type RaceCounts = Pick<MemberTotals, 'id' | 'name' | 'username' | 'races' | 'parkruns' | 'years' | 'racesPerYear'>;
export interface Turnout { race: Race; members: number }

export interface TeamStats {
    results: number;
    miles: number;
    wins: number;
    turnout: Turnout[];
    mostRaces: MemberTotals[];
    mostMiles: MemberTotals[];
    mostWins: MemberTotals[];
    mostTraveled: MemberTotals[];
    bestAgeGrades: MemberTotals[];
    mostConsistent: MemberTotals[];
}

const cents = (n: number) => Math.round(n * 100) / 100;
const won = ({ ranking }: Pick<Result, 'ranking'>) => ranking?.overallrank === 1 || ranking?.genderrank === 1;
const isParkrun = ({ racename }: Race) => !!racename?.toLowerCase().includes('parkrun');
const milesIn = (race: Race, result: TeamResult) => milesOf({ ...result, race });

export const inYear = (races: readonly Race[], year: number | null): Race[] =>
    year === null ? [...races] : races.filter(({ racedate }) => yearOf(racedate) === year);

export function teamStats(races: readonly Race[]): TeamStats {
    const raced = races.flatMap(race => (race.results ?? []).map(result => ({ race, result })));
    const members = totalsOf(races);
    // Members level on one count stay in the order of the one before it
    const byRaces = members.sort((a, b) => b.races - a.races);
    const byMiles = [...byRaces].sort((a, b) => b.miles - a.miles);
    const byLocations = [...byMiles].sort((a, b) => b.locations - a.locations);
    const byCountries = [...byLocations].sort((a, b) => countriesOf(b) - countriesOf(a));
    return {
        results: raced.length,
        miles: raced.reduce((sum, { race, result }) => sum + milesIn(race, result), 0),
        wins: raced.filter(({ result }) => won(result)).length,
        turnout: races.filter(({ results }) => results?.length)
            .map(race => ({ race, members: new Set(race.results!.flatMap(({ members }) => members.map(({ _id }) => _id))).size }))
            .sort((a, b) => b.members - a.members).slice(0, TOP),
        mostRaces: byRaces.slice(0, TOP),
        mostMiles: byMiles.slice(0, TOP),
        mostWins: byMiles.filter(({ wins }) => wins).sort((a, b) => b.wins - a.wins).slice(0, TOP),
        mostTraveled: byLocations.slice(0, TOP),
        bestAgeGrades: byCountries.filter(({ bestAgeGrade }) => bestAgeGrade > 0).sort((a, b) => b.bestAgeGrade - a.bestAgeGrade).slice(0, TOP),
        mostConsistent: byCountries.filter(({ years }) => years > 1).sort((a, b) => b.racesPerYear - a.racesPerYear).slice(0, TOP)
    };
}

const abroad = new WeakMap<MemberTotals, number>();
const countriesOf = (member: MemberTotals) => abroad.get(member) ?? 0;

function totalsOf(races: readonly Race[]): MemberTotals[] {
    const all = new Map<string, { member: Member; raced: { race: Race; result: TeamResult }[] }>();
    for (const race of races) {
        for (const result of race.results ?? []) {
            for (const member of result.members) {
                const one = all.get(member._id) ?? { member, raced: [] };
                all.set(member._id, one);
                one.raced.push({ race, result });
            }
        }
    }
    return [...all.values()].map(({ member, raced }) => {
        const miles = raced.reduce((sum, { race, result }) => sum + milesIn(race, result), 0);
        const graded = raced.filter(({ result }) => result.agegrade);
        const best = graded.reduce<(typeof graded)[number] | null>((best, one) => best && best.result.agegrade! >= one.result.agegrade! ? best : one, null);
        const years = new Set(raced.map(({ race }) => yearOf(race.racedate))).size;
        const places = raced.map(({ race }) => race.location);
        const countries = new Set(places.map(({ country }) => country));
        const states = new Set(places.filter(({ country, state }) => country === 'USA' && state).map(({ state }) => state)).size;
        const otherCountries = [...countries].filter(country => country && country !== 'USA').length;
        const totals = {
            id: member._id, name: nameOf(member), username: member.username,
            races: raced.length, parkruns: raced.filter(({ race }) => isParkrun(race)).length,
            miles: cents(miles), milesPerRace: cents(miles / raced.length),
            wins: raced.filter(({ result }) => won(result)).length,
            avgAgeGrade: graded.length ? cents(graded.reduce((sum, { result }) => sum + result.agegrade!, 0) / graded.length) : 0,
            bestAgeGrade: cents(best?.result.agegrade ?? 0), bestAgeGradeRace: best?.race ?? null, bestAgeGradeResultId: best?.result._id ?? null,
            years, racesPerYear: cents(raced.length / years),
            states, otherCountries, locations: states + otherCountries
        };
        abroad.set(totals, countries.size);
        return totals;
    });
}

// ---- The races of one kind ----

// All surfaces count, and the track's 5000m and 10000m go with the 5k and 10k
const KINDS: { key: string; label: string; has: (type: RaceType) => boolean }[] = [
    { key: '1 mile', label: '1 mile', has: ({ name }) => name === '1 mile' },
    { key: '5k', label: '5k', has: ({ name }) => name === '5k' || name === '5000m' },
    { key: '10k', label: '10k', has: ({ name }) => name === '10k' || name === '10000m' },
    { key: '10 miles', label: '10 miles', has: ({ name }) => name === '10 miles' },
    { key: 'half', label: 'Half marathon', has: ({ name }) => name === 'Half Marathon' },
    { key: 'marathon', label: 'Marathon', has: ({ name }) => name === 'Marathon' },
    { key: 'ultra', label: 'Ultra', has: ({ surface }) => surface === 'ultra' }
];
export const RACE_KINDS = KINDS.map(({ key, label }) => ({ key, label }));

// Who ran the most of them, and their types as the list of results takes them (?types=)
export function mostRacesOf(races: readonly Race[], kind: string): { members: RaceCounts[]; types: string } {
    const { has } = KINDS.find(({ key }) => key === kind)!;
    const these = races.filter(({ racetype }) => racetype && has(racetype));
    return {
        members: totalsOf(these).sort((a, b) => b.races - a.races).slice(0, TOP),
        types: [...new Set(these.map(({ racetype: { name, surface } }) => (name + '|' + surface).toLowerCase()))].sort().join(',')
    };
}

// The most raced distances, a race counting once whoever ran it
export function distancesRaced(races: readonly Race[]): Slice[] {
    const counts = new Map<string, number>();
    for (const { racetype } of races) counts.set(distanceOf(racetype), (counts.get(distanceOf(racetype)) ?? 0) + 1);
    return [...counts].map(([name, count]) => ({ name, count, percentage: Math.round(count / races.length * 100) }))
        .sort((a, b) => b.count - a.count).slice(0, TOP);
}
