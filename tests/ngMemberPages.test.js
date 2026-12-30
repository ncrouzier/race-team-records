// The logic of the member pages moved to Angular
const load = require('./support/ng');

const day = date => date + 'T00:00:00.000Z';

describe('who a member is', () => {
    const { ageAt, categoryOf, genderOf, ownMemberId } = load('shared/members.ts');
    test('age on a day, category and own page', () => {
        expect([ageAt(day('1988-06-15'), day('2027-06-14')), ageAt(day('1988-06-15'), day('2027-06-15')), ageAt(day('1988-06-15'), day('2027-07-01'))]).toEqual([38, 39, 39]);
        const born = years => new Date(Date.now() - years * 365.25 * 86400000).toISOString();
        expect([categoryOf({ dateofbirth: born(30) }), categoryOf({ dateofbirth: born(50) }), categoryOf({})]).toEqual(['Open', 'Master', 'Open']);
        expect(genderOf({ firstname: 'A', lastname: 'B', sex: 'Female' })).toBe('Female');
        expect([ownMemberId({ member: 'x' }), ownMemberId({ member: { _id: 'y' } }), ownMemberId({}), ownMemberId(null)]).toEqual(['x', 'y', null, null]);
    });
});

describe('member list', () => {
    const { listingOf } = load('pages/members/member-list.ts');
    const old = '1950-01-01', young = new Date().getFullYear() - 20 + '-01-01';
    const members = [['Ana', 'van der Berg', 'Female', young, 'current'], ['Bo', 'Aster', 'male', old, 'current'], ['Cy', 'Berg', 'Female', young, 'past'], ['Di', 'Zed', '', young, 'current']]
        .map(([firstname, lastname, sex, born, memberStatus]) => ({ _id: firstname, firstname, lastname, sex, dateofbirth: day(born), memberStatus }));
    const names = rows => rows.map(({ member }) => member.firstname);

    test('by status and group, on the last of the last names', () => {
        const all = listingOf(members, { memberStatus: 'current', group: 'all' }, '');
        expect(all.sections.map(({ group, rows }) => [group.short, names(rows)])).toEqual([['OW', ['Ana']], ['MM', ['Bo']]]);
        expect(all.letters.map(({ letter, rows }) => [letter, names(rows)])).toEqual([['A', ['Bo']], ['B', ['Ana']]]);
        expect(names(listingOf(members, { memberStatus: 'past', group: 'all' }, '').all)).toEqual(['Cy']);
        expect(names(listingOf(members, { memberStatus: 'all', group: 1 }, '').all)).toEqual(['Ana', 'Cy']);
    });
    test('a search looks through everyone, and counts the group they are in', () => {
        const found = listingOf(members, { memberStatus: 'current', group: 0 }, ' an ');
        expect(names(found.all)).toEqual(['Ana']);
        expect(found.sections[0].everyone).toHaveLength(2);
        expect(listingOf(members, { memberStatus: 'current', group: 'all' }, 'nobody').sections).toEqual([]);
    });
});

describe('member results', () => {
    const { matching, resultsOf, sortOn, sorted, typesOf } = load('pages/members/member-results.ts');
    const me = { _id: 'me', firstname: 'Ana', lastname: 'Runner' };
    const type = (name, miles, surface = 'road') => ({ _id: name, name, surface, miles, meters: miles * 1609 });
    const race = (id, date, racetype, results, more) => ({ _id: id, racename: id, racedate: day(date), racetype, results: results.map((one, i) => ({ _id: id + i, members: [me], ...one })), ...more });
    const races = [
        race('Ten', '2026-05-01', type('10k', 6.2), [{ time: 240000, agegrade: 70 }, { time: 1, members: [{ _id: 'other', firstname: 'Bo', lastname: 'X' }] }]),
        race('Tri', '2026-06-01', type('Multisport', 0, 'multiple'), [{ time: 500000, legs: [{ legType: 'swim', distanceName: '750m' }, { legType: 'transition' }] }], { isMultisport: true }),
        race('Five', '2025-05-01', type('5k', 3.1, 'track'), [{ time: 110000, agegrade: 80 }]),
        race('Swim', '2024-05-01', type('Swim', 1), [{ time: 180000, agegrade: null }])
    ];
    const mine = resultsOf(races, 'me'), ids = list => list.map(({ _id }) => _id);

    test('their own, latest first, and the race types', () => {
        expect(ids(mine)).toEqual(['Tri0', 'Ten0', 'Five0', 'Swim0']);
        expect(typesOf(mine).map(({ name }) => name)).toEqual(['Multisport', 'Swim', '5k', '10k']);
    });
    test.each([['ten', ['Ten0']], ['TRACK', ['Five0']], ['ana run', ['Tri0', 'Ten0', 'Five0', 'Swim0']], ['18:', ['Five0']], ['8:20', []], ['6:27', ['Ten0']], ['', ['Tri0', 'Ten0', 'Five0', 'Swim0']]])('found by "%s"', (query, found) => {
        expect(ids(matching(mine, query, null))).toEqual(found);
    });
    test('only one type', () => {
        expect(ids(matching(mine, '', races[2].racetype))).toEqual(['Five0']);
        expect(ids(matching(mine, 'ten', races[2].racetype))).toEqual([]);
    });
    test('sorted both ways, with nothing to compare last', () => {
        expect(ids(sorted(mine, { by: 'agegrade', up: true }))).toEqual(['Ten0', 'Five0', 'Tri0', 'Swim0']);
        expect(ids(sorted(mine, { by: 'agegrade', up: false }))).toEqual(['Five0', 'Ten0', 'Tri0', 'Swim0']);
        expect(ids(sorted(mine, { by: 'pace', up: true }))).toEqual(['Five0', 'Ten0', 'Swim0', 'Tri0']);
        expect(ids(sorted(mine, { by: 'pace', up: false }))).toEqual(['Swim0', 'Ten0', 'Five0', 'Tri0']);
        expect(ids(sorted(mine, { by: 'date', up: true }))).toEqual(['Swim0', 'Five0', 'Ten0', 'Tri0']);
        expect([sortOn({ by: 'date', up: false }, 'date'), sortOn({ by: 'date', up: false }, 'time')]).toEqual([{ by: 'date', up: true }, { by: 'time', up: true }]);
    });
    test('sports', () => {
        const { sportsOf } = load('shared/result.ts');
        const sports = ({ race, legs }) => sportsOf(race, legs);
        expect(sports(mine[0])).toEqual([{ icon: '🏊', title: 'swim (750m)' }]);
        expect(sports(mine[3])).toEqual([{ icon: '🏊', title: 'swim' }]);
        expect(sports(mine[1])).toEqual([]);
    });
});

describe('icons and paces of a result', () => {
    const { achievementIcons, addedIcons, raceIcons } = load('shared/result.ts');
    const { bikeSpeed, placesHtml, swimPaceText } = load('shared/format.ts');
    const texts = (result, date, customOptions) => [...achievementIcons(result), ...raceIcons({ racedate: day(date), customOptions }), ...addedIcons(result, 'result')].map(({ text, image }) => image ?? text);

    test('holidays', () => {
        expect(texts({}, '2026-11-26')).toEqual(['🦃']);
        expect(texts({}, '2026-11-19')).toEqual([]);
        expect(texts({}, '2020-11-26')).toEqual(['🦃']);
        expect(texts({}, '2026-07-04')).toEqual(['🎆']);
    });
    test('achievements, then what was added to the race and the result', () => {
        const result = {
            achievements: [{ name: 'teamRecord', text: 'r' }, { name: 'raceCount', text: 'c', value: { raceCount: 100 } }, { name: 'pb', text: 'p' }],
            customOptions: [{ name: 'resultText', value: 'W', text: 'won' }, { name: 'raceText', value: 'no' }]
        };
        expect(texts(result, '2026-05-01', [{ name: 'raceIcon', value: '/x.png' }])).toEqual(['🧨', '100', '🔥', '/x.png', 'W']);
    });
    test('swim, bike and places', () => {
        expect([swimPaceText(90000, 750), bikeSpeed(270000, 12.4)]).toEqual(['2:00', 16]);
        expect(placesHtml(null)).toBe('');
        expect(placesHtml({ agerank: 2, agetotal: 40, overallrank: 11 }).replace(/<[^>]*>/g, '')).toBe('Age group rank: 2nd of 40Overall rank: 11th');
    });
});

describe('member records', () => {
    const { ageGridOf, allHeld, comparedWith, formerOf, behindRecord, groupsOf } = load('pages/members/records.ts');
    const runner = username => ({ firstname: username, lastname: 'R', username });
    const team = (racetypeName, date, more) => ({ racetypeName, surface: 'road', meters: 5000, categories: ['Open'], standingIn: [], beatenBy: {}, result: { race: { racedate: day(date) } }, ...more });

    test('gaps and what is compared', () => {
        expect([7200, 449, 366000].map(gap => behindRecord({ record: {}, gap }))).toEqual(['+1:12', '+0:04', '+1:01:00']);
        expect(comparedWith({ member: { sex: 'Male' }, records: { masters: false, age: null } })).toBe('the team record for men');
        expect(comparedWith({ member: { sex: 'Female' }, records: { masters: true, age: 52 } }))
            .toBe('the team record for women, the masters record and the record for age 52 (their best at that age)');
    });
    test('all held', () => {
        const held = { held: true }, records = { masters: true, age: 41 };
        expect(allHeld({ team: held, masters: held, age: { comparison: held } }, records)).toBe('team, masters and age 41');
        expect(allHeld({ team: held, masters: held, age: null }, records)).toBeNull();
        expect(allHeld({ team: held }, { masters: false, age: null })).toBe('team');
    });
    test('relays are a group of their own, last', () => {
        const one = (surface, relay) => ({ relay, racetype: { surface } });
        expect(groupsOf([one('road', true), one('trail'), one('road')]).map(({ surface }) => surface)).toEqual(['road', 'trail', 'relay']);
    });
    test('since beaten: each category counts, each person once', () => {
        const beaten = { member: runner('ann') };
        const former = formerOf([
            team('5k', '2020-01-01', { categories: ['Open', 'Master'], standingIn: ['Open'], beatenBy: { Master: beaten } }),
            team('5k', '2021-01-01', { categories: ['Open', 'Master'], beatenBy: { Open: beaten, Master: beaten } }),
            team('Mile', '2019-01-01', { meters: 1609, standingIn: ['Open'] })
        ]);
        expect([former.total, former.standing, former.beaten, former.since, former.groups.length]).toEqual([5, 2, 3, 2019, 1]);
        expect(former.groups[0].records.map(({ kind, sameAsAbove, beatenList }) => [kind, sameAsAbove, beatenList.length]))
            .toEqual([['open and masters', false, 1], ['masters', true, 1]]);
        expect(formerOf([])).toMatchObject({ total: 0, since: null, groups: [] });
    });
    test('the grid of ages', () => {
        const grid = ageGridOf([{ name: '3000m', surface: 'track', ages: [{ age: 38 }] }, { name: '5k', surface: 'road', ages: [{ age: 36 }] }]);
        expect([grid.ages, grid.total, grid.surfaces]).toEqual([[36, 37, 38], 2, 2]);
        expect(grid.rows.map(({ name, cells }) => [name, cells.map(cell => !!cell)])).toEqual([['5k', [true, false, false]], ['3000m', [false, false, true]]]);
    });
});

describe('member volunteer jobs', () => {
    const { firstYear, jobsShown, yearsOf } = load('pages/members/volunteering.ts');
    const jobs = [{ _id: 'a', eventName: 'Mile', jobDate: day('2025-01-01') }, { _id: 'b', eventName: 'Night', description: 'mile markers', jobDate: day('2026-01-01') }];
    test('years, by the date kept, and the search', () => {
        expect(yearsOf(jobs)).toEqual([2026, 2025]);
        expect([firstYear([2026, 2025], 2025), firstYear([2026, 2025], 2027), firstYear([], 2027)]).toEqual([2025, 2026, null]);
        const ids = (year, search) => jobsShown(jobs, year, search).map(({ _id }) => _id);
        expect([ids(null, ''), ids(null, 'MILE'), ids(2025, ''), ids(2025, 'night')]).toEqual([['b', 'a'], ['b', 'a'], ['a'], []]);
    });
});
