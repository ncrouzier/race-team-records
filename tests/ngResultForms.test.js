// What the result and race forms start from and send
// (ng/pages/results/forms/values.ts, proposals.ts)
const load = require('./support/ng');
const {
    clockOf, hundredthsIn, raceValues, raceFrom, raceKey, raceOfResult, extraValues, extraFrom, valueIn, editing, likeAnother, nextOne, keepForNext, hasPlaces
} = load('pages/results/forms/values.ts');
const { proposalsFor } = load('pages/results/forms/proposals.ts');

const FIVE_K = { _id: 't5', name: '5k', surface: 'road', isVariable: false, meters: 5000, miles: 3.106 };
const ODD = { _id: 'to', name: 'Odd road distance', surface: 'road', isVariable: true, meters: 9000, miles: 5.59 };
const RACE = { _id: 'r1', racename: 'Oak 5K', racedate: '2026-04-10T20:00:00.000Z', racetype: FIVE_K, location: { country: 'USA', state: 'MD' }, isMultisport: false };

test('a time, in its parts and back', () => {
    expect(clockOf(372345)).toEqual({ hours: 1, minutes: 2, seconds: 3, centiseconds: 45 });
    for (const time of [0, 99, 6000, 372345, 9000001]) expect(hundredthsIn(clockOf(time))).toBe(time);
    expect(hundredthsIn({ hours: null, minutes: 21, seconds: 30, centiseconds: null })).toBe(129000);
});

describe('the race', () => {
    test('left as it was, it is sent as it was: no order, no distance name, a time of day', () => {
        const old = { ...RACE, clubRace: undefined, order: undefined };
        expect(raceFrom(raceValues(old), old)).toEqual(old);
        const abroad = { ...RACE, isMultisport: undefined, location: { country: 'DE' } };
        expect(raceFrom(raceValues(abroad), abroad)).toEqual(abroad);
    });

    test('what was changed is sent', () => {
        const values = { ...raceValues(RACE), racename: ' Elm 5K ', racedate: '2026-04-11', order: 2, state: null, country: 'DE', clubRace: true };
        expect(raceFrom(values, RACE)).toMatchObject({ _id: 'r1', racename: 'Elm 5K', racedate: '2026-04-11T00:00:00.000Z', order: 2, location: { country: 'DE', state: null }, clubRace: true });
    });

    test('an odd distance is the race\'s own, another is its type\'s', () => {
        const values = { ...raceValues(RACE), racetype: ODD, meters: 9100, miles: 5.65, distanceName: '9.1K' };
        expect(raceFrom(values, RACE)).toMatchObject({ distanceName: '9.1K', racetype: { _id: 'to', meters: 9100, miles: 5.65 } });
        expect(raceOfResult({ ...RACE, distanceName: '9.1K' }).distanceName).toBeUndefined();
        expect(raceOfResult({ ...RACE, racetype: ODD, distanceName: '9.1K' }).distanceName).toBe('9.1K');
        expect(raceOfResult({ ...RACE, isMultisport: true, distanceName: 'Sprint' }).distanceName).toBe('Sprint');
        expect(raceOfResult({ ...RACE, racetype: { surface: 'multiple', meters: null } }).racetype).toMatchObject({ meters: 0, miles: 0 });
    });

    test('it is looked up once it has a name and a type, and again when it changes', () => {
        expect(raceKey({ ...RACE, racename: '' })).toBe('');
        expect(raceKey({ ...RACE, racetype: null })).toBe('');
        expect(raceKey(RACE)).not.toBe(raceKey({ ...RACE, order: 2 }));
        expect(raceKey(RACE)).toBe(raceKey({ ...RACE, clubRace: true }));
    });
});

test('an option\'s value: JSON when it is some, else the text', () => {
    expect([valueIn('{"a":1}'), valueIn('/images/x.png'), valueIn(' '), valueIn('5')]).toEqual([{ a: 1 }, '/images/x.png', '', 5]);
    const option = { _id: 'o', name: 'raceIcon', text: 'Windy', value: { src: 'x' } };
    expect(extraFrom(extraValues(option, 2), option)).toEqual(option);
    expect(extraValues(option, 2).written).toBe('{\n  "src": "x"\n}');
    expect(extraValues({})).toEqual({ name: '', text: '', written: '' });
});

describe('what the result form starts from', () => {
    const stored = {
        _id: 'x', race: RACE, members: [{ _id: 'm' }], time: 120050, ranking: { overallrank: 3, overalltotal: 200, agetotal: 20 }, comments: 'Windy',
        resultlink: 'https://example.com', isRecordEligible: false, customOptions: [{ _id: 'o', name: 'resultText', text: '', value: 'x' }], legs: [{ legName: 'Swim', time: 5000 }]
    };

    test('one that is edited', () => {
        expect(editing(stored)).toMatchObject({ _id: 'x', time: { minutes: 20, seconds: 0, centiseconds: 50 }, comments: 'Windy', customOptions: [{ name: 'resultText' }] });
        expect(editing(stored).customOptions[0]).not.toHaveProperty('_id');
        expect(editing({ ...stored, race: { ...RACE, location: { country: 'DE', state: 'MD' } } }).race.location.state).toBeNull();
    });

    test('another of the same race: its page and size of field, not the runner\'s own', () => {
        const other = likeAnother(stored);
        expect(other).toMatchObject({ race: { _id: 'r1' }, members: [null], ranking: { overalltotal: 200 }, resultlink: 'https://example.com', isRecordEligible: false, customOptions: [] });
        expect([other.ranking.agetotal, other.comments, other._id, other.legs[0].time]).toEqual([undefined, undefined, undefined, undefined]);
    });

    test('a new one: after the last one added, or today in Maryland', () => {
        const kept = {}, keeper = { recall: key => kept[key] ?? null, keep: (key, value) => { kept[key] = JSON.parse(JSON.stringify(value)); } };
        const first = nextOne(keeper);
        expect(first.race.location).toEqual({ country: 'USA', state: 'MD' });
        expect(first.race.racedate).toMatch(/^\d{4}-\d\d-\d\dT00:00:00/);
        keepForNext({ race: { ...RACE, location: { country: 'USA', state: 'VA' } }, legs: null, ranking: { agetotal: 20, overallrank: 3 }, resultlink: 'https://example.com' }, keeper);
        expect(nextOne(keeper)).toMatchObject({ race: { racename: 'Oak 5K', location: { state: 'VA' } }, ranking: { agetotal: 20, gendertotal: null }, resultlink: 'https://example.com', legs: null });
    });

    test('places: none at all, or some', () => {
        expect([hasPlaces({}), hasPlaces({ agerank: null }), hasPlaces({ agerank: 1 })]).toEqual([false, false, true]);
    });
});

describe('a results page against the results of a race', () => {
    const ann = { _id: 'a', firstname: 'Ann', lastname: 'Fox' }, bob = { _id: 'b', firstname: 'Bob', lastname: 'Kim' }, cat = { _id: 'c', firstname: 'Cat', lastname: 'Roe' };
    const table = [
        { Name: 'Ann Fox', Time: '20:00', Sex: '3/50' }, { Name: 'Bob Kim', Time: '21:00', Sex: '7/60' }, { Name: 'Cat Roe', Time: 'DNF', Sex: '' }, { Name: 'Someone Else', Time: '15:00', Sex: '1/60' }
    ];
    const mapping = { Name: 'name', Time: 'time', Sex: 'genderRank' };
    const { proposals, additions } = proposalsFor(table, mapping, { wholeField: false }, [ann, bob, cat], [{ members: [ann], time: 119900, ranking: { gendertotal: 50 } }]);

    test('a blank is filled unless told not to; what is there is replaced only when told to', () => {
        expect(proposals).toHaveLength(1);
        expect(proposals[0].changes.map(({ key, current, scraped, apply }) => [key, current, scraped, apply])).toEqual([['time', 119900, 120000, false], ['genderrank', undefined, 3, true]]);
    });

    test('a teammate with no result yet is offered; one who did not finish, or is not ours, is not', () => {
        expect(additions).toEqual([expect.objectContaining({ member: bob, name: 'Bob Kim', time: 126000, places: 'Gender rank 7, Gender total 60', add: true })]);
    });
});
