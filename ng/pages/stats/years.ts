// The years to pick from on the Stats pages

export const ALL_TIME = 'All Time';
const FIRST_YEAR = 2013;

export function yearsSince(first = FIRST_YEAR): number[] {
    const now = new Date().getFullYear();
    return Array.from({ length: now - first + 1 }, (_, i) => now - i);
}
