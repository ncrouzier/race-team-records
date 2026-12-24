import { RaceType } from '../../shared/race-types';

export type { RaceType };
export type RaceTypeFields = Omit<RaceType, '_id'>;

export const SURFACES = ['road', 'track', 'trail', 'ultra', 'other', 'multiple', 'pool', 'open water'];
