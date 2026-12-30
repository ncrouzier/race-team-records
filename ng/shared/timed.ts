import timedRaces from '../../app/timedRaces.js';
import { timeText } from './format';

// Timed races (app/timedRaces.js): 3 hours, 24 hours... Each result has its own
// distance there, and the farthest is the best

interface Type { name?: string; isVariable?: boolean; duration?: number | null; miles?: number | string | null }
interface Run { time?: number | null; miles?: number | null }

interface Rules {
    isTimed(type: Type | null | undefined): boolean;
    milesRun(result: Run, type: Type): number | null;
    bestFirst(type: Type | null | undefined): (a: Run, b: Run) => number;
    comparable(type: Type | null | undefined): boolean;
    milesText(miles: number): string;
    distanceFrom(given: { miles?: unknown; meters?: unknown }): { miles: number; meters: number } | null;
}
export const { isTimed, milesRun, bestFirst, comparable, milesText, distanceFrom }: Rules = timedRaces;

// What a result is known by: its time, or its distance at a timed race
export function resultText(result: Run, type: Type): string {
    const miles = milesRun(result, type);
    return miles ? milesText(miles) : timeText(result.time ?? 0);
}
// The same of what has its miles for a timed race only (the series, the year in review...)
export const performanceText = ({ time, miles }: Run): string => miles ? milesText(miles) : timeText(time ?? 0);

// The length its pace is worked out from: the runner's at a timed race, else the race's
export const lengthRun = (result: Run, type: Type): number => isTimed(type) ? milesRun(result, type) ?? 0 : Number(type.miles);

// To sort results of any race by time: at a timed one, where all have the same,
// the farthest comes first (300 miles are three seconds)
export const orderTime = (result: Run, type: Type): number =>
    isTimed(type) ? type.duration! - (milesRun(result, type) ?? 0) : result.time ?? 0;

// "24 hours", "5k", or a race's own name for a distance of no set length
export const raceDistance = ({ racetype, distanceName }: { racetype: Type; distanceName?: string }): string =>
    (racetype.isVariable && !isTimed(racetype) ? distanceName : racetype.name) ?? '';

// To a meter or so, for a field
export const shortened = (length: number): number => Number(length.toFixed(3));

const HOUR = 360000, DAY = 24 * HOUR;
// "24 hours", "6 days", "1:30:00"
export function durationText(duration: number): string {
    const days = duration / DAY, hours = duration / HOUR;
    if (Number.isInteger(days) && days > 2) return days + ' days';
    return Number.isInteger(hours) ? hours + (hours === 1 ? ' hour' : ' hours') : timeText(duration);
}
