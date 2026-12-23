// The logic of the public pages moved to Angular: record grids, parkruns,
// awards and the tools
const load = require('./support/ng');

const runner = (id, more) => ({ _id: id, firstname: id, lastname: 'Runner', username: id, sex: 'Female', dateofbirth: '1987-06-15T00:00:00.000Z', ...more });
const ana = runner('ana'), ben = runner('ben', { sex: 'Male' });

describe('record grids', () => {
    const { bestsOf, byAge, byYear, gridOf, groupsOf, holdersOf } = load('pages/records/record-grid.ts');
    const { ageAt } = load('shared/members.ts');
    const race = (id, date, type, results, more) => ({ _id: id, racename: id, racedate: date + 'T00:00:00.000Z', racetype: { surface: 'road', ...type }, results, ...more });
    const FIVE = { name: '5k', meters: 5000 }, TEN = { name: '10k', meters: 10000 };
    const races = [
        race('late', '2026-06-15', FIVE, [{ members: [ana], time: 120000, agegrade: 75 }, { members: [ben], time: 110000, agegrade: 70 }]),
        race('early', '2026-06-14', FIVE, [{ members: [ana], time: 119000, agegrade: 74 }]),
        race('trail', '2025-05-01', { ...TEN, surface: 'trail' }, [{ members: [ben], time: 250000 }]),
        race('road', '2025-04-01', TEN, [{ members: [ben], time: 240000, agegrade: 71 }]),
        // None of these counts
        race('relay', '2026-01-01', FIVE, [{ members: [ana, ben], time: 1 }]),
        race('short', '2026-01-01', FIVE, [{ members: [ana], time: 1, isRecordEligible: false }]),
        race('any distance', '2026-01-01', { ...FIVE, isVariable: true }, [{ members: [ana], time: 1 }]),
        race('triathlon', '2026-01-01', FIVE, [{ members: [ana], time: 1 }], { isMultisport: true })
    ];
    const cell = (grid, row, distance) => grid.cells.get(row)?.get(distance)?.raceId;

    test('an age changes on the birthday', () => {
        expect(ageAt(ana.dateofbirth, '2026-06-14T00:00:00.000Z')).toBe(38);
        expect(ageAt(ana.dateofbirth, '2026-06-15T00:00:00.000Z')).toBe(39);
    });
    test('the best of each age, by time or by age grade', () => {
        const bests = bestsOf(races, byAge);
        const women = gridOf(bests, 'Road', 'Women', 'time', false);
        expect(women.rows).toEqual([38, 39]);
        expect([cell(women, 38, 'road|5k'), cell(women, 39, 'road|5k'), women.allTime.get('road|5k').raceId]).toEqual(['early', 'late', 'early']);
        expect(gridOf(bests, 'Road', 'Women', 'agegrade', false).allTime.get('road|5k').raceId).toBe('late');
        expect(gridOf(bests, 'Road', 'Both', 'time', false).cells.get(39).get('road|5k').member).toBe(ben);
    });
    test('years are newest first, and every surface is in Custom', () => {
        const grid = gridOf(bestsOf(races, byYear), 'Custom', 'Both', 'time', true);
        expect(grid.rows).toEqual([2026, 2025]);
        expect(grid.distances.map(distance => distance.key)).toEqual(['road|5k', 'trail|10k', 'road|10k']);
        expect(groupsOf(grid.distances).map(group => [group.label, group.distances.length])).toEqual([['Road', 2], ['Trail', 1]]);
        expect(holdersOf(grid, grid.distances).map(holder => [holder.key, holder.count])).toEqual([['ben', 3]]);
    });
});

describe('parkruns', () => {
    const { parkrunsOf, placeOf } = load('pages/not-a-cult/parkruns.ts');
    const run = (racename, year, results) => ({ _id: racename, racename, racedate: year + '-05-01T00:00:00.000Z', location: { country: 'USA', state: 'MD' }, results });

    test('places without their numbers', () => {
        expect(placeOf('College Park parkrun #311')).toBe('College Park parkrun');
    });
    test('counts, wins, best times and who went where', () => {
        const stats = parkrunsOf([
            run('Oak parkrun #2', 2026, [{ time: 1300, members: [ana], ranking: { genderrank: 1 } }, { time: 1200, members: [ben] }]),
            run('Oak parkrun #1', 2025, [{ time: 1250, members: [ana] }]), run('Elm Parkrun', 2025, [{ members: [ana] }]), run('Cherry Pit 5K', 2025, [{ members: [ana] }])
        ]);
        expect(stats).toMatchObject({ results: 4, runners: 2, miles: '12.4', years: [{ year: 2025, count: 2 }, { year: 2026, count: 1 }] });
        expect(stats.places.map(place => [place.name, place.count, place.members.size])).toEqual([['Oak parkrun', 3, 2], ['Elm Parkrun', 1, 1]]);
        expect(stats.busiest[0]).toMatchObject({ _id: 'ana', count: 3, wins: 1, bestTime: 1250 });
        expect(stats.tourists.map(tourist => tourist._id)).toEqual(['ana']);
        expect(stats.fastest.map(fast => fast._id)).toEqual(['ben', 'ana']);
        expect(stats.gatherings).toHaveLength(1);
    });
});

test('awards by year, ROY first', () => {
    const { awardsByYear } = load('pages/awards/awards.ts');
    const award = (name, text) => ({ name, text });
    const years = awardsByYear([
        { ...ana, achievements: [award('MUTROY', 'Runner of the Year Female 2025'), award('ROY', 'Runner of the Year'), award('Marathoner', '2025')] },
        { ...ben, achievements: [award('ROY', 'Runner of the Year Open Male 2025'), award('ROY', 'Runner of the Year Master Male 2024')] }, runner('none')
    ]);
    expect(years.map(year => [year.year, year.awards.map(one => one.type + ' ' + one.category)]))
        .toEqual([['2025', ['ROY Open Male', 'MUTROY Female']], ['2024', ['ROY Master Male']], ['Unknown', ['ROY ']]]);
});

describe('times as typed', () => {
    const { typedTime, secondsOf, clockText } = load('shared/clock-text.ts');
    test.each([['12', '12'], ['123', '1:23'], ['3210', '32:10'], ['12500', '1:25:00'], ['12.559', '12.55'], ['1a2', '12']])('%s is %s', (keys, time) => {
        expect(typedTime(keys)).toBe(time);
    });
    test.each([['45', 45], ['20:30', 1230], ['1:02:03', 3723], ['12.5', 12.5], ['1:75', null], ['', null], [':30', null]])('%s: %s seconds', (text, seconds) => {
        expect(secondsOf(text)).toBe(seconds);
    });
    test('back to text', () => { expect([1230, 3723, 12.5].map(clockText)).toEqual(['20:30', '1:02:03', '0:12.50']); });
});

describe('age grade calculator', () => {
    const { distancesOf, gradeOf, targetRows, bestsOf, bestAt, equivalentsOf } = load('pages/tools/age-grade.ts');
    const standards = { _id: 'x', age: 40, version: 2025, '10k': 1800, '5k': 900, '7 leagues': 5000 };
    const [five, ten] = distancesOf(standards);

    test('only the distances, shortest first', () => { expect(distancesOf(standards).map(distance => distance.key)).toEqual(['5k', '10k']); });
    test('a time, graded', () => {
        expect(gradeOf(five, '20:00').percent).toBe(75);
        expect(gradeOf(five, '')).toBeNull();
        expect(gradeOf(five, '0')).toBeNull();
    });
    test('the standards, with their own best among them', () => {
        const races = [{ racename: 'R', racedate: '2026-01-01', racetype: { name: '5k', surface: 'road' }, results: [
            { _id: 'slow', time: 130000, agegrade: 69, members: [ana] }, { _id: 'best', time: 117000, agegrade: 76.9, members: [ana] }, { _id: 'his', time: 100000, agegrade: 90, members: [ben] }
        ] }];
        const bests = bestsOf(races, 'ana'), best = bestAt(bests, 'Road', five);
        expect(best.resultId).toBe('best');
        expect(bestAt(bests, 'Track', five)).toBeNull();
        const rows = targetRows(five, 1200, best);
        expect(rows.map(row => row.percent)).toEqual([70, 72, 76.9, 80, 90]);
        expect(rows.map(row => [row.reached, row.away])).toEqual([[true, '1:26'], [true, '0:50'], [false, null], [false, '1:15'], [false, '3:20']]);
        const [same, longer] = equivalentsOf([five, ten], 'Road', five, 1200, bests);
        expect(same).toMatchObject({ current: true, timeText: '20:00', best: null });
        expect(longer).toMatchObject({ current: false, main: true, timeText: '40:00' });
        expect(equivalentsOf([five, ten], 'Road', ten, 2400, bests)[0].best).toMatchObject({ faster: true, versus: '0:30 faster' });
    });
});

describe('pace adjustment', () => {
    const { paceSeconds, adjustmentOf, withValue } = load('pages/tools/pace-adjustment.ts');
    test.each([['7', 420], ['7:', 420], ['7:3', 450], ['7:05', 425], ['7:60', null], ['fast', null], ['', null]])('the pace %s: %s seconds', (text, seconds) => {
        expect(paceSeconds(text)).toBe(seconds);
    });
    test('by the sum of temperature and dew point', () => {
        expect(adjustmentOf(100, null).short).toBe('No adj.');
        expect(adjustmentOf(101, null).long).toBe('0–0.5% slower');
        expect(adjustmentOf(135, 450).long).toBe('7:39–7:44');
        expect(adjustmentOf(181, 450).short).toBe('Not rec.');
    });
    test('what was typed gets a row of its own', () => {
        expect(withValue(63).slice(2, 5)).toEqual([60, 63, 65]);
        expect(withValue(60)).toHaveLength(11);
    });
});

test('the weather: its own place\'s time, and how far the reading is from', () => {
    const { clockOf, weatherOf } = load('pages/tools/weather.ts');
    expect([clockOf('2027-06-15T00:05'), clockOf('2027-06-15T13:30'), clockOf(undefined)]).toEqual(['12:05 AM', '1:30 PM', null]);
    const weather = weatherOf({ temperature: 70, dewPoint: 60, weatherCode: 2, latitude: 40, longitude: -77 }, 39, -77, null, 'map');
    expect(weather).toMatchObject({ description: 'Partly cloudy', origin: 'map' });
    expect(weather.sourceDistanceMiles).toBeCloseTo(69.1, 1);
});
