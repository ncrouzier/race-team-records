// The results by race and by result: their filters, orders and addresses
// (ng/pages/results)
global.window = { raceLocations: require('../config/locations') };
const load = require('./support/ng');
const { optionsOf, noFilters, sameParams } = load('pages/results/filters.ts');
const { raceParams, readRaceFilters, matching, clicked, sorted, raceTags, wonAt } = load('pages/results/race-list.ts');
const { rowsOf, readRows, matchingRows, sortedRows, rowParams, rowTags } = load('pages/results/result-list.ts');

const member = (name, sex, born) => ({ _id: name, firstname: name, lastname: 'Smith', username: name + 'smith', sex, dateofbirth: born });
const ANN = member('ann', 'Female', '1980-06-01'), BOB = member('bob', 'Male', '1995-01-01'), CAT = member('cat', 'Female', '1990-01-01');
const type = (name, miles, surface = 'road') => ({ _id: name + surface, name, surface, miles, meters: miles * 1609.344, isVariable: false });
const result = (_id, runner, time, more = {}) => ({ _id, members: [].concat(runner), time, ranking: {}, achievements: [], isRecordEligible: true, category: 'Open', ...more });
const race = (_id, racename, racedate, racetype, location, results) => ({ _id, racename, racedate: racedate + 'T00:00:00.000Z', racetype, location, results, achievements: [], isMultisport: false });

const RACES = [
    race('r3', 'Berlin 10K', '2026-05-31', type('10k', 6.2), { country: 'DEU' },
        [result('r3a', ANN, 240000, { agegrade: 80, ranking: { overallrank: 5, genderrank: 1, gendertotal: 40 } })]),
    race('r2', 'Turkey 5K', '2025-11-27', type('5k', 3.1), { country: 'USA', state: 'MD' },
        [result('r2a', BOB, 100000, { agegrade: 78, ranking: { overallrank: 2 } }), result('r2b', ANN, 120000, { agegrade: null }), result('r2c', CAT, 130000, { agegrade: 65 })]),
    race('r1', 'Track Mile', '2025-05-31', type('1 mile', 1, 'track'), { country: 'USA', state: 'DC' }, [result('r1a', BOB, 30000, { agegrade: 91 })])
];
const OPTIONS = optionsOf(RACES), MEMBERS = [ANN, BOB, CAT];
const from = params => name => params[name] ?? null;
const ids = list => list.map(({ _id }) => _id);

describe('by race', () => {
    const shown = (params, search = '') => matching(RACES, readRaceFilters(from(params), OPTIONS, MEMBERS), search);

    test.each([
        [{}, ['r3', 'r2', 'r1']],
        [{ types: '5k|road,1 mile|track' }, ['r2', 'r1']],
        [{ distance: '5k' }, ['r2']],
        [{ from: '2025-11-27', to: '2025-12-31' }, ['r2']],
        [{ minmi: '3', maxmi: '4' }, ['r2']],
        // a country or a state
        [{ country: 'DEU', state: 'DC' }, ['r3', 'r1']],
        // all of them were there
        [{ runner: 'annsmith,bobsmith' }, ['r2']],
        [{ runner: 'annsmith:1-3' }, ['r3']],
        [{ month: '5', day: '31' }, ['r3', 'r1']],
        [{ minmi: 'x', from: 'soon', types: 'no|such' }, ['r3', 'r2', 'r1']]
    ])('%j', (params, expected) => expect(ids(shown(params))).toEqual(expected));

    test('a race keeps only the results inside a range', () => {
        const [first, ...others] = shown({ agmin: '70', agmax: '79' });
        expect([first._id, ids(first.results), others]).toEqual(['r2', ['r2a'], []]);
        expect(shown({ agemin: '40' }).map(({ results }) => ids(results))).toEqual([['r3a'], ['r2b']]);
        expect(ids(RACES[1].results)).toHaveLength(3);
    });

    test('the address says the same again', () => {
        const params = { types: '5k|road', agmin: '70', country: 'USA', runner: 'bobsmith:1-3', month: '11', day: '27', missing: 'any' };
        const back = raceParams(readRaceFilters(from(params), OPTIONS, MEMBERS), 'turkey');
        expect(back).toMatchObject({ ...params, q: 'turkey' });
        expect(sameParams(back, from({ ...params, q: 'turkey' }))).toBe(true);
        expect(sameParams(back, from(params))).toBe(false);
        expect(Object.values(raceParams(readRaceFilters(from({}), OPTIONS, MEMBERS), '')).filter(Boolean)).toEqual([]);
    });

    test('a tag undoes its filter alone', () => {
        const filters = readRaceFilters(from({ types: '5k|road,10k|road', agmin: '70' }), OPTIONS, MEMBERS);
        const tags = raceTags(filters, OPTIONS).flat(2);
        expect(tags.map(({ label }) => label)).toEqual(['Age grade 70%+', '5k (road)', '10k (road)']);
        expect({ ...filters, ...tags[1].off(filters) }.types.map(({ name }) => name)).toEqual(['10k']);
        expect(tags[0].off(filters)).toEqual({ ageGrade: noFilters().ageGrade });
    });

    test('sorted by what was clicked; again, the other way', () => {
        let sorts = clicked([], 'participation');
        expect(ids(sorted(RACES, sorts))).toEqual(['r2', 'r3', 'r1']);
        sorts = clicked(sorts, 'racedate');
        expect(ids(sorted(RACES, sorts))).toEqual(['r1', 'r2', 'r3']);
        expect(ids(sorted(RACES, clicked(sorts, 'racedate')))).toEqual(['r3', 'r2', 'r1']);
        expect(ids(RACES)).toEqual(['r3', 'r2', 'r1']);
    });

    test('what the team won there', () => {
        expect(wonAt(RACES[0]).map(({ emoji }) => emoji)).toEqual(['🏆']);
        expect(wonAt(RACES[2])).toEqual([expect.objectContaining({ tip: 'World Class age grade performance' })]);
        expect(wonAt({ ...RACES[2], results: [] })).toEqual([]);
    });
});

describe('by result', () => {
    const ROWS = rowsOf(RACES);
    const view = params => readRows(from(params), OPTIONS, ROWS);
    const shown = params => { const { filters, search, sort } = view(params); return ids(sortedRows(matchingRows(ROWS, filters, search), sort)); };

    test.each([
        [{}, ['r3a', 'r2a', 'r2b', 'r2c', 'r1a']],
        [{ q: 'smith turkey' }, ['r2a', 'r2b', 'r2c']],
        // any of them
        [{ runner: 'bobsmith,catsmith' }, ['r2a', 'r2c', 'r1a']],
        [{ sex: 'f', year: '2025' }, ['r2b', 'r2c']],
        [{ distance: '5k', surface: 'road', under: '20:01' }, ['r2a', 'r2b']],
        [{ under: '20:00', atleast: '16:40', distance: '5k' }, ['r2a']],
        [{ race: 'r1' }, ['r1a']],
        [{ win: '1' }, ['r3a']],
        // one without an age grade is in no range
        [{ agmax: '79' }, ['r2a', 'r2c']],
        // and last, either way
        [{ sort: 'agegrade' }, ['r1a', 'r3a', 'r2a', 'r2c', 'r2b']],
        [{ sort: 'agegrade', dir: 'asc' }, ['r2c', 'r2a', 'r3a', 'r1a', 'r2b']]
    ])('%j', (params, expected) => expect(shown(params)).toEqual(expected));

    test('the address says the same again, distances as types', () => {
        const params = { sex: 'f', under: '20:01', sort: 'time', dir: 'desc', highlight: 'r2a', year: '2025', eligible: '1' };
        const back = rowParams(view({ ...params, distance: '5k' }), 2);
        expect(Object.fromEntries(Object.entries(back).filter(([, value]) => value))).toEqual({ ...params, types: '5k|road', page: '2' });
    });

    test('a woman’s place is among women where it is known', () => {
        const [ann, bob] = [ROWS.find(({ _id }) => _id === 'r3a'), ROWS.find(({ _id }) => _id === 'r2a')];
        expect([ann.place, ann.placeOf]).toEqual([1, 40]);
        expect(bob.place).toBe(2);
    });

    test('a date is one tag, however much of it is given', () => {
        const label = params => { const { filters } = view(params); return rowTags(filters, OPTIONS, ROWS).map(tag => tag.label); };
        expect(label({ year: '2025', month: '11', day: '27' })).toEqual(['November 27, 2025']);
        expect(label({ month: '11', day: '27' })).toEqual(['Every November 27']);
        expect(label({ day: '27', year: '2025' })).toEqual(['Day 27 of the month in 2025']);
        expect(label({ race: 'r2' })).toEqual(['Race: Turkey 5K (2025)']);
    });
});
