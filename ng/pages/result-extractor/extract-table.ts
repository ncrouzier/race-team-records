import { Api, Failure } from '../../site/api';
import type { Extracted } from './extractor';

const TIMEOUT_MS = 120000;
// A big paste goes gzipped (the server's JSON reader inflates it): Firefox now
// and then stops sending a large upload about 1 KB short of its end, and the
// server waits for the rest until it gives up. Under a third of the size gets
// through, and sooner.
const GZIP_FROM = 20000;

async function gzipped(data: object): Promise<Blob | null> {
    try { return await new Response(new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream('gzip'))).blob(); } catch { return null; }
}

// Has the server find the results table of a page, by its address or its source
// pasted. Fails with an Error that says why.
export async function extractTable(api: Api, data: { url: string } | { htmlSource: string }): Promise<Extracted> {
    const started = Date.now(), source = 'htmlSource' in data ? data.htmlSource : '';
    const small = source.length >= GZIP_FROM ? await gzipped(data) : null;
    try {
        return await api.post<Extracted>('extract-table', small ?? data,
            { timeout: TIMEOUT_MS, ...small ? { headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' } } : {} });
    } catch (failure) {
        const { status, data: answer } = failure as Failure, took = Date.now() - started;
        // To put next to the server's log when DEBUG_TRACE is on
        console.warn('[extract-table] failed after ' + took + 'ms, HTTP ' + status + (source ? ', ' + Math.round(source.length / 1024) + ' KB pasted' : ''), answer);
        throw new Error((answer as { error?: string } | null)?.error || (
            status > 0 ? 'The server answered HTTP ' + status + '.' :
                took >= TIMEOUT_MS ? 'No answer from the server in ' + TIMEOUT_MS / 1000 + ' seconds.' :
                    'The request did not reach the server, or its answer never came back.') + ' Try again.', { cause: failure });
    }
}
