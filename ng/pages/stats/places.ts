import { Member } from '../../shared/members';
import { Race } from '../../shared/result';

// The states, or the countries, raced in

export type PlaceKind = 'state' | 'country';
export interface PlaceCount { code: string; count: number }
export interface Traveler extends Pick<Member, '_id' | 'firstname' | 'lastname' | 'username'> { places: PlaceCount[]; races: number }

const placeOf = ({ location }: Race, kind: PlaceKind): string | null =>
    kind === 'country' ? location?.country || null : location?.country === 'USA' && location.state || null;

export const placeWord = (kind: PlaceKind, count: number): string =>
    kind === 'state' ? count === 1 ? 'state' : 'states' : count === 1 ? 'country' : 'countries';

function counted(races: readonly Race[], kind: PlaceKind): PlaceCount[] {
    const counts = new Map<string, number>();
    for (const race of races) {
        const code = placeOf(race, kind);
        if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    return [...counts].map(([code, count]) => ({ code, count }));
}

export const teamPlaces = (races: readonly Race[], kind: PlaceKind): PlaceCount[] => counted(races, kind).sort((a, b) => b.count - a.count);

// Every member with their places, whoever has the most first. A race counts
// once, however many results they have in it.
export function travelers(races: readonly Race[], kind: PlaceKind, placeName: (code: string) => string): Traveler[] {
    const raced = new Map<string, { member: Member; races: Set<Race> }>();
    for (const race of races) {
        if (!placeOf(race, kind)) continue;
        for (const member of (race.results ?? []).flatMap(({ members }) => members ?? [])) {
            const one = raced.get(member._id) ?? { member, races: new Set<Race>() };
            raced.set(member._id, one);
            one.races.add(race);
        }
    }
    return [...raced.values()].map(({ member: { _id, firstname, lastname, username }, races }) => ({
        _id, firstname, lastname, username, races: races.size,
        places: counted([...races], kind).sort((a, b) => b.count - a.count || placeName(a.code).localeCompare(placeName(b.code)))
    })).sort((a, b) => b.places.length - a.places.length || b.races - a.races || (a.lastname || '').localeCompare(b.lastname || ''));
}

