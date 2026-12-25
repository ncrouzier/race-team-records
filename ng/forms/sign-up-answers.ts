import { clockText } from '../pages/comp-race-forms/responses';
import { timeOf } from './typed';

// What a member answers on a race's sign-up form, apart from its look (sign-up.ts)

// One of the member's results, as they are offered and as a response keeps it
export interface RecentResult {
    _id?: string;
    time: number;
    agegrade?: number | null;
    race?: { racename: string; racedate?: string | null } | null;
    // Typed by the member instead of picked
    isManual?: boolean;
}

export interface MyResponse {
    recentResult?: RecentResult | null;
    projectedTimeCentiseconds?: number | null;
    projectedAgeGrade?: number | null;
    comments?: string;
}

// The choices of the list that are not a result
export const MANUAL = '__manual__', NONE = '__none__';

export interface Answers {
    // The id of a result, MANUAL, NONE, or '' for nothing yet
    picked: string;
    racename: string;
    racedate: string;
    time: string;
    projected: string;
    comments: string;
}

export const noAnswers = (): Answers => ({ picked: '', racename: '', racedate: '', time: '', projected: '', comments: '' });

const typed = (hundredths?: number | null): string => hundredths ? clockText(hundredths) : '';

export const gradeText = (grade: number | null | undefined): string => grade == null ? '—' : Number(grade).toFixed(2) + '%';

// A response already sent, to change it
export function answersOf({ recentResult, projectedTimeCentiseconds, comments }: MyResponse): Answers {
    const answers = { ...noAnswers(), projected: typed(projectedTimeCentiseconds), comments: comments || '' };
    if (!recentResult) return { ...answers, picked: NONE };
    if (!recentResult.isManual) return { ...answers, picked: recentResult._id ?? '' };
    const { race, time } = recentResult;
    return { ...answers, picked: MANUAL, racename: race?.racename ?? '', racedate: race?.racedate?.slice(0, 10) ?? '', time: typed(time) };
}

// What is wrong, or ''
export function problemOf({ picked, racename, racedate, time, projected }: Answers): string {
    if (!picked) return 'Please select or enter a recent race result, or choose "I have no recent result".';
    if (picked === MANUAL) {
        if (!racename.trim()) return 'Please enter the race name for your recent result.';
        if (!racedate) return 'Please enter the race date for your recent result.';
        if (!timeOf(time)) return 'Please enter a valid time for your recent result (e.g. 42:30).';
    }
    return projected.trim() && !timeOf(projected) ? 'Projected time format is invalid (use M:SS, MM:SS, or H:MM:SS).' : '';
}

// What the server is sent
export function payloadOf({ picked, racename, racedate, time, projected, comments }: Answers): object {
    return {
        projectedTimeCentiseconds: timeOf(projected),
        comments,
        ...picked === MANUAL ? { manualResult: { racename: racename.trim(), racedate, time: timeOf(time) } }
            : picked && picked !== NONE ? { recentResultId: picked } : {}
    };
}

// "Fern 10K (Apr 4, 2027, 40:10, 71.20%)"
export function resultLabel({ race, time, agegrade }: RecentResult): string {
    const day = race?.racedate && new Date(race.racedate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
    return (race?.racename ?? 'Unknown race') + ' (' + [day, clockText(time), agegrade && gradeText(agegrade)].filter(Boolean).join(', ') + ')';
}

// "Fern 10K — (40:10, 71.20%)"
export const sentLabel = ({ race, time, agegrade }: RecentResult): string =>
    (race?.racename ?? '') + ' — (' + clockText(time) + (agegrade ? ', ' + gradeText(agegrade) : '') + ')';
