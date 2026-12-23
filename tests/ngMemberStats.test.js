// The figures of a member's statistics, head to head, year in review and forms
const load = require('./support/ng');

const day = date => date + 'T00:00:00.000Z';
const road = (name, miles, more) => ({ _id: name, name, surface: 'road', miles, meters: miles * 1609, ...more });
const FIVE = road('5k', 3.1), TEN = road('10k', 6.2);
const USA = { country: 'USA', state: 'MD' };
const member = id => ({ _id: id, firstname: id, lastname: 'Runner', username: id });
let made = 0;
const result = (who, time, more) => ({ _id: 'r' + ++made, members: [].concat(who).map(member), time, ...more });
// Races with their results, and each result with its race, as the pages have them
const race = (id, date, racetype, results, more) => {
    const one = { _id: id, racename: id, racedate: day(date), racetype, location: USA, ...more };
    return { ...one, results: results.map(r => ({ ...r, race: one })) };
};
const of = (races, id) => races.flatMap(({ results }) => results.filter(({ members }) => members.some(({ _id }) => _id === id)))
    .sort((a, b) => b.race.racedate.localeCompare(a.race.racedate));

const RACES = [
    race('A', '2025-03-01', FIVE, [result('ana', 120000, { agegrade: 70, ranking: { overallrank: 3, overalltotal: 10, genderrank: 1, gendertotal: 4, agerank: 1 } }), result('bo', 110000, { agegrade: 65 })]),
    race('B', '2026-03-02', TEN, [result('ana', 250000, { agegrade: 80 }), result('bo', 260000, { agegrade: 80 }), result('cy', 270000)]),
    race('C', '2026-03-09', FIVE, [result('ana', 119000), result('bo', 119000)], { location: { country: 'FRA', state: null } }),
    race('Relay', '2026-03-16', road('Odd', 0, { isVariable: true }), [result(['ana', 'bo'], 300000, { miles: 7.5 })]),
    race('Tri', '2026-07-01', { ...road('Multisport', 20), surface: 'multiple' }, [result('ana', 500000, { legs: [{ legType: 'swim', miles: 1 }, { legType: 'run', miles: 3 }] })])
];

describe('member statistics', () => {
    const { bestsOn, daysOnTeam, distancesOf, levelOf, longTimeText, placesOf, statsOf, teammatesOf } = load('pages/members/member-stats.ts');
    const mine = of(RACES, 'ana');
    test('what the results add up to', () => {
        const stats = statsOf(mine, 2026);
        expect(stats).toMatchObject({
            totalRaces: 5, racesThisYear: 4, yearsRacing: 2, avgRacesPerYear: 2.5, busiestYear: { year: 2026, races: 4 }, wins: 1, top3Finishes: 1, ageGroupWins: 1,
            bestAgeGrade: 80, avgAgeGrade: 75, totalTime: 1289000, beaten: 7, sameSexBeaten: 3, beatenBy: 2, sameSexAhead: 0, otherSexAhead: 2,
            streak: { weeks: 3, races: 3, from: day('2026-03-02'), to: day('2026-03-16') }
        });
        // (the run of a triathlon only, and the race of no set length by its own)
        expect(stats.totalMiles).toBeCloseTo(3.1 + 6.2 + 3.1 + 7.5 + 3);
        expect(statsOf([], 2026)).toMatchObject({ totalRaces: 0, busiestYear: null, streak: null, avgRacesPerYear: 0, bestAgeGradeResult: null });
    });
    test('distances, places and teammates', () => {
        expect(distancesOf(mine).map(({ name, count, percentage }) => [name, count, percentage])).toEqual([['Other', 2, 40], ['5k', 2, 40], ['10k', 1, 20]]);
        expect(placesOf(mine)).toEqual([{ state: 'MD', country: 'USA', count: 4 }, { state: null, country: 'FRA', count: 1 }]);
        expect(teammatesOf(RACES, 'ana').map(({ _id, count }) => [_id, count])).toEqual([['bo', 4], ['cy', 1]]);
    });
    test('in words', () => {
        expect([0, 4500, 360000, 9000000].map(longTimeText)).toEqual(['0s', '45s', '1h 0m 0s', '1d 1h 0m 0s']);
        expect([95, 80, 75, 60].map(grade => levelOf(grade).label)).toEqual(['World class', 'National class', 'Regional class', 'Local class']);
        expect(daysOnTeam([{ start: day('2026-01-01'), end: day('2026-01-11') }, { start: day('2026-02-01') }], Date.parse(day('2026-02-03')))).toBe(12);
        expect(bestsOn([{ surface: 'road', distance: 10 }, { surface: 'track', distance: 1 }, { surface: 'road', distance: 5 }], 'road').map(({ distance }) => distance)).toEqual([5, 10]);
    });
});

describe('performances at a distance', () => {
    const { mostRaced, performancesAt, pointsOf, typesRaced } = load('pages/members/performances.ts');
    const mine = of(RACES, 'ana');
    test('all of them, or the best of each year, without those taken off', () => {
        expect(typesRaced(mine).map(({ name, results }) => [name, results])).toEqual([['5k', 2], ['10k', 1]]);
        expect(mostRaced(typesRaced(mine)).name).toBe('5k');
        const fives = performancesAt([...mine, ...of([race('D', '2026-05-01', FIVE, [result('ana', 118000, { agegrade: 71 })])], 'ana')], '5k');
        expect(pointsOf(fives, false, new Set()).map(({ label, time }) => [label, time])).toEqual([['2025', 120000], ['2026', 119000], ['', 118000]]);
        expect(pointsOf(fives, true, new Set([2])).map(({ label, time, agegrade }) => [label, time, agegrade])).toEqual([['2025', 120000, 70], ['2026', 119000, null]]);
        expect(pointsOf(fives, true, new Set([0]))[0]).toMatchObject({ time: null, agegrade: null });
    });
});

describe('head to head', () => {
    const { opponentsOf, scoreByYear, scoreOf, sharedRaces, sortedOpponents, statesOf, countriesOf, winnerOf, yearsRaced } = load('pages/members/head-to-head.ts');
    test('who won', () => {
        const run = (time, agegrade, overallrank) => ({ _id: 'x' + ++made, time, agegrade, ranking: { overallrank } });
        expect([winnerOf(run(1), run(2), false), winnerOf(run(2), run(2), false), winnerOf(run(2, 0, 5), run(2, 0, 4), false)]).toEqual(['first', 'tie', 'second']);
        expect([winnerOf(run(1, 60), run(2, 70), true), winnerOf(run(1, 70), run(2, 70), true), winnerOf(run(1), run(2, 70), true)]).toEqual(['second', 'first', null]);
        const relay = run(1);
        expect(winnerOf(relay, relay, false)).toBeNull();
    });
    test('against everyone', () => {
        const [bo, cy] = opponentsOf(RACES, 'ana', [{ ...member('bo'), memberStatus: 'past' }], false);
        expect(bo).toMatchObject({ _id: 'bo', memberStatus: 'past', count: 4, wins: 1, losses: 1, ties: 1 });
        expect(bo.winRate).toBeCloseTo(33.33, 1);
        expect(cy).toMatchObject({ count: 1, wins: 1, winRate: 100 });
        expect(opponentsOf(RACES, 'ana', [], true).map(({ _id, gradedCount, wins }) => [_id, gradedCount, wins])).toEqual([['bo', 2, 2]]);
        expect(sortedOpponents([bo, cy], 'winRate', false).map(({ _id }) => _id)).toEqual(['cy', 'bo']);
        expect(yearsRaced(RACES, 'cy')).toEqual([2026]);
    });
    test('against one', () => {
        const shared = sharedRaces(of(RACES, 'ana'), of(RACES, 'bo'), false);
        expect(shared.map(({ race, winner, margin }) => [race._id, winner, margin])).toEqual([['C', 'tie', 0], ['B', 'first', 10000], ['A', 'second', 10000]]);
        expect(scoreOf(shared)).toEqual({ wins: 1, losses: 1, ties: 1 });
        expect(scoreByYear(shared)).toEqual([{ year: 2025, wins: 0, losses: 1, ties: 0 }, { year: 2026, wins: 1, losses: 0, ties: 1 }]);
        expect([statesOf(of(RACES, 'ana')), countriesOf(of(RACES, 'ana'))]).toEqual([1, 2]);
    });
});

test('the calendar of days raced', () => {
    const { raceCalendar } = load('shared/race-calendar.ts');
    const calendar = raceCalendar([{ date: day('2025-01-01'), count: 2, name: 'Resolution' }, { date: day('2026-01-01'), count: 1, name: 'Resolution' }, { date: day('2024-02-29'), count: 1 }], null);
    expect(calendar).toMatchObject({ daysRaced: 2, totalDays: 366, showMissing: false, busiest: { label: 'Jan 1', count: 3, ties: 1 } });
    expect(calendar.months[0].days[0].title).toBe('Jan 1 — 3 results across 2 years  ★ busiest day of the year\nResolution');
    expect(calendar.months[1].days[29]).toBeNull();
    expect(raceCalendar([], 2026).totalDays).toBe(365);
});

describe('year in review', () => {
    const { changeText, defaultYear, hoursText, joinedText, paramsOf, perMile, picksOf, placeText, placesIn, queryOf, withRace } = load('pages/year-in-review/year.ts');
    const year = {
        year: 2026, foods: [{ key: 'poptart' }, { key: 'taco' }], member: { sex: 'Female', hasPhoto: true },
        fun: {
            stats: [{ key: 'miles' }, { key: 'streak' }], stat: { key: 'miles' }, bestRace: { resultId: 'a', place: 'gender' },
            raceChoices: [{ resultId: 'a', places: { overall: { rank: 12 }, gender: { rank: 1, total: 1230 } } }, { resultId: 'b', places: { age: { rank: 3 } } }]
        }
    };
    const from = query => picksOf(year, name => query[name] ?? null);
    test('the image starts with the best guess, and the address keeps what is changed', () => {
        const guess = from({});
        expect(guess).toEqual({ race: 'a', place: 'gender', food: 'poptart', stat: 'miles', bg: 'calendar' });
        expect(queryOf(paramsOf(year, guess))).toBe('');
        expect(placeText(year, guess)).toBe('1st of 1,230 women');
        const other = withRace(year, { ...guess, food: 'taco', bg: 'photo' }, 'b');
        expect(other.place).toBe('age');
        expect(queryOf(paramsOf(year, other))).toBe('?race=b&place=age&food=taco&bg=photo');
        expect(from({ race: 'b', food: 'taco', bg: 'photo' })).toEqual(other);
        expect(placeText(year, from({ place: 'overall' }))).toBe('12th overall');
    });
    test('what is not there to pick is left out', () => {
        expect(from({ race: 'gone', place: 'age', food: 'gone', stat: 'gone', bg: 'gone' })).toEqual(from({}));
        expect(picksOf({ ...year, member: {} }, name => name === 'bg' ? 'photo' : null).bg).toBe('calendar');
    });
    test('in words', () => {
        expect([hoursText(1512000), hoursText(120000), hoursText(9000000)]).toEqual(['4h 12m', '20m', '25h']);
        expect([changeText(12, 9, 2026), changeText(9, 1012, 2026), changeText(9, 9, 2026), changeText(9, null, 2026)]).toEqual(['+3 vs 2025', '−1,003 vs 2025', '', '']);
        expect(perMile(371.6)).toBe('6:12/mi');
        expect([defaultYear(new Date(2027, 1, 28)), defaultYear(new Date(2027, 2, 1))]).toEqual([2026, 2027]);
        expect(placesIn({ totals: { states: [{ code: 'MD' }], countries: [{ code: 'USA' }, { code: 'FRA' }] } })).toBe(2);
        expect(joinedText({ joined: { new: [{ name: 'Ann' }, { name: 'Bo' }], returning: [{ name: 'Cy' }] } })).toBe('New: Ann, Bo\nReturning: Cy');
    });
});

describe('the member forms', () => {
    const { answersOf, bioOf } = load('pages/members/bio-fields.ts');
    const { detailsOf, toSend } = load('pages/members/details.ts');
    const { firstSquare, inside, sameSquare, sidesOf } = load('pages/members/thumbnail.ts');
    test('a bio is taken apart and put together again', () => {
        const bio = '<span class="bold">Occupation: </span>Keeper of <b>light</b><br>\n<br><span class="bold">All Time PRs: </span><br>\n5k: 18:00<br>10k: 38:00<br>';
        const answers = answersOf(bio);
        expect(answers).toMatchObject({ occupation: 'Keeper of <b>light</b>', prs: '5k: 18:00<br>10k: 38:00', hometown: '' });
        expect(bioOf(answers)).toBe(bio);
        expect([bioOf(answersOf('')), bioOf(answersOf())]).toEqual(['', '']);
    });
    test('details are sent as the server takes them', () => {
        const someone = {
            ...member('ana'), sex: 'Female', dateofbirth: '1990-05-05T04:00:00.000Z', memberStatus: 'past', bio: 'x', personalBests: [1],
            membershipDates: [{ start: day('2020-01-01'), end: day('2021-01-01') }, { start: day('2024-01-01') }],
            achievements: [{ name: 'ROY', text: 'Best', value: { img: 'a' } }, { name: 'Kind', value: null }]
        };
        const details = detailsOf(someone);
        expect(details.dateofbirth).toBe('1990-05-05');
        expect(toSend({ ...details, firstname: ' Ana ', awards: [...details.awards, { name: '', text: '', icon: 'x' }, { name: 'Star', text: '', icon: 'fa-star' }] }, someone)).toEqual({
            firstname: 'Ana', lastname: 'Runner', username: 'ana', alternateFullNames: [], sex: 'Female', bio: 'x', dateofbirth: day('1990-05-05'), memberStatus: 'past',
            membershipDates: [{ start: day('2020-01-01'), end: day('2021-01-01') }, { start: day('2024-01-01') }],
            achievements: [{ name: 'ROY', text: 'Best', value: { img: 'a' } }, { name: 'Kind', text: '', value: null }, { name: 'Star', text: '', value: 'fa-star' }]
        });
        expect(toSend(detailsOf(null, '2027-01-02'), null)).toMatchObject({ memberStatus: 'current', dateofbirth: day('2027-01-02'), membershipDates: [{ start: day('2027-01-02') }] });
    });
    test('the thumbnail stays a square inside the photo', () => {
        const wide = { width: 400, height: 100 }, tall = { width: 100, height: 200 };
        expect(sidesOf({ size: 0.5 }, wide)).toEqual({ width: 0.125, height: 0.5 });
        expect(inside({ left: 2, top: -1, size: 0.5 }, wide)).toEqual({ left: 0.875, top: 0, size: 0.5 });
        expect(inside({ left: 0, top: 0, size: 0 }, wide).size).toBe(0.1);
        expect(firstSquare(tall).top).toBe(0.08);
        expect(firstSquare(wide)).toEqual({ left: 0.4, top: 0.09999999999999998, size: 0.8 });
        expect([sameSquare({ left: 0.1, top: 0.1, size: 0.5 }, { left: 0.101, top: 0.1, size: 0.5 }), sameSquare({ left: 0.1, top: 0.1, size: 0.5 }, { left: 0.11, top: 0.1, size: 0.5 })]).toEqual([true, false]);
    });
});
