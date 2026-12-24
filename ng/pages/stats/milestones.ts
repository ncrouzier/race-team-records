import { Member } from '../../shared/members';
import { Race } from '../../shared/result';

// Round times, by distance: how many runners broke each, and how often

export type MilestoneView = 'Male' | 'Female' | 'AgeGrade';
export interface Tier {
    label: string;
    count: number;
    runners: number;
    // Of everyone who has ever been on the team, those of this sex for times
    achievers: number;
    memberTotal: number;
    percent: number;
    // In hundredths of a second
    maxTime?: number;
    minAgeGrade?: number;
}
export interface MilestoneRow {
    distance: string;
    racetype: string;
    surfaces: string[];
    results: number;
    tiers: Tier[];
    // The hardest one each member cleared, by its place in the list
    bestTier: Map<string, number>;
}

// The thresholds are each sex's own: with shared ones, the women's side would
// be empty at the hardest of every distance. The hardest is a real outlier, the
// easiest within reach of a good club runner. Minutes, or minutes and seconds.
type Time = number | [number, number];
const DISTANCES: { name: string; label?: string; surfaces: string[]; Male: Time[]; Female: Time[] }[] = [
    // Raced on the track as often as on the road here, both flat
    { name: '1 mile', surfaces: ['road', 'track'], Male: [[4, 30], [4, 45], 5, [5, 30], 6], Female: [[5, 15], [5, 30], [5, 45], [6, 15], 7] },
    { name: '5k', surfaces: ['road'], Male: [15, 16, 17, 18, 19], Female: [[17, 30], 18, 19, 20, 21] },
    { name: '10k', surfaces: ['road'], Male: [31, 33, 34, 36, 38], Female: [37, 38, 40, 42, 44] },
    { name: '10 miles', surfaces: ['road'], Male: [51, 55, 57, 60, 65], Female: [60, 62, 65, 70, 75] },
    { name: 'Half Marathon', label: 'Half marathon', surfaces: ['road'], Male: [70, 75, 80, 85, 90], Female: [80, 85, 90, 95, 100] },
    { name: 'Marathon', surfaces: ['road'], Male: [150, 160, 170, 180, 195], Female: [170, 180, 190, 200, 220] }
];
// For every distance and both sexes. 72 is not a class like the others, but
// the club's kit standard.
const AGE_GRADES = [90, 85, 80, 75, 72];

const hundredths = (time: Time) => (typeof time === 'number' ? time * 60 : time[0] * 60 + time[1]) * 100;
const two = (n: number) => String(n).padStart(2, '0');

// 1:02:03 or 17:30, of a time in hundredths of a second
export function clockText(time: number): string {
    const seconds = Math.round(time / 100), hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds % 3600 / 60);
    return (hours ? hours + ':' + two(minutes) : minutes) + ':' + two(seconds % 60);
}

interface Run { id: string; time: number; agegrade: number }

export function milestones(races: readonly Race[], roster: readonly Member[]): Record<MilestoneView, MilestoneRow[]> {
    const runs = (name: string, surfaces: string[], sex: string): Run[] => races
        .filter(({ racetype }) => racetype?.name === name && surfaces.includes(racetype.surface))
        // One runner only: a relay is no one's own time at the distance
        .flatMap(({ results = [] }) => results.filter(({ time, members, ...more }) =>
            time && members.length === 1 && members[0].sex === sex && (more as { isRecordEligible?: boolean }).isRecordEligible !== false))
        .map(({ time, members, agegrade }) => ({ id: members[0]._id, time, agegrade: Number(agegrade) || 0 }));
    const idsOf = (...sexes: string[]) => new Set(roster.filter(({ sex }) => sexes.includes(sex!)).map(({ _id }) => _id));

    const rowOf = ({ name, label, surfaces }: (typeof DISTANCES)[number], runs: Run[], everyone: Set<string>,
        tiers: { label: string; clears: (run: Run) => boolean; maxTime?: number; minAgeGrade?: number }[]): MilestoneRow => {
        const bestTier = new Map<string, number>();
        for (const run of runs) {
            const best = tiers.findIndex(({ clears }) => clears(run));
            if (best >= 0 && best < (bestTier.get(run.id) ?? Infinity)) bestTier.set(run.id, best);
        }
        return {
            distance: label ?? name, racetype: name, surfaces, results: runs.length, bestTier,
            tiers: tiers.map(({ clears, ...tier }) => {
                const cleared = runs.filter(clears), runners = new Set(cleared.map(({ id }) => id));
                // (someone no longer on file is no part of the share)
                const achievers = [...runners].filter(id => everyone.has(id)).length;
                return {
                    ...tier, count: cleared.length, runners: runners.size, achievers, memberTotal: everyone.size,
                    percent: everyone.size ? Math.round(achievers / everyone.size * 100) : 0
                };
            })
        };
    };
    const times = (sex: 'Male' | 'Female') => DISTANCES.map(distance => rowOf(distance, runs(distance.name, distance.surfaces, sex), idsOf(sex),
        distance[sex].map(hundredths).map(maxTime => ({ label: 'sub-' + clockText(maxTime), maxTime, clears: ({ time }) => time < maxTime }))));

    return {
        Male: times('Male'),
        Female: times('Female'),
        AgeGrade: DISTANCES.map(distance => rowOf(distance,
            ['Male', 'Female'].flatMap(sex => runs(distance.name, distance.surfaces, sex)).filter(({ agegrade }) => agegrade > 0), idsOf('Male', 'Female'),
            AGE_GRADES.map(minAgeGrade => ({ label: minAgeGrade + '%+', minAgeGrade, clears: ({ agegrade }) => agegrade >= minAgeGrade }))))
    };
}
