import correctionRequests from '../../../app/correctionRequests.js';
import { Clock, NO_CLOCK } from '../results/forms/values';
import type { Change, CorrectionRequest } from './correction';

// The fields a member may change in a result, as the server has them
interface Leg { order: number; legName: string; isTransition: boolean; distance: string | null; time: number | null }
export interface Values {
    racename: string | null; racedate: string | null; country: string | null; state: string | null; distance: string | null; surface: string | null;
    // Only when the race is a timed one (../../shared/timed.ts)
    miles?: number | null;
    time: number | null; resultlink: string | null; comments: string | null; legs: Leg[];
    overallrank: number | null; overalltotal: number | null; genderrank: number | null; gendertotal: number | null; agerank: number | null; agetotal: number | null;
}
export interface Suggestion {
    values: Values;
    runners: { firstname: string; lastname: string }[];
    isMultisport: boolean;
    // Theirs, waiting for an admin
    request: Pick<CorrectionRequest, '_id' | 'note' | 'changes'> | null;
}

interface Rules {
    SURFACES: string[];
    MAX_TEXT: number;
    applyChanges(values: Values, changes: Change[]): Values;
    changesBetween(current: Values, suggested: Values): Change[];
    // 'time', or 'leg:0:time'
    changeKey(change: Change): string;
    describeChange(change: Change): string;
    changedValues(changes: Change[]): object;
}
export const rules: Rules = correctionRequests;

// Hundredths, one field for each part; and back, null when all are empty
export const clockFrom = (time: number | null): Clock => time === null || time === undefined ? NO_CLOCK :
    { hours: Math.floor(time / 360000), minutes: Math.floor(time % 360000 / 6000), seconds: Math.floor(time % 6000 / 100), centiseconds: Math.round(time % 100) };
export const timeFrom = ({ hours, minutes, seconds, centiseconds }: Clock): number | null =>
    [hours, minutes, seconds, centiseconds].every(part => part === null) ? null :
        (hours ?? 0) * 360000 + (minutes ?? 0) * 6000 + (seconds ?? 0) * 100 + (centiseconds ?? 0);

// "was 15:57" under a changed field
export function was(change: Change): string {
    const text = rules.describeChange(change);
    return 'was ' + text.slice(text.indexOf(': ') + 2, text.lastIndexOf(' → '));
}
