import { Leg, Result } from '../../shared/result';

// What a member's results add up to: for their statistics, and to compare two
// members

export interface Figures {
    totalRaces: number;
    yearsRacing: number;
    avgRacesPerYear: number;
    wins: number;
    top3Finishes: number;
    ageGroupWins: number;
    bestAgeGrade: number;
    bestAgeGradeResult: Result | null;
    avgAgeGrade: number;
    totalMiles: number;
}

export const yearOf = (date: string): number => new Date(date).getUTCFullYear();

// Only the running of a triathlon. In races of no set length, their own distance
// when it is on file.
export function milesOf(result: Result): number {
    const { race, legs } = result, { miles: own } = result as Result & { miles?: number };
    if (legs?.length) return (legs as (Leg & { miles?: number })[]).reduce((sum, { legType, miles }) => sum + (legType === 'run' ? miles || 0 : 0), 0);
    return race.racetype?.isVariable && own || race.racetype?.miles || 0;
}

// Overall or among their own sex, whichever is better
const placed = ({ ranking }: Result, atMost: number): boolean =>
    [ranking?.overallrank, ranking?.genderrank].some(rank => !!rank && rank <= atMost);

export function figuresOf(results: readonly Result[]): Figures {
    const years = new Set(results.map(({ race }) => yearOf(race.racedate))).size;
    const graded = results.filter(({ agegrade }) => agegrade);
    const best = graded.reduce<Result | null>((best, result) => best && best.agegrade! >= result.agegrade! ? best : result, null);
    return {
        totalRaces: results.length,
        yearsRacing: years,
        avgRacesPerYear: years ? results.length / years : 0,
        wins: results.filter(result => placed(result, 1)).length,
        top3Finishes: results.filter(result => placed(result, 3)).length,
        ageGroupWins: results.filter(({ ranking }) => ranking?.agerank === 1).length,
        bestAgeGrade: best?.agegrade ?? 0,
        bestAgeGradeResult: best,
        avgAgeGrade: graded.length ? graded.reduce((sum, { agegrade }) => sum + agegrade!, 0) / graded.length : 0,
        totalMiles: results.reduce((sum, result) => sum + milesOf(result), 0)
    };
}
