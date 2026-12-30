import { Ranking, gapText, ordinalSuffix, timeText } from '../../shared/format';
import { Member } from '../../shared/members';
import { Result } from '../../shared/result';
import { resultsPath } from '../../shared/results-lists';
import { isTimed, milesText } from '../../shared/timed';

// What the page of one result works out from GET /api/results/:id/detail
// (app/resultStanding.js, app/memberRaceCounts.js)

export interface Standing { rank: number; total: number; tied: number }
export interface Stats {
    distanceLabel: string; sex: string; year: number;
    personal: Standing; teamAllTime: Standing; teamYear: Standing; teamGender: Standing; teamGenderYear: Standing;
    teamAgeGroup: Standing & { age: number } | null;
    // improvement: in time, or in miles at a timed race
    previousBest: { _id: string; time: number; miles?: number; racename: string; racedate: string; improvement: number } | null;
}
interface Bucket { start: number; end: number | null; count: number; overflow?: boolean }
export interface Distribution { buckets: Bucket[]; markIndex: number; markTime: number; rank: number; total: number }
export type Population = 'member' | 'gender' | 'all';
interface Count { n: number; of: number }
export interface Edition {
    resultId: string; racename: string; racedate: string; time: number; agegrade?: number | null;
    // At a timed race only
    miles?: number; best?: boolean; current?: boolean; offDistance?: boolean;
}
type Runner = Pick<Member, '_id' | 'firstname' | 'lastname' | 'username'>;
export interface MemberCounts {
    member: Runner;
    counts: {
        overall: Count; surface: Count & { surface: string } | null; distance: Count & { name: string } | null; year: Count & { year: number };
        series: Count & { _id: string; name: string; editions?: Edition[] } | null;
        previous: { resultId: string; racename: string; racedate: string; days: number } | null;
    };
}
export interface Detail {
    result: Result; stats: Stats | null; memberCounts?: MemberCounts[];
    distributions?: Partial<Record<Population, Distribution>> | null; defaultDistribution?: Population;
}

export const place = (n: number): string => n + ordinalSuffix(n);

// ---- Placement in the field ----

export interface Placement { label: string; rank: number; total: number; color: string; width: number; top: string; beat: string }

// Of the other finishers: a win beats them all, however few
const beaten = (rank: number, total: number): number => total <= 1 ? 100 : (total - rank) / (total - 1) * 100;

// Neither is rounded in the runner's favor: only a win reads as 100%
const beatText = (rank: number, total: number): string => (Math.floor(beaten(rank, total) * 10) / 10).toFixed(1) + '%';
function topText(rank: number, total: number): string {
    const top = rank / total * 100;
    return top < 0.1 ? '<0.1%' : (Math.ceil(top * 10) / 10).toFixed(1) + '%';
}

export function placementsOf({ members, ranking }: { members: Pick<Member, 'sex'>[]; ranking?: Ranking }): Placement[] {
    const woman = members[0]?.sex === 'Female', { overallrank, overalltotal, genderrank, gendertotal, agerank, agetotal } = ranking ?? {};
    return [
        { label: 'Overall', rank: overallrank, total: overalltotal, color: '#43ac6a' },
        { label: woman ? 'Women' : 'Men', rank: genderrank, total: gendertotal, color: woman ? '#8E3163' : '#31708f' },
        { label: 'Age group', rank: agerank, total: agetotal, color: '#E99002' }
    ].flatMap(({ label, rank, total, color }) => rank && total && rank > 0 && total > 0 ?
        // (a sliver for the last)
        [{ label, rank, total, color, width: Math.max(2, beaten(rank, total)), top: topText(rank, total), beat: beatText(rank, total) }] : []);
}

// ---- How this time stands ----

export interface StandingRow { rank: string; text: string; aside: string; path: string; secondary: boolean }

const tieText = (tied: number): string => 'tied with ' + tied + ' other' + (tied === 1 ? '' : 's');

// Each opens the list it was ranked in, where the result is at that place:
// same distance, only results that count for standings, best first
export function standingsOf(result: Result, stats: Stats): StandingRow[] {
    const { distanceLabel: distance, year } = stats, woman = stats.sex === 'Female', sex = woman ? 'f' : 'm';
    const list = (filters: object) => resultsPath({ ...sameRaces(result), highlight: result._id, ...filters });
    const row = (standing: Standing, text: string, filters: object, more: Partial<StandingRow> = {}): StandingRow => ({
        rank: (standing.tied ? 'T' : '') + place(standing.rank), text, path: list(filters), secondary: false,
        aside: '(' + standing.total + ' results' + (standing.tied ? ', ' + tieText(standing.tied) : '') + ')', ...more
    });
    const { personal, teamAllTime, teamGender, teamGenderYear, teamYear, teamAgeGroup: aged } = stats;
    const own = row(personal, personal.total > 1 ? (isTimed(result.race.racetype) ? 'farthest ' : 'fastest ') + distance + ' of their ' + personal.total + ' with the team' : 'and only ' + distance + ' with the team',
        { runner: result.members[0].username }, { aside: personal.tied ? '(' + tieText(personal.tied) + ')' : '' });
    const agedText = distance + ' by a ' + (woman ? 'woman' : 'man') + ' aged ' + aged?.age + ' on the team', agedList = { sex, age: aged?.age };
    return [
        own,
        ...woman ? [
            row(teamGender, 'best ' + distance + ' by a woman in team history', { sex }),
            row(teamGenderYear, 'best ' + distance + ' by a woman on the team in ' + year, { sex, year })
        ] : [
            row(teamAllTime, 'best ' + distance + ' in team history', {}),
            row(teamYear, 'best ' + distance + ' on the team in ' + year, { year }),
            row(teamGender, 'best ' + distance + ' among men on the team', { sex })
        ],
        ...aged && aged.total > 1 ? [row(aged, 'best ' + agedText, agedList)] : [],
        ...aged?.total === 1 ? [row(aged, agedText, agedList, { rank: 'only', aside: '', secondary: true })] : [],
        ...woman ? [row(teamAllTime, 'best ' + distance + ' in team history, all members', {}, { secondary: true })] : []
    ];
}

// "0:12 faster than", "2.5 mi short of"
export function againstBest({ improvement, miles }: NonNullable<Stats['previousBest']>): string {
    const gap = Math.abs(improvement), better = improvement > 0;
    return miles ? milesText(gap) + (better ? ' farther than' : ' short of') : timeText(gap) + (better ? ' faster than' : ' off');
}

const sameRaces = ({ race: { racetype } }: Result) =>
    ({ distance: (racetype.name || '').toLowerCase(), surface: (racetype.surface || '').toLowerCase(), eligible: 1, sort: 'time' });

// ---- Every time at this distance ----

type Times = Pick<Detail, 'result' | 'stats' | 'distributions'>;

// Whose times there are enough of, the narrowest first. A man's and the whole
// team's are nearly the same: only women have theirs.
export function populationsOf({ result, stats, distributions }: Times): { key: Population; label: string }[] {
    const has = (key: Population) => !!distributions?.[key];
    return [
        ...has('member') && result.members[0] ? [{ key: 'member' as const, label: result.members[0].firstname }] : [],
        ...has('gender') && stats?.sex === 'Female' ? [{ key: 'gender' as const, label: 'Women' }] : [],
        ...has('all') ? [{ key: 'all' as const, label: 'All members' }] : []
    ];
}

export function timesTexts({ result: { members: [runner] }, stats }: Times, population: Population): { heading: string; subject: string; axis: string } {
    const every = 'very ' + (stats?.distanceLabel ?? ''), name = runner?.firstname;
    const who = population === 'member' ? ' run by ' + (runner ? runner.firstname + ' ' + runner.lastname : 'this runner') :
        ' run by ' + (stats?.sex === 'Female' ? 'women' : 'men') + ' on the team';
    return {
        heading: population === 'all' ? 'Every team ' + (stats?.distanceLabel ?? '') + ' ever run' : 'E' + every + who,
        subject: 'e' + every + (population === 'all' ? ' the team has recorded' : who),
        axis: population !== 'member' ? 'Team results' : !name ? 'Results' : name + (/s$/i.test(name) ? "'" : "'s") + ' results'
    };
}

export const fasterThan = ({ rank, total }: Distribution): string => total ? Math.floor(beaten(rank, total)) + '%' : '0%';

// The list of one bar's results. The first bar also has what is faster, and the
// last everything slower: each is open on that side.
export function barPath({ result, stats }: Times, population: Population, { buckets, markIndex }: Distribution, bar: number): string {
    const { start, end, overflow } = buckets[bar];
    return resultsPath({
        ...sameRaces(result), atleast: bar > 0 ? gapText(start) : null, under: overflow ? null : gapText(end!),
        highlight: bar === markIndex ? result._id : null,
        runner: population === 'member' ? result.members[0].username : null,
        sex: population === 'gender' ? stats?.sex === 'Female' ? 'f' : 'm' : null
    });
}

// ---- The same race through the years ----

// gap: behind the best, in time, or in miles at a timed race
export interface Run extends Edition { year: number; bar?: number; gap?: number }
export interface Year { year: number; runs: Run[]; top: Run | null; agegrade: number | null; current: Run | null; best: boolean }
export interface Years { member: Runner; series: { _id: string; name: string }; runs: Run[]; years: Year[] | null }

export const behindText = ({ gap, miles }: Run): string => miles ? '−' + milesText(gap!) : '+' + timeText(gap!);

// The lower the better: the time, or the miles not run at a timed race
const markOf = ({ time, miles }: Edition): number => miles ? -miles : time;

// For someone who ran it more than once. The bars go from a stub for the
// slowest time to full for the best, so that a few minutes show; none for a run
// of another distance.
export function throughTheYears(memberCounts: readonly MemberCounts[]): Years | null {
    if (memberCounts.length !== 1) return null;
    const [{ member, counts: { series } }] = memberCounts;
    if (!series?.editions || series.editions.length < 2) return null;
    const best = [...series.editions].reverse().find(edition => edition.best), timed = !!best?.miles;
    const compared = ({ offDistance, time, miles }: Edition) => !offDistance && (timed ? !!miles : time > 0);
    const same = series.editions.filter(compared), top = best ? markOf(best) : 0;
    const slowest = same.length ? Math.max(...same.map(markOf)) : 0;
    const runs = series.editions.map((edition): Run => {
        const run = { ...edition, year: new Date(edition.racedate).getUTCFullYear() };
        if (!best || !compared(edition)) return run;
        return { ...run, gap: markOf(edition) - top, bar: slowest > top ? Math.round(15 + 85 * (slowest - markOf(edition)) / (slowest - top)) : 100 };
    }).reverse();
    return { member, series, runs, years: byYear(runs) };
}

// A weekly race, a parkrun: a row for each year, with its best. Null for one
// run at most once a year.
function byYear(runs: readonly Run[]): Year[] | null {
    const years = new Map<number, Run[]>();
    runs.forEach(run => years.set(run.year, [...years.get(run.year) ?? [], run]));
    if (![...years.values()].some(({ length }) => length > 1)) return null;
    return [...years].map(([year, runs]) => ({
        year, runs, best: runs.some(({ best }) => best), current: runs.find(({ current }) => current) ?? null,
        // (the first of equals: they come latest first)
        top: runs.filter(({ offDistance, time }) => !offDistance && time > 0).reduce<Run | null>((top, run) => !top || markOf(run) <= markOf(top) ? run : top, null),
        agegrade: runs.reduce<number | null>((best, { agegrade }) => agegrade && agegrade > (best ?? 0) ? agegrade : best, null)
    }));
}

// ---- What the age grade is worth at other distances ----

export interface Equivalent { distance: string; time: number; best: { _id: string; time: number; race: { racename: string; racedate: string } } | null }
export interface Equivalents { basis: { agegrade: number }; rows: Equivalent[] }

const DISTANCES: Record<string, string> = { 'half marathon': 'Half Marathon', 'marathon': 'Marathon' };
export const distanceName = (name: string): string => DISTANCES[name] ?? name;

// Their best ever against it
export function versus({ time, best }: Equivalent): string {
    const slower = best!.time - time;
    return Math.abs(slower) < 100 ? 'same' : gapText(Math.abs(slower)) + (slower < 0 ? ' faster' : ' slower');
}
