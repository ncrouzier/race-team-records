import { InjectionToken, Signal } from '@angular/core';

// What the pages moved to Angular use of the site around them, which is still
// AngularJS (docs/ANGULAR_MIGRATION.md). The AngularJS side is
// public/js/directives/ngPageDirective.js: the two must agree.

export interface User {
    username: string;
    role: 'user' | 'captain' | 'admin';
}

export interface SiteBridge {
    // Through AngularJS's $http, so that its interceptors (the admin menu's
    // counts, the cached data) and the loading bar see every request
    request(method: string, url: string, options: { params?: object; data?: unknown }): PromiseLike<unknown>;
    // Calls back with the user now, and again after a log in or out
    watchUser(callback: (user: User | null) => void): void;
    notify(successful: boolean, text: string): void;
    reportError(error: unknown): void;
}

export const SITE = new InjectionToken<SiteBridge>('SITE');
export const USER = new InjectionToken<Signal<User | null>>('USER');
