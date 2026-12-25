import { Injectable, inject } from '@angular/core';
import { Requests } from '../requests';
import { StaleCache } from './stale-cache';
import { Field, Stamps } from './stamps';
import { Store, keep, readKept } from './store';

// When this browser last saved an edit, and when each list last caught up: a
// site loaded again after an edit starts out of date too
const EDITED = 'mcrrcDataEditedAt', FRESH = 'mcrrcDataFreshAt:';
const readTime = (name: string) => { try { return Number(localStorage.getItem(name)) || 0; } catch { return 0; } };
const writeTime = (name: string) => { try { localStorage.setItem(name, String(Date.now())); } catch { /* (not allowed to) */ } };

// Requests that write nothing the lists hold
const NOT_EDITS = /\/api\/(heartbeat|login|logout|signup|forgot|reset|activitylogs|agegrade|extract)/;
export const isEdit = (method: string, url: string) => method !== 'GET' && url.startsWith('/api/') && !NOT_EDITS.test(url);

// Saving often comes in bursts (a race and its results): the lists are checked
// once nothing has been saved for this long
const QUIET_MS = 400;

export interface ListOptions<T> {
    name: string;
    // What the server says of these is what its data follows
    follows: readonly Field[];
    // Where it is kept
    store: Store;
    key: string;
    fetch: () => Promise<T>;
}

// The big lists this browser keeps, each a StaleCache. After it saves something
// (any write to /api that went well), all of them are out of date.
@Injectable({ providedIn: 'root' })
export class KeptData {
    private readonly stamps = inject(Stamps);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- (each of another kind)
    private readonly lists: StaleCache<any>[] = [];
    private quiet: { timer: number; over: () => void } | null = null;

    constructor() {
        inject(Requests).follow(({ method, url }) => { if (isEdit(method, url)) this.edited(); });
    }

    list<T>({ name, follows, store, key, fetch }: ListOptions<T>): StaleCache<T> {
        const list = new StaleCache<T>({
            outOfDate: readTime(EDITED) > readTime(FRESH + name),
            onFresh: () => writeTime(FRESH + name),
            readStamp: () => this.stamps.of(follows),
            readStore: () => readKept<T>(store, key),
            writeStore: entry => keep(store, key, entry),
            fetchFresh: fetch,
            onError: error => console.warn('List ' + name + ':', (error as Error | null)?.message ?? error)
        });
        this.lists.push(list);
        return list;
    }

    private edited(): void {
        writeTime(EDITED);
        if (this.quiet) {
            clearTimeout(this.quiet.timer);
        } else {
            let over = () => {};
            const after = new Promise<void>(resolve => { over = resolve; });
            this.quiet = { timer: 0, over };
            this.lists.forEach(list => list.invalidate(after));
        }
        const { over } = this.quiet;
        this.quiet.timer = window.setTimeout(() => {
            this.quiet = null;
            this.stamps.forget();
            over();
        }, QUIET_MS);
    }
}
