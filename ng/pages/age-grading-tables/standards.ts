// The age grading standards: the best time in the world for each age and distance

export interface TableInfo {
    sex: 'male' | 'female';
    type: string;
    version: string | number;
    minAge: number;
    maxAge: number;
}

export interface StandardsRow {
    age: number;
    // In seconds, by distance; null when there is none
    values: Record<string, number | null | undefined>;
}

export interface StandardsTable {
    sex: string;
    type: string;
    version: string | number;
    // The race dates graded with it, in words
    appliesTo?: string;
    distances: string[];
    rows: StandardsRow[];
}

// "13:02", "1:58:18", and "6.93" under a minute: on the track the hundredths
// are what matters
export function formatSeconds(value: number | null | undefined): string {
    if (value === null || value === undefined) return '';
    // Hundredths first, so that 59.999 becomes 1:00 and not 60
    const total = Math.round(value * 100) / 100;
    if (total < 60) return String(total);
    const pad = (n: number) => String(n).padStart(2, '0');
    const hours = Math.floor(total / 3600), minutes = Math.floor(total % 3600 / 60), seconds = Math.floor(total % 60);
    const hundredths = Math.round((total % 60 - seconds) * 100);
    return (hours ? hours + ':' + pad(minutes) : minutes) + ':' + pad(seconds) + (hundredths ? '.' + pad(hundredths) : '');
}

export function toCsv(lines: unknown[][]): string {
    return lines.map(line => line.map(value => {
        const text = value === null || value === undefined ? '' : String(value);
        return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    }).join(',')).join('\n');
}
