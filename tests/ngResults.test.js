// The Angular pages of a race, of a result, and the records: what they work out
const load = require('./support/ng');

const { figuresOf, highlightsOf, sortOn, shownOf, earnedAt, earnedBy, dotsOf, heightOf } = load('pages/results/race.ts');
const { placementsOf, standingsOf, populationsOf, timesTexts, fasterThan, barPath, throughTheYears, versus } = load('pages/results/standing.ts');
const { ranked, gapToAbove } = load('pages/records/record-list.ts');

const ANN = { _id: 'a', firstname: 'Ann', lastname: 'Fox', username: 'annfox', sex: 'Female' };
const ROSS = { _id: 'r', firstname: 'Ross', lastname: 'Hill', username: 'rosshill', sex: 'Male' };
const entry = (id, member, time, more = {}) => ({ _id: id, members: [member], time, ...more });
const ids = list => list.map(({ _id }) => _id);

describe('a race', () => {
    test('the figures: the first of equals, and an average to the second', () => {
        const results = [entry('1', ROSS, 120050, { agegrade: 70 }), entry('2', ANN, 130000, { agegrade: 81 }), entry('3', ROSS, 120050), entry('4', ANN, 0)];
        const { man, woman, graded, average } = figuresOf(results);
        expect([man._id, woman._id, graded._id, average]).toEqual(['1', '2', '2', 123400]);
        expect(figuresOf([])).toEqual({ man: null, woman: null, graded: null, average: null });
    });

    test('the highlights count podiums, the top tenth of the field and achievements', () => {
        const results = [
            entry('1', ROSS, 1, { ranking: { overallrank: 3, overalltotal: 30, genderrank: 1, agerank: 4 }, achievements: [{ name: 'PB' }] }),
            entry('2', ANN, 2, { ranking: { overallrank: 4, overalltotal: 30, genderrank: 0 }, achievements: [{ name: 'teamRecord' }, { name: 'teamRecord' }] }),
            entry('3', ANN, 3)
        ];
        expect(highlightsOf(results).map(({ text, aside }) => [text, aside])).toEqual([
            ['1 overall podium', undefined], ['1 gender podium', undefined], ['1 in the top 10% of the field', 'of 2 ranked'],
            ['1 personal best', undefined], ['2 team records', undefined]
        ]);
        expect(highlightsOf([entry('3', ANN, 3)])).toEqual([]);
    });

    test('the sort: a second click turns it, and those without a grade stay last', () => {
        const results = [entry('1', ROSS, 100, { agegrade: 60 }), entry('2', ANN, 200), entry('3', ANN, 300, { agegrade: 80 })];
        let sort = sortOn(null, 'time');
        expect(ids(shownOf(results, null, sort))).toEqual(['3', '2', '1']);
        expect(sort = sortOn(sort, 'agegrade')).toEqual({ by: 'agegrade', up: false });
        expect(ids(shownOf(results, null, sort))).toEqual(['3', '1', '2']);
        expect(ids(shownOf(results, null, sortOn(sort, 'agegrade')))).toEqual(['1', '3', '2']);
        expect(ids(shownOf(results, 'Female', null))).toEqual(['2', '3']);
        expect(ids(results)).toEqual(['1', '2', '3']);
    });

    test('its achievements: each once, the race\'s first, and who set a team record', () => {
        const first = { name: 'newLocation', text: 'First team race in MD!' };
        const rows = earnedAt({ achievements: [first, first], results: [
            entry('1', ANN, 1, { achievements: [{ name: 'raceCount', text: '175th race', value: { raceCount: 175 } }, { name: 'teamRecord', text: '5k record' }, { name: 'odd', text: 'Odd' }] })
        ] });
        expect(rows.map(({ icon, name, member }) => [icon, name, member && member._id])).toEqual([
            ['📍', 'feed-icon-newlocation', null], ['175', 'feed-icon-racecount raceCountBox feed-icon-racecount-long', null],
            ['🔥', 'feed-icon-teamrecord', 'a'], ['🌟', 'feed-icon-multi', null]
        ]);
        expect(earnedBy([{ name: 'pb', text: 'PB' }, { name: 'pb', text: 'PB' }])).toEqual([{ icon: '🧨', name: '', label: 'Personal best', text: 'PB' }]);
        expect(earnedBy(null)).toEqual([]);
    });

    test('dots that would overlap go one above the other', () => {
        const dots = dotsOf([entry('1', ANN, 100), entry('2', ROSS, 101), entry('3', ROSS, 400), entry('4', ROSS, 0)]);
        expect(dots.map(({ x, y }) => [x, y])).toEqual([[100, 0], [101, 1], [400, 0]]);
        expect(dotsOf([entry('1', ANN, 100), entry('2', ROSS, 100)]).map(({ y }) => y)).toEqual([0, 1]);
        expect(dotsOf([entry('1', ANN, 100)])).toEqual([]);
        expect(heightOf(dots)).toBe(147);
    });
});

describe('a result', () => {
    const race = { racename: 'Oak 5K', racedate: '2026-04-10T00:00:00.000Z', racetype: { name: '5k', surface: 'road' } };
    const stand = (rank, total, tied = 0) => ({ rank, total, tied });
    const stats = more => ({
        distanceLabel: '5k', sex: 'Female', year: 2026, personal: stand(2, 5), teamAllTime: stand(40, 90), teamYear: stand(4, 9),
        teamGender: stand(3, 30, 1), teamGenderYear: stand(1, 6), teamAgeGroup: { ...stand(1, 1), age: 41 }, previousBest: null, ...more
    });
    const paramsOf = path => Object.fromEntries(new URL(path, 'http://x').searchParams);

    test('the placements never round in the runner\'s favor', () => {
        const [overall, women, age] = placementsOf({ members: [ANN], ranking: { overallrank: 3, overalltotal: 429, genderrank: 1, gendertotal: 20, agerank: 5, agetotal: 5 } });
        expect([overall.label, overall.top, overall.beat]).toEqual(['Overall', '0.7%', '99.5%']);
        expect([women.label, women.beat, women.width]).toEqual(['Women', '100.0%', 100]);
        expect([age.beat, age.width]).toEqual(['0.0%', 2]);
        expect(placementsOf({ members: [ROSS], ranking: { overallrank: 1, overalltotal: 2000 } }).map(({ top }) => top)).toEqual(['<0.1%']);
        expect(placementsOf({ members: [ROSS] })).toEqual([]);
    });

    test('a woman is ranked among the women first, a man in the whole team', () => {
        const rows = standingsOf({ _id: 'x', members: [ANN], race }, stats());
        expect(rows.map(({ rank, secondary }) => [rank, secondary])).toEqual([['2nd', false], ['T3rd', false], ['1st', false], ['only', true], ['40th', true]]);
        expect(rows[1].aside).toBe('(30 results, tied with 1 other)');
        expect(paramsOf(rows[0].path)).toEqual({ distance: '5k', surface: 'road', eligible: '1', sort: 'time', highlight: 'x', runner: 'annfox' });
        expect(paramsOf(rows[2].path)).toMatchObject({ sex: 'f', year: '2026' });
        expect(paramsOf(rows[3].path)).toMatchObject({ sex: 'f', age: '41' });
        const his = standingsOf({ _id: 'x', members: [ROSS], race }, stats({ sex: 'Male', teamAgeGroup: { ...stand(2, 7, 2), age: 50 }, personal: stand(1, 1) }));
        expect(his.map(({ text }) => text)).toEqual([
            'and only 5k with the team', 'best 5k in team history', 'best 5k on the team in 2026', 'best 5k among men on the team', 'best 5k by a man aged 50 on the team'
        ]);
    });

    const times = { buckets: [{ start: 100000, end: 106000, count: 2 }, { start: 106000, end: 112000, count: 3 }, { start: 112000, end: null, count: 1, overflow: true }], markIndex: 1, rank: 3, total: 6 };
    const detail = { result: { _id: 'x', members: [ANN], race }, stats: stats(), distributions: { member: times, gender: times, all: times } };

    test('whose times the chart has', () => {
        expect(populationsOf(detail).map(({ label }) => label)).toEqual(['Ann', 'Women', 'All members']);
        const his = { ...detail, result: { ...detail.result, members: [ROSS] }, stats: stats({ sex: 'Male' }) };
        expect(populationsOf(his).map(({ key }) => key)).toEqual(['member', 'all']);
        expect(timesTexts(his, 'member')).toEqual({ heading: 'Every 5k run by Ross Hill', subject: 'every 5k run by Ross Hill', axis: "Ross' results" });
        expect(timesTexts(detail, 'gender').heading).toBe('Every 5k run by women on the team');
        expect(timesTexts(detail, 'all').subject).toBe('every 5k the team has recorded');
        expect(fasterThan(times)).toBe('60%');
    });

    test('a bar opens its results: the first and the last are open on their side', () => {
        expect(paramsOf(barPath(detail, 'all', times, 0))).toEqual({ distance: '5k', surface: 'road', eligible: '1', sort: 'time', under: '17:40' });
        expect(paramsOf(barPath(detail, 'member', times, 1))).toMatchObject({ atleast: '17:40', under: '18:40', highlight: 'x', runner: 'annfox' });
        const last = paramsOf(barPath(detail, 'gender', times, 2));
        expect(last).toMatchObject({ atleast: '18:40', sex: 'f' });
        expect(last).not.toHaveProperty('under');
    });

    test('the same race through the years, and a row a year for a weekly one', () => {
        const run = (resultId, racedate, time, more) => ({ resultId, racename: 'Oak', racedate, time, ...more });
        const of = editions => throughTheYears([{ member: ANN, counts: { series: { _id: 's', name: 'Oak', editions } } }]);
        const yearly = of([run('1', '2024-01-01T00:00:00.000Z', 140000), run('2', '2025-01-01T00:00:00.000Z', 120000, { best: true }), run('3', '2026-01-01T00:00:00.000Z', 90000, { offDistance: true })]);
        expect(yearly.runs.map(({ year, bar, gap }) => [year, bar, gap])).toEqual([[2026, undefined, undefined], [2025, 100, 0], [2024, 15, 20000]]);
        expect(yearly.years).toBeNull();
        const weekly = of([run('1', '2025-05-01T00:00:00.000Z', 120000, { best: true }), run('2', '2025-05-08T00:00:00.000Z', 120000, { agegrade: 71 }), run('3', '2026-05-07T00:00:00.000Z', 130000, { current: true })]);
        expect(weekly.years.map(({ year, top, agegrade, best, current }) => [year, top.resultId, agegrade, best, current && current.resultId])).toEqual([[2026, '3', null, false, '3'], [2025, '1', 71, true, null]]);
        expect(of([run('1', '2025-05-01T00:00:00.000Z', 1)])).toBeNull();
        expect(throughTheYears([])).toBeNull();
    });

    test('their best against what the age grade is worth', () => {
        const against = time => versus({ time: 120000, best: { time } });
        expect([against(120050), against(127200), against(119600)]).toEqual(['same', '1:12 slower', '0:04 faster']);
    });
});

describe('the records', () => {
    const race = { racetype: { name: '5k' } };
    test('equals share a place, and the next one is after them', () => {
        const rows = ranked([{ time: 100, race }, { time: 100, race }, { time: 350, race }], 'time');
        expect(rows.map(({ label, tied, gap }) => [label, tied, gap])).toEqual([['T1', true, null], ['T1', true, null], ['3', false, 250]]);
        expect(ranked([{ time: 200, agegrade: 80, race }, { time: 100, agegrade: 75, race }], '-agegrade').map(({ label, gap }) => [label, gap])).toEqual([['1', null], ['2', null]]);
    });

    test('the gap to the one above', () => {
        expect([700, 30700, 390705].map(gapToAbove)).toEqual(['0:07', '5:07', '1:5:07.05']);
    });
});
