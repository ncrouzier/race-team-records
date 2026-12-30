import { countryFlag, countryName, stateFlag, stateName } from '../../shared/flags';
import { ordinalSuffix } from '../../shared/format';
import { Member, nameOf } from '../../shared/members';
import { isTimed } from '../../shared/timed';
import { PanelFilters, Params, Read, Tag, TypeOption, Options, ageGradeText, ageOfResult, ageText, atDistance, countOf, dayText, inPlaces, isLimited, isMissing, listOf, monthName, noFilters, panelParams, readPanel, wholeOf, within, without } from './filters';
import { RaceWithResults } from './race';

// The results by race: which races get through the filters, in what order

export interface RaceFilters extends PanelFilters {
    // One day of the year, whatever the year
    day: { month: number; date: number } | null;
}
export const noRaceFilters = (): RaceFilters => ({ ...noFilters(), day: null });
export const raceFilterCount = (filters: RaceFilters): number => countOf(filters) + (filters.day ? 1 : 0);

// ---- In the address ----

export const RACE_PARAMS = ['q', 'types', 'from', 'to', 'minmi', 'maxmi', 'agmin', 'agmax', 'agemin', 'agemax', 'missing', 'distance', 'country', 'state', 'runner', 'month', 'day'];

export const raceParams = (filters: RaceFilters, search: string): Params => ({
    ...panelParams(filters), q: search || null,
    month: filters.day && String(filters.day.month), day: filters.day && String(filters.day.date)
});

// distance=5k is also 5000m on a track; distance=other, odd distances and
// anything that is not run
const SURFACES = ['road', 'track', 'trail', 'ultra'], ON_TRACK: Record<string, string> = { '5k': '5000m', '10k': '10000m' };
const ofDistance = (distance: string) => ({ name, surface, isVariable }: TypeOption): boolean => distance === 'other' ?
    !!isVariable || !SURFACES.includes(surface) : [distance, ON_TRACK[distance]].includes(name.toLowerCase());

export function readRaceFilters(read: Read, options: Options, members: readonly Member[]): RaceFilters {
    const filters = readPanel(read, options), distance = read('distance');
    const month = wholeOf(read('month')) ?? 0, date = wholeOf(read('day')) ?? 0;
    return {
        ...filters,
        types: read('types') || !distance ? filters.types : options.types.filter(ofDistance(distance.toLowerCase())),
        members: listOf(read('runner')).flatMap(entry => {
            const [name, ranking] = entry.split(':');
            const found = members.find(({ username }) => username?.toLowerCase() === name.toLowerCase());
            return found ? [{ _id: found._id, firstname: found.firstname, lastname: found.lastname, username: found.username, ...ranking && { ranking } }] : [];
        }),
        day: month >= 1 && month <= 12 && date >= 1 && date <= 31 ? { month, date } : null
    };
}

// ---- What gets through ----

// A place among "3", or "1-3"
export function isRanked(rank: number | null | undefined, wanted: string): boolean {
    const [from, to = from] = wanted.split('-').map(part => parseInt(part, 10));
    return !!rank && rank >= from && rank <= to;
}

function isFound({ racename, location, racetype, results }: RaceWithResults, search: string): boolean {
    if (search === 'hasbirthday') return results.some(({ achievements }) => achievements?.some(({ name }) => name === 'birthday'));
    const has = (text: string | null | undefined) => !!text?.toLowerCase().includes(search);
    return [racename, location.country, location.state, racetype.name].some(has) ||
        results.some(({ members }) => members.some(({ firstname, lastname, username }) => has(firstname) || has(lastname) || has(username)));
}

// Its length; of a timed race, the farthest anyone ran
const longest = ({ racetype, results }: RaceWithResults): number =>
    isTimed(racetype) ? Math.max(0, ...results.map(({ miles }) => miles || 0)) : racetype.miles;

// Those ages and age grades leave some results of a race out, and the race with its last one
export function matching(races: readonly RaceWithResults[], filters: RaceFilters, search: string): RaceWithResults[] {
    const term = search.toLowerCase(), types = new Set(filters.types.map(({ _id }) => _id));
    const { from, to, day, missing } = filters;
    const kept = races.filter(race => {
        const date = race.racedate.slice(0, 10);
        return (!term || isFound(race, term)) &&
            (!from || date >= from) && (!to || date <= to) &&
            (!day || Number(date.slice(5, 7)) === day.month && Number(date.slice(8)) === day.date) &&
            atDistance(longest(race), filters.distance) && (!types.size || types.has(race.racetype._id)) && inPlaces(race.location, filters) &&
            // Every one of them ran it, placed as wanted overall or in their gender
            filters.members.every(({ _id, ranking }) => race.results.some(result => result.members.some(member => member._id === _id) &&
                (!ranking || isRanked(result.ranking?.overallrank, ranking) || isRanked(result.ranking?.genderrank, ranking)))) &&
            (!missing || race.results.some(result => isMissing(result, missing)));
    });
    const graded = isLimited(filters.ageGrade), aged = isLimited(filters.age);
    if (!graded && !aged) return kept;
    return kept.flatMap(race => {
        const results = race.results.filter(result => (!graded || within(result.agegrade, filters.ageGrade)) && (!aged || within(ageOfResult(result, race.racedate), filters.age)));
        return results.length === race.results.length ? [race] : results.length ? [{ ...race, results }] : [];
    });
}

// ---- The order ----

export type RaceColumn = 'racedate' | 'distance' | 'participation';
export interface RaceSort { by: RaceColumn; up: boolean }
type Compare = (a: RaceWithResults, b: RaceWithResults) => number;
const compared = <T extends string | number>(a: T | null | undefined, b: T | null | undefined): number => a! < b! ? -1 : a! > b! ? 1 : 0;
// Up: from the oldest, the longest, the most runners
const ORDERS: Record<RaceColumn, Compare> = {
    racedate: (a, b) => compared(a.racedate, b.racedate) || compared(a.order, b.order) || compared(a.racename, b.racename),
    distance: (a, b) => compared(longest(b), longest(a)),
    participation: (a, b) => b.results.length - a.results.length
};

// They come newest first. A click sorts what the last click sorted, so that
// equals keep that order: by distance, those of a distance by their runners
export function clicked(sorts: readonly RaceSort[], by: RaceColumn): RaceSort[] {
    const now = sorts[sorts.length - 1] ?? { by: 'racedate', up: false };
    return [...sorts.filter(sort => sort.by !== by), { by, up: now.by === by ? !now.up : true }];
}
export const sorted = (races: readonly RaceWithResults[], sorts: readonly RaceSort[]): RaceWithResults[] =>
    sorts.reduce((list, { by, up }) => list.sort((a, b) => ORDERS[by](a, b) * (up ? 1 : -1)), [...races]);

// ---- The filters above the list ----

const placeText = (ranking: string): string => 'ranked: ' + ranking + (ranking.includes('-') ? '' : ordinalSuffix(Number(ranking)));

// By line, then by what they are
export function raceTags(filters: RaceFilters, options: Options): Tag<RaceFilters>[][][] {
    const { from, to, day, missing, distance, ageGrade, age } = filters;
    const tag = (key: string, on: unknown, label: () => string, off: Partial<RaceFilters>): Tag<RaceFilters>[] => on ? [{ key, type: key, label: label(), off: () => off }] : [];
    const none = noRaceFilters();
    return [[
        tag('date_from', from, () => 'From: ' + dayText(from!, 2), { from: null }),
        tag('date_to', to, () => 'To: ' + dayText(to!, 2), { to: null }),
        tag('calendar_day', day, () => 'Every ' + monthName(day!.month) + ' ' + day!.date, { day: null }),
        tag('missing_ranking', missing, () => 'Missing: ' + missing!.label, { missing: null }),
        tag('distance', isLimited(distance), () => 'Distance: ' + (distance.min ?? 0) + '-' + (distance.max ?? options.distance.max) + ' mi', { distance: none.distance }),
        tag('age_grade', isLimited(ageGrade), () => ageGradeText(ageGrade), { ageGrade: none.ageGrade }),
        tag('age', isLimited(age), () => ageText(age), { age: none.age }),
        filters.types.map((type): Tag<RaceFilters> => ({ key: 'type:' + type._id, type: 'race_type', label: type.name + ' (' + type.surface + ')', off: ({ types }) => ({ types: without(types, type) }) })),
        filters.countries.map((place): Tag<RaceFilters> => ({ key: 'country:' + place.code, type: 'country', label: place.name + ' (' + place.code + ')', off: ({ countries }) => ({ countries: without(countries, place) }) })),
        filters.states.map((place): Tag<RaceFilters> => ({ key: 'state:' + place.code, type: 'state', label: place.name + ' (' + place.code + ')', off: ({ states }) => ({ states: without(states, place) }) }))
    ], [
        filters.members.map((member): Tag<RaceFilters> => ({
            key: 'member:' + member._id, type: 'member', label: nameOf(member), ranking: member.ranking && placeText(member.ranking),
            off: ({ members }) => ({ members: without(members, member) })
        }))
    ]].map(line => line.filter(group => group.length));
}

// ---- What the team won there ----

export interface Won { tip: string; emoji?: string; flag?: string; icon?: string }

export function wonAt({ results, achievements }: RaceWithResults): Won[] {
    const placed = (place: number) => results.some(({ ranking }) => ranking?.overallrank === place || ranking?.genderrank === place);
    const earned = (name: string) => results.reduce((sum, result) => sum + (result.achievements ?? []).filter(one => one.name?.toLowerCase() === name).length, 0);
    const records = earned('teamrecord');
    return !results.length ? [] : [
        ...placed(1) ? [{ emoji: '🏆', tip: 'Race winner!' }] : [],
        ...placed(2) ? [{ emoji: '🥈', tip: '2nd Place' }] : [],
        ...placed(3) ? [{ emoji: '🥉', tip: '3rd Place' }] : [],
        ...earned('pb') ? [{ emoji: '🧨', tip: 'Personal Best on the team' }] : [],
        ...records ? [{ emoji: '🔥', tip: records === 1 ? 'New team record!' : records + ' new team records!' }] : [],
        ...(achievements ?? []).filter(({ name }) => name?.toLowerCase() === 'newlocation').slice(0, 1).map(({ value }) => firstIn(value ?? {})),
        ...results.some(({ agegrade }) => (agegrade ?? 0) >= 90) ? [{ icon: 'ageworld fa fa-star', tip: 'World Class age grade performance' }] : []
    ];
}

function firstIn({ state, country, locationName }: { state?: string; country?: string; locationName?: string }): Won {
    const tip = 'First team race in ' + (state ? stateName(state) : country ? countryName(country) : locationName || 'this location') + '!';
    const flag = state && stateFlag(state);
    return flag ? { tip, flag } : { tip, emoji: !state && country ? countryFlag(country) : '🗺️' };
}
