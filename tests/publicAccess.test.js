const express = require('express');
const { createRecentCache } = require('../app/recentCache');
const { publicSelect, publicSort } = require('../app/publicMembers');
const { securityHeaders } = require('../app/securityHeaders');

describe('createRecentCache', () => {
    test('past its size, drops the entry unused the longest', () => {
        const cache = createRecentCache({ max: 2 });
        cache.set('a', 1);
        cache.set('b', 2);
        cache.get('a');
        cache.set('c', 3);
        expect([cache.get('a'), cache.get('b'), cache.get('c')]).toEqual([1, undefined, 3]);
        expect(cache.size()).toBe(2);
    });

    test('never drops a kept key, however many others come', () => {
        const cache = createRecentCache({ max: 3, keep: ['full'] });
        cache.set('full', 'list');
        for (let i = 0; i < 500; i++) cache.set('url' + i, i);
        expect(cache.get('full')).toBe('list');
        expect(cache.size()).toBe(4);
    });

    test('holds: the same value only, and asking is not a use', () => {
        const cache = createRecentCache({ max: 2, keep: ['full'] });
        const entry = {};
        cache.set('a', entry);
        cache.set('full', entry);
        expect([cache.holds('a', entry), cache.holds('full', entry), cache.holds('a', {})]).toEqual([true, true, false]);
        cache.set('b', 2);
        cache.holds('a', entry);
        cache.set('c', 3);
        expect(cache.holds('a', entry)).toBe(false);
    });
});

describe('publicSelect: a visitor never gets the team requirement stats', () => {
    test.each([
        ['firstname teamRequirementStats lastname', 'firstname lastname'],
        ['firstname teamRequirementStats.raceCount', 'firstname'],
        ['firstname +teamRequirementStats', 'firstname'],
        // Nothing left must not turn into everything
        ['teamRequirementStats', '_id'],
        ['teamRequirementStats.raceCount teamRequirementStats.next.standard', '_id'],
        ['+teamRequirementStats', '-teamRequirementStats'],
        ['-bio -personalBests', '-bio -personalBests -teamRequirementStats'],
        ['-bio -teamRequirementStats', '-bio -teamRequirementStats'],
        // Two exclusions, one inside the other, are an error for MongoDB
        ['-teamRequirementStats.raceCount', '-teamRequirementStats'],
        ['firstname +profileThumb', 'firstname +profileThumb']
    ])('%s becomes %s', (asked, given) => {
        expect(publicSelect(asked.split(' ')).join(' ')).toBe(given);
    });

    test('nor their order', () => {
        expect(publicSort('-teamRequirementStats.raceCount firstname')).toBeUndefined();
        expect(publicSort({ 'teamRequirementStats.raceCount': '1' })).toBeUndefined();
        expect(publicSort('memberStatus firstname')).toBe('memberStatus firstname');
        expect(publicSort(undefined)).toBeUndefined();
    });
});

describe('securityHeaders', () => {
    let server;
    afterEach(() => server.close());

    async function headers(requestHeaders) {
        const app = express();
        app.set('trust proxy', 1);
        app.use(securityHeaders);
        app.get('/', (req, res) => res.send('ok'));
        server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
        return (await fetch('http://127.0.0.1:' + server.address().port, { headers: requestHeaders })).headers;
    }

    test('no framing by other sites, no guessing of types', async () => {
        const h = await headers({});
        expect(h.get('content-security-policy')).toContain("frame-ancestors 'self'");
        expect(h.get('x-frame-options')).toBe('SAMEORIGIN');
        expect(h.get('x-content-type-options')).toBe('nosniff');
    });

    test('HTTPS is only insisted on over HTTPS', async () => {
        expect((await headers({})).get('strict-transport-security')).toBeNull();
        server.close();
        expect((await headers({ 'x-forwarded-proto': 'https' })).get('strict-transport-security')).toMatch(/^max-age=\d+$/);
    });
});
