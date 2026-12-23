// How much slower to run in the heat: by the temperature and the dew point
// added together, in °F

interface Band { upTo: number; low: number; high: number; percents: string }
const BANDS: Band[] = [
    { upTo: 110, low: 0, high: 0.005, percents: '0–0.5%' },
    { upTo: 120, low: 0.005, high: 0.01, percents: '0.5–1%' },
    { upTo: 130, low: 0.01, high: 0.02, percents: '1–2%' },
    { upTo: 140, low: 0.02, high: 0.03, percents: '2–3%' },
    { upTo: 150, low: 0.03, high: 0.045, percents: '3–4.5%' },
    { upTo: 160, low: 0.045, high: 0.06, percents: '4.5–6%' },
    { upTo: 170, low: 0.06, high: 0.08, percents: '6–8%' },
    { upTo: 180, low: 0.08, high: 0.1, percents: '8–10%' }
];
const NO_ADJUSTMENT = 100;

// The rows and columns there always are
export const BASE = Array.from({ length: 11 }, (_, i) => 50 + i * 5);
export const withValue = (value: number | null) => value === null || BASE.includes(value) ? BASE : [...BASE, value].sort((a, b) => a - b);

// "7:30"; "7" and "7:" are 7:00, "7:3" is 7:30. Null when it is not a pace.
export function paceSeconds(text: string): number | null {
    const trimmed = text.trim();
    if (/^\d+:?$/.test(trimmed)) return parseInt(trimmed, 10) * 60;
    const parts = trimmed.split(':');
    if (parts.length !== 2) return null;
    const minutes = parseInt(parts[0], 10), secondsText = parts[1].trim();
    if (isNaN(minutes)) return null;
    if (secondsText === '') return minutes * 60;
    const seconds = parseInt(secondsText, 10) * (secondsText.length === 1 ? 10 : 1);
    return seconds >= 0 && seconds < 60 ? minutes * 60 + seconds : null;
}

export function paceText(seconds: number): string {
    // (rounded first: 7:59.7 is 8:00)
    const whole = Math.round(seconds);
    return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

// The pace to run, or without one how much slower: in full, and for the table
export function adjustmentOf(sum: number, pace: number | null): { short: string; long: string } {
    const band = BANDS.find(({ upTo }) => sum <= upTo);
    if (!band) return { short: 'Not rec.', long: 'Not recommended to run hard.' };
    if (sum <= NO_ADJUSTMENT) return pace === null ? { short: 'No adj.', long: 'No adjustment needed' } : { short: paceText(pace), long: paceText(pace) };
    if (pace === null) return { short: band.percents, long: band.percents + ' slower' };
    const range = paceText(pace * (1 + band.low)) + '–' + paceText(pace * (1 + band.high));
    return { short: range, long: range };
}

export function feelingOf(sum: number): string {
    const feelings: [number, string][] = [[100, '🤩'], [110, '😎'], [120, '🙂'], [130, '😅'], [140, '😖'], [160, '🥵'], [180, '🫠']];
    return feelings.find(([upTo]) => sum <= upTo)?.[1] ?? '💀';
}

export const colorOf = (sum: number) => sum <= 110 ? 'adj-safe' : sum <= 130 ? 'adj-moderate' : sum <= 170 ? 'adj-high' : 'adj-extreme';
