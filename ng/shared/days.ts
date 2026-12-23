// Days as text, "2027-06-15": what a race, a volunteer job or a birthday has.
//
// The database keeps such a day as midnight UTC, which is the evening before
// in Maryland, and mixing the two is how dates end up a day off. So here a day
// never becomes a Date in anybody's time zone: it comes in through dayOf(),
// goes out through midnight(), and is text in between.
export type Day = string;

const MS_PER_DAY = 86400000;
const pad = (n: number, width = 2) => String(n).padStart(width, '0');

export const makeDay = (year: number, month: number, date: number): Day => fromUtc(utc(year, month, date));

// Date.UTC() takes the years 0 to 99 for 1900 to 1999
function utc(year: number, month: number, date: number): Date {
    const result = new Date(0);
    result.setUTCFullYear(year, month - 1, date);
    return result;
}

function fromUtc(date: Date): Day {
    return pad(date.getUTCFullYear(), 4) + '-' + pad(date.getUTCMonth() + 1) + '-' + pad(date.getUTCDate());
}

function toUtc(day: Day): Date {
    const { year, month, date } = parts(day);
    return utc(year, month, date);
}

// The day a date from the server stands for
export function dayOf(value: string | Date | null | undefined): Day | null {
    const date = value ? new Date(value) : null;
    return date && !isNaN(date.getTime()) ? fromUtc(date) : null;
}

// What the server is sent, and gives back
export const midnight = (day: Day): string => day + 'T00:00:00.000Z';

// By the visitor's own calendar: at 9 pm it is not tomorrow yet
export const today = (now = new Date()): Day => makeDay(now.getFullYear(), now.getMonth() + 1, now.getDate());

// What someone typed: a day that exists, written in full, or null
export function parseDay(text: string): Day | null {
    const match = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text.trim());
    if (!match) return null;
    const day = makeDay(Number(match[1]), Number(match[2]), Number(match[3]));
    return day === match[0] ? day : null;   // (February 30 became March 2)
}

export function parts(day: Day): { year: number; month: number; date: number } {
    const [year, month, date] = day.split('-').map(Number);
    return { year, month, date };
}

// 0 for Sunday
export const weekday = (day: Day): number => toUtc(day).getUTCDay();

export const addDays = (day: Day, days: number): Day => fromUtc(new Date(toUtc(day).getTime() + days * MS_PER_DAY));

export const daysInMonth = (year: number, month: number): number => utc(year, month + 1, 0).getUTCDate();

// The same date that many months away, or the last one of a shorter month
export function addMonths(day: Day, months: number): Day {
    const { year, month, date } = parts(day);
    const first = parts(makeDay(year, month + months, 1));
    return makeDay(first.year, first.month, Math.min(date, daysInMonth(first.year, first.month)));
}

// ISO 8601: week 1 is the one with the year's first Thursday
export function weekNumber(day: Day): number {
    const thursday = addDays(day, 4 - (weekday(day) || 7));
    const firstOfYear = makeDay(parts(thursday).year, 1, 1);
    return Math.floor((toUtc(thursday).getTime() - toUtc(firstOfYear).getTime()) / MS_PER_DAY / 7) + 1;
}

// The six weeks a calendar shows for a month, Sundays first
export function weeksOf(day: Day): Day[][] {
    const { year, month } = parts(day);
    const first = makeDay(year, month, 1);
    const start = addDays(first, -weekday(first));
    return Array.from({ length: 6 }, (_, week) => Array.from({ length: 7 }, (_, i) => addDays(start, week * 7 + i)));
}
