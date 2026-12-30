import { Ranking } from './format';
import { Member } from './members';

// The races and results as every list of them has them (/api/raceinfos)

export interface RaceType { _id: string; name: string; surface: string; meters: number; miles: number; isVariable?: boolean; duration?: number | null }
// An icon or a word an admin gave a race or a result
export interface CustomOption { name: string; text?: string; value: string; width?: string; height?: string }
export interface Achievement { name: string; text: string; value?: { raceCount?: number; state?: string; country?: string; locationName?: string } }
export interface Leg { legType: string; distanceName?: string; order?: number; legName?: string; time?: number; isTransition?: boolean; meters?: number; miles?: number }
export interface PhotoLink { url?: string; label?: string }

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
    achievements?: Achievement[];
    clubRace?: boolean;
    photoLinks?: PhotoLink[];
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
    // Open or Master, that day
    category?: string;
    // Counts for the records and the standings
    isRecordEligible?: boolean;
    // Its race's, or its own at a timed race (timed.ts)
    miles?: number;
    legs?: Leg[];
    achievements?: Achievement[];
    customOptions?: CustomOption[];
}

export interface Icon { text: string; tip?: string; box?: string; image?: string; width?: string; height?: string; custom?: boolean }

const ACHIEVEMENTS: { name: string; icon?: string; box?: string }[] = [
    { name: 'agegrade', icon: '🎖️', box: 'pbBox' }, { name: 'pb', icon: '🧨', box: 'pbBox' }, { name: 'raceCount', box: 'raceCountBox' },
    { name: 'birthday', icon: '🎂' }, { name: 'teamRecord', icon: '🔥' }
];

type Options = CustomOption[] | undefined;

export const achievementIcons = ({ achievements }: Pick<Result, 'achievements'>): Icon[] =>
    ACHIEVEMENTS.flatMap(({ name, icon, box }) => (achievements ?? []).filter(one => one.name === name)
        .map(({ text, value }) => ({ text: icon ?? String(value?.raceCount ?? ''), tip: text, box })));

// What an admin gave it: pictures, then words
export function addedIcons({ customOptions }: { customOptions?: Options }, to: 'race' | 'result'): Icon[] {
    const added = (kind: string) => (customOptions ?? []).filter(({ name }) => name === to + kind);
    return [
        ...added('Icon').map(({ text, value, width, height }) => ({ text: '', tip: text, image: value, width: width || '16px', height: height || '16px', custom: true })),
        ...added('Text').map(({ text, value }) => ({ text: value, tip: text, custom: true }))
    ];
}

// Of a race: the holiday it was run on, and what an admin gave it
export function raceIcons(race: Pick<Race, 'racedate' | 'customOptions'>): Icon[] {
    const day = new Date(race.racedate), month = day.getUTCMonth(), date = day.getUTCDate();
    return [
        // The fourth Thursday of November
        ...month === 10 && day.getUTCDay() === 4 && date >= 22 && date <= 28 ? [{ text: '🦃', tip: 'Thanksgiving Race!' }] : [],
        ...month === 6 && date === 4 ? [{ text: '🎆', tip: 'Fourth of July Race!' }] : [],
        ...addedIcons(race, 'race')
    ];
}

const SPORTS: Record<string, string> = { swim: '🏊', bike: '🚴', run: '🏃' };

// (raceinfoSportIcons, resultSportIcons)
export function sportsOf({ isMultisport, racetype }: Pick<Race, 'isMultisport' | 'racetype'>, legs?: Leg[]): { icon: string; title: string }[] {
    if (isMultisport) {
        return (legs ?? []).filter(({ legType }) => SPORTS[legType]).map(({ legType, distanceName }) => ({ icon: SPORTS[legType], title: legType + ' (' + distanceName + ')' }));
    }
    const sport = racetype.name === 'Swim' ? 'swim' : racetype.name === 'Cycling' ? 'bike' : null;
    return sport ? [{ icon: SPORTS[sport], title: sport }] : [];
}
