import { RaceType } from './race-types';
import { durationText, isTimed } from './timed';

// What a results page says, row by row: which column holds what, a runner's
// time and places, whose result it is, and how long the race was. For the race
// form and the Result extractor.

export type Row = Record<string, unknown>;
const MILE = 1609.344;
// Three minutes, in hundredths of a second
const FASTEST_MILE = 18000;
// By heading; null for a column to ignore
export type Mapping = Record<string, string | null>;

export const FIELDS = [
    { value: 'place', label: 'Overall Ranking' },
    { value: 'genderRank', label: 'Gender Ranking' },
    { value: 'ageRank', label: 'Age Ranking' },
    { value: 'name', label: 'Full Name' },
    { value: 'firstname', label: 'First Name' },
    { value: 'lastname', label: 'Last Name' },
    { value: 'time', label: 'Time' },
    { value: 'gender', label: 'Gender/Sex' },
    { value: 'ageGroup', label: 'Age/Division Group' }
];
// Of a timed race: how far each one ran. Two, as few sites say which it is.
const TIMED_FIELDS = [{ value: 'miles', label: 'Miles run' }, { value: 'km', label: 'Kilometers run' }];
export const fieldsOf = (timed: boolean) => timed ? [...TIMED_FIELDS, ...FIELDS] : FIELDS;

// Those no other column has
export const fieldsFor = (mapping: Mapping, header: string, timed = false) =>
    fieldsOf(timed).filter(({ value }) => !Object.entries(mapping).some(([other, field]) => other !== header && field === value));

// A field is in one column: giving it to this one takes it from the other
export function mapped(mapping: Mapping, header: string, field: string | null): Mapping {
    const others = Object.entries(mapping).map(([other, had]) => [other, field && other !== header && had === field ? null : had]);
    return { ...Object.fromEntries(others), [header]: field };
}

export const columnFor = (mapping: Mapping, field: string): string | undefined => Object.keys(mapping).find(header => mapping[header] === field);

// ---- Which column holds what ----

type Rule = [field: string, found: (header: string) => boolean];
const has = (...texts: string[]) => (header: string) => texts.some(text => header.includes(text));
const is = (...texts: string[]) => (header: string) => texts.includes(header);
const like = (pattern: RegExp) => (header: string) => pattern.test(header);

// By site, the first rule that fits. The places come before the plain gender:
// MCRRC writes the gender place as "Sex/Tot".
const SITES: { of: (url: string) => boolean; rules: Rule[] }[] = [
    // RunSignUp, also on a race's own domain (turkeychase.com/Race/Results/97804)
    { of: url => url.includes('runsignup.com') || /\/Race\/Results\/\d+/i.test(url), rules: [
        ['name', has('name')], ['time', has('chip time', 'finish')], ['place', header => header === 'place' || header.includes('overall')],
        ['genderRank', has('gender place', 'gender rank')], ['gender', has('gender', 'sex')], ['ageRank', like(/^(age|division|div)\s*(place|rank)$/)],
        // For the size of the age group (app/runsignup.js blanks the award divisions)
        ['ageGroup', like(/^(age\s*group|division|div)$/)]
    ] },
    { of: url => url.includes('parkrun.'), rules: [
        ['name', has('name', 'runner', 'parkrunner')], ['time', has('time', 'finish')], ['place', has('position', 'place')],
        ['gender', is('gender')], ['genderRank', is('gender rank')], ['ageRank', has('age position', 'age place')]
    ] },
    { of: url => url.includes('mcrrc.org'), rules: [
        ['name', is('name')], ['time', is('net time')], ['place', has('place', 'overall')], ['genderRank', has('gen/tot', 'sex/tot', 'gender place', 'gender rank')],
        ['ageRank', has('div/tot', 'age place', 'age rank')], ['gender', has('gender', 'sex')]
    ] },
    // The mika:timing bookmark's copy (app/mika.js), and Athlinks (app/athlinks.js)
    { of: url => url.includes('mikatiming') || url.includes('athlinks.com'), rules: [
        ['name', is('name')], ['time', is('time')], ['place', is('place')], ['gender', is('gender')], ['genderRank', is('gender place')],
        ['ageRank', is('division place')], ['ageGroup', is('age group')]
    ] },
    // app/ultrasignup.js
    { of: url => url.includes('ultrasignup.com'), rules: [
        ['name', is('name')], ['time', is('time')], ['place', is('place')], ['gender', is('gender')], ['genderRank', is('gender place')], ['ageGroup', is('age group')]
    ] }
];

// Anywhere else, the heading that fits a field best has it: net time before gun
// time, "Sex/Tot" for the gender place and "Sex" for the gender. A bare "Age" is
// left out: as an age group it would invent places.
const GENERIC: [field: string, priority: number, pattern: RegExp][] = [
    ['name', 30, /^(name|runner|parkrunner|athlete|participant)$/], ['name', 20, /name/],
    ['firstname', 32, /^(first\s*name|first|given\s*name)$/], ['lastname', 32, /^(last\s*name|last|surname|family\s*name)$/],
    ['time', 30, /(net|chip)\s*time/], ['time', 25, /^time$/], ['time', 22, /finish/], ['time', 20, /time/], ['time', 15, /gun\s*time/],
    ['place', 30, /^(place|pos|position|overall|rank|#)$/], ['place', 18, /^overall\s*(place|pos|rank)$/],
    ['genderRank', 32, /(gen|sex)\s*\/\s*tot/], ['genderRank', 28, /(gender|sex)\s*(place|rank|pos)/],
    ['ageRank', 32, /(div|age)\s*\/\s*tot/], ['ageRank', 28, /(age|division|div)\s*(place|rank|pos)/],
    ['gender', 26, /^(sex|gender|s|m\/f)$/], ['gender', 12, /(gender|sex)/],
    ['ageGroup', 24, /^(div|division|age\s*group|category|cat)$/]
];

// generic: by common headings too, where the site is not one we know
export function guessMapping(url: string, headers: readonly string[], generic = false): Mapping {
    const mapping: Mapping = {}, site = SITES.find(({ of }) => of(url));
    for (const header of headers) {
        const rule = site?.rules.find(([, found]) => found(header.toLowerCase()));
        if (rule) mapping[header] = rule[0];
    }
    if (!generic) return mapping;
    const best: Record<string, { header: string; priority: number }> = {};
    for (const header of headers) {
        if (mapping[header]) continue;
        const text = header.toLowerCase().replace(/\s+/g, ' ').trim();
        const [match] = GENERIC.filter(([, , pattern]) => pattern.test(text)).sort((a, b) => b[1] - a[1]);
        if (match && !(best[match[0]]?.priority >= match[1])) best[match[0]] = { header, priority: match[1] };
    }
    for (const [field, { header }] of Object.entries(best)) mapping[header] = field;
    return mapping;
}

const textOf = (row: Row, column: string | undefined): string => String((column && row[column]) || '');

// ---- A timed race: the column with the distance run ----

// "88.5", "142,4 km", "57.34 mi"; not "24 hours", nor "5:12"
function distanceIn(text: string): { length: number; unit: 'miles' | 'km' | null } | null {
    const match = /^\s*(\d+(?:[.,]\d+)?)\s*(?:(mi|miles?)|(k|kms?|kilomet(?:er|re)s?))?\.?\s*$/i.exec(text), length = match ? parseFloat(match[1].replace(',', '.')) : 0;
    return length > 0 ? { length, unit: match![2] ? 'miles' : match![3] ? 'km' : null } : null;
}

const KM = /\b(km|kms|kilomet(er|re)s?)\b/i, MILES = /\b(miles?|mileage)\b/i, DISTANCE = /\b(distance|dist)\b/i, NOT_RUN = /pace|speed|split|rank|place|\bper\b|\/|mph|kph/i;

// The race became a timed one, or no longer is: the column with the distances
// is found, or let go. Some sites have them under "Time".
export function mappedFor(timed: boolean, mapping: Mapping, headers: readonly string[], rows: readonly Row[]): Mapping {
    const had = headers.filter(header => mapping[header] === 'miles' || mapping[header] === 'km');
    if (!timed) return had.reduce((now, header) => mapped(now, header, /time/i.test(header) && !columnFor(now, 'time') ? 'time' : null), mapping);
    if (had.length) return mapping;
    const sample = rows.slice(0, 50);
    const isDistance = (header: string) => {
        const written = sample.map(row => textOf(row, header).trim()).filter(Boolean);
        return written.length > 0 && written.filter(text => distanceIn(text)).length > written.length / 2;
    };
    const named = headers.filter(header => !NOT_RUN.test(header)), column = [MILES, DISTANCE, KM].map(pattern => named.find(header => pattern.test(header) && isDistance(header))).find(Boolean)
        ?? headers.find(header => (mapping[header] === 'time' || (!mapping[header] && /time/i.test(header))) && isDistance(header));
    if (!column) return mapping;
    const inKm = KM.test(column) || (!MILES.test(column) && sample.some(row => distanceIn(textOf(row, column))?.unit === 'km'));
    return mapped(mapping, column, inKm ? 'km' : 'miles');
}

// In miles; null for a row without one. What the row says goes before the column.
function milesIn(row: Row, mapping: Mapping): number | null {
    for (const field of ['miles', 'km'] as const) {
        const found = distanceIn(textOf(row, columnFor(mapping, field)));
        if (found) return (found.unit ?? field) === 'km' ? found.length * 1000 / MILE : found.length;
    }
    return null;
}

// How long they ran: some races write when the last lap ended, others nothing,
// or the clock when the results came in
function timeWithin(duration: number, written: string, miles: number): number {
    const time = hundredthsOf(written), tooFast = time < miles * FASTEST_MILE;
    // "23:41" is hours and minutes there, when nobody runs that fast
    const read = tooFast && time * 60 >= miles * FASTEST_MILE ? time * 60 : tooFast ? 0 : time;
    return read > 0 ? Math.min(read, duration) : duration;
}

// ---- A row: whose, their time and places ----

// "21:04", "1:02:03.4", "PB 21:04" in hundredths; 0 for "DNF"
export function hundredthsOf(text: unknown): number {
    const time = String(text || '').replace(/[^0-9:.]/g, '');
    if (!/\d/.test(time)) return 0;
    const parts = time.split(':');
    if (parts.length === 2) return (parseInt(parts[0]) * 60 + parseFloat(parts[1])) * 100;
    if (parts.length === 3) return (parseInt(parts[0]) * 3600 + parseInt(parts[1]) * 60 + parseFloat(parts[2])) * 100;
    return parseFloat(time) * 100;
}

// "12/345" or "12"
function placeIn(text: string): { rank?: number; total?: number } {
    const [rank, total] = text.trim().split('/').map(part => parseInt(part));
    return { ...isNaN(rank) ? {} : { rank }, ...total === undefined || isNaN(total) ? {} : { total } };
}

// Places within a group of the same value in a column (a sex, an age group),
// where the site gives no place in it. Worked out once per table and column: a
// race can have 17,000 runners.
const groups = new WeakMap<readonly Row[], Map<string, { totals: Map<string, number>; ranks: Map<Row, number> }>>();
function placeInGroup(table: readonly Row[], row: Row, column: string, noDigits: boolean): { rank?: number; total?: number } {
    const valueOf = (one: Row) => (noDigits ? textOf(one, column).replace(/[0-9]/g, '') : textOf(one, column)).trim();
    const known = groups.get(table) ?? new Map(), key = column + '|' + noDigits;
    groups.set(table, known);
    let group = known.get(key);
    if (!group) {
        group = { totals: new Map(), ranks: new Map() };
        for (const one of table) {
            const count = (group.totals.get(valueOf(one)) ?? 0) + 1;
            group.totals.set(valueOf(one), count);
            group.ranks.set(one, count);
        }
        known.set(key, group);
    }
    return { rank: group.ranks.get(row), total: group.totals.get(valueOf(row)) };
}

// The last finisher's place is how many finished
const sizes = new WeakMap<readonly Row[], Map<string, number>>();
function finishers(table: readonly Row[], column: string): number {
    const known = sizes.get(table) ?? new Map<string, number>();
    sizes.set(table, known);
    if (!known.has(column)) known.set(column, table.reduce((most, row) => Math.max(most, parseInt(textOf(row, column)) || 0), 0));
    return known.get(column)!;
}

export interface Name { firstname: string; lastname: string }
export interface Places { agerank?: number; agetotal?: number; genderrank?: number; gendertotal?: number; overallrank?: number; overalltotal?: number }
// miles: the distance run, at a timed race
export interface Parsed extends Name { time: number; miles?: number; ranking: Places }
export interface RowOptions {
    // parkrun writes "21:04PB", and the sex as "Male12"
    stripPersonalBest?: boolean; stripDigitsFromGender?: boolean;
    // false: only some of the field is in the table (the mika:timing bookmark's
    // copy), so a place or a total is never counted in it
    wholeField?: boolean;
    // Of a timed race: a row needs a distance, not a time
    duration?: number | null;
}

export function nameIn(row: Row, mapping: Mapping): Name | null {
    const whole = textOf(row, columnFor(mapping, 'name')).trim();
    if (textOf(row, columnFor(mapping, 'name'))) {
        const [firstname, ...others] = whole.split(/\s+/);
        return others.length ? { firstname, lastname: others.join(' ') } : null;
    }
    const firstname = textOf(row, columnFor(mapping, 'firstname')), lastname = textOf(row, columnFor(mapping, 'lastname'));
    return firstname && lastname ? { firstname: firstname.trim(), lastname: lastname.trim() } : null;
}

// Null without a name, or without a time (a distance, at a timed race)
export function parsed(row: Row, mapping: Mapping, table: readonly Row[], options: RowOptions = {}): Parsed | null {
    const name = nameIn(row, mapping), written = textOf(row, columnFor(mapping, 'time')).trim();
    const { duration } = options, miles = duration ? milesIn(row, mapping) : null;
    if (!name || !(duration ? miles : written)) return null;
    const time = duration ? timeWithin(duration, written, miles!) : hundredthsOf(options.stripPersonalBest ? written.split('PB')[0] : written);
    if (!(time > 0)) return null;

    const wholeField = options.wholeField !== false;
    const inGroup = (rankField: string, groupField: string, noDigits: boolean) => {
        const column = wholeField ? columnFor(mapping, groupField) : undefined, given = textOf(row, columnFor(mapping, rankField));
        const counted = () => column && textOf(row, column) ? placeInGroup(table, row, column, noDigits) : {};
        if (!given) return counted();
        const place = placeIn(given);
        return place.total === undefined && place.rank !== undefined ? { ...place, total: counted().total } : place;
    };
    const gender = inGroup('genderRank', 'gender', !!options.stripDigitsFromGender), age = inGroup('ageRank', 'ageGroup', false);
    const column = columnFor(mapping, 'place'), overall = placeIn(textOf(row, column));
    const total = overall.total ?? (column && wholeField ? finishers(table, column) || undefined : undefined);
    const ranking: Places = { genderrank: gender.rank, gendertotal: gender.total, agerank: age.rank, agetotal: age.total, overallrank: overall.rank, overalltotal: total };
    return { ...name, time, ...miles ? { miles } : {}, ranking: Object.fromEntries(Object.entries(ranking).filter(([, value]) => value !== undefined)) };
}

// ---- Whose result it is ----

export interface Runner extends Name {
    _id: string; sex?: string; dateofbirth?: string; memberStatus?: string; alternateFullNames?: string[];
    membershipDates?: { start?: string; end?: string | null }[];
}

// "José O'Brien-Smith" is jose, obrien, smith
export const wordsOf = (name: unknown): string[] => String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[-_]/g, ' ').replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);

// "exact": the same letters ("Mary Ann" is "Maryann"). "close": the same first
// name, and all the other words of one among the other's ("John A Smith", "John
// Smith Jr"), whole words only and more than initials.
function agreement(a: string[], b: string[]): 'exact' | 'close' | null {
    if (!a.length || !b.length) return null;
    if (a.join('') === b.join('')) return 'exact';
    if (a.length < 2 || b.length < 2 || a[0] !== b[0]) return null;
    const within = (few: string[], many: string[]) => few.some(word => word.length > 1) && few.every(word => many.includes(word));
    return within(a.slice(1), b.slice(1)) || within(b.slice(1), a.slice(1)) ? 'close' : null;
}

// By their name or another they raced under. A close one only when it can be
// nobody else.
export function memberNamed<M extends Runner>({ firstname, lastname }: Name, members: readonly M[]): M | null {
    // ("Smith, John", as some timers write it)
    const full = ((firstname || '') + ' ' + (lastname || '')).trim(), comma = full.indexOf(',');
    const words = wordsOf(comma > 0 ? full.slice(comma + 1) + ' ' + full.slice(0, comma) : full);
    const agree = (member: M) => [member.firstname + ' ' + member.lastname, ...member.alternateFullNames ?? []].map(name => agreement(words, wordsOf(name)));
    const exact = members.find(member => agree(member).includes('exact'));
    if (exact) return exact;
    const close = members.filter(member => agree(member).includes('close'));
    return close.length === 1 ? close[0] : null;
}

// On the team that day: a race of 2014 has the runners of 2014
export function onTeam<M extends Runner>(members: readonly M[], day: string | null): M[] {
    const when = day ? new Date(day).getTime() : NaN;
    return members.filter(({ membershipDates }) => membershipDates?.some(({ start, end }) =>
        !!start && when >= new Date(start).getTime() && when <= (end ? new Date(end).getTime() : Date.now())));
}

// ---- Can it be them? ----

// "M45-49", "45-49", "M4049", "80+", "19 and under", "-19", "U20", Berlin's
// "JU20" and "45" (45 to 49). Null for one that does not say (Open, Masters).
export function agesOf(group: unknown): { min: number; max: number } | null {
    const written = String(group || '').trim(), under = /^(?:[mfwx]\s*)?j?u\s*(\d{1,2})$/i.exec(written);
    if (under) return { min: 0, max: +under[1] - 1 };
    const text = written.replace(/^(men|women|male|female|man|woman|[mfwx])\s*/i, '');
    const found = (pattern: RegExp) => pattern.exec(text)?.slice(1).map(Number);
    const range = found(/^(\d{1,2})\s*[-\u2013]\s*(\d{1,3})$/);
    if (range) return { min: range[0], max: range[1] };
    const joined = found(/^(\d{2})(\d{2})$/);
    if (joined && joined[0] < joined[1]) return { min: joined[0], max: joined[1] };
    const over = found(/^(\d{1,2})\s*(?:\+|and\s+(?:over|up|older))$/i);
    if (over) return { min: over[0], max: 120 };
    const upTo = found(/^(\d{1,2})\s*(?:and\s+under|&\s*under)$/i) ?? found(/^-\s*(\d{1,2})$/);
    if (upTo) return { min: 0, max: upTo[0] };
    const five = found(/^(\d{2})$/);
    return five ? { min: five[0], max: five[0] + 4 } : null;
}

function sexOf(value: unknown): 'Male' | 'Female' | null {
    const text = String(value || '').trim();
    if (/^(m|male|man|men)$/i.test(text) || /^m[^a-z]/i.test(text)) return 'Male';
    return /^(f|w|female|woman|women)$/i.test(text) || /^[fw][^a-z]/i.test(text) ? 'Female' : null;
}

function ageOn(birthday: string, day: string): number | null {
    const born = new Date(birthday), then = new Date(day);
    if (isNaN(born.getTime()) || isNaN(then.getTime())) return null;
    const early = then.getUTCMonth() < born.getUTCMonth() || (then.getUTCMonth() === born.getUTCMonth() && then.getUTCDate() < born.getUTCDate());
    return then.getUTCFullYear() - born.getUTCFullYear() - (early ? 1 : 0);
}

// Why the row may be a namesake's. A year of slack on the age: some races go by
// the age reached that year.
export function doubts(member: Runner, row: Row, mapping: Mapping, day: string | null): string[] {
    const group = textOf(row, columnFor(mapping, 'ageGroup')), ages = agesOf(group);
    const age = member.dateofbirth && day ? ageOn(member.dateofbirth, day) : null;
    const sex = sexOf(textOf(row, columnFor(mapping, 'gender'))) ?? sexOf(group);
    return [
        ...ages && age !== null && (age < ages.min - 1 || age > ages.max + 1) ? ['age group ' + group.trim() + ', but ' + member.firstname + ' was ' + age + ' on race day'] : [],
        ...sex && (member.sex === 'Male' || member.sex === 'Female') && sex !== member.sex ?
            ['listed as ' + (sex === 'Male' ? 'a man' : 'a woman') + ', but ' + member.firstname + "'s record says " + member.sex.toLowerCase()] : []
    ];
}

// ---- How long the race was ----

const NUMBERS: Record<string, number> = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
    ten: 10, eleven: 11, twelve: 12, thirteen: 13, fifteen: 15, twenty: 20, fifty: 50, hundred: 100
};

// The distances written in a text, in meters
function distancesIn(text: string): number[] {
    const t = ' ' + text.toLowerCase().replace(/%20|[-_+/]/g, ' ')
        .replace(new RegExp('\\b(' + Object.keys(NUMBERS).join('|') + ')\\b', 'g'), word => String(NUMBERS[word])) + ' ';
    const all = (pattern: RegExp, meters: (match: RegExpMatchArray) => number) => Array.from(t.matchAll(pattern), meters);
    const found = [
        ...(/half\s*marathon|\bhalf\b|13\.1\b/.test(t) ? [21097.5] : []),
        ...(/marathon|\b26\.2\b/.test(t.replace(/half\s*marathon/g, '')) ? [42195] : []),
        ...all(/(\d+(?:\.\d+)?)\s*(?:k|km|kilometers?|kilometres?)(?![a-z])/g, m => parseFloat(m[1]) * 1000),
        ...all(/(\d+(?:\.\d+)?)\s*(?:mi|miles?|miler)(?![a-z])/g, m => parseFloat(m[1]) * MILE),
        ...all(/\b(\d)\s*x\s*(\d{2,4})\b/g, m => parseFloat(m[1]) * parseFloat(m[2])),
        ...all(/(\d{2,5})\s*m(?![a-z])/g, m => parseFloat(m[1]))
    ];
    return found.filter((meters, i) => meters >= 50 && meters <= 400000 && found.indexOf(meters) === i);
}

// The durations written in a text, in hundredths of a second: "24 Hour", "3hrs",
// "6 days"
function durationsIn(text: string): number[] {
    const t = text.toLowerCase().replace(/%20|[-_+/]/g, ' ').replace(new RegExp('\\b(' + Object.keys(NUMBERS).join('|') + ')\\b', 'g'), word => String(NUMBERS[word]));
    return Array.from(t.matchAll(/(\d+(?:\.\d+)?)\s*(?:(h|hrs?|hours?)|days?)(?![a-z])/g), match => Math.round(parseFloat(match[1]) * (match[2] ? 360000 : 8640000)));
}

// From time ÷ pace over the rows: the median
function measured(headers: readonly string[], rows: readonly Row[], mapping: Mapping): number | null {
    const pace = headers.find(header => /pace|min\s*\/\s*(mi|km)|per\s*(mile|km)/i.test(header));
    if (!pace) return null;
    const others = headers.filter(header => header !== pace);
    const time = columnFor(mapping, 'time') ?? others.find(header => /net|chip/i.test(header)) ?? others.find(header => /time/i.test(header) && !/gun|clock/i.test(header));
    if (!time) return null;
    const lengths = rows.slice(0, 200).flatMap(row => {
        const text = textOf(row, pace), took = hundredthsOf(row[time]), each = hundredthsOf(text.replace(/\/.*$/, ''));
        return took > 0 && each > 0 && text.includes(':') ? [took / each * (/km/i.test(pace) || /km/i.test(text) ? 1000 : MILE)] : [];
    }).sort((a, b) => a - b);
    const half = Math.floor(lengths.length / 2);
    return lengths.length < 3 ? null : lengths.length % 2 ? lengths[half] : (lengths[half - 1] + lengths[half]) / 2;
}

const SURFACES = ['road', 'track', 'trail', 'ultra'];
// A length in a text is exact, but for the race types' own rounding: "8K" is
// not 5 miles, 0.6% longer
const EXACT = 0.003, MEASURED = 0.02;

export interface Page {
    pageTitle?: string; raceName?: string; url?: string;
    // As the results site gives it ("3.76 Miles")
    distance?: string;
    headers: readonly string[]; rows: readonly Row[]; mapping: Mapping;
}
// miles: for an odd distance only, as measured
export interface Suggestion<T extends RaceType = RaceType> { racetype: T; reason: string; miles?: number }

// The race types it can be, the likeliest first
export function guessDistance<T extends RaceType>(types: readonly T[], page: Page): Suggestion<T>[] {
    const text = [page.pageTitle, page.raceName, page.url].filter(Boolean).join(' ');
    const lower = text.toLowerCase();
    const named = /\btrack\b|indoor|outdoor meet|\btrack meet\b|steeple/.test(lower) ? 'track' : /trail|\bxc\b|cross[\s-]*country/.test(lower) ? 'trail' : null;
    // The surface the text names first, else road
    const order = [named, ...SURFACES], rank = (type: T) => { const at = order.indexOf(type.surface); return at < 0 ? 9 : at; };
    const bySurface = (list: readonly T[]) => [...list].sort((a, b) => rank(a) - rank(b));
    // Relays only when the text says so, or when nothing else is that long
    const near = (meters: number, tolerance: number) => {
        const all = types.filter(type => !type.isVariable && type.meters && Math.abs(Number(type.meters) - meters) / meters <= tolerance);
        const relay = /relay|\d\s*x\s*\d/i.test(text), picked = all.filter(({ name }) => /relay|\dx\d/i.test(name) === relay);
        return bySurface(picked.length ? picked : all);
    };

    const suggestions: Suggestion<T>[] = [];
    const add = (racetype: T, reason: string, miles?: number) => {
        if (!suggestions.some(one => one.racetype === racetype)) suggestions.push({ racetype, reason, ...miles === undefined ? {} : { miles } });
    };
    const written = distancesIn(text), meters = measured(page.headers, page.rows, page.mapping);
    for (const one of distancesIn(page.distance ?? '')) for (const type of near(one, MEASURED)) add(type, 'results site: ' + page.distance);
    if (meters) {
        const inText = (type: T) => written.some(one => Math.abs(Number(type.meters) - one) / one <= EXACT), miles = meters / MILE;
        const found = near(meters, MEASURED), reason = 'time ÷ pace ≈ ' + miles.toFixed(2) + ' mi';
        for (const type of [...found.filter(inText), ...found.filter(type => !inText(type))]) add(type, (inText(type) ? 'page title and ' : '') + reason);
        // An odd one: ultra only past a marathon
        if (!found.length) {
            const odd = types.filter(({ isVariable, name, surface }) => isVariable && /odd/i.test(name) && (surface !== 'ultra' || meters > 42195 * 1.02));
            for (const type of bySurface(odd)) add(type, reason + ', no standard distance', Math.round(miles * 100) / 100);
        }
    }
    for (const one of written) for (const type of near(one, EXACT)) add(type, 'page title or link');
    // Timed races, the last named first: "6-12-24 Hour 6hrs"
    const durations = durationsIn(text + ' ' + (page.distance ?? '')).reverse();
    for (const one of durations) for (const type of bySurface(types.filter(type => isTimed(type) && type.duration === one))) add(type, 'page title or link: ' + durationText(one));
    return suggestions.slice(0, 8);
}
