import { Member } from '../../shared/members';

// What a member is judged on for a year (config/teamRequirements.js)
export interface Standard {
    key: string;
    minAgeGrade: number;
    minQualifying: number;
    minLong: number;
}

interface Evaluation {
    raceCount: number;
    maxAgeGrade: number;
    qualifyingCount: number;
    standardRules: Standard;
    meetsRaces: boolean;
    meetsAgeGrade: boolean;
    meetsLong: boolean;
    meetsAll: boolean;
    inTransition: boolean;
    // How they do on the standard they face next year
    next: { firstYear: number; standardRules: Standard; qualifyingCount: number; meetsAgeGrade: boolean; meetsLong: boolean } | null;
}

// Results good enough for a standard, and how many of them are long enough
export interface Counts { qualifyingCount: number; longQualifyingCount: number }

export interface Rules {
    minRaceCount: number;
    legacyLastYearForExisting: number;
    standardFor(year: number, member: TeamMember | null): Standard;
    countFor(results: object[], standard: Standard): Counts;
    meetsStandard(counts: Counts, standard: Standard): boolean;
    describe(standard: Standard): string;
    standardsInYear(year: number): { who: string | null; standard: Standard }[];
    evaluate(results: object[], member: TeamMember, year: number): Evaluation;
    resultFacts(result: object, race: object): object;
    qualifyingFilter(standard: Standard): { agmin: string; minmi: string | null };
}

export type TeamMember = Member & { membershipDates?: { start: string; end?: string | null }[] };

export interface RaceWithResults {
    racedate: string;
    results?: { members?: { _id: string }[] }[];
}

export interface Job {
    _id: string;
    jobDate: string;
    member?: { _id: string } | null;
    race?: { _id: string } | null;
    eventName: string;
    description?: string;
}

export interface Requirement extends Evaluation {
    member: TeamMember;
    volunteerJobCount: number;
    joinedDuringYear: boolean;
    leftDuringYear: boolean;
    // 0: neither the races nor the age grade, 1: one of them, 2: both
    statusValue: 0 | 1 | 2;
}

export function inYear(date: string, year: number): boolean {
    return new Date(date).getUTCFullYear() === year;
}

// What the rules look at in each runner's results of a year
export function factsByRunner(rules: Rules, races: readonly RaceWithResults[], year: number): Map<string, object[]> {
    const results = new Map<string, object[]>();
    for (const race of races) {
        if (!inYear(race.racedate, year)) continue;
        for (const result of race.results ?? []) {
            for (const { _id } of result.members ?? []) {
                if (!results.has(_id)) results.set(_id, []);
                results.get(_id)!.push(rules.resultFacts(result, race));
            }
        }
    }
    return results;
}

// Everyone on the team at some time that year, and how they do
export function requirementsOf(rules: Rules, members: readonly TeamMember[], races: readonly RaceWithResults[], jobs: readonly Job[], year: number): Requirement[] {
    const results = factsByRunner(rules, races, year);
    const jobCounts = new Map<string, number>();
    for (const { jobDate, member } of jobs) {
        if (member?._id && inYear(jobDate, year)) jobCounts.set(member._id, (jobCounts.get(member._id) ?? 0) + 1);
    }

    const yearStart = Date.UTC(year, 0, 1), yearEnd = Date.UTC(year + 1, 0, 1);
    const during = (date?: string | null) => !!date && inYear(date, year);
    return members.filter(({ membershipDates }) => membershipDates?.some(({ start, end }) =>
        new Date(start).getTime() < yearEnd && (!end || new Date(end).getTime() >= yearStart))
    ).map(member => {
        const evaluation = rules.evaluate(results.get(member._id) ?? [], member, year);
        return {
            ...evaluation,
            member,
            volunteerJobCount: jobCounts.get(member._id) ?? 0,
            joinedDuringYear: member.membershipDates!.some(({ start }) => during(start)),
            leftDuringYear: member.membershipDates!.some(({ end }) => during(end)),
            statusValue: evaluation.meetsAll ? 2 : evaluation.meetsRaces || evaluation.meetsAgeGrade ? 1 : 0
        };
    });
}

export function summaryOf(list: readonly Requirement[]) {
    const total = list.length;
    const complete = list.filter(({ meetsAll }) => meetsAll).length;
    const average = (count: (one: Requirement) => number) => (list.reduce((sum, one) => sum + count(one), 0) / total).toFixed(1);
    if (!total) return { total, complete, percentage: '0', avgRaces: '0', avgVolunteer: '0' };
    return {
        total, complete, percentage: (complete / total * 100).toFixed(1),
        avgRaces: average(({ raceCount }) => raceCount), avgVolunteer: average(({ volunteerJobCount }) => volunteerJobCount)
    };
}

// ---- Sorting ----

export type Column = 'lastname' | 'raceCount' | 'qualifyingCount' | 'maxAgeGrade' | 'volunteerJobCount' | 'statusValue';
export interface Sort { by: Column; up: boolean }

// These two start with the best, and settle ties by the others
const TIES: Partial<Record<Column, Column[]>> = {
    statusValue: ['raceCount', 'qualifyingCount', 'maxAgeGrade', 'volunteerJobCount'],
    volunteerJobCount: ['raceCount', 'qualifyingCount', 'maxAgeGrade']
};

export const FIRST_SORT: Sort = { by: 'statusValue', up: false };

// A click on a column's title
export function sortBy(sort: Sort, by: Column): Sort {
    return sort.by === by ? { by, up: !sort.up } : { by, up: !TIES[by] };
}

// For those two, best first has always been the arrow up
export function arrowOf(sort: Sort, by: Column): string {
    if (sort.by !== by) return '';
    return sort.up === !TIES[by] ? 'fa-sort-up' : 'fa-sort-down';
}

export function sorted(list: readonly Requirement[], { by, up }: Sort): Requirement[] {
    const ties = TIES[by];
    const value = (one: Requirement, column: Column) => column === 'lastname' ? (one.member.lastname || '').toLowerCase() : one[column];
    const compare = (a: Requirement, b: Requirement) => {
        for (const column of [by, ...(ties ?? [])]) {
            const one = value(a, column), other = value(b, column);
            if (one !== other) return (one < other ? -1 : 1) * (up ? 1 : -1);
        }
        return 0;
    };
    // The other columns turn round whole, ties included
    return ties || up ? [...list].sort(compare) : [...list].reverse().sort(compare);
}
