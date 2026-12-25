import { secondsOf } from '../shared/clock-text';

// Hundredths of a second for a time typed as 42:30 or 1:25:00; null when it is
// not one (42 alone could be seconds or minutes)
export function timeOf(text: string): number | null {
    const seconds = text.includes(':') ? secondsOf(text) : null;
    return seconds ? Math.round(seconds * 100) : null;
}
