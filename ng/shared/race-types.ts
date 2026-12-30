import { isTimed } from './timed';

// A kind of race: a distance on a surface (/api/racetypes)
export interface RaceType {
    _id: string;
    name: string;
    surface: string;
    // None when the distance varies: a race of that type has its own
    meters?: number | string | null;
    miles?: number | string | null;
    isVariable?: boolean;
    // Of a timed race (timed.ts), in hundredths of a second: each result has its own distance
    duration?: number | null;
    hasAgeGradedInfo?: boolean;
}

// Whose distance is given with each race
export const isOdd = (type: RaceType | null | undefined): boolean => !!type?.isVariable && type.surface !== 'multiple' && !isTimed(type);
