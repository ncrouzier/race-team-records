import { gapText } from '../../shared/format';
import { milesText } from '../../shared/timed';
// A member's records, as GET /api/members/:member/records gives them
// (app/memberRecords.js), arranged for their page

export interface Runner { firstname: string; lastname: string; username: string }
interface RaceRef { racename: string; racedate: string }
// miles: the distance run, at a timed race only
interface ResultRef { _id: string; time: number; miles?: number; race: RaceRef; team?: Runner[] | null }
export interface RecordRef { _id: string; time: number; miles?: number; member: Runner; team?: Runner[] | null }

export interface Comparison { held?: boolean; notYet?: boolean; record: RecordRef; gap: number; percent: number; closeness: number }

export interface Distance {
    racetype: { _id: string; name: string; surface: string; duration?: number };
    relay?: boolean;
    mixed?: boolean;
    notRaced?: boolean;
    best: ResultRef | null;
    team: Comparison | null;
    masters: Comparison | null;
    age: { age: number; record: RecordRef; comparison: Comparison | null } | null;
}

type Category = 'Open' | 'Master';
interface Beaten { member: Runner; race: RaceRef }
export interface TeamRecord {
    racetypeName: string;
    surface?: string;
    meters?: number;
    relay?: boolean;
    result: ResultRef;
    categories?: Category[];
    standingIn?: Category[];
    beatenBy?: Partial<Record<Category, Beaten>>;
}

interface AgeRecord { age: number; time: number; resultId: string }
interface AgeRecords { name: string; surface: string; meters?: number; ages: AgeRecord[] }

export interface MemberRecords {
    member: { firstname: string; sex?: string };
    records: { masters: boolean; age: number | null; distances: Distance[]; teamRecords: TeamRecord[]; ageRecords: AgeRecords[] };
}

// Relays last, a group of their own
const SURFACES = ['road', 'track', 'trail', 'ultra'];
const GROUPS = [...SURFACES, 'relay'];
const NO_LENGTH = 1e9;
const listed = (texts: readonly string[]) => texts.length > 1 ? texts.slice(0, -1).join(', ') + ' and ' + texts[texts.length - 1] : texts[0];

// ---- Their best against the records ----

export interface DistanceGroup { surface: string; distances: Distance[] }

export function groupsOf(distances: readonly Distance[]): DistanceGroup[] {
    return GROUPS.map(surface => ({ surface, distances: distances.filter(one => (one.relay ? 'relay' : one.racetype.surface) === surface) }))
        .filter(group => group.distances.length);
}

// What is compared: "best time at each distance", or with timed races "best result at each distance and duration"
export const bestCompared = (distances: readonly Distance[]): string =>
    distances.some(({ racetype }) => racetype.duration) ? 'best result at each distance and duration' : 'best time at each distance';

// "the team record for women, the masters record and the record for age 52 (their best at that age)"
export function comparedWith({ member, records }: MemberRecords): string {
    return listed(['the team record for ' + (member.sex === 'Female' ? 'women' : 'men'),
        ...records.masters ? ['the masters record'] : [],
        ...records.age !== null ? ['the record for age ' + records.age + ' (their best at that age)'] : []]);
}

// "team and masters", when every record compared at this distance is theirs
export function allHeld({ team, masters, age }: Distance, records: MemberRecords['records']): string | null {
    const compared: [string, Comparison | null | undefined][] = [['team', team],
        ...records.masters ? [['masters', masters] as [string, Comparison | null]] : [],
        ...records.age !== null ? [['age ' + records.age, age?.comparison] as [string, Comparison | null | undefined]] : []];
    return compared.every(([, one]) => one?.held) ? listed(compared.map(([name]) => name)) : null;
}

// "+0:12", or "−2.5 mi" at a timed race
export const behindRecord = ({ record, gap }: Comparison): string => record.miles ? '−' + milesText(gap) : '+' + gapText(gap);

// A relay team: "Ann A, Bea B"
export const teamNames = (team: readonly Runner[] | null | undefined): string => (team ?? []).map(({ firstname, lastname }) => firstname + ' ' + lastname).join(', ');

// ---- Team records, standing and since beaten ----

export interface FormerRecord extends TeamRecord { kind: string; beatenList: Beaten[]; sameAsAbove: boolean }
export interface Former { total: number; standing: number; beaten: number; since: number | null; groups: { surface: string; records: FormerRecord[] }[] }

// Open and masters are records of their own: a race that set both counts
// twice, and one can stand while the other is beaten
export function formerOf(teamRecords: readonly TeamRecord[]): Former {
    const beatenIn = ({ categories = [], standingIn = [] }: TeamRecord) => categories.filter(category => !standingIn.includes(category));
    const sum = (count: (record: TeamRecord) => number) => teamRecords.reduce((total, record) => total + count(record), 0);
    const former = teamRecords.filter(record => beatenIn(record).length);
    const years = teamRecords.map(({ result }) => new Date(result.race.racedate).getUTCFullYear());
    return {
        total: sum(({ categories = [] }) => categories.length),
        standing: sum(({ standingIn = [] }) => standingIn.length),
        beaten: sum(record => beatenIn(record).length),
        since: years.length ? Math.min(...years) : null,
        groups: GROUPS.map(surface => ({
            surface,
            // By distance (timed races last), each one's newest first
            records: former.filter(record => (record.relay ? 'relay' : record.surface || 'road') === surface)
                .sort((a, b) => Math.round(a.meters ?? NO_LENGTH) - Math.round(b.meters ?? NO_LENGTH) || String(a.racetypeName).localeCompare(String(b.racetypeName)) ||
                    new Date(b.result.race.racedate).getTime() - new Date(a.result.race.racedate).getTime())
                .map((record, i, all) => ({
                    ...record,
                    kind: beatenIn(record).map(category => category === 'Master' ? 'masters' : 'open').join(' and '),
                    // Once per person: open and masters may have gone to the same one
                    beatenList: Object.values(record.beatenBy ?? {})
                        .filter((one, n, list) => list.findIndex(other => other.member.username === one.member.username) === n),
                    sameAsAbove: all[i - 1]?.racetypeName === record.racetypeName
                }))
        })).filter(group => group.records.length)
    };
}

// ---- Age records: a row per distance, a column per age ----

export interface AgeGrid {
    total: number;
    ages: number[];
    surfaces: number;
    rows: { name: string; surface: string; firstOfSurface: boolean; cells: (AgeRecord | null)[] }[];
}

export function ageGridOf(ageRecords: readonly AgeRecords[]): AgeGrid {
    const held = ageRecords.flatMap(({ ages }) => ages.map(({ age }) => age));
    if (!held.length) return { total: 0, ages: [], surfaces: 0, rows: [] };
    const first = Math.min(...held), ages = Array.from({ length: Math.max(...held) - first + 1 }, (_, i) => first + i);
    const rows = [...ageRecords].sort((a, b) => SURFACES.indexOf(a.surface) - SURFACES.indexOf(b.surface) || (a.meters ?? 0) - (b.meters ?? 0))
        .map(({ name, surface, ages: theirs }, i, all) => ({
            name, surface, firstOfSurface: all[i - 1]?.surface !== surface,
            cells: ages.map(age => theirs.find(record => record.age === age) ?? null)
        }));
    return { total: held.length, ages, rows, surfaces: rows.filter(row => row.firstOfSurface).length };
}
