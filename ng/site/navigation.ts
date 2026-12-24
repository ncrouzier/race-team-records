import { Injectable, inject, signal } from '@angular/core';
import { ActivatedRoute, ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import type { Place } from './addresses';

// The page at the end of a route: the Stats pages are inside a frame of their own
function last<R extends { firstChild: R | null }>(route: R): R {
    return route.firstChild ? last(route.firstChild) : route;
}
export const placeOf = (root: ActivatedRouteSnapshot): Place | null => (last(root).data['name'] ? last(root).data as Place : null);

type Ask = () => Promise<boolean> | null;

// Moving about the site
@Injectable({ providedIn: 'root' })
export class Navigation {
    private readonly router = inject(Router);
    // Where the visitor is
    readonly place = signal<Place | null>(null);
    private route: ActivatedRoute | null = null;
    private readonly watchers = new Set<() => void>();
    private readonly questions = new Set<Ask>();
    private changing: Promise<unknown> = Promise.resolve();

    constructor() {
        this.router.events.subscribe(event => {
            if (!(event instanceof NavigationEnd)) return;
            const route = last(this.router.routerState.root), stayed = route === this.route;
            this.route = route;
            this.place.set(placeOf(this.router.routerState.snapshot.root));
            const byPage = (this.router.currentNavigation()?.extras.info as { byPage?: boolean } | undefined)?.byPage;
            if (stayed && !byPage) [...this.watchers].forEach(changed => changed());
        });
    }

    go(path: string): void { void this.router.navigateByUrl(path); }
    replaceWith(path: string): void { void this.router.navigateByUrl(path, { replaceUrl: true }); }

    // Of the page's address: /reset-password/:token, or ?returnTo=
    param(name: string): string | null {
        const { paramMap, queryParamMap, data } = last(this.router.routerState.snapshot.root);
        return paramMap.get(name) || queryParamMap.get(name) || (name === 'tab' && (data as Partial<Place>).tab) || null;
    }

    // One change after the other, and not in the middle of a move to another
    // page, which it would stop
    setParams(params: Record<string, string | null>, replace = false): void {
        const page = this.route;
        this.changing = this.changing.then(async () => {
            await this.settled();
            if (this.route !== page) return;
            const now = last(this.router.routerState.snapshot.root), { query = [], tab } = now.data as Partial<Place>;
            const wanted: Record<string, unknown> = { ...now.queryParams, ...params };
            if (wanted['tab'] === tab) wanted['tab'] = null;
            const names = [...query, ...Object.keys(wanted).filter(name => !query.includes(name))];
            const queryParams = Object.fromEntries(names.filter(name => wanted[name] !== null && wanted[name] !== undefined && wanted[name] !== '').map(name => [name, wanted[name]]));
            await this.router.navigate([], { queryParams, replaceUrl: replace, info: { byPage: true } });
        }).catch(() => {});
    }

    watchParams(changed: () => void): () => void {
        this.watchers.add(changed);
        return () => { this.watchers.delete(changed); };
    }

    beforeLeaving(ask: Ask): () => void {
        this.questions.add(ask);
        return () => { this.questions.delete(ask); };
    }

    async mayLeave(): Promise<boolean> {
        for (const ask of this.questions) if (await (ask() ?? true) === false) return false;
        return true;
    }

    private settled(): Promise<void> {
        if (!this.router.currentNavigation()) return Promise.resolve();
        return new Promise(resolve => {
            const listening = this.router.events.subscribe(() => setTimeout(() => {
                if (this.router.currentNavigation()) return;
                listening.unsubscribe();
                resolve();
            }));
        });
    }
}
