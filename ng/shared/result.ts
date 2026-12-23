import { Ranking } from './format';
import { Member } from './members';

// The races and results as every list of them has them (/api/raceinfos)

export interface RaceType { _id: string; name: string; surface: string; meters: number; miles: number; isVariable?: boolean }
// An icon or a word an admin gave a race or a result
export interface CustomOption { name: string; text?: string; value: string; width?: string; height?: string }
export interface Achievement { name: string; text: string; value?: { raceCount?: number } }
export interface Leg { legType: string; distanceName?: string }

export interface Race {
    _id: string;
    racename: string;
    racedate: string;
    order?: number;
    racetype: RaceType;
    isMultisport?: boolean;
    // Its own, for a race of no set length: "7.3 miles"
    distanceName?: string;
    location: { country: string; state: string | null };
    customOptions?: CustomOption[];
    results?: Omit<Result, 'race'>[];
}

export interface Result {
    _id: string;
    race: Race;
    members: Member[];
    time: number;
    ranking: Ranking;
    agegrade?: number | null;
    comments?: string;
    resultlink?: string;
    legs?: Leg[];
    achievements?: Achievement[];
    customOptions?: CustomOption[];
}

export interface Icon { text: string; tip?: string; box?: string; image?: string; width?: string; height?: string; custom?: boolean }

const ACHIEVEMENTS: { name: string; icon?: string; box?: string }[] = [
    { name: 'agegrade', icon: '🎖️', box: 'pbBox' }, { name: 'pb', icon: '🧨', box: 'pbBox' }, { name: 'raceCount', box: 'raceCountBox' },
    { name: 'birthday', icon: '🎂' }, { name: 'teamRecord', icon: '🔥' }
];

// What was special about a result: achievements, holidays, and what an admin
// added to it or to its race
export function iconsOf(result: Pick<Result, 'achievements' | 'customOptions'>, race: Pick<Race, 'racedate' | 'customOptions'>): Icon[] {
    const day = new Date(race.racedate), month = day.getUTCMonth(), date = day.getUTCDate();
    const custom = (from: Result['customOptions'], kind: 'race' | 'result'): Icon[] => [
        ...(from ?? []).filter(({ name }) => name === kind + 'Icon')
            .map(({ text, value, width, height }) => ({ text: '', tip: text, image: value, width: width || '16px', height: height || '16px', custom: true })),
        ...(from ?? []).filter(({ name }) => name === kind + 'Text').map(({ text, value }) => ({ text: value, tip: text, custom: true }))
    ];
    return [
        ...ACHIEVEMENTS.flatMap(({ name, icon, box }) => (result.achievements ?? []).filter(one => one.name === name)
            .map(({ text, value }) => ({ text: icon ?? String(value?.raceCount ?? ''), tip: text, box }))),
        // The fourth Thursday of November
        ...month === 10 && day.getUTCDay() === 4 && date >= 22 && date <= 28 ? [{ text: '🦃', tip: 'Thanksgiving Race!' }] : [],
        ...month === 6 && date === 4 ? [{ text: '🎆', tip: 'Fourth of July Race!' }] : [],
        ...custom(race.customOptions, 'race'), ...custom(result.customOptions, 'result')
    ];
}
