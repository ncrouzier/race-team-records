import { Injectable, inject } from '@angular/core';
import { LoadingBar } from './loading-bar';
import { readAnswer, withParams } from './query';
import { RequestOptions } from './site';

// An answer that went well, for what follows them all (the counts in the
// menus, the lists this browser keeps)
export interface Answer {
    method: string;
    url: string;
    headers: Headers;
    // When it was asked for
    asked: number;
}

// Every request the site makes. One that is refused fails with { status, data };
// one with no answer (no connection, too long) with status -1.
@Injectable({ providedIn: 'root' })
export class Requests {
    private readonly bar = inject(LoadingBar);
    private readonly followers: ((answer: Answer) => void)[] = [];

    follow(follower: (answer: Answer) => void): void { this.followers.push(follower); }

    async send(method: string, url: string, { params, data, headers, responseType, timeout }: RequestOptions = {}): Promise<unknown> {
        const asked = Date.now(), asItIs = data === undefined || typeof data === 'string' || data instanceof Blob || data instanceof FormData;
        let response: Response, body: unknown;
        this.bar.begin();
        try {
            response = await fetch(withParams(url, params), {
                method,
                headers: { Accept: 'application/json, text/plain, */*', ...asItIs ? {} : { 'Content-Type': 'application/json;charset=utf-8' }, ...headers },
                body: asItIs ? data as BodyInit | undefined : JSON.stringify(data),
                signal: timeout ? AbortSignal.timeout(timeout) : undefined
            });
            body = response.ok && responseType === 'blob' ? await response.blob() : readAnswer(await response.text(), response.headers.get('Content-Type'));
        } catch {
            throw { status: -1, data: null };
        } finally {
            this.bar.end();
        }
        if (!response.ok) throw { status: response.status, data: body };
        this.followers.forEach(follower => follower({ method, url, headers: response.headers, asked }));
        return body;
    }

    get<T>(url: string, params?: object): Promise<T> { return this.send('GET', url, { params }) as Promise<T>; }
}
