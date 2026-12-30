// Who gets the free entries (comps) and discounts of a race: the responses of
// a form in a chosen order, the first ones served first.

export interface Response {
    _id: string;
    member?: { firstname: string; lastname: string; username: string; sex?: string; membershipDates?: { start?: string }[] } | null;
    user?: { username: string; email?: string } | null;
    recentResult?: { race?: { _id?: string; racename: string; racedate?: string }; time?: number | null; miles?: number; agegrade?: number | null } | null;
    projectedTimeCentiseconds?: number | null;
    projectedAgeGrade?: number | null;
    actualResult?: { time?: number | null; agegrade?: number | null } | null;
    comments?: string;
    submittedAt?: string | null;
}

export interface Places {
    numComps?: number; numCompsMale?: number; numCompsFemale?: number; splitCompsByGender?: boolean;
    numDiscounts?: number; numDiscountsMale?: number; numDiscountsFemale?: number; splitDiscountsByGender?: boolean;
}

export type Slot = 'comp' | 'discount' | 'cut';
export type Column = 'member' | 'race' | 'recentTime' | 'recentAg' | 'projTime' | 'projAg' | 'submitted';

export const SORT_METHODS = [
    { id: 'recentAg', label: 'Recent race age grade' },
    { id: 'recentTime', label: 'Recent race time' },
    { id: 'projTime', label: 'Projected time' },
    { id: 'projAg', label: 'Projected age grade' },
    { id: 'blendEqual', label: 'Recent AG + Projected AG (equal)' },
    { id: 'blendWeighted', label: 'Recent AG (×2) + Projected AG (×1)' },
    { id: 'random', label: 'Random' },
    { id: 'seniority', label: 'Seniority on team' },
    { id: 'submitted', label: 'First come, first served' },
    { id: 'name', label: 'Name (alphabetical)' },
    { id: 'custom', label: 'Custom' }
] as const;
export type SortMethod = typeof SORT_METHODS[number]['id'];

export function nameOf({ member, user }: Response): string {
    return member ? member.firstname + ' ' + member.lastname : user ? user.username : '—';
}

export function genderOf({ member }: Response): 'male' | 'female' | null {
    const sex = member?.sex?.toLowerCase();
    if (sex === 'male' || sex === 'm') return 'male';
    return sex === 'female' || sex === 'f' ? 'female' : null;
}

export function found(response: Response, search: string): boolean {
    const text = search.trim().toLowerCase();
    return !text || (response.member || response.user ? nameOf(response) : '').toLowerCase().includes(text)
        || (response.recentResult?.race?.racename ?? '').toLowerCase().includes(text);
}

const by = <V extends string | number>(value: (response: Response) => V, direction: 1 | -1) => (a: Response, b: Response): number => {
    const one = value(a), other = value(b);
    return one < other ? -direction : one > other ? direction : 0;
};

const COLUMNS: Record<Column, (response: Response) => string | number> = {
    member: response => nameOf(response).toLowerCase(),
    race: response => response.recentResult?.race?.racename.toLowerCase() ?? '',
    recentTime: response => response.recentResult?.time || 0,
    recentAg: response => response.recentResult?.agegrade || 0,
    projTime: response => response.projectedTimeCentiseconds || 0,
    projAg: response => response.projectedAgeGrade || 0,
    submitted: response => response.submittedAt ? new Date(response.submittedAt).getTime() : 0
};

export const byColumn = (responses: readonly Response[], column: Column, direction: 1 | -1): Response[] =>
    [...responses].sort(by(COLUMNS[column], direction));

// Best first. seed: another one is another random order, and the same one the
// same order whatever is searched for.
export function byMethod(responses: readonly Response[], method: SortMethod, seed: number): Response[] {
    if (method === 'name') return byColumn(responses, 'member', 1);
    const scores = new Map(responses.map((response, i) => [response, score(method, response, i, seed)]));
    if (method === 'blendEqual' || method === 'blendWeighted') {
        const recent = outOf100(responses.map(({ recentResult }) => recentResult?.agegrade ?? null));
        const projected = outOf100(responses.map(({ projectedAgeGrade }) => projectedAgeGrade ?? null));
        const weight = method === 'blendWeighted' ? 2 : 1;
        responses.forEach((response, i) => {
            const a = recent[i], b = projected[i];
            scores.set(response, a !== null && b !== null ? (weight * a + b) / (weight + 1) : a ?? b ?? 0);
        });
    }
    return [...responses].sort(by(response => scores.get(response)!, -1));
}

function score(method: SortMethod, { _id, recentResult, projectedTimeCentiseconds, projectedAgeGrade, member, submittedAt }: Response, i: number, seed: number): number {
    switch (method) {
        case 'recentAg': return recentResult?.agegrade || 0;
        case 'recentTime': return recentResult?.time ? -recentResult.time : -Infinity;
        case 'projTime': return projectedTimeCentiseconds ? -projectedTimeCentiseconds : -Infinity;
        case 'projAg': return projectedAgeGrade || 0;
        case 'random': return random(_id + seed, seed);
        case 'seniority':
            return -Math.min(Infinity, ...(member?.membershipDates ?? []).flatMap(({ start }) => start ? [new Date(start).getTime()] : []));
        case 'submitted': return submittedAt ? -new Date(submittedAt).getTime() : 0;
        default: return i;
    }
}

function random(text: string, seed: number): number {
    let h = seed;
    for (let i = 0; i < text.length; i++) h = Math.sin(h * 9301 + text.charCodeAt(i) * 49297) * 233280;
    return h - Math.floor(h);
}

// From 0 for the lowest to 100 for the highest
function outOf100(values: (number | null)[]): (number | null)[] {
    const known = values.filter(value => value !== null);
    const lowest = Math.min(...known), range = Math.max(...known) - lowest || 1;
    return values.map(value => value === null ? null : (value - lowest) / range * 100);
}

// The comps first, then the discounts among those left: each by gender or not.
// Empty when the form offers neither.
export function slotsOf(ordered: readonly Response[], places: Places): Map<Response, Slot> {
    const { splitCompsByGender, numComps = 0, numCompsMale = 0, numCompsFemale = 0 } = places;
    const { splitDiscountsByGender, numDiscounts = 0, numDiscountsMale = 0, numDiscountsFemale = 0 } = places;
    const slots = new Map<Response, Slot>();
    const comps = splitCompsByGender ? numCompsMale + numCompsFemale : numComps;
    const discounts = splitDiscountsByGender ? numDiscountsMale + numDiscountsFemale : numDiscounts;
    if (!comps && !discounts) return slots;

    const give = (slot: Slot, split: boolean | undefined, all: number, male: number, female: number) => {
        const left = ordered.filter(response => !slots.has(response));
        const winners = split
            ? [...left.filter(r => genderOf(r) === 'male').slice(0, male), ...left.filter(r => genderOf(r) === 'female').slice(0, female)]
            : left.slice(0, all);
        winners.forEach(response => slots.set(response, slot));
    };
    give('comp', splitCompsByGender, numComps, numCompsMale, numCompsFemale);
    give('discount', splitDiscountsByGender, numDiscounts, numDiscountsMale, numDiscountsFemale);
    ordered.forEach(response => { if (!slots.has(response)) slots.set(response, 'cut'); });
    return slots;
}

export type Group = Slot | 'comp-male' | 'comp-female' | 'discount-male' | 'discount-female'
    | 'comp-first' | 'comp-second' | 'comp-third1' | 'comp-third2' | 'comp-third3';

export function emailsOf(group: Group, ordered: readonly Response[], places: Places): string[] {
    const comps = places.numComps ?? 0, slots = slotsOf(ordered, places);
    const half = Math.ceil(comps / 2), third = Math.ceil(comps / 3), twoThirds = Math.ceil(comps * 2 / 3);
    const parts: Partial<Record<Group, [number, number]>> = {
        'comp-first': [0, half], 'comp-second': [half, comps],
        'comp-third1': [0, third], 'comp-third2': [third, twoThirds], 'comp-third3': [twoThirds, comps]
    };
    const part = parts[group];
    const [slot, gender] = group.split('-');
    const chosen = part ? ordered.slice(...part)
        : ordered.filter(response => slots.get(response) === slot && (!gender || genderOf(response) === gender));
    return chosen.flatMap(({ user }) => user?.email ? [user.email] : []);
}

// 35:54 or 1:02:03, without the hundredths
export function clockText(hundredths: number | null | undefined): string {
    if (hundredths === null || hundredths === undefined) return '—';
    const two = (n: number) => String(n).padStart(2, '0');
    const seconds = Math.floor(Math.abs(hundredths) / 100), hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds % 3600 / 60);
    return (hours ? hours + ':' + two(minutes) : minutes) + ':' + two(seconds % 60);
}

// How much b is above a, to a tenth
export function difference(a: number | null | undefined, b: number | null | undefined): number | null {
    return typeof a !== 'number' || typeof b !== 'number' ? null : parseFloat((b - a).toFixed(1));
}
