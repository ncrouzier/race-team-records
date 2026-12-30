import { Result } from '../../shared/result';
import { bestFirst, isTimed, milesRun, milesText } from '../../shared/timed';

// The team's best results at one distance, as GET /api/results gives them:
// already in order

export type Order = 'time' | '-agegrade';
// The same, as the server sorts: the farthest first at a timed race
export const sortSent = (order: Order, type: Parameters<typeof isTimed>[0]): string => order === 'time' && isTimed(type) ? '-miles time' : order;
export interface Ranked { result: Result; rank: number; label: string; tied: boolean; gap: number | null }

// Equals share a place, and the next one is after all of them: 1st, 1st, 3rd.
// The gap is to the result above, in time or, at a timed race, in miles.
export function ranked(results: readonly Result[], order: Order): Ranked[] {
    const equal = (a: Result, b?: Result) => !!b && (order === '-agegrade' ? a.agegrade === b.agegrade : bestFirst(a.race.racetype)(a, b) === 0);
    let rank = 0;
    return results.map((result, i) => {
        const above = results[i - 1], sameAsAbove = equal(result, above);
        const tied = sameAsAbove || equal(result, results[i + 1]);
        if (!sameAsAbove) rank = i + 1;
        return { result, rank, tied, label: (tied ? 'T' : '') + rank, gap: order === 'time' && above ? gapBetween(above, result) || null : null };
    });
}

function gapBetween(above: Result, result: Result): number {
    const miles = milesRun(result, result.race.racetype);
    return miles ? milesRun(above, above.race.racetype)! - miles : result.time - above.time;
}

// "+0:12", or "−2.5 mi" at a timed race
export const gapShown = ({ result, gap }: Ranked): string =>
    isTimed(result.race.racetype) ? '−' + milesText(gap!) : '+' + gapToAbove(gap!);

// 5:07, or 1:5:07: no zero in front of the minutes
export function gapToAbove(hundredths: number): string {
    const two = (n: number) => String(n).padStart(2, '0');
    const hours = Math.floor(hundredths / 360000), rest = hundredths % 8640000 % 360000;
    const fraction = Math.floor(rest % 6000 % 100);
    return (hours ? hours + ':' : '') + Math.floor(rest / 6000) + ':' + two(Math.floor(rest % 6000 / 100)) + (fraction ? '.' + two(fraction) : '');
}
