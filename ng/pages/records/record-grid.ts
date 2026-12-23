// The team's records as a grid: the best result of each distance, for each age
// or year

export interface Runner {
    _id: string; firstname: string; lastname: string; username?: string; sex: string; dateofbirth?: string;
}
export interface GridResult { members?: Runner[]; time?: number; agegrade?: number; isRecordEligible?: boolean }
export interface GridRace {
    _id: string; racename: string; racedate: string; isMultisport?: boolean;
    racetype?: { name: string; surface: string; meters: number; isVariable?: boolean };
    results?: GridResult[];
}

export type Surface = 'Road' | 'Track' | 'Trail' | 'Ultra' | 'Custom';
export type Sexes = 'Men' | 'Women' | 'Both';
export type Best = 'time' | 'agegrade';

export interface Distance { key: string; name: string; meters: number; surface: string }
export interface Holding {
    raceId: string; racename: string; racedate: string; row: number; time: number; agegrade?: number;
    member: Runner; holder: string;
}
// By "surface|sex|row|distance"
export interface Bests { time: Map<string, Holding>; agegrade: Map<string, Holding>; distances: Map<string, Distance> }

export interface Holder { key: string; name: string; initials: string; username?: string; memberId: string; count: number }
export interface Grid {
    rows: number[];
    cells: Map<number, Map<string, Holding>>;
    allTime: Map<string, Holding>;
    distances: Distance[];              // of this surface, shortest first
}

const SURFACES: Record<Surface, readonly string[]> = {
    Road: ['road'], Ultra: ['ultra'], Track: ['track'], Trail: ['trail'], Custom: ['road', 'ultra', 'track', 'trail']
};
export const isSurface = (text: string | null): text is Surface => !!text && Object.hasOwn(SURFACES, text);

const keyOf = (member: Runner) => member.username || member.firstname + member.lastname;
export const initialsOf = (member: Runner) => (member.firstname.charAt(0) + member.lastname.charAt(0)).toUpperCase();

// Both by the calendar of the database (UTC)
export function ageAt(birthday: string, date: string): number {
    const born = new Date(birthday), then = new Date(date);
    const early = then.getUTCMonth() < born.getUTCMonth() ||
        (then.getUTCMonth() === born.getUTCMonth() && then.getUTCDate() < born.getUTCDate());
    return Math.max(0, then.getUTCFullYear() - born.getUTCFullYear() - (early ? 1 : 0));
}
// The row a result goes in, or null for none
export type RowOf = (race: GridRace, member: Runner) => number | null;
export const byAge: RowOf = (race, member) => member.dateofbirth ? ageAt(member.dateofbirth, race.racedate) : null;
export const byYear: RowOf = race => new Date(race.racedate).getUTCFullYear();

export function bestsOf(races: readonly GridRace[], rowOf: RowOf): Bests {
    const bests: Bests = { time: new Map(), agegrade: new Map(), distances: new Map() };
    for (const race of races) {
        const type = race.racetype;
        if (!type || type.isVariable || race.isMultisport || !SURFACES.Custom.includes(type.surface)) continue;
        const distance = type.surface + '|' + type.name;
        if (!bests.distances.has(distance)) {
            bests.distances.set(distance, { key: distance, name: type.name, meters: type.meters, surface: type.surface });
        }
        for (const result of race.results ?? []) {
            if (result.members?.length !== 1 || result.isRecordEligible === false) continue;
            const member = result.members[0];
            const row = rowOf(race, member);
            if (row === null) continue;
            const key = [type.surface, member.sex, row, type.name].join('|');
            const holding: Holding = {
                raceId: race._id, racename: race.racename, racedate: race.racedate, row, time: result.time || 0, agegrade: result.agegrade,
                member, holder: keyOf(member)
            };
            for (const by of ['time', 'agegrade'] as const) {
                if ((result[by] ?? 0) > 0 && beats(holding, bests[by].get(key), by)) bests[by].set(key, holding);
            }
        }
    }
    return bests;
}

function beats(one: Holding, other: Holding | undefined, by: Best): boolean {
    if (!other) return true;
    return by === 'time' ? one.time < other.time : (one.agegrade ?? 0) > (other.agegrade ?? 0);
}

export function gridOf(bests: Bests, surface: Surface, sexes: Sexes, by: Best, newestFirst: boolean): Grid {
    const cells: Grid['cells'] = new Map(), allTime: Grid['allTime'] = new Map(), used = new Set<string>();
    for (const [key, holding] of bests[by]) {
        const [ground, sex, , name] = key.split('|');
        if (!SURFACES[surface].includes(ground)) continue;
        if (!((sex === 'Male' && sexes !== 'Women') || (sex === 'Female' && sexes !== 'Men'))) continue;
        const distance = ground + '|' + name;
        used.add(distance);
        const row = cells.get(holding.row) ?? new Map<string, Holding>();
        cells.set(holding.row, row);
        if (beats(holding, row.get(distance), by)) row.set(distance, holding);
    }
    const rows = [...cells.keys()].sort((a, b) => a - b);
    // (the first row to hold a tied record keeps it, oldest or youngest first)
    for (const row of rows) {
        for (const [distance, holding] of cells.get(row)!) {
            if (beats(holding, allTime.get(distance), by)) allTime.set(distance, holding);
        }
    }
    // (their colours in this order, whatever is shown first)
    rows.forEach(row => cells.get(row)!.forEach(holding => colorOf(holding.holder)));
    // (of the same length, the latest run first: 10K on the road and on a track)
    const distances = [...used].map(key => bests.distances.get(key)!).sort((a, b) => a.meters - b.meters);
    return { rows: newestFirst ? rows.reverse() : rows, cells, allTime, distances };
}

export interface DistanceGroup { label: string; distances: Distance[] }
export function groupsOf(distances: readonly Distance[]): DistanceGroup[] {
    return ['Road', 'Ultra', 'Track', 'Trail']
        .map(label => ({ label, distances: distances.filter(distance => distance.surface === label.toLowerCase()) }))
        .filter(group => group.distances.length);
}

// Who holds the records of these distances, those with the most first
export function holdersOf(grid: Grid, shown: readonly Distance[]): Holder[] {
    const keys = new Set(shown.map(distance => distance.key));
    const holders = new Map<string, Holder>();
    // (oldest or lowest row first, whichever way they are shown)
    for (const row of [...grid.rows].sort((a, b) => a - b)) {
        for (const [distance, { member, holder }] of grid.cells.get(row)!) {
            if (!keys.has(distance)) continue;
            const known = holders.get(holder);
            if (known) known.count++;
            else holders.set(holder, {
                key: holder, name: member.firstname + ' ' + member.lastname, username: member.username, memberId: member._id, count: 1,
                // (of the name as written: "Mary Ann Smith" is MA)
                initials: member.firstname.charAt(0) + (member.firstname + ' ' + member.lastname).split(' ')[1].charAt(0)
            });
        }
    }
    return [...holders.values()].sort((a, b) => b.count - a.count);
}

const PALETTE = [
        // indigo / violet
        '#312e81', '#3730a3', '#4338ca', '#4f46e5', '#6366f1',
        '#4c1d95', '#5b21b6', '#6d28d9', '#7c3aed', '#8b5cf6',
        '#7e22ce', '#9333ea',
        // fuchsia / purple-pink
        '#a855f7', '#86198f', '#a21caf', '#c026d3', '#d946ef',
        '#701a75', '#831843', '#9d174d',
        // pink / rose
        '#be185d', '#db2777', '#ec4899',
        '#881337', '#9f1239', '#be123c',
        // red
        '#e11d48', '#7f1d1d', '#991b1b', '#b91c1c', '#dc2626', '#ef4444', '#c62828',
        // orange / red-orange
        '#7c2d12', '#9a3412', '#c2410c', '#ea580c', '#f97316', '#bf360c', '#e64a19',
        // amber / warm orange
        '#78350f', '#92400e', '#b45309', '#d97706', '#f59e0b', '#e65100', '#ef6c00',
        // yellow / lime (dark shades)
        '#713f12', '#854d0e', '#a16207', '#ca8a04',
        '#365314', '#3f6212', '#4d7c0f', '#65a30d',
        // green
        '#14532d', '#166534', '#15803d', '#16a34a', '#1b5e20', '#2e7d32', '#388e3c', '#43a047',
        // emerald / jade
        '#064e3b', '#065f46', '#047857', '#059669', '#10b981', '#00695c', '#00796b',
        // teal
        '#134e4a', '#115e59', '#0f766e', '#0d9488', '#14b8a6', '#004d40', '#00897b',
        // cyan
        '#164e63', '#155e75', '#0e7490', '#0891b2', '#06b6d4', '#006064', '#00838f',
        // sky / blue
        '#0c4a6e', '#075985', '#0369a1', '#0284c7', '#0ea5e9',
        '#1e3a8a', '#1e40af', '#1d4ed8', '#2563eb',
        // blue (material)
        '#3b82f6', '#0d47a1', '#1565c0', '#1976d2', '#1e88e5', '#283593', '#303f9f', '#3949ab',
        // indigo / blue-gray
        '#5c6bc0', '#263238', '#37474f', '#455a64', '#0097a7', '#00acc1',
        // deep purple / magenta
        '#4a148c', '#6a1b9a', '#7b1fa2', '#8e24aa', '#880e4f', '#ad1457', '#c2185b', '#d81b60',
        // brown / warm neutral
        '#3e2723', '#4e342e', '#5d4037', '#6d4c41', '#78909c',
    ];

// A colour for each member, dealt at random when the site is opened and kept until it is left
const deck = [...PALETTE];
for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
}
const dealt = new Map<string, string>();
export function colorOf(holder: string): string {
    if (!dealt.has(holder)) dealt.set(holder, deck[dealt.size % deck.length]);
    return dealt.get(holder)!;
}
