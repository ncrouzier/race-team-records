import type { Slice } from '../../shared/distance-pie';
import { Member } from '../../shared/members';
import { Race, RaceType, Result } from '../../shared/result';
import { Figures, figuresOf, yearOf } from './figures';

// A member's statistics

const DAY_MS = 86400000;

export interface Place { state: string | null; country: string; count: number }
export interface Teammate extends Pick<Member, '_id' | 'firstname' | 'lastname' | 'username'> { count: number }
export interface Streak { weeks: number; races: number; from: string; to: string }
export interface MemberStats extends Figures {
    racesThisYear: number;
    busiestYear: { year: number; races: number } | null;
    // In hundredths of a second
    totalTime: number;
    // Who finished behind, and ahead, over every race; and of those, who of
    // their own sex (behind and ahead) and of the other (ahead)
    beaten: number;
    sameSexBeaten: number;
    beatenBy: number;
    sameSexAhead: number;
    otherSexAhead: number;
    streak: Streak | null;
}

export function statsOf(results: readonly Result[], thisYear: number): MemberStats {
    const perYear = new Map<number, number>();
    for (const { race } of results) perYear.set(yearOf(race.racedate), (perYear.get(yearOf(race.racedate)) ?? 0) + 1);
    // (the first of two years as busy)
    const busiest = [...perYear].sort(([a], [b]) => a - b).reduce<[number, number] | null>((most, one) => most && most[1] >= one[1] ? most : one, null);

    const stats: MemberStats = {
        ...figuresOf(results),
        racesThisYear: perYear.get(thisYear) ?? 0,
        busiestYear: busiest && { year: busiest[0], races: busiest[1] },
        totalTime: results.reduce((sum, { time }) => sum + (time || 0), 0),
        beaten: 0, sameSexBeaten: 0, beatenBy: 0, sameSexAhead: 0, otherSexAhead: 0,
        streak: longestStreak(results)
    };
    for (const { ranking } of results) {
        const { overallrank: overall, overalltotal, genderrank: gender, gendertotal } = ranking ?? {};
        if (overall && overalltotal && overalltotal >= overall) stats.beaten += overalltotal - overall;
        if (gender && gendertotal && gendertotal >= gender) stats.sameSexBeaten += gendertotal - gender;
        if (overall) stats.beatenBy += overall - 1;
        if (gender) stats.sameSexAhead += gender - 1;
        // Never less than none: a few results have a gender place above the overall one
        if (overall && gender) stats.otherSexAhead += Math.max(0, overall - gender);
    }
    return stats;
}

// The most weeks in a row with a race in each. Weeks start on Monday.
export function longestStreak(results: readonly Result[]): Streak | null {
    const weeks = new Map<number, string[]>();
    for (const { race } of results) {
        const week = Math.floor((Math.floor(new Date(race.racedate).getTime() / DAY_MS) + 3) / 7);
        weeks.set(week, [...weeks.get(week) ?? [], race.racedate]);
    }
    // The streak each week is at the end of
    const streaks: Streak[] = [];
    let before = NaN;
    for (const [week, dates] of [...weeks].sort(([a], [b]) => a - b)) {
        dates.sort();
        const last = week === before + 1 ? streaks[streaks.length - 1] : { weeks: 0, races: 0, from: dates[0] };
        streaks.push({ from: last.from, to: dates[dates.length - 1], weeks: last.weeks + 1, races: last.races + dates.length });
        before = week;
    }
    // (the first of two as long)
    return streaks.length ? streaks.reduce((longest, streak) => streak.weeks > longest.weeks ? streak : longest) : null;
}

// Days on the team, over every time they were on it, to today
export function daysOnTeam(dates: readonly { start: string; end?: string | null }[] = [], now = Date.now()): number {
    return dates.reduce((days, { start, end }) => {
        const from = new Date(start).getTime(), to = end ? new Date(end).getTime() : now;
        return days + (start && to > from ? Math.floor((to - from) / DAY_MS) : 0);
    }, 0);
}

// ---- The distances raced, for the pie ----

const RUNNING = ['road', 'track', 'trail', 'ultra'];
const SAME_AS: Record<string, string> = { '5000m': '5k', '10000m': '10k' };
export const OTHER = 'Other';

// Races of any other length, triathlons and swims go together
export const distanceOf = ({ name, surface, isVariable }: RaceType): string =>
    RUNNING.includes(surface) && !isVariable ? SAME_AS[name] ?? name : OTHER;

export function distancesOf(results: readonly Result[]): Slice[] {
    const counts = new Map<string, number>();
    for (const { race } of results) counts.set(distanceOf(race.racetype), (counts.get(distanceOf(race.racetype)) ?? 0) + 1);
    return [...counts].map(([name, count]) => ({ name, count, percentage: Math.round(count / results.length * 100) })).sort((a, b) => b.count - a.count);
}

// ---- Where, and with whom ----

// By state; by country outside the US, whose races have no state
export function placesOf(results: readonly Result[]): Place[] {
    const places = new Map<string, Place>();
    for (const { race: { location: { state, country } } } of results) {
        const place = places.get(state || country) ?? { state, country, count: 0 };
        if (state || country) places.set(state || country, place);
        place.count++;
    }
    return [...places.values()].sort((a, b) => b.count - a.count);
}

// Once for each of their results in a race the member ran too
export function teammatesOf(races: readonly Race[], memberId: string): Teammate[] {
    const mates = new Map<string, Teammate>();
    for (const { results = [] } of races) {
        if (!results.some(({ members }) => members?.some(({ _id }) => _id === memberId))) continue;
        for (const { _id, firstname, lastname, username } of results.flatMap(({ members }) => members ?? [])) {
            if (_id === memberId) continue;
            const mate = mates.get(_id) ?? { _id, firstname, lastname, username, count: 0 };
            mates.set(_id, mate);
            mate.count++;
        }
    }
    return [...mates.values()].sort((a, b) => b.count - a.count);
}

// ---- In words ----

const LEVELS = [{ from: 90, label: 'World class', star: 'ageworld' }, { from: 80, label: 'National class', star: 'agenational' }, { from: 70, label: 'Regional class', star: 'ageregional' }];
export const levelOf = (agegrade: number): { label: string; star: string } =>
    LEVELS.find(({ from }) => agegrade >= from) ?? { label: 'Local class', star: '' };

// "12d 3h 45m 12s", from the first that is not zero
export function longTimeText(hundredths: number): string {
    const seconds = Math.floor(hundredths / 100);
    const parts = [[Math.floor(seconds / 86400), 'd'], [Math.floor(seconds / 3600) % 24, 'h'], [Math.floor(seconds / 60) % 60, 'm'], [seconds % 60, 's']];
    const first = parts.findIndex(([n]) => n);
    return parts.slice(first < 0 ? 3 : first).map(part => part.join('')).join(' ');
}

// ---- Personal bests ----

export const SURFACES = ['road', 'track', 'trail', 'ultra'];

const NO_LENGTH = 1e9;
export interface PersonalBest {
    name: string;
    surface: string;
    // None at a timed race, which has the miles run
    distance?: number | null;
    time: number;
    miles?: number;
    result: { _id?: string; race: Pick<Race, '_id' | 'racename' | 'racedate'> };
}

// Shortest first, then the timed races
export function bestsOn(bests: readonly PersonalBest[] | undefined, surface: string): PersonalBest[] {
    return (bests ?? []).filter(best => best.surface === surface).sort((a, b) => (a.distance || NO_LENGTH) - (b.distance || NO_LENGTH) || a.time - b.time);
}
