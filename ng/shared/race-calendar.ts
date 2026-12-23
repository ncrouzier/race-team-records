// The days of the year raced on, over one year or all of them
// (StatsService.buildRaceCalendar)

export interface RaceDay { date: string; count: number; name?: string }
export interface CalendarDay { month: number; day: number; label: string; title: string; count: number; level: number; isBusiest: boolean }
export interface RaceCalendar {
    // 31 days each, null where the month has no such day
    months: { short: string; days: (CalendarDay | null)[] }[];
    daysRaced: number;
    totalDays: number;
    // Shown once there are few enough to go after
    missing: string[];
    showMissing: boolean;
    highlightMissing: boolean;
    busiest: { label: string; count: number; ties: number } | null;
}

export const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8];
export const DAY_NUMBERS = Array.from({ length: 31 }, (_, i) => i + 1);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Few enough to list one by one
const FEW_MISSING = 15, FEW_BUSIEST = 4, NAMES = 4;

const plural = (n: number, one: string, many = one + 's') => n + ' ' + (n === 1 ? one : many);

// year: null for all of them. February 29 is there only when the year has one.
export function raceCalendar(races: readonly RaceDay[], year: number | null): RaceCalendar {
    const raced = new Map<string, { count: number; years: Set<number>; names: Set<string> }>();
    for (const { date, count, name } of races) {
        if (!count) continue;
        const day = new Date(date), key = day.getUTCMonth() + '-' + day.getUTCDate();
        const on = raced.get(key) ?? { count: 0, years: new Set<number>(), names: new Set<string>() };
        raced.set(key, on);
        on.count += count;
        on.years.add(day.getUTCFullYear());
        if (name) on.names.add(name);
    }

    // Shaded by a day's place among the days raced, not by its share of the
    // busiest: New Year's Day alone would turn all the others pale
    const counts = [...raced.values()].map(({ count }) => count).sort((a, b) => a - b);
    const limits = LEVELS.slice(1).map((_, i) => counts[Math.floor(counts.length * (i + 1) / LEVELS.length)] ?? 0);
    const levelOf = (count: number) => (limits.findIndex(limit => count <= limit) + 1) || LEVELS.length;

    const most = counts[counts.length - 1] ?? 0, ties = counts.filter(count => count === most).length;
    // When every day has as many, none is the busiest
    const hasBusiest = ties > 0 && ties < counts.length;
    const busiest: string[] = [], missing: string[] = [];
    let totalDays = 0;

    const months = MONTHS.map((short, month) => {
        const length = new Date(Date.UTC(year ?? 2024, month + 1, 0)).getUTCDate();
        return { short, days: DAY_NUMBERS.map((day): CalendarDay | null => {
            if (day > length) return null;
            totalDays++;
            const label = short + ' ' + day, on = raced.get(month + '-' + day);
            if (!on) {
                missing.push(label);
                return { month, day, label, title: label + ' — never raced', count: 0, level: 0, isBusiest: false };
            }
            const isBusiest = hasBusiest && on.count === most, names = [...on.names];
            if (isBusiest) busiest.push(label);
            const title = label + ' — ' + plural(on.count, 'result') + ' across ' + plural(on.years.size, 'year') +
                (isBusiest ? '  ★ busiest day of the year' + (ties > 1 ? ' (tied with ' + plural(ties - 1, 'other day') + ')' : '') : '') + '\n' +
                names.slice(0, NAMES).join(', ') + (names.length > NAMES ? ' +' + (names.length - NAMES) + ' more' : '');
            return { month, day, label, title, count: on.count, level: levelOf(on.count), isBusiest };
        }) };
    });

    return {
        months, totalDays, missing, daysRaced: raced.size,
        showMissing: missing.length > 0 && missing.length <= FEW_MISSING,
        highlightMissing: missing.length <= FEW_MISSING,
        busiest: hasBusiest ? { label: busiest.length <= FEW_BUSIEST ? busiest.join(', ') : busiest.length + ' days', count: most, ties } : null
    };
}
