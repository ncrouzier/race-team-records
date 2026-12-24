import { Injectable, inject, signal } from '@angular/core';
import { Requests } from './requests';
import { User } from './site';

// Who is signed in, if anyone: USER and USER_KNOWN (site.ts)
@Injectable({ providedIn: 'root' })
export class SignedIn {
    readonly user = signal<User | null>(null);
    readonly known = signal(false);
    // Once the server has said
    readonly asked: Promise<void> = inject(Requests).get<{ user?: User }>('/api/login').then(({ user }) => {
        this.user.set(user ?? null);
        this.known.set(true);
    }, () => this.known.set(true));
}
