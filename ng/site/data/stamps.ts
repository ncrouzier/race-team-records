import { Injectable, inject } from '@angular/core';
import { Requests } from '../requests';

// What the server says changed last: results, races and so on (server.js,
// x-...-update), each as a date
const FIELDS = ['result', 'race', 'racetype', 'member', 'volunteer-job', 'series', 'member-profile', 'overall'] as const;
export type Field = typeof FIELDS[number];

// What the race list (every race with its results and runners) follows: not
// volunteer jobs, which the overall date counts too
export const RACE_DATA: readonly Field[] = ['result', 'race', 'racetype', 'member'];
// And lists of members: also a bio or a photo, which the race list does not have
export const MEMBER_DATA: readonly Field[] = [...RACE_DATA, 'member-profile'];

const TEN_MINUTES = 10 * 60 * 1000;

// As an ISO date, comparable as text
export function stampOf(value: unknown): string | null {
    const date = value ? new Date(value as string) : null;
    return date && !isNaN(date.getTime()) ? date.toISOString() : null;
}

export function newest(dates: Partial<Record<Field, string | null>> | null, fields: readonly Field[]): string | null {
    return fields.reduce<string | null>((latest, field) => {
        const stamp = stampOf(dates?.[field]);
        return stamp && (!latest || stamp > latest) ? stamp : latest;
    }, null);
}

@Injectable({ providedIn: 'root' })
export class Stamps {
    private readonly requests = inject(Requests);
    private dates: Partial<Record<Field, string | null>> | null = null;
    private heard = 0;
    private forgotten = 0;
    private asking: Promise<unknown> | null = null;

    constructor() {
        this.requests.follow(({ headers, asked }) => {
            // (one asked before the latest edit may not count it)
            if (asked < this.forgotten || !['result', 'race', 'racetype', 'member', 'overall'].some(field => headers.get('x-' + field + '-update'))) return;
            this.dates = Object.fromEntries(FIELDS.map(field => [field, headers.get('x-' + field + '-update')]));
            this.heard = Date.now();
        });
    }

    // Asks the server only when it has not said for a while: it does with each answer
    async of(fields: readonly Field[]): Promise<string | null> {
        if (!this.dates || Date.now() - this.heard >= TEN_MINUTES) {
            await (this.asking ??= this.requests.get('/api/systeminfos/mcrrc').catch(() => {}).finally(() => { this.asking = null; }));
        }
        return newest(this.dates, fields);
    }

    // This browser just saved something: ask again
    forget(): void {
        this.heard = 0;
        this.forgotten = Date.now();
    }
}
