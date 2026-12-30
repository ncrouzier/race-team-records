import { Leg, Race, Result } from '../../shared/result';
import { Member, nameOf } from '../../shared/members';
import { isTimed } from '../../shared/timed';
import { yearOf } from '../members/figures';

// The team's miles of a year, laid end to end along a route across the country

export interface Stop { name: string; lat: number; lng: number; mileMarker: number }
// public/data/routes/*.json. Its points are [longitude, latitude].
export interface Route {
    geometry: { coordinates: Point[] };
    orderedStops: Stop[];
    startLabel?: string; startLat?: number; startLng?: number;
}
type Point = [number, number];
export interface MeasuredRoute extends Route { miles: number[] }

export interface Segment {
    // For a race or for a member, whichever the map shows
    race: Race | null;
    member: MemberMiles | null;
    name: string;
    date: string | null;
    detail: string;
    // How many ran the race
    runners: number;
    miles: number;
    from: number;
    to: number;
    color: string;
    points: Point[];
    waypoints: Stop[];
}
export interface MemberMiles extends Pick<Member, '_id' | 'firstname' | 'lastname' | 'username'> { miles: number; races: number }
export interface Waypoint extends Stop {
    order: number;
    reached: boolean;
    left: number;
    byRace: Segment | null;
    byMember: Segment | null;
}
export interface Progress {
    races: Segment[];
    members: Segment[];
    // (without the start)
    waypoints: Waypoint[];
    next: Waypoint | null;
    miles: number;
    routeMiles: number;
    percent: string;
    done: boolean;
}

const COLORS = [
    '#007bff', '#28a745', '#ffc107', '#fd7e14', '#e83e8c', '#dc3545', '#6f42c1', '#20c997',
    '#17a2b8', '#6c757d', '#ff6b6b', '#4ecdc4', '#45b7d1', '#96ceb4', '#feca57'
];
const EARTH_MILES = 3958.8;
const radians = (degrees: number) => degrees * Math.PI / 180;
const less = (a: string, b: string) => (a > b ? 1 : 0) - (a < b ? 1 : 0);

function milesBetween([lng1, lat1]: Point, [lng2, lat2]: Point): number {
    const a = Math.sin(radians(lat2 - lat1) / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(radians(lng2 - lng1) / 2) ** 2;
    return EARTH_MILES * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// With how far along it each of its points is
export function measured(route: Route): MeasuredRoute {
    const points = route.geometry.coordinates;
    let along = 0;
    return { ...route, miles: points.map((point, i) => along += i ? milesBetween(points[i - 1], point) : 0) };
}

// Where a mile of the route is: after which of its points, and exactly
function locate({ miles, geometry: { coordinates: points } }: MeasuredRoute, mile: number): { after: number; point: Point } {
    if (mile >= miles[miles.length - 1]) return { after: points.length - 1, point: points[points.length - 1] };
    if (mile <= 0) return { after: 0, point: points[0] };
    let low = 0, high = miles.length - 1;
    while (low < high - 1) {
        const middle = Math.floor((low + high) / 2);
        if (miles[middle] <= mile) low = middle;
        else high = middle;
    }
    const length = miles[high] - miles[low], share = length > 0 ? (mile - miles[low]) / length : 0;
    return { after: low, point: [points[low][0] + share * (points[high][0] - points[low][0]), points[low][1] + share * (points[high][1] - points[low][1])] };
}

function stretch(route: MeasuredRoute, from: number, to: number): Point[] {
    const end = route.miles[route.miles.length - 1];
    if (from >= end) return [];
    const start = locate(route, from), stop = locate(route, Math.min(to, end));
    return [start.point, ...route.geometry.coordinates.slice(start.after + 1, stop.after + 1), stop.point];
}

type OwnMiles = { miles?: number };
// Only the running of a triathlon; none for a race of no set length that says no distance
function milesOf(race: Race, result: Pick<Result, 'legs'> & OwnMiles): number {
    if (result.legs?.length) return (result.legs as (Leg & OwnMiles)[]).reduce((sum, { legType, miles }) => sum + (legType === 'run' && miles || 0), 0);
    return (race.racetype.isVariable ? result.miles : race.racetype.miles) || 0;
}

function distanceText(race: Race): string {
    const first = race.results?.[0] as (Pick<Result, 'legs'> & OwnMiles) | undefined;
    if (race.isMultisport) {
        const runs = (first?.legs ?? []).filter(({ legType, distanceName }) => legType === 'run' && distanceName);
        return runs.length > 1 ? 'various' : runs[0]?.distanceName ?? 'run';
    }
    if (race.racetype.isVariable && !isTimed(race.racetype)) return race.distanceName || (first?.miles || 0).toFixed(1) + ' mi';
    return race.racetype.name || '';
}

export function progressOf(allRaces: readonly Race[], year: number, route: MeasuredRoute): Progress {
    const stops = route.orderedStops.slice(1), routeMiles = route.miles[route.miles.length - 1];
    const races = allRaces.filter(({ racedate }) => yearOf(racedate) === year).sort((a, b) =>
        new Date(a.racedate).getTime() - new Date(b.racedate).getTime() || less((a.racename || '').toLowerCase(), (b.racename || '').toLowerCase()) || less(a._id, b._id));

    // One after the other along the route
    const layOut = <T>(rows: readonly T[], of: (row: T) => Pick<Segment, 'race' | 'member' | 'name' | 'date' | 'detail' | 'runners' | 'miles'> & { color: number }): Segment[] => {
        let along = 0;
        return rows.map(row => {
            const { color, ...segment } = of(row), from = along, to = along += segment.miles;
            return {
                ...segment, from, to, color: COLORS[color % COLORS.length], points: stretch(route, from, to),
                waypoints: stops.filter(({ mileMarker }) => mileMarker > from && mileMarker <= to)
            };
        });
    };

    const byMember = new Map<string, MemberMiles>();
    const raced = races.map((race, place) => {
        const results = race.racetype ? (race.results ?? []).filter(({ members }) => members?.length) : [];
        for (const result of results) {
            const each = milesOf(race, result) / result.members.length;
            if (!each) continue;
            for (const { _id, firstname, lastname, username } of result.members) {
                const member = byMember.get(_id) ?? { _id, firstname, lastname, username, miles: 0, races: 0 };
                byMember.set(_id, member);
                member.miles += each;
                member.races++;
            }
        }
        return {
            race, place, miles: results.reduce((sum, result) => sum + milesOf(race, result), 0),
            runners: results.reduce((sum, { members }) => sum + members.length, 0)
        };
    }).filter(({ miles }) => miles);

    const raceSegments = layOut(raced, ({ race, place, miles, runners }) =>
        ({ race, member: null, name: race.racename, date: race.racedate, detail: distanceText(race), runners, miles, color: place }));
    const members = [...byMember.values()].sort((a, b) =>
        b.miles - a.miles || less(nameOf(a).toLowerCase(), nameOf(b).toLowerCase()) || less(a._id, b._id)).map((member, place) => ({ member, place }));
    const memberSegments = layOut(members, ({ member, place }) =>
        ({ race: null, member, name: nameOf(member), date: null, detail: member.races + ' races', runners: 0, miles: member.miles, color: place }));

    const miles = raceSegments[raceSegments.length - 1]?.to ?? 0;
    const passedBy = (segments: Segment[], { name }: Stop) => segments.filter(({ waypoints }) => waypoints.some(stop => stop.name === name)).pop() ?? null;
    const waypoints = stops.map((stop, i): Waypoint => {
        const reached = miles >= stop.mileMarker;
        return {
            ...stop, order: i + 1, reached, left: reached ? 0 : stop.mileMarker - miles,
            byRace: reached ? passedBy(raceSegments, stop) : null, byMember: reached ? passedBy(memberSegments, stop) : null
        };
    });
    return {
        races: raceSegments, members: memberSegments, waypoints, next: waypoints.find(({ reached }) => !reached) ?? null,
        miles, routeMiles, percent: routeMiles > 0 ? Math.min(100, miles / routeMiles * 100).toFixed(1) : '0.0', done: miles >= routeMiles
    };
}
