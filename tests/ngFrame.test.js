// What is around the pages (ng/site): the requests' addresses and answers, the
// dates that say what is out of date, and addresses typed wrong
const loadNg = require('./support/ng');

const { withParams, readAnswer } = loadNg('site/query.ts');

describe('withParams', () => {
    test('nothing to add', () => {
        expect(withParams('/api/members')).toBe('/api/members');
        expect(withParams('/api/members', { sort: undefined, limit: null })).toBe('/api/members');
    });
    test('the same question is always the same address', () => {
        expect(withParams('/api/x', { b: 2, a: 1 })).toBe('/api/x?a=1&b=2');
        expect(withParams('/api/x', { a: 1, b: 2 })).toBe('/api/x?a=1&b=2');
    });
    test('objects as JSON, lists as the name several times, dates as the server writes them', () => {
        const query = new URL(withParams('http://x/api', { filters: { sex: 'Female' }, id: ['1', '2'], from: new Date(0), all: false, n: 0 })).searchParams;
        expect(JSON.parse(query.get('filters'))).toEqual({ sex: 'Female' });
        expect(query.getAll('id')).toEqual(['1', '2']);
        expect(query.get('from')).toBe('1970-01-01T00:00:00.000Z');
        expect(query.get('all')).toBe('false');
        expect(query.get('n')).toBe('0');
    });
    test('after a query already there, and with its signs escaped', () => {
        expect(withParams('/api/x?a=1', { b: 'R&D +1' })).toBe('/api/x?a=1&b=R%26D+%2B1');
    });
});

describe('readAnswer', () => {
    test('JSON, whether it says so or only looks like it', () => {
        expect(readAnswer('{"a":1}', 'application/json; charset=utf-8')).toEqual({ a: 1 });
        expect(readAnswer(' [1,\n2] ', 'text/html')).toEqual([1, 2]);
        expect(readAnswer('null', 'application/json')).toBe(null);
    });
    test('else its text', () => {
        expect(readAnswer('', 'application/json')).toBe('');
        expect(readAnswer('Not found', 'text/plain')).toBe('Not found');
        expect(readAnswer('{not json}', 'text/plain')).toBe('{not json}');
        expect(readAnswer('oops', 'application/json')).toBe('oops');
    });
});

describe('what is out of date', () => {
    // Requests that answer when told, with these headers
    let follower, headers, asked;
    const requests = {
        follow: f => { follower = f; },
        get: jest.fn(async () => { follower({ headers: new Headers(headers), asked: Date.now() }); })
    };
    const { Stamps, stampOf, newest, RACE_DATA, MEMBER_DATA } = loadNg('site/data/stamps.ts', {
        '@angular/core': { Injectable: () => c => c, inject: () => requests },
        '@angular/router': {}
    });
    const day = n => new Date(Date.UTC(2027, 0, n)).toISOString();

    beforeEach(() => {
        jest.useFakeTimers();
        requests.get.mockClear();
        headers = { 'x-result-update': day(3), 'x-race-update': day(2), 'x-member-profile-update': day(5), 'x-volunteer-job-update': day(9) };
    });
    afterEach(() => jest.useRealTimers());

    test('dates in any writing, or none', () => {
        expect(stampOf('Fri, 01 Jan 2027 00:00:00 GMT')).toBe(day(1));
        expect(stampOf('undefined')).toBe(null);
        expect(stampOf(null)).toBe(null);
        expect(newest(null, RACE_DATA)).toBe(null);
    });
    test('the races do not follow volunteer jobs or bios; the members follow bios', async () => {
        const stamps = new Stamps();
        expect(await stamps.of(RACE_DATA)).toBe(day(3));
        expect(await stamps.of(MEMBER_DATA)).toBe(day(5));
    });
    test('asks only when the server has not said for a while, once for all', async () => {
        const stamps = new Stamps();
        await Promise.all([stamps.of(RACE_DATA), stamps.of(MEMBER_DATA)]);
        await stamps.of(RACE_DATA);
        expect(requests.get).toHaveBeenCalledTimes(1);
        jest.advanceTimersByTime(10 * 60 * 1000);
        await stamps.of(RACE_DATA);
        expect(requests.get).toHaveBeenCalledTimes(2);
    });
    test('after an edit, an answer asked for before it is not believed', async () => {
        const stamps = new Stamps();
        await stamps.of(RACE_DATA);
        asked = Date.now();
        jest.advanceTimersByTime(1000);
        stamps.forget();
        follower({ headers: new Headers(headers), asked });
        headers['x-result-update'] = day(4);
        expect(await stamps.of(RACE_DATA)).toBe(day(4));
        expect(requests.get).toHaveBeenCalledTimes(2);
    });
});

describe('an address with a stray %', () => {
    const { ForgivingUrls } = (() => {
        class DefaultUrlSerializer { parse(url) { decodeURIComponent(url); return url; } }
        const source = require('fs').readFileSync(require('path').join(__dirname, '../ng/site/addresses.ts'), 'utf8');
        const alone = source.slice(source.indexOf('export class ForgivingUrls')).replace('export ', '');
        const js = require('typescript').transpileModule(alone, { compilerOptions: { target: 'ES2022' } }).outputText;
        return new Function('DefaultUrlSerializer', js + '; return { ForgivingUrls };')(DefaultUrlSerializer);
    })();
    const read = url => decodeURIComponent(new ForgivingUrls().parse(url));

    test('opens its page instead of failing', () => {
        expect(read('/results?search=100%')).toBe('/results?search=100%');
        expect(read('/results?search=100%25%20mine')).toBe('/results?search=100% mine');
        expect(read('/results?search=100% of%20it')).toBe('/results?search=100% of it');
        expect(read('/results?search=%E9t%E9')).toBe('/results?search=%E9t%E9');
    });
});
