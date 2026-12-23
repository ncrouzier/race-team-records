// What this browser remembers for a page, under the names the site's
// localStorageService gives

const nameOf = (key: string) => 'mcrrcApp.' + key;

export function recall<T>(key: string): T | null {
    try { return JSON.parse(localStorage.getItem(nameOf(key)) ?? 'null') as T | null; } catch { return null; }
}

// (a browser may refuse)
export function keep(key: string, value: unknown): void {
    try { localStorage.setItem(nameOf(key), JSON.stringify(value)); } catch { /* not kept */ }
}
