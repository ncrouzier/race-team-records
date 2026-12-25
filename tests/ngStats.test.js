// The figures of the Stats pages: the team's, its milestones, the places raced
// in, the members' ages and the progress map
const load = require('./support/ng');

const day = date => date + 'T00:00:00.000Z';
const MALE = 'Male', FEMALE = 'Female';
const people = {
    ana: { sex: FEMALE, dateofbirth: day('1990-06-20'), memberStatus: 'current', membershipDates: [{ start: day('2027-06-05') }] },
    bo: { sex: MALE, dateofbirth: day('1980-01-02'), memberStatus: 'current', membershipDates: [{ start: day('2020-01-01'), end: day('2020-01-11') }] },
    cy: { sex: MALE, dateofbirth: day('1983-12-30'), memberStatus: 'past', membershipDates: [] }
};
const member = id => ({ _id: id, firstname: id[0].toUpperCase() + id.slice(1), lastname: 'Runner', username: id, ...people[id] });
const roster = Object.keys(people).map(member);

const road = (name, miles, more) => ({ _id: name, name, surface: 'road', miles, meters: miles * 1609, ...more });
const FIVE = road('5k', 3), TEN = road('10k', 6), TRACK = { ...road('5000m', 3), surface: 'track' };
const MARYLAND = { country: 'USA', state: 'MD' };
let made = 0;
const result = (who, time, more) => ({ _id: 'r' + ++made, members: [].concat(who).map(member), time, ...more });
const race = (id, date, racetype, results, more) => ({ _id: id, racename: id, racedate: day(date), racetype, results, location: MARYLAND, ...more });

const RACES = [
    race('Pit', '2026-04-10', FIVE, [result('ana', 107000, { agegrade: 81, ranking: { genderrank: 1 } }), result('bo', 101000, { agegrade: 73 }), result('cy', 120000)]),
    race('Pit', '2027-04-10', FIVE, [result('ana', 104900, { agegrade: 84 }), result('bo', 90000, { agegrade: 90, isRecordEligible: false })]),
    race('Kensington parkrun', '2027-01-01', TRACK, [result('bo', 95000)], { location: { country: 'USA', state: 'VA' } }),
    race('Paris', '2027-05-01', TEN, [result('bo', 240000)], { location: { country: 'FRA', state: null } }),
    race('Relay', '2027-05-02', road('Odd', 0, { isVariable: true }), [result(['ana', 'bo'], 300000, { miles: 8 })])
];

describe('the team', () => {
    const { distancesRaced, inYear, mostRacesOf, teamStats } = load('pages/stats/team-stats.ts');

    test('a year is the race\'s own date, wherever the browser is', () => {
        expect(inYear(RACES, 2027)).toHaveLength(4);
        expect(inYear(RACES, 2026)).toHaveLength(1);
        expect(inYear(RACES, null)).toHaveLength(5);
    });
    test('results, miles and wins', () => {
        const { results, miles, wins, mostWins } = teamStats(RACES);
        expect(results).toBe(8);
        expect(Number(miles)).toBe(3 * 5 + 3 + 6 + 8);
        expect(wins).toBe(1);
        expect(mostWins.map(({ username }) => username)).toEqual(['ana']);
    });
    test('who raced the most, and the fullest race', () => {
        const { mostRaces, turnout } = teamStats(RACES);
        expect(mostRaces[0]).toMatchObject({ username: 'bo', races: 5, parkruns: 1, years: 2, racesPerYear: 2.5, otherCountries: 1 });
        expect(turnout[0]).toMatchObject({ members: 3, race: { racedate: day('2026-04-10') } });
    });
    test('one kind of race, whatever its surface', () => {
        const { members, types } = mostRacesOf(RACES, '5k');
        expect(members.map(({ username, races }) => [username, races])).toEqual([['bo', 3], ['ana', 2], ['cy', 1]]);
        expect(types.split(',').sort()).toEqual(['5000m|track', '5k|road']);
    });
    test('nothing in a year without races', () => {
        expect(teamStats([])).toMatchObject({ results: 0, wins: 0, mostRaces: [], turnout: [] });
        expect(distancesRaced([])).toEqual([]);
    });
});

describe('milestones', () => {
    const { clockText, milestones } = load('pages/stats/milestones.ts');
    const rows = milestones(RACES, roster), five = view => rows[view].find(({ distance }) => distance === '5k');

    test('each sex has its own times, strictly under', () => {
        expect(five(FEMALE).tiers.map(({ label, count, runners }) => [label, count, runners])).toEqual([
            ['sub-17:30', 1, 1], ['sub-18:00', 2, 1], ['sub-19:00', 2, 1], ['sub-20:00', 2, 1], ['sub-21:00', 2, 1]
        ]);
        expect(five(FEMALE).bestTier.get('ana')).toBe(0);
    });
    test('a result that is not eligible for records does not count', () => {
        expect(five(MALE).results).toBe(2);
        expect(five(MALE).tiers[0].count).toBe(0);
        expect(five(MALE).bestTier.get('bo')).toBe(2);
    });
    test('the share is of everyone who was ever on the team', () => {
        expect(five(FEMALE).tiers[0]).toMatchObject({ achievers: 1, memberTotal: 1, percent: 100 });
        expect(five('AgeGrade').tiers.find(({ label }) => label === '72%+')).toMatchObject({ achievers: 2, memberTotal: 3, percent: 67 });
    });
    test('times as the results page reads them', () => {
        expect([clockText(105000), clockText(372300), clockText(900000)]).toEqual(['17:30', '1:02:03', '2:30:00']);
    });
});

describe('places', () => {
    const { teamPlaces, travelers } = load('pages/stats/places.ts');

    test('the states are the US\'s only', () => {
        expect(teamPlaces(RACES, 'state')).toEqual([{ code: 'MD', count: 3 }, { code: 'VA', count: 1 }]);
        expect(teamPlaces(RACES, 'country')).toEqual([{ code: 'USA', count: 4 }, { code: 'FRA', count: 1 }]);
    });
    test('whoever went to the most places first', () => {
        const all = travelers(RACES, 'country', code => code);
        expect(all.map(({ username, places, races }) => [username, places.length, races])).toEqual([['bo', 2, 5], ['ana', 1, 3], ['cy', 1, 1]]);
    });
    test('a race with two results of a member is one', () => {
        expect(travelers([race('Twice', '2027-01-01', FIVE, [result('bo', 1), result('bo', 2)])], 'state', code => code)[0]).toMatchObject({ races: 1 });
    });
});

describe('ages', () => {
    const { ageGroups, ageSummary, birthdays, byFirstName, daysOnTeam, ordered, withStatus } = load('pages/stats/ages.ts');
    const now = new Date('2027-06-15T15:00:00Z');

    test('current and past members', () => {
        expect(withStatus(roster, 'past').map(({ username }) => username)).toEqual(['cy']);
        expect(withStatus(roster, null)).toHaveLength(3);
    });
    test('the next birthdays, and how old they will be', () => {
        expect(birthdays(roster, now)[0]).toMatchObject({ turning: 37, member: { username: 'ana' } });
    });
    test('by age, in groups', () => {
        const groups = ageGroups(roster, 10, now);
        expect(groups.reduce((sum, { count }) => sum + count, 0)).toBe(3);
        expect(ageSummary(roster, now)).toMatchObject({ median: 43 });
        expect(ageSummary([], now)).toBeNull();
    });
    test('days on the team, over', () => {
        expect(daysOnTeam(member('bo'), now)).toBe(10);
        expect(daysOnTeam(member('ana'), now)).toBe(11);
        expect(daysOnTeam(member('cy'), now)).toBe(0);
    });
    test('sorted, and turned round', () => {
        const names = rows => rows.map(({ username }) => username);
        expect(names(ordered(roster, byFirstName, false))).toEqual(names(ordered(roster, byFirstName, true)).reverse());
        expect(names(roster)).toEqual(['ana', 'bo', 'cy']);
    });
});

describe('the progress map', () => {
    const { measured, progressOf } = load('pages/stats/progress.ts');
    // Along the equator, 69.09 miles a degree
    const route = measured({
        geometry: { coordinates: [[0, 0], [0.1, 0], [0.4, 0]] },
        orderedStops: [{ name: 'Start', lat: 0, lng: 0, mileMarker: 0 }, { name: 'Near', lat: 0, lng: 0.1, mileMarker: 6.9 }, { name: 'Far', lat: 0, lng: 0.4, mileMarker: 27.6 }]
    });

    test('the races of the year, end to end', () => {
        const { races, miles, routeMiles, next, done, waypoints } = progressOf(RACES, 2027, route);
        expect(races.map(({ name, from, to }) => [name, from, to])).toEqual([['Kensington parkrun', 0, 3], ['Pit', 3, 9], ['Paris', 9, 15], ['Relay', 15, 23]]);
        expect(miles).toBe(23);
        expect(routeMiles).toBeCloseTo(27.6, 1);
        expect(done).toBe(false);
        expect(next.name).toBe('Far');
        expect(waypoints[0]).toMatchObject({ name: 'Near', reached: true, byRace: { name: 'Pit' }, byMember: { name: 'Bo Runner' } });
    });
    test('a relay\'s miles are shared by its runners', () => {
        const { members } = progressOf(RACES, 2027, route);
        expect(members.map(({ name, miles }) => [name, miles])).toEqual([['Bo Runner', 16], ['Ana Runner', 7]]);
    });
    test('past the end, and nothing at all', () => {
        const long = [race('Ultra', '2027-01-01', road('50 miles', 50), [result('ana', 1)])];
        expect(progressOf(long, 2027, route)).toMatchObject({ done: true, next: null });
        expect(progressOf(RACES, 2014, route)).toMatchObject({ races: [], miles: 0, done: false });
    });
});

describe('the colours of the maps', () => {
    // (d3's packages are not for Node's require: only what draws the shapes uses them)
    const { colorsOf } = load('pages/stats/map-shapes.ts', { 'd3-geo': {}, 'topojson-client': {} });
    const colors = counts => [...colorsOf(counts.map((count, i) => ({ code: 'S' + i, count }))).values()];

    test('from blue to red, on a log scale', () => {
        expect(colors([1, 10, 100])).toEqual(['rgb(0, 113, 150)', 'rgb(128, 57, 75)', 'rgb(255, 0, 0)']);
    });
    test('all as many, or one place, or none', () => {
        expect(colors([4, 4])).toEqual(['rgb(0, 113, 150)', 'rgb(0, 113, 150)']);
        expect(colors([7])).toEqual(['rgb(0, 113, 150)']);
        expect(colors([])).toEqual([]);
    });
});
