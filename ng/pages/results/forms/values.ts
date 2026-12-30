import { Day, dayOf, midnight, today } from '../../../shared/days';
import { Ranking } from '../../../shared/format';
import { Member } from '../../../shared/members';
import { RaceType } from '../../../shared/race-types';
import { distanceFrom, isTimed } from '../../../shared/timed';

// What the result and race forms start from, and what they send

// ---- Times, one field for each part ----

export interface Clock { hours: number | null; minutes: number | null; seconds: number | null; centiseconds: number | null }
export const NO_CLOCK: Clock = { hours: null, minutes: null, seconds: null, centiseconds: null };

export const clockOf = (time: number): Clock => ({
    hours: Math.floor(time / 360000), minutes: Math.floor(time % 360000 / 6000), seconds: Math.floor(time % 6000 / 100), centiseconds: Math.floor(time % 100)
});
export const hundredthsIn = ({ hours, minutes, seconds, centiseconds }: Clock): number =>
    (hours ?? 0) * 360000 + (minutes ?? 0) * 6000 + (seconds ?? 0) * 100 + (centiseconds ?? 0);

// ---- Fields left as they were are sent as they were ----

// (many older races and results have no order, no distance name and so on: an
// empty field must not become an empty text in the database)
export const unlessSame = <T>(now: T, before: T | null | undefined, empty: T): T | null | undefined => now === (before ?? empty) ? before : now;

// ---- The race ----

export interface RaceDraft {
    _id?: string;
    racename?: string;
    // As the server has it
    racedate?: string;
    order?: number | null;
    racetype?: RaceType | null;
    distanceName?: string | null;
    location?: { country?: string | null; state?: string | null };
    isMultisport?: boolean;
    clubRace?: boolean;
}

export interface RaceValues {
    racename: string; racedate: Day | null; order: number | null; racetype: RaceType | null;
    distanceName: string; meters: string | number | null; miles: string | number | null;
    country: string | null; state: string | null; isMultisport: boolean; clubRace: boolean;
}

export const raceValues = (race: RaceDraft): RaceValues => ({
    racename: race.racename ?? '', racedate: dayOf(race.racedate), order: race.order ?? null, racetype: race.racetype ?? null,
    distanceName: race.distanceName ?? '', meters: race.racetype?.meters ?? null, miles: race.racetype?.miles ?? null,
    country: race.location?.country || null, state: race.location?.state || null, isMultisport: !!race.isMultisport, clubRace: !!race.clubRace
});

// before: the race the form started from
export function raceFrom<R extends RaceDraft>(values: RaceValues, before: R): R {
    const { racetype, meters, miles } = values, timed = isTimed(racetype);
    return {
        ...before,
        racename: values.racename.trim(),
        // (some have a time of day)
        racedate: values.racedate === dayOf(before.racedate) ? before.racedate : values.racedate ? midnight(values.racedate) : undefined,
        order: unlessSame(values.order, before.order, null),
        // (at a timed race, each result has its distance)
        racetype: racetype?.isVariable ? { ...racetype, meters: timed ? null : meters, miles: timed ? null : miles } : racetype,
        distanceName: unlessSame(timed ? '' : values.distanceName.trim(), before.distanceName, ''),
        location: { ...before.location, country: values.country, state: unlessSame(values.state, before.location?.state, null) },
        isMultisport: unlessSame(values.isMultisport, before.isMultisport, false) ?? undefined,
        clubRace: unlessSame(values.clubRace, before.clubRace, false) ?? undefined
    };
}

// What makes it the same race as one on the site (app/raceMatch.js); empty
// while it is not known enough to ask
export function raceKey(race: RaceDraft): string {
    if (!race.racename || !race.racetype?.name) return '';
    const { country, state } = race.location ?? {};
    return [race._id, race.racename, race.racetype._id || race.racetype.name, race.racedate, country, state, race.distanceName, !!race.isMultisport, race.order].join('|');
}

// ---- What an admin adds to a race or a result ----

// Its value written as JSON, or as it is when it is a text
export interface Extra { _id?: string; name: string; text: string; value: unknown }
export interface ExtraValues { name: string; text: string; written: string }

export const extraValues = ({ name, text, value }: Partial<Extra>, indent = 0): ExtraValues => ({
    name: name ?? '', text: text ?? '',
    written: value === undefined || value === null ? '' : typeof value === 'object' ? JSON.stringify(value, null, indent) : String(value)
});
export function valueIn(written: string): unknown {
    if (!written.trim()) return '';
    try { return JSON.parse(written); } catch { return written; }
}
export const extraFrom = ({ name, text, written }: ExtraValues, before: Partial<Extra> = {}): Extra => ({ ...before, name, text, value: valueIn(written) });

// ---- The result ----

export interface Leg {
    legName?: string; legType?: string | null; isTransition?: boolean; order?: number; time?: number;
    miles?: string | number | null; meters?: string | number | null; distanceName?: string;
}

export interface ResultDraft {
    _id?: string;
    race: RaceDraft;
    members: (Member | null)[];
    time: Clock;
    // Its own distance, at a timed race
    miles?: number | null;
    meters?: number | null;
    ranking: Ranking;
    // Null when it is one sport
    legs: Leg[] | null;
    comments?: string;
    resultlink?: string | null;
    isRecordEligible?: boolean;
    customOptions: Partial<Extra>[];
}
export type StoredResult = Omit<ResultDraft, 'time' | 'members' | 'customOptions' | 'legs' | 'ranking'> &
    { members: Member[]; time: number; customOptions?: Extra[]; legs?: Leg[] | null; ranking?: Ranking | null };

export const editing = (result: StoredResult): ResultDraft => ({
    ...result,
    race: onlyInUsa(result.race), time: clockOf(result.time), ranking: { ...result.ranking }, legs: result.legs ?? null,
    // (the options are saved anew, without their ids)
    customOptions: (result.customOptions ?? []).map(({ _id, ...option }) => option)
});

// The distance the form starts from. A result whose race becomes a timed one has the race's.
export const distanceOf = (draft: Pick<ResultDraft, '_id' | 'miles' | 'meters' | 'race'>): Distance | null =>
    distanceFrom(draft) ?? (draft._id ? distanceFrom(draft.race.racetype ?? {}) : null);
export interface Distance { miles: number; meters: number }
// To a meter or so
export const shortened = (length: number): number => Number(length.toFixed(3));

// Someone else's in the same race: the same page of results, and size of field
export const likeAnother = ({ race, resultlink, ranking, legs, isRecordEligible }: StoredResult): ResultDraft => ({
    race: onlyInUsa(race), members: [null], time: NO_CLOCK, ranking: ranking?.overalltotal ? { overalltotal: ranking.overalltotal } : {},
    legs: withoutTimes(legs), resultlink, isRecordEligible, customOptions: []
});

// What the last one added leaves for the next (../../shared/kept.ts)
export type Keeper = { recall: <T>(key: string) => T | null; keep: (key: string, value: unknown) => void };

export function nextOne({ recall }: Pick<Keeper, 'recall'>): ResultDraft {
    const race = recall<RaceDraft>('race');
    return {
        race: onlyInUsa({ ...race ?? { racedate: midnight(today()) }, location: { country: recall<string>('country') ?? 'USA', state: recall<string>('state') ?? 'MD' } }),
        members: [null], time: NO_CLOCK,
        ranking: { agetotal: recall('agetotal'), gendertotal: recall('gendertotal'), overalltotal: recall('overalltotal') },
        legs: race?.isMultisport ? withoutTimes(recall<Leg[]>('legs')) : null,
        resultlink: recall('resultLink'), isRecordEligible: true, customOptions: []
    };
}

export function keepForNext({ race, legs, ranking, resultlink }: { race: RaceDraft; legs?: Leg[] | null; ranking?: Ranking; resultlink?: string | null }, { keep }: Pick<Keeper, 'keep'>): void {
    const values = {
        race, legs, resultLink: resultlink, country: race.location?.country, state: race.location?.state,
        agetotal: ranking?.agetotal, gendertotal: ranking?.gendertotal, overalltotal: ranking?.overalltotal
    };
    for (const [key, value] of Object.entries(values)) keep(key, value ?? null);
}
export const KEPT = ['race', 'resultLink', 'agetotal', 'gendertotal', 'overalltotal', 'legs'];

export const nothingYet = (): ResultDraft =>
    ({ race: {}, members: [null], time: NO_CLOCK, ranking: {}, legs: null, isRecordEligible: true, customOptions: [] });

export const TRIATHLON: Leg[] = [
    { legName: 'Swim', legType: 'swim' }, { legName: 'Transition 1', isTransition: true }, { legName: 'Bike', legType: 'bike' },
    { legName: 'Transition 2', isTransition: true }, { legName: 'Run', legType: 'run' }
];

function withoutTimes(legs: Leg[] | null | undefined): Leg[] | null {
    return legs?.map(leg => ({ ...leg, time: undefined })) ?? null;
}
const onlyInUsa = (race: RaceDraft): RaceDraft =>
    ({ ...race, location: { ...race.location, state: race.location?.country === 'USA' ? race.location.state : null } });

// What the result form sends of its race
export function raceOfResult(race: RaceDraft): RaceDraft {
    const { racetype, isMultisport } = race;
    return {
        ...race, isMultisport: !!isMultisport,
        // Of the distance type, when that says it all
        distanceName: !isMultisport && (racetype?.isVariable === false || isTimed(racetype)) ? undefined : race.distanceName,
        racetype: racetype?.surface === 'multiple' ? { ...racetype, meters: 0, miles: 0 } : racetype
    };
}
export const hasPlaces = (ranking: Ranking): boolean => Object.values(ranking).some(place => place !== null && place !== undefined);
