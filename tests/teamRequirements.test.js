const tr = require('../config/teamRequirements');

const MILE = 1609.34;
const r = (agegrade, meters) => ({ agegrade, meters });
const member = (...periods) => ({
    membershipDates: periods.map(([start, end]) => ({ start: new Date(start), end: end ? new Date(end) : undefined }))
});

const existing = member(['2019-03-01']);
const joined2027 = member(['2027-02-01']);
const rejoined2027 = member(['2018-01-01', '2026-05-01'], ['2027-04-01']);
const eightRaces = extra => extra.concat(Array(8 - extra.length).fill(r(60, 5000)));

describe('standardFor', () => {
    test('everyone is on the legacy standard before 2027', () => {
        expect(tr.standardFor(2026, joined2027).key).toBe('legacy');
        expect(tr.standardFor(2026, existing).key).toBe('legacy');
    });

    test('2027: existing members stay legacy, new members get the new standard', () => {
        expect(tr.standardFor(2027, existing).key).toBe('legacy');
        expect(tr.standardFor(2027, joined2027).key).toBe('2027');
    });

    test('2028 onward: everyone is on the new standard', () => {
        expect(tr.standardFor(2028, existing).key).toBe('2027');
        expect(tr.standardFor(2029, existing).key).toBe('2027');
    });

    test('a member who left and rejoined in 2027 counts as new', () => {
        expect(tr.standardFor(2027, rejoined2027).key).toBe('2027');
    });

    test('a membership starting Dec 31 2026 is existing, Jan 1 2027 is new', () => {
        expect(tr.standardFor(2027, member(['2026-12-31'])).key).toBe('legacy');
        expect(tr.standardFor(2027, member(['2027-01-01'])).key).toBe('2027');
    });
});

describe('evaluate: the 2027 standard', () => {
    test('two results at 72%+, one of them 5k or longer, passes', () => {
        const e = tr.evaluate(eightRaces([r(72, MILE), r(75, 10000)]), joined2027, 2027);
        expect(e).toMatchObject({ qualifyingCount: 2, longQualifyingCount: 1, meetsAgeGrade: true, meetsAll: true });
    });

    test('exactly 72.00% counts, 71.99% does not', () => {
        expect(tr.evaluate([r(72.0, 5000), r(72.0, 5000)], joined2027, 2027).meetsAgeGrade).toBe(true);
        expect(tr.evaluate([r(71.99, 5000), r(72.0, 5000)], joined2027, 2027).meetsAgeGrade).toBe(false);
    });

    test('two qualifying results, neither 5k or longer, fails', () => {
        const e = tr.evaluate([r(80, MILE), r(80, 4000)], joined2027, 2027);
        expect(e).toMatchObject({ qualifyingCount: 2, longQualifyingCount: 0, meetsAgeGrade: false, meetsLong: false });
    });

    test('two qualifying results at the same distance pass', () => {
        expect(tr.evaluate([r(73, 5000), r(74, 5000)], joined2027, 2027).meetsAgeGrade).toBe(true);
    });

    test('a result under a mile does not count', () => {
        const e = tr.evaluate([r(90, 1500), r(75, 5000)], joined2027, 2027);
        expect(e).toMatchObject({ qualifyingCount: 1, meetsAgeGrade: false, maxAgeGrade: 90 });
    });

    test('results without an age grade are ignored but still count as races', () => {
        const e = tr.evaluate([r(null, 5000), r(undefined, 5000), r(73, 5000)], joined2027, 2027);
        expect(e).toMatchObject({ raceCount: 3, qualifyingCount: 1 });
    });

    test('fewer than 8 races fails the race requirement only', () => {
        const e = tr.evaluate([r(73, 5000), r(74, 5000)], joined2027, 2027);
        expect(e).toMatchObject({ meetsRaces: false, meetsAgeGrade: true, meetsAll: false });
    });
});

describe('evaluate: the legacy standard', () => {
    test('one result at 70% passes in 2027 for an existing member, and fails in 2028', () => {
        const results = eightRaces([r(70, 5000)]);
        expect(tr.evaluate(results, existing, 2027).meetsAll).toBe(true);
        expect(tr.evaluate(results, existing, 2028).meetsAll).toBe(false);
    });

    test('a new member in 2027 with one 70% result fails', () => {
        expect(tr.evaluate(eightRaces([r(70, 5000)]), joined2027, 2027).meetsAgeGrade).toBe(false);
    });

    test('a result under a mile still counts under the legacy standard', () => {
        expect(tr.evaluate([r(75, 800)], existing, 2027).meetsAgeGrade).toBe(true);
        expect(tr.evaluate([r(75, 800)], existing, 2026).meetsAgeGrade).toBe(true);
    });
});

describe('the transition year', () => {
    test('an existing member in 2027 also gets their progress on the 2027 standard', () => {
        const e = tr.evaluate([r(71, 5000), r(73, MILE)], existing, 2027);
        expect(e.inTransition).toBe(true);
        expect(e.meetsAgeGrade).toBe(true);
        expect(e.next).toMatchObject({ standard: '2027', firstYear: 2028, qualifyingCount: 1, longQualifyingCount: 0, meetsAgeGrade: false });
    });

    test('nobody is in transition outside 2027', () => {
        expect(tr.evaluate([], existing, 2026).inTransition).toBe(false);
        expect(tr.evaluate([], existing, 2028).inTransition).toBe(false);
        expect(tr.evaluate([], joined2027, 2027).inTransition).toBe(false);
    });
});

describe('check: stored stats', () => {
    test('stats stored before the 2027 standard fall back on the best age grade', () => {
        expect(tr.check({ year: 2026, raceCount: 8, maxAgeGrade: 70.5 })).toMatchObject({ standard: 'legacy', meetsAll: true });
        expect(tr.check({ year: 2026, raceCount: 8, maxAgeGrade: 'N/A' }).meetsAgeGrade).toBe(false);
    });

    test('stored evaluate() fields give the same answer', () => {
        const e = tr.evaluate(eightRaces([r(72, MILE), r(75, 10000)]), joined2027, 2027);
        const stored = JSON.parse(JSON.stringify({
            year: e.year, raceCount: e.raceCount, maxAgeGrade: e.maxAgeGrade, standard: e.standard,
            qualifyingCount: e.qualifyingCount, longQualifyingCount: e.longQualifyingCount
        }));
        expect(tr.check(stored)).toMatchObject({ meetsAll: true, standard: '2027' });
    });
});

describe('standardForApplication', () => {
    test('70% until Dec 31 2026, the 2027 standard from midnight Eastern on Jan 1 2027', () => {
        expect(tr.standardForApplication('2026-12-31T23:59:59Z').minAgeGrade).toBe(70);
        // 11:59:59 pm Eastern on Dec 31
        expect(tr.standardForApplication('2027-01-01T04:59:59Z').minAgeGrade).toBe(70);
        // Midnight Eastern on Jan 1
        expect(tr.standardForApplication('2027-01-01T05:00:00Z')).toMatchObject({ minAgeGrade: 72, minLong: 1 });
    });
});

describe('describe', () => {
    test('says what each standard asks for', () => {
        expect(tr.describe(tr.standards.legacy)).toBe('1 result at 70%+');
        expect(tr.describe(tr.standards['2027'])).toBe('2 results at 72%+ (1 mile or longer, one 5k or longer)');
    });
});
