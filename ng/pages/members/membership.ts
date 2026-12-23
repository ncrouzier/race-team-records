import { formatDate } from '@angular/common';

// "Member from 1/1/2018 to 12/31/2019 and since 3/1/2024"
export function membershipText(dates: readonly { start: string; end?: string | null }[] = []): string {
    const day = (date: string) => formatDate(date, 'M/d/y', 'en-US', 'UTC');
    const periods = [...dates].sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
        .map(({ start, end }) => end ? 'from ' + day(start) + ' to ' + day(end) : 'since ' + day(start));
    return 'Member ' + (periods.length > 1 ? periods.slice(0, -1).join(', ') + ' and ' : '') + (periods[periods.length - 1] ?? '');
}
