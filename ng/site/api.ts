import { Injectable, inject } from '@angular/core';
import { SITE } from './site';

// The server's /api. The one place that knows requests go through AngularJS:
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
        return await this.site.request(method, '/api/' + path, options) as T;
    }
}
