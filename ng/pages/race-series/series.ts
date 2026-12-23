export interface RaceType { _id: string; name: string; surface?: string }

// A race as the race series routes give it (app/raceSeriesRoutes.js)
export interface RaceRow {
    _id: string;
    racename: string;
    racedate: string;
    racetype?: RaceType;
    location?: string;
    clubRace?: boolean;
}

export interface SeriesSummary {
    _id: string;
    name: string;
    // Every name its races have had
    names: string[];
    racetype?: RaceType;
    location?: string;
    firstDate?: string;
    lastDate?: string;
    total: number;
    // Suggested editions an admin has not confirmed, and those that look odd
    pending: number;
    flagged: number;
    offDistance: number;
    // Every edition is a club race; how many are
    clubRace: boolean;
    clubRaces: number;
}

export interface Edition {
    race: RaceRow;
    status: 'suggested' | 'confirmed';
    reason?: string;
    confirmedBy?: string;
    results: number;
    // Left out of time comparisons
    offDistance?: boolean;
}

export interface Series {
    _id: string;
    name: string;
    racetype?: RaceType;
    races: Edition[];
}

export interface Ungrouped { total: number; races: RaceRow[] }

// Two series, or a series and a race, that may be the same
export interface Pair {
    first: { _id: string; name: string; count: number };
    second: { type: 'series'; _id: string; name: string; count: number } | { type: 'race'; _id: string; race: RaceRow };
    distance: string;
    why: string;
}

export function yearsOf({ firstDate, lastDate }: SeriesSummary): string {
    if (!firstDate) return '';
    const first = new Date(firstDate).getUTCFullYear(), last = new Date(lastDate!).getUTCFullYear();
    return first === last ? String(first) : first + '–' + last;
}

export function matches({ name, names }: SeriesSummary, text: string): boolean {
    return [name, ...names].some(one => one.toLowerCase().includes(text.toLowerCase()));
}

// "Riverbend 5K #12 2027" is an edition of "Riverbend 5K"
export function seriesNameFor({ racename }: RaceRow): string {
    return racename.replace(/\s*#\s*\d+/g, '').replace(/\b(19|20)\d{2}\b/g, '').replace(/\s+/g, ' ').trim();
}

// A set with one thing put in or taken out
export function toggled<T>(set: ReadonlySet<T>, one: T): ReadonlySet<T> {
    const next = new Set(set);
    if (!next.delete(one)) next.add(one);
    return next;
}
