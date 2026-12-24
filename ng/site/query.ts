// A request's parameters as the server reads them: nothing for null, an object
// as JSON, a list as the name several times; in alphabetical order, so that the
// same question is always the same address
export function withParams(url: string, params: object = {}): string {
    const query = new URLSearchParams();
    for (const [name, value] of Object.entries(params).sort(([a], [b]) => (a < b ? -1 : 1))) {
        for (const one of Array.isArray(value) ? value : [value]) {
            if (one === null || one === undefined) continue;
            query.append(name, one instanceof Date ? one.toISOString() : typeof one === 'object' ? JSON.stringify(one) : String(one));
        }
    }
    return query.size ? url + (url.includes('?') ? '&' : '?') + query : url;
}

// What an answer says: JSON when it is, else its text
export function readAnswer(text: string, contentType: string | null): unknown {
    if (!text.trim()) return text;
    if (contentType?.startsWith('application/json') || /^\s*(\[[^]*\]|\{[^]*\})\s*$/.test(text)) {
        try {
            return JSON.parse(text);
        } catch { /* (it only looked like it) */ }
    }
    return text;
}
