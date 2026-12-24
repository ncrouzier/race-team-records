import { Result } from '../../shared/result';

// The team's best results at one distance, as GET /api/results gives them:
// already in order

export type Order = 'time' | '-agegrade';
export interface Ranked { result: Result; rank: number; label: string; tied: boolean; gap: number | null }

// Equals share a place, and the next one is after all of them: 1st, 1st, 3rd.
// The gap is to the result above.
export function ranked(results: readonly Result[], order: Order): Ranked[] {
    const value = (result?: Result) => order === '-agegrade' ? result?.agegrade : result?.time;
    let rank = 0;
    return results.map((result, i) => {
        const above = results[i - 1], sameAsAbove = i > 0 && value(above) === value(result);
        const tied = sameAsAbove || (i < results.length - 1 && value(results[i + 1]) === value(result));
        if (!sameAsAbove) rank = i + 1;
        return { result, rank, tied, label: (tied ? 'T' : '') + rank, gap: order === 'time' && i > 0 && result.time !== above.time ? result.time - above.time : null };
    });
}

// 5:07, or 1:5:07: no zero in front of the minutes
export function gapToAbove(hundredths: number): string {
    const two = (n: number) => String(n).padStart(2, '0');
    const hours = Math.floor(hundredths / 360000), rest = hundredths % 8640000 % 360000;
    const fraction = Math.floor(rest % 6000 % 100);
    return (hours ? hours + ':' : '') + Math.floor(rest / 6000) + ':' + two(Math.floor(rest % 6000 / 100)) + (fraction ? '.' + two(fraction) : '');
}
