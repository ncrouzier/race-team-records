import { Injectable, inject } from '@angular/core';
import { SITE } from './site';

// How a request that was refused fails: the status, and what the server said
export interface Failure {
    status: number;
    data: unknown;
}

// The server's own words for it ({ message } or { error }, or a list of one
// from the login routes), or the given ones
export function reason(failure: unknown, otherwise: string): string {
    const data = (failure as Partial<Failure>)?.data as { message?: string; error?: string } | string[] | null | undefined;
    if (Array.isArray(data)) return data[0] || otherwise;
    return data?.message || data?.error || otherwise;
}

// The server's /api, or another address when the path starts with a "/". The one place that knows requests go through AngularJS:
// at the end of the migration only this file moves to Angular's HttpClient.
@Injectable({ providedIn: 'root' })
export class Api {
    private readonly site = inject(SITE);

    get<T>(path: string, params?: object): Promise<T> {
        return this.send<T>('GET', path, { params });
    }

    post<T>(path: string, data: unknown): Promise<T> {
        return this.send<T>('POST', path, { data });
    }

    put<T>(path: string, data: unknown): Promise<T> {
        return this.send<T>('PUT', path, { data });
    }

    delete<T>(path: string): Promise<T> {
        return this.send<T>('DELETE', path, {});
    }

    private async send<T>(method: string, path: string, options: { params?: object; data?: unknown }): Promise<T> {
        return await this.site.request(method, path.startsWith('/') ? path : '/api/' + path, options) as T;
    }
}
