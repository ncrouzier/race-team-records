import { ordinalSuffix } from '../../shared/format';
import { Member } from '../../shared/members';

// A year of a member's or the team's, as the server works it out
// (app/yearInReview.js), and what a member picks for its share image

type Named = Pick<Member, '_id' | 'username' | 'firstname' | 'lastname'> & { name: string };
interface Ran { resultId: string; racename: string; racedate: string }
interface Code { code: string; name: string }

export type PlaceKind = 'overall' | 'gender' | 'age';
export interface RaceChoice extends Ran { time: number; miles?: number; places: Partial<Record<PlaceKind, { rank: number; total?: number | null }>> }
export interface Fact { key: string; label: string; text: string }
export interface Food { key: string; label: string; count: number; text: string }

export interface Year {
    year: number;
    partial?: boolean;
    totals: {
        races: number; miles: number; time: number; newPlaces: string[]; states: Code[]; countries: Code[];
        results: number; runners: number; newMembers: number; returning: number; pbs: number;
    };
    months: number[];
    busiestMonth: { month: string; index: number; count: number } | null;
    // miles: the distance run, at a timed race only
    teamRecords: (Ran & { text: string; time: number; miles?: number; names?: string })[];
    ranking: { wins: number; overallPodiums: number; genderPodiums: number; ageWins: number };
    lastYear: { races?: number; results?: number; runners?: number; miles?: number; bestAgeGrade?: number | null } | null;
    years?: number[];
    fun: {
        miles?: { count: number; text: string } | null;
        fastestPace?: { pace: number; resultId: string; racename: string; distance: string } | null;
        stats?: Fact[]; stat?: Fact | null; raceChoices?: RaceChoice[]; bestRace?: { resultId: string; place: PlaceKind } | null;
        mostRaces?: { name: string; username: string; races: number; others: string[] } | null;
        ace?: { name: string; username: string; agegrade: number } | null;
        turnout?: { racename: string; raceId: string; runners: number } | null;
    };
}
export interface MemberYear extends Year {
    member: Member & { hasPhoto?: boolean };
    firstYear?: boolean;
    volunteerJobs?: number;
    foods?: Food[];
    awards: { name: string; text?: string }[];
    bestAgeGrade: { agegrade: number; resultId: string; racename: string; distance: string } | null;
    pbs: (Ran & { distance: string; time: number; miles?: number })[];
    milestones: { count: number; resultId: string; racename: string }[];
    birthdayRaces: { resultId: string; racename: string }[];
    mostRun?: { name: string; count: number } | null;
    longest?: { resultId: string; racename: string } | null;
    teammates: (Named & { count: number })[];
}
export interface TeamYear extends Year {
    joined: { new: Named[]; returning: Named[] };
    leaders: Record<'races' | 'miles' | 'pbs' | 'agegrade', (Named & { value: number })[]>;
    volunteer: { jobs: number; volunteers: number };
    biggestTurnouts: { raceId: string; racename: string; racedate: string; runners: number }[];
}

// When none is asked for: in January and February, the one just finished
export const defaultYear = (now = new Date()): number => now.getFullYear() - (now.getMonth() < 2 ? 1 : 0);

// "4h 12m"; whole hours past a day of racing
export function hoursText(hundredths: number): string {
    const minutes = Math.round((hundredths || 0) / 6000), hours = Math.floor(minutes / 60);
    return hours >= 24 ? hours + 'h' : (hours ? hours + 'h ' : '') + minutes % 60 + 'm';
}

// "+3 vs 2025", or nothing when it is the same or there was none
export function changeText(now: number, before: number | null | undefined, year: number): string {
    const change = before == null ? 0 : Math.round(now - before);
    return change ? (change > 0 ? '+' : '−') + Math.abs(change).toLocaleString('en-US') + ' vs ' + (year - 1) : '';
}

// "6:12/mi", of seconds per mile
export function perMile(seconds: number): string {
    const whole = Math.round(seconds || 0);
    return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0') + '/mi';
}

// The states, and the countries other than the US
export const placesIn = ({ totals: { states, countries } }: Year): number => states.length + countries.filter(({ code }) => code !== 'USA').length;

export const hasHighlights = (year: MemberYear): boolean =>
    !!(year.bestAgeGrade || year.pbs.length || year.teamRecords.length || year.milestones.length || year.awards.length || year.birthdayRaces.length ||
        year.ranking.overallPodiums || year.ranking.genderPodiums || year.ranking.ageWins || year.totals.newPlaces.length || year.firstYear);

// "New: Ann Runner", then "Returning: ..." on a line of its own
export function joinedText({ joined }: TeamYear): string {
    const line = (what: string, members: Named[]) => members.length ? [what + ': ' + members.map(({ name }) => name).join(', ')] : [];
    return [...line('New', joined.new), ...line('Returning', joined.returning)].join('\n');
}

// ---- The share image's picks ----
// In the address too (?race=&place=&food=&stat=&bg=), so that a link shared
// after picking previews the same image: only those other than the best guess.

export const PLACES: { kind: PlaceKind; label: string }[] = [{ kind: 'overall', label: 'Overall' }, { kind: 'gender', label: 'Gender' }, { kind: 'age', label: 'Age group' }];
export type Background = 'calendar' | 'photo' | 'plain';
const DEFAULT_FOOD = 'poptart', DEFAULT_BACKGROUND = 'calendar';

export interface Picks { race: string | null; place: PlaceKind | null; food: string; stat: string | null; bg: Background }
export type PickParams = Record<keyof Picks, string | null>;

export const raceOf = (year: Year, resultId: string | null): RaceChoice | null => year.fun.raceChoices?.find(race => race.resultId === resultId) ?? null;

// The place shown for a race: the one wanted if it has it, or its best
function placeFor(year: Year, race: RaceChoice | null, wanted: string | null): PlaceKind | null {
    if (!race) return null;
    if (wanted && race.places[wanted as PlaceKind]) return wanted as PlaceKind;
    const guess = year.fun.bestRace;
    return guess?.resultId === race.resultId ? guess.place : PLACES.find(({ kind }) => race.places[kind])?.kind ?? null;
}

// From the address, where what it says is there to pick
export function picksOf(year: MemberYear, asked: (name: keyof Picks) => string | null): Picks {
    const race = raceOf(year, asked('race')) ?? raceOf(year, year.fun.bestRace?.resultId ?? null);
    const food = asked('food'), stat = asked('stat'), bg = asked('bg');
    return {
        race: race?.resultId ?? null,
        place: placeFor(year, race, asked('place')),
        food: year.foods?.some(({ key }) => key === food) ? food! : DEFAULT_FOOD,
        stat: year.fun.stats?.some(({ key }) => key === stat) ? stat : year.fun.stat?.key ?? null,
        bg: (bg === 'photo' && year.member.hasPhoto) || bg === 'plain' ? bg : DEFAULT_BACKGROUND
    };
}

export const withRace = (year: MemberYear, picks: Picks, resultId: string): Picks => ({ ...picks, race: resultId, place: placeFor(year, raceOf(year, resultId), picks.place) });

export function paramsOf(year: MemberYear, { race, place, food, stat, bg }: Picks): PickParams {
    const guess = year.fun.bestRace, otherRace = race && race !== guess?.resultId ? race : null;
    return {
        race: otherRace,
        place: place && (otherRace || place !== guess?.place) ? place : null,
        food: food !== DEFAULT_FOOD ? food : null,
        stat: stat && stat !== year.fun.stat?.key ? stat : null,
        bg: bg !== DEFAULT_BACKGROUND ? bg : null
    };
}

export function queryOf(params: Partial<PickParams>): string {
    const query = Object.entries(params).filter(([, value]) => value).map(([name, value]) => name + '=' + encodeURIComponent(value!)).join('&');
    return query && '?' + query;
}

// "1st of 230 women", "2nd of 412 overall", "1st in age group"
export function placeText(year: MemberYear, { race, place }: Picks): string {
    const placed = place && raceOf(year, race)?.places[place];
    if (!placed) return '';
    const { sex } = year.member;
    const among = place === 'overall' ? 'overall' : place === 'age' ? 'in age group' : sex === 'Female' ? 'women' : sex === 'Male' ? 'men' : 'in gender';
    return placed.rank + ordinalSuffix(placed.rank) + (placed.total ? ' of ' + placed.total.toLocaleString('en-US') : '') + ' ' + among;
}
