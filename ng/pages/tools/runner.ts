// The runner on the age grade podium: a drawing (SVG) whose hair, skin, shorts
// and shoes each member can choose. Here what they can look like, and where they
// stand; runner-figure.ts draws them.

export type Sex = 'male' | 'female';
export const sexKey = (sex: string | null | undefined): Sex => ['female', 'f'].includes((sex ?? '').toLowerCase()) ? 'female' : 'male';

export const COLORS = {
    skin: ['#f7d7bb', '#eec091', '#dda874', '#c68a56', '#a4693c', '#7a4a28', '#513121'],
    hair: ['#1c1410', '#2f2119', '#4a3122', '#6b4423', '#8c5a2b', '#c9a227', '#d8cfc4', '#8a8a8a'],
    shorts: ['#2f3a45', '#1b1b1b', '#123a6b', '#5c1f2e', '#1f5c4a', '#4a3b6b', '#6b6b6b'],
    shoes: ['#1f262e', '#f0f2f4', '#d64545', '#2f7fbf', '#d9e021', '#e07a1f', '#7a4a8c']
} as const;
export type Part = keyof typeof COLORS;

// Paths. back: what shows behind the head.
export interface HairStyle { name: string; front: string; back?: string }

// The head spans y -74.1 (crown) to -58.9 (chin), x ±7. Every style wraps
// down the sides of the skull to roughly ear level and closes with a
// hairline across the brow, so hair sits on the head rather than perching
// on top of it like a cap.
const MALE_HAIR: readonly HairStyle[] = [
    {
        name: 'Short crop',
        front: 'M -7.1 -64.6 Q -7.7 -70.8 -6 -73.5 Q -3.1 -76.1 0 -76' +
               ' Q 3.1 -76.1 6 -73.5 Q 7.7 -70.8 7.1 -64.6' +
               ' Q 6.2 -63.8 5.4 -65 Q 6.3 -68.9 5 -70.7 Q 2.6 -72.1 0 -71.5' +
               ' Q -2.6 -72.1 -5 -70.7 Q -6.3 -68.9 -5.4 -65 Q -6.2 -63.8 -7.1 -64.6 Z'
    },
    {
        name: 'Buzz cut',
        front: 'M -7 -65.6 Q -7.4 -70.9 -5.8 -73.2 Q -3 -75.3 0 -75.2' +
               ' Q 3 -75.3 5.8 -73.2 Q 7.4 -70.9 7 -65.6' +
               ' Q 6.3 -64.9 5.7 -65.8 Q 6.3 -69.3 5.2 -70.9 Q 2.6 -72.2 0 -71.8' +
               ' Q -2.6 -72.2 -5.2 -70.9 Q -6.3 -69.3 -5.7 -65.8 Q -6.3 -64.9 -7 -65.6 Z'
    },
    {
        name: 'Side part',
        front: 'M -7.1 -64.6 Q -8 -71.4 -6.2 -74.2 Q -2.4 -77.4 1.8 -76.6' +
               ' Q 6.2 -75.6 7.3 -70.4 Q 7.6 -67.2 7.1 -64.6' +
               ' Q 6.2 -63.8 5.5 -65 Q 6.1 -68.2 5.6 -70.4 Q 2.2 -72.6 -1.4 -71.6' +
               ' Q -3.6 -71 -5 -70.6 Q -6.3 -68.9 -5.4 -65 Q -6.2 -63.8 -7.1 -64.6 Z'
    },
    {
        // The scalloped outline comes from overlapping discs around the
        // crown — a single smooth dome just reads as a bob. The discs must
        // wind the same way as the dome (sweep-flag 1): under the default
        // nonzero fill rule, opposing winding punches holes instead.
        name: 'Curls',
        front: 'M -7.8 -64.9 Q -9.4 -70.6 -8.2 -74 Q -4.4 -78.2 0 -78 Q 4.4 -78.2 8.2 -74' +
               ' Q 9.4 -70.6 7.8 -64.9 Q 6.9 -64.1 6.1 -65.3 Q 7.3 -69.8 5.9 -71.7' +
               ' Q 3 -73.4 0 -73 Q -3 -73.4 -5.9 -71.7 Q -7.3 -69.8 -6.1 -65.3' +
               ' Q -6.9 -64.1 -7.8 -64.9 Z' +
               ' M -7.9 -71.8 m -2.3 0 a 2.3 2.3 0 1 1 4.6 0 a 2.3 2.3 0 1 1 -4.6 0 Z' +
               ' M -5.4 -76 m -2.5 0 a 2.5 2.5 0 1 1 5 0 a 2.5 2.5 0 1 1 -5 0 Z' +
               ' M -1.4 -78.4 m -2.6 0 a 2.6 2.6 0 1 1 5.2 0 a 2.6 2.6 0 1 1 -5.2 0 Z' +
               ' M 2.8 -78.2 m -2.6 0 a 2.6 2.6 0 1 1 5.2 0 a 2.6 2.6 0 1 1 -5.2 0 Z' +
               ' M 6.4 -75.4 m -2.5 0 a 2.5 2.5 0 1 1 5 0 a 2.5 2.5 0 1 1 -5 0 Z' +
               ' M 8.2 -71.2 m -2.3 0 a 2.3 2.3 0 1 1 4.6 0 a 2.3 2.3 0 1 1 -4.6 0 Z'
    }
];

// Comes further down the sides than the men's, framing the cheekbones.
const FEMALE_HAIRLINE =
    'M -7.2 -62.6 Q -8.3 -70.2 -6.4 -73.6 Q -3.2 -76.9 0 -76.8' +
    ' Q 3.2 -76.9 6.4 -73.6 Q 8.3 -70.2 7.2 -62.6' +
    ' Q 6.2 -61.7 5.2 -63 Q 6.5 -68.7 5.4 -70.9 Q 2.8 -72.7 0 -72.3' +
    ' Q -2.8 -72.7 -5.4 -70.9 Q -6.5 -68.7 -5.2 -63 Q -6.2 -61.7 -7.2 -62.6 Z';

const FEMALE_HAIR: readonly HairStyle[] = [
    {
        name: 'Ponytail',
        back: 'M 4.4 -73.8 Q 12.6 -73 12.8 -64.2 Q 12.8 -57.4 9.3 -53' +
              ' Q 11.3 -58.6 10.7 -63.5 Q 9.9 -69.9 4 -70.8 Z',
        front: FEMALE_HAIRLINE
    },
    {
        name: 'Top knot',
        back: 'M 0 -78.9 m -4.6 0 a 4.6 4.6 0 1 0 9.2 0 a 4.6 4.6 0 1 0 -9.2 0 Z',
        front: FEMALE_HAIRLINE
    },
    {
        name: 'Long',
        back: 'M -6.6 -74.6 Q -11.7 -68 -10.9 -54 Q -10.7 -49.8 -9 -47.8' +
              ' L -4.6 -49.2 Q -5.9 -56 -5.6 -62.4 L 5.6 -62.4' +
              ' Q 5.9 -56 4.6 -49.2 L 9 -47.8 Q 10.7 -49.8 10.9 -54' +
              ' Q 11.7 -68 6.6 -74.6 Z',
        front: FEMALE_HAIRLINE
    },
    {
        name: 'Bob',
        back: 'M -7 -74.4 Q -10.8 -68 -10 -60 Q -9.8 -57.2 -8.4 -55.8' +
              ' L -4.8 -57 Q -5.9 -60.6 -5.7 -63.4 L 5.7 -63.4' +
              ' Q 5.9 -60.6 4.8 -57 L 8.4 -55.8 Q 9.8 -57.2 10 -60' +
              ' Q 10.8 -68 7 -74.4 Z',
        front: FEMALE_HAIRLINE
    },
    {
        name: 'Braid',
        back: 'M 4.4 -73.8 Q 11.8 -72.6 11.6 -63.8 Q 11.4 -56.8 9.7 -50.2' +
              ' L 6.6 -50.8 Q 8.3 -57.2 8.5 -62.8 Q 8.7 -68.8 4 -70.6 Z',
        front: FEMALE_HAIRLINE
    }
];

export const hairFor = (sex: Sex): readonly HairStyle[] => sex === 'female' ? FEMALE_HAIR : MALE_HAIR;

// What a member chose. 'random': another one at each visit.
export type Choice = Record<Part, string> & { hairStyle: number | 'random' };
export type Choices = Record<Sex, Choice>;
export const anyLook = (): Choice => ({ hairStyle: 'random', hair: 'random', skin: 'random', shorts: 'random', shoes: 'random' });

export const choicesOf = (kept: Partial<Record<Sex, Partial<Choice>>> | null | undefined): Choices =>
    ({ male: { ...anyLook(), ...kept?.male }, female: { ...anyLook(), ...kept?.female } });

// With everything decided
export type Look = Record<Part, string> & { style: HairStyle };

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

export function lookOf(choice: Choice, sex: Sex): Look {
    const styles = hairFor(sex), style = (choice.hairStyle !== 'random' && styles[choice.hairStyle]) || pick(styles);
    const color = (part: Part) => choice[part] === 'random' ? pick(COLORS[part]) : choice[part];
    return { style, skin: color('skin'), hair: color('hair'), shorts: color('shorts'), shoes: color('shoes') };
}

// ---- The podium: a step for each class the rest of the site gives medals for,
// and the ground beside it under 70%

export type Level = 'local' | 'regional' | 'national' | 'world';
export const levelAt = (percent: number): Level => percent >= 90 ? 'world' : percent >= 80 ? 'national' : percent >= 70 ? 'regional' : 'local';

// Where the feet are
export const SPOTS: Record<Level, { x: number; y: number }> = {
    local: { x: 36, y: 192 }, regional: { x: 286, y: 150 }, national: { x: 117, y: 128 }, world: { x: 201, y: 100 }
};

// ---- What surrounds the runner, around their feet

export interface Ray { x1: string; y1: string; x2: string; y2: string }
export interface Burst { name: string; delay: number; rays: Ray[] }

// National: fireworks, each a ring of rays with a spark on each tip
function burst(cx: number, cy: number, radius: number, rays: number, name: string, delay: number): Burst {
    return {
        name, delay, rays: Array.from({ length: rays }, (_, i) => {
            const angle = Math.PI * 2 * i / rays, at = (r: number) => [(cx + Math.cos(angle) * r).toFixed(1), (cy + Math.sin(angle) * r).toFixed(1)];
            const [x1, y1] = at(radius * 0.34), [x2, y2] = at(radius);
            return { x1, y1, x2, y2 };
        })
    };
}
export const FIREWORKS: readonly Burst[] = [
    burst(-19, -74, 9.5, 10, 'ag-fx-fw1', 0), burst(18, -83, 8, 9, 'ag-fx-fw2', 0.55),
    burst(2, -93, 7, 8, 'ag-fx-fw3', 1.1), burst(-25, -55, 6, 8, 'ag-fx-fw2', 1.5)
];

// World: flames wrapping the runner in a rough oval. Each is an S-curve that
// bellies out on the away side and curls its tip back in, as a short arc: coming
// to a point it reads as a spike.
function tongue(x: number, baseY: number, h: number, w: number, curl: number): string {
    const tipX = x + curl, tw = Math.max(1.4, w * 0.16);
    return 'M ' + x + ' ' + baseY + ' C ' + (x - w) + ' ' + (baseY - h * 0.28) + ' ' + (x - w * 0.78) + ' ' + (baseY - h * 0.68) +
        ' ' + (tipX - tw) + ' ' + (baseY - h * 0.93) + ' Q ' + tipX + ' ' + (baseY - h) + ' ' + (tipX + tw) + ' ' + (baseY - h * 0.88) +
        ' C ' + (x + w * 0.42) + ' ' + (baseY - h * 0.52) + ' ' + (x + w * 0.9) + ' ' + (baseY - h * 0.24) + ' ' + x + ' ' + baseY + ' Z';
}
export const OUTER_FLAMES: readonly string[] = [
    tongue(-15, -2, 32, 10, 6), tongue(-22, -10, 40, 11, 9), tongue(-26, -26, 42, 11, 10),
    tongue(-24, -44, 38, 10, 11), tongue(-17, -60, 26, 9, 9), tongue(-9, -70, 18, 7, 6),
    tongue(15, -2, 34, 10, -6), tongue(22, -10, 42, 11, -9), tongue(26, -26, 44, 11, -10),
    tongue(24, -44, 40, 10, -11), tongue(17, -60, 28, 9, -9), tongue(9, -70, 19, 7, -6)
];
export const INNER_FLAMES: readonly string[] = [
    tongue(-19, -12, 30, 7, 7), tongue(-21, -32, 30, 7, 8), tongue(-16, -52, 22, 6, 7),
    tongue(19, -12, 31, 7, -7), tongue(21, -32, 31, 7, -8), tongue(16, -52, 23, 6, -7)
];
export const EMBERS = [
    { x: -19, y: -58, r: 0.9, delay: 0 },
    { x: 16, y: -46, r: 0.8, delay: 0.5 },
    { x: -17, y: -34, r: 0.7, delay: 1 },
    { x: 22, y: -66, r: 0.7, delay: 1.4 },
    { x: -22, y: -42, r: 0.8, delay: 1.9 }
];
