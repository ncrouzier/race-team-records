import { Entry } from './stale-cache';
import { stampOf } from './stamps';

// Where this browser keeps the big lists between visits (IndexedDB). The name,
// the version and the shapes are those the site had under AngularJS: what a
// browser already has stays good.
const NAME = 'mcrrcAppDatabase', VERSION = 50;
const KEYS = { races: 'instance', statsCache: 'year', members: 'params', volunteerjobs: 'instance', series: 'instance' } as const;
export type Store = keyof typeof KEYS;

let opening: Promise<IDBDatabase> | null = null;

function database(): Promise<IDBDatabase> {
    return opening ??= new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(NAME, VERSION);
        request.onupgradeneeded = () => Object.entries(KEYS).forEach(([store, keyPath]) => {
            if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store, { keyPath });
        });
        request.onsuccess = () => {
            // Closed by the browser, or for another tab's newer version: opened again when next needed
            request.result.onclose = () => { opening = null; };
            request.result.onversionchange = () => {
                request.result.close();
                opening = null;
            };
            resolve(request.result);
        };
        request.onerror = () => reject(request.error);
    }).catch(error => {
        opening = null;
        throw error;
    });
}

function done<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

interface Kept { data?: string; stamp?: string | null; date?: string }

export async function readKept<T>(store: Store, key: string): Promise<Entry<T> | null> {
    const kept = await done<Kept | undefined>((await database()).transaction(store).objectStore(store).get(key));
    if (!kept?.data) return null;
    return { stamp: kept.stamp ?? (kept.date ? stampOf(JSON.parse(kept.date)) : null), data: tidy(JSON.parse(kept.data)) };
}

export async function keep(store: Store, key: string, { stamp, data }: Entry<unknown>): Promise<void> {
    await done((await database()).transaction(store, 'readwrite').objectStore(store)
        .put({ [KEYS[store]]: key, stamp, date: JSON.stringify(stamp), data: JSON.stringify(data) }));
}

// Lists kept by the AngularJS site have marks of its library on each row
const MARKS = ['route', 'reqParams', 'restangularized', 'fromServer', 'parentResource', 'restangularCollection'];
export function tidy<T>(rows: T): T {
    if (Array.isArray(rows) && rows[0]?.restangularized !== undefined) rows.forEach(row => MARKS.forEach(mark => delete row[mark]));
    return rows;
}
