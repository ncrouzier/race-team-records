import { Member, ageAt } from '../../shared/members';

// The ages of the members, and their age grades by age

const DAY_MS = 86400000;

export interface TeamMember extends Member {
    membershipDates?: { start: string; end?: string | null }[];
    personalBests?: { result?: { agegrade?: number | null } }[];
}
export type Status = 'current' | 'past' | null;
export const withStatus = (members: readonly TeamMember[], status: Status): TeamMember[] => members.filter(({ memberStatus }) => !status || memberStatus === status);

const agesOf = (members: readonly TeamMember[], now: Date) =>
    members.filter(({ dateofbirth }) => dateofbirth).map(member => ({ member, age: ageAt(member.dateofbirth!, now) }));

// ---- Birthdays ----

export interface Birthday { member: TeamMember; turning: number; days: number }

// The next ones, soonest first
export function birthdays(members: readonly TeamMember[], now: Date, atMost = 5): Birthday[] {
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    return agesOf(members, now).map(({ member, age }) => {
        const born = new Date(member.dateofbirth!);
        const on = (year: number) => Date.UTC(year, born.getUTCMonth(), born.getUTCDate());
        const next = on(now.getUTCFullYear()) < today ? on(now.getUTCFullYear() + 1) : on(now.getUTCFullYear());
        return { member, turning: age + 1, days: (next - today) / DAY_MS };
    }).sort((a, b) => a.days - b.days).slice(0, atMost);
}

// ---- By age ----

// Everyone of an age, or of a few years of ages
export interface AgeGroup {
    from: number;
    label: string;
    count: number;
    // Of those with a personal best: the average of their best age grade, and
    // of the average of each. Null when no one has any.
    best: number | null;
    average: number | null;
    graded: number;
}

const tenth = (n: number) => Math.round(n * 10) / 10;
const mean = (numbers: readonly number[]) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;

export function ageGroups(members: readonly TeamMember[], size: number, now: Date): AgeGroup[] {
    const groups = new Map<number, TeamMember[]>();
    for (const { member, age } of agesOf(members, now)) {
        const from = Math.floor(age / size) * size;
        groups.set(from, [...groups.get(from) ?? [], member]);
    }
    if (!groups.size) return [];
    const first = Math.min(...groups.keys()), last = Math.max(...groups.keys());
    return Array.from({ length: (last - first) / size + 1 }, (_, i) => {
        const from = first + i * size, these = groups.get(from) ?? [];
        const grades = these.map(({ personalBests = [] }) => personalBests.map(({ result }) => result?.agegrade).filter(grade => grade != null)).filter(({ length }) => length);
        return {
            from, label: size === 1 ? String(from) : from + '-' + (from + size - 1), count: these.length, graded: grades.length,
            best: grades.length ? tenth(mean(grades.map(each => Math.max(...each)))) : null,
            average: grades.length ? tenth(mean(grades.map(mean))) : null
        };
    });
}

export function ageSummary(members: readonly TeamMember[], now: Date): { mean: number; median: number } | null {
    const ages = agesOf(members, now).map(({ age }) => age).sort((a, b) => a - b);
    if (!ages.length) return null;
    const middle = Math.floor(ages.length / 2);
    return { mean: tenth(mean(ages)), median: ages.length % 2 ? ages[middle] : (ages[middle - 1] + ages[middle]) / 2 };
}

// ---- The tables ----

// Days on the team, those of two memberships at once counted once
export function daysOnTeam({ membershipDates = [] }: Pick<TeamMember, 'membershipDates'>, now: Date): number {
    const times = membershipDates.filter(({ start }) => start)
        .map(({ start, end }) => ({ from: new Date(start).getTime(), to: Math.min(end ? new Date(end).getTime() : Infinity, now.getTime()) }))
        .filter(({ from, to }) => to > from).sort((a, b) => a.from - b.from);
    let until = -Infinity, total = 0;
    for (const { from, to } of times) {
        total += Math.max(0, to - Math.max(from, until));
        until = Math.max(until, to);
    }
    return Math.round(total / DAY_MS);
}

export type Order<T> = (a: T, b: T) => number;
export const byFirstName: Order<Member> = (a, b) => compare(a.firstname.toUpperCase(), b.firstname.toUpperCase());
// Oldest last: "Age" and "Date of Birth" sort the same way
export const byBirth: Order<Member> = (a, b) => compare(new Date(b.dateofbirth ?? NaN).getTime(), new Date(a.dateofbirth ?? NaN).getTime());
export const by = <T>(value: (row: T) => number | null | undefined): Order<T> => (a, b) => compare(value(a) ?? undefined, value(b) ?? undefined);
const compare = <V extends string | number>(a: V | undefined, b: V | undefined): number => (a! > b! ? 1 : 0) - (a! < b! ? 1 : 0);

// Up, or down; rows that are level are the other way round when going up, as
// the site's lists always had them (sortMembers)
export function ordered<T>(rows: readonly T[], order: Order<T>, down: boolean): T[] {
    const sorted = [...rows].sort((a, b) => order(b, a));
    return down ? sorted : sorted.reverse();
}
