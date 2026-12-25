import { effect, inject } from '@angular/core';
import { SITE, USER, USER_KNOWN, User } from './site';

// In a page's constructor: for these roles only. Anyone else goes home, once
// the server has said who is signed in. (The server guards the data itself.)
export function onlyFor(roles: User['role'][], allowed: () => void | Promise<void> = () => {}): void {
    const user = inject(USER), known = inject(USER_KNOWN), site = inject(SITE);
    let started = false;
    effect(() => {
        if (!known()) return;
        const role = user()?.role;
        if (!role || !roles.includes(role)) return site.replaceWith('/');
        if (!started) void allowed();
        started = true;
    });
}
