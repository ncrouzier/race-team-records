import { Day, parseDay, parts } from '../../shared/days';
import { countryName, stateName } from '../../shared/flags';
import { Member, ageAt } from '../../shared/members';
import { isTimed } from '../../shared/timed';
import { Entry, RaceWithResults } from './race';

// The Advanced Filters, the same above the results by race and by result:
// what they offer, how they read in the address, and what they let through

// From and to, both included; null is no limit
export interface Span { min: number | null; max: number | null }
export interface Range { min: number; max: number }
export interface TypeOption { _id: string; name: string; surface: string; miles: number; isVariable?: boolean; count: number }
export interface PlaceOption { code: string; name: string; count: number }
export type PickedMember = Pick<Member, '_id' | 'firstname' | 'lastname' | 'username'> & { ranking?: string };

export interface PanelFilters {
    from: Day | null;
    to: Day | null;
    distance: Span;
    ageGrade: Span;
    // On race day
    age: Span;
    types: TypeOption[];
    countries: PlaceOption[];
    states: PlaceOption[];
    members: PickedMember[];
    missing: Missing | null;
}
export interface Options {
    types: TypeOption[]; countries: PlaceOption[]; states: PlaceOption[];
    distance: Range; ageGrade: Range; age: Range;
}

const ANY: Span = { min: null, max: null };
export const noFilters = (): PanelFilters =>
    ({ from: null, to: null, distance: ANY, ageGrade: ANY, age: ANY, types: [], countries: [], states: [], members: [], missing: null });
// Until the races are here
export const NO_OPTIONS: Options = { types: [], countries: [], states: [], distance: { min: 0, max: 100 }, ageGrade: { min: 0, max: 100 }, age: { min: 0, max: 100 } };

// ---- What an admin still has to fill in ----

type RankingField = 'overallrank' | 'genderrank' | 'overalltotal' | 'gendertotal';
// all: only the results without any of them, not those without one of them
export interface Missing { key: string; label: string; fields: RankingField[]; all?: boolean }
export const MISSING: Missing[] = [
    { key: 'any', label: 'Any ranking field', fields: ['overallrank', 'genderrank', 'overalltotal', 'gendertotal'] },
    { key: 'overallrank', label: 'Overall ranking', fields: ['overallrank'] },
    { key: 'genderrank', label: 'Gender ranking', fields: ['genderrank'] },
    { key: 'overalltotal', label: 'Overall total', fields: ['overalltotal'] },
    { key: 'gendertotal', label: 'Gender total', fields: ['gendertotal'] },
    { key: 'ranks', label: 'Either ranking', fields: ['overallrank', 'genderrank'] },
    { key: 'totals', label: 'Either total', fields: ['overalltotal', 'gendertotal'] },
    { key: 'noRanks', label: 'Both rankings missing (overall and gender)', fields: ['overallrank', 'genderrank'], all: true }
];

export function isMissing({ ranking }: Pick<Entry, 'ranking'>, { fields, all }: Missing): boolean {
    const empty = (field: RankingField) => !((ranking?.[field] ?? 0) > 0);
    return all ? fields.every(empty) : fields.some(empty);
}

// ---- What there is to choose from ----

// Of the only runner of a result, on race day; a relay has no age
export function ageOfResult({ members }: Pick<Entry, 'members'>, racedate: string): number | null {
    return members?.length === 1 && members[0].dateofbirth && racedate ? ageAt(members[0].dateofbirth, racedate) : null;
}

// After the distances one runs: those of no set length first
const ODD = ['odd trail distance', 'odd road distance', 'odd track distance', 'odd ultra distance'];
const LAST = ['swim', 'cycling', 'multisport'];
const groupOf = ({ name }: TypeOption): number => {
    const has = (names: string[]) => names.some(one => name.toLowerCase().includes(one));
    return has(ODD) ? 1 : has(LAST) ? 2 : 0;
};

export function optionsOf(races: readonly RaceWithResults[]): Options {
    const types = new Map<string, TypeOption>(), countries = new Map<string, number>(), states = new Map<string, number>();
    const add = (counts: Map<string, number>, code: string | null | undefined) => { if (code) counts.set(code, (counts.get(code) ?? 0) + 1); };
    let distance = 0, ageGrade = 0, youngest = Infinity, oldest = -Infinity;
    for (const { racetype, location, racedate, results } of races) {
        if (racetype?._id) {
            const { _id, name, surface, miles, isVariable } = racetype;
            types.set(_id, { _id, name, surface, miles, isVariable, count: (types.get(_id)?.count ?? 0) + 1 });
            distance = Math.max(distance, miles || 0, ...isTimed(racetype) ? (results ?? []).map(result => result.miles || 0) : []);
        }
        add(countries, location?.country);
        add(states, location?.state);
        for (const result of results ?? []) {
            ageGrade = Math.max(ageGrade, Number(result.agegrade) || 0);
            const age = ageOfResult(result, racedate);
            if (age) {
                youngest = Math.min(youngest, age);
                oldest = Math.max(oldest, age);
            }
        }
    }
    const places = (counts: Map<string, number>, nameOf: (code: string) => string) =>
        [...counts].map(([code, count]) => ({ code, name: nameOf(code), count })).sort((a, b) => a.name.localeCompare(b.name));
    return {
        types: [...types.values()].sort((a, b) => groupOf(a) - groupOf(b) || (groupOf(a) ? 0 : (a.miles || 0) - (b.miles || 0)) || b.count - a.count || a.name.localeCompare(b.name)),
        countries: places(countries, countryName), states: places(states, stateName),
        distance: { min: 0, max: Math.ceil(distance) || 100 },
        // (the best so far, should one beat 100%)
        ageGrade: { min: 0, max: Math.max(100, Math.ceil(ageGrade)) },
        age: youngest === Infinity ? { min: 0, max: 100 } : { min: youngest, max: oldest }
    };
}

// ---- What gets through ----

// At or past the end of what there is, a limit is none
export function limited({ min, max }: Span, range: Range): Span {
    const from = min !== null && min > range.min ? min : null, to = max !== null && max < range.max ? max : null;
    return { min: from !== null && to !== null && from > to ? to : from, max: to };
}
export const isLimited = ({ min, max }: Span): boolean => min !== null || max !== null;

// Of something that may not be known, which is then not in it
export const within = (value: number | null | undefined, { min, max }: Span): boolean =>
    value != null && (min === null || value >= min) && (max === null || value <= max);
// (a race of no known length stays)
export const atDistance = (miles: number, { min, max }: Span): boolean => !(min !== null && miles < min) && !(max !== null && miles > max);

// In any of the countries or the states, when there are any
export function inPlaces({ country, state }: { country: string; state: string | null }, { countries, states }: Pick<PanelFilters, 'countries' | 'states'>): boolean {
    return !countries.length && !states.length || countries.some(({ code }) => code === country) || country === 'USA' && states.some(({ code }) => code === state);
}

export const countOf = (filters: PanelFilters): number =>
    [filters.from, filters.to, filters.missing].filter(Boolean).length + [filters.distance, filters.ageGrade, filters.age].filter(isLimited).length +
    filters.types.length + filters.countries.length + filters.states.length + filters.members.length;

// ---- In words ----

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (month: number): string => MONTHS[month - 1];
// "Apr 5, 2027", or with two digits "Apr 05, 2027"
export function dayText(day: Day, digits = 1): string {
    const { year, month, date } = parts(day);
    return monthName(month) + ' ' + String(date).padStart(digits, '0') + ', ' + year;
}
const spanText = ({ min, max }: Span, unit: string): string => max === null ? min + unit + '+' : min === null ? 'up to ' + max + unit : min + '–' + max + unit;
export const ageGradeText = (span: Span): string => 'Age grade ' + spanText(span, '%');
export const ageText = (span: Span): string => 'Age ' + spanText(span, '');

// ---- In the address ----

export type Params = Record<string, string | null>;
export type Read = (name: string) => string | null;

export const listOf = (text: string | null): string[] => (text ?? '').split(',').map(one => one.trim()).filter(Boolean);
export const typeKey = ({ name, surface }: Pick<TypeOption, 'name' | 'surface'>): string => (name + '|' + surface).toLowerCase();
const joined = (items: string[]): string | null => items.length ? items.join(',') : null;
const textOf = (value: number | null): string | null => value === null ? null : String(value);
const numberOf = (text: string | null): number | null => Number.isNaN(parseFloat(text ?? '')) ? null : parseFloat(text!);
export const wholeOf = (text: string | null): number | null => Number.isNaN(parseInt(text ?? '', 10)) ? null : parseInt(text!, 10);
export const sameParams = (a: Params, read: Read): boolean => Object.entries(a).every(([name, value]) => (value || null) === (read(name) || null));

export function panelParams(filters: PanelFilters): Params {
    return {
        types: joined(filters.types.map(typeKey)),
        from: filters.from, to: filters.to,
        minmi: textOf(filters.distance.min), maxmi: textOf(filters.distance.max),
        agmin: textOf(filters.ageGrade.min), agmax: textOf(filters.ageGrade.max),
        agemin: textOf(filters.age.min), agemax: textOf(filters.age.max),
        country: joined(filters.countries.map(({ code }) => code)), state: joined(filters.states.map(({ code }) => code)),
        runner: joined(filters.members.map(({ username, ranking }) => username + (ranking ? ':' + ranking : ''))),
        missing: filters.missing?.key ?? null,
        // Only ever read: it becomes "types"
        distance: null
    };
}

// The types and the members are read differently by race and by result
export function readPanel(read: Read, options: Options): PanelFilters {
    const types = listOf(read('types')).map(type => type.toLowerCase());
    // (somewhere no race was yet: still filtered on, for nothing)
    const places = (name: string, among: PlaceOption[], nameOf: (code: string) => string) => listOf(read(name)).map(text => text.toUpperCase())
        .map(code => among.find(place => place.code === code) ?? { code, name: nameOf(code), count: 0 });
    return {
        from: parseDay(read('from') ?? ''), to: parseDay(read('to') ?? ''),
        distance: limited({ min: numberOf(read('minmi')), max: numberOf(read('maxmi')) }, options.distance),
        ageGrade: limited({ min: numberOf(read('agmin')), max: numberOf(read('agmax')) }, options.ageGrade),
        age: limited({ min: wholeOf(read('agemin')), max: wholeOf(read('agemax')) }, options.age),
        types: options.types.filter(type => types.includes(typeKey(type))),
        countries: places('country', options.countries, countryName), states: places('state', options.states, stateName),
        members: [],
        missing: MISSING.find(({ key }) => key === read('missing')) ?? null
    };
}

// A filter shown above the list, and how to take it away. type: as Google
// Analytics knows it.
export interface Tag<F> { key: string; type: string; label: string; off: (filters: F) => Partial<F>; ranking?: string }
export const without = <T>(items: readonly T[], item: T): T[] => items.filter(one => one !== item);
