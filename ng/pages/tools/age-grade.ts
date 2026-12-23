import { clockText, secondsOf } from '../../shared/clock-text';

// The age grade calculator: a time against the standard, the best there is for
// that age, gender, surface and distance

export type Surface = 'Road' | 'Track';
// From the server: seconds by distance ("5k"), among fields of its own
export type Standards = Record<string, unknown>;

export interface Distance { key: string; name: string; miles: number; meters: number; standard: number }

// 72% is no class: it is what the club's kit takes
export const TEAM_KIT = 72;
export const TARGETS = [70, TEAM_KIT, 80, 90];
const LEVELS = [
    { min: 90, key: 'world', label: 'World class', star: 'ageworld' },
    { min: 80, key: 'national', label: 'National class', star: 'agenational' },
    { min: 70, key: 'regional', label: 'Regional class', star: 'ageregional' },
    { min: 0, key: 'local', label: 'Local class', star: '' }
];
export const levelOf = (percent: number) => LEVELS.find(level => percent >= level.min)!;

// name: [shown as, meters, miles]
const DISTANCES: Record<string, [string, number, number]> = {
    '60m': ['60m', 60, 0.0373],
    '100m': ['100m', 100, 0.0621],
    '200m': ['200m', 200, 0.1243],
    '400m': ['400m', 400, 0.2485],
    '800m': ['800m', 800, 0.4971],
    '1000m': ['1000m', 1000, 0.6214],
    '1500m': ['1500m', 1500, 0.9321],
    '1 mile': ['1 mile', 1609.34, 1],
    '3000m': ['3000m', 3000, 1.864],
    '5000m': ['5000m', 5000, 3.107],
    '5k': ['5K', 5000, 3.107],
    '6k': ['6K', 6000, 3.731],
    '4 miles': ['4 miles', 6437.38, 4],
    '8k': ['8K', 8000, 4.97097],
    '5 miles': ['5 miles', 8046.7, 5],
    '10k': ['10K', 10000, 6.214],
    '7 miles': ['7 miles', 12093.4, 7],
    '10000m': ['10,000m', 10000, 6.214],
    '10 miles': ['10 miles', 16093.4, 10],
    '12k': ['12K', 12000, 7.457],
    '15k': ['15K', 15000, 9.321],
    '20k': ['20K', 20000, 12.427],
    '25k': ['25K', 25000, 15.534],
    '30k': ['30K', 30000, 18.641],
    'half marathon': ['Half Marathon', 21097.5, 13.1],
    'marathon': ['Marathon', 42195, 26.2],
    '50k': ['50K', 50000, 31.07],
    '50 miles': ['50 miles', 80467, 50],
    '100k': ['100K', 100000, 62.14],
    '150k': ['150K', 150000, 93.21],
    '100 miles': ['100 miles', 160934, 100],
    '200k': ['200K', 200000, 124.27]
};

export function distancesOf(standards: Standards | null): Distance[] {
    return Object.entries(standards ?? {})
        .filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Object.hasOwn(DISTANCES, entry[0]))
        .map(([key, standard]) => ({ key, standard, name: DISTANCES[key][0], meters: DISTANCES[key][1], miles: DISTANCES[key][2] }))
        .sort((a, b) => a.meters - b.meters);
}

// Hundredths below a minute only: a sprint's standard is a few seconds long
const rounded = (seconds: number) => seconds < 60 ? Math.round(seconds * 100) / 100 : Math.round(seconds);
export const paceOf = (seconds: number, miles: number) => clockText(Math.round(seconds / miles));
export const timeFor = (standard: number, percent: number) => clockText(rounded(standard / (percent / 100)));

export interface Grade { percent: number; pace: string }
// Null for what is not a time
export function gradeOf({ standard, miles }: Distance, time: string): Grade | null {
    const seconds = secondsOf(time);
    return seconds ? { percent: standard / seconds * 100, pace: paceOf(seconds, miles) } : null;
}

// ---- A member's own best at each distance, by age grade ----

export interface Best { percent: number; time: number; racename: string; racedate: string; resultId: string }
interface Race {
    racename: string; racedate: string; racetype?: { name?: string; surface?: string };
    results?: { _id: string; time: number; agegrade?: number; members?: { _id: string }[] }[];
}
const bestKey = (surface: string | undefined, name: string | undefined) => (surface + '|' + name).toLowerCase();

export function bestsOf(races: readonly Race[], memberId: string): Map<string, Best> {
    const bests = new Map<string, Best>();
    for (const { racename, racedate, racetype, results } of races) {
        const key = bestKey(racetype?.surface, racetype?.name);
        for (const { _id, time, agegrade, members } of results ?? []) {
            const percent = Number(agegrade);
            if (percent > (bests.get(key)?.percent ?? 0) && members?.some(member => member._id === memberId)) {
                bests.set(key, { percent, time, racename, racedate, resultId: _id });
            }
        }
    }
    return bests;
}
export const bestAt = (bests: ReadonlyMap<string, Best>, surface: Surface, { key }: Distance) => bests.get(bestKey(surface, key)) ?? null;

// ---- The table under the podium: each standard, and their own best among them ----

export interface TargetRow {
    percent: number; timeText: string; pace: string;
    best: Best | null;
    // Once there is a time: how far from it
    reached: boolean; away: string | null;
}
export function targetRows({ standard, miles }: Distance, seconds: number | null, best: Best | null): TargetRow[] {
    const rows: TargetRow[] = TARGETS.map(percent => {
        const target = standard / (percent / 100), away = seconds === null ? null : Math.abs(seconds - target);
        return {
            percent, timeText: timeFor(standard, percent), pace: paceOf(target, miles), best: null,
            reached: seconds !== null && seconds <= target,
            away: away === null ? null : clockText(standard < 60 ? rounded(away) : Math.round(away))
        };
    });
    if (best) {
        rows.push({
            percent: best.percent, timeText: clockText(rounded(best.time / 100)), pace: paceOf(best.time / 100, miles), best, reached: false, away: null
        });
    }
    return rows.sort((a, b) => a.percent - b.percent);
}

// ---- The same age grade at every other distance ----

// Shown until "All distances" is ticked
const MAIN: Record<Surface, readonly string[]> = {
    Road: ['1 mile', '5k', '8k', '10k', '10 miles', 'half marathon', 'marathon'],
    Track: ['400m', '800m', '1500m', '1 mile', '3000m', '5000m', '10000m']
};

export interface Equivalent {
    key: string; name: string; current: boolean; main: boolean; timeText: string; pace: string;
    best: (Best & { timeText: string; faster: boolean; versus: string }) | null;
}
export function equivalentsOf(
    distances: readonly Distance[], surface: Surface, current: Distance, seconds: number, bests: ReadonlyMap<string, Best>
): Equivalent[] {
    const percent = current.standard / seconds * 100;
    return distances.map(distance => {
        const isCurrent = distance.key === current.key, time = isCurrent ? seconds : rounded(distance.standard / (percent / 100));
        const best = isCurrent ? null : bestAt(bests, surface, distance), difference = best ? best.time / 100 - time : 0;
        return {
            key: distance.key, name: distance.name, current: isCurrent, main: isCurrent || MAIN[surface].includes(distance.key),
            timeText: clockText(time), pace: paceOf(time, distance.miles),
            best: best && {
                ...best, timeText: clockText(rounded(best.time / 100)), faster: difference <= -1,
                versus: Math.abs(difference) < 1 ? 'same' : clockText(rounded(Math.abs(difference))) + (difference < 0 ? ' faster' : ' slower')
            }
        };
    });
}
