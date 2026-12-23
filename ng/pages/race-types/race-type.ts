export interface RaceType {
    _id: string;
    name: string;
    surface: string;
    // None when the distance varies
    meters?: number | null;
    miles?: number | null;
    isVariable?: boolean;
    hasAgeGradedInfo?: boolean;
}

export type RaceTypeFields = Omit<RaceType, '_id'>;

export const SURFACES = ['road', 'track', 'trail', 'ultra', 'other', 'multiple', 'pool', 'open water'];
