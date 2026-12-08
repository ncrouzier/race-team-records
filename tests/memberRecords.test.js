const { buildIndex, memberRecords, equivalents, ageAt } = require('../app/memberRecords');

const road5k = { _id: 'rt5k', name: '5k', surface: 'road', meters: 5000 };
const road10k = { _id: 'rt10k', name: '10k', surface: 'road', meters: 10000 };
const odd = { _id: 'rtodd', name: 'Odd road distance', surface: 'road', isVariable: true };

const ann = { _id: 'ann', firstname: 'Ann', lastname: 'A', username: 'ann', sex: 'Female', dateofbirth: new Date('1980-06-15T00:00:00Z') };
const bea = { _id: 'bea', firstname: 'Bea', lastname: 'B', username: 'bea', sex: 'Female', dateofbirth: new Date('1990-01-01T00:00:00Z') };
const dan = { _id: 'dan', firstname: 'Dan', lastname: 'D', username: 'dan', sex: 'Male', dateofbirth: new Date('1985-01-01T00:00:00Z') };
const ed = { _id: 'ed', firstname: 'Ed', lastname: 'E', username: 'ed', sex: 'Male', dateofbirth: new Date('1986-01-01T00:00:00Z') };
const cat = { _id: 'cat', firstname: 'Cat', lastname: 'C', username: 'cat', sex: 'Female', dateofbirth: new Date('1975-03-01T00:00:00Z') };

let n = 0;
function result(member, date, racetype, time, extra) {
    n++;
    const age = ageAt(member.dateofbirth, new Date(date + 'T00:00:00Z'));
    return Object.assign({
        _id: 'r' + n, time, isRecordEligible: true, category: age >= 40 ? 'Master' : 'Open',
        members: [member],
        race: { _id: 'race' + n, racename: 'Race ' + n, racedate: new Date(date + 'T00:00:00Z'), racetype }
    }, extra);
}

const NOW = new Date('2026-12-06T12:00:00Z'); // Ann is 46, Cat 51, Bea 36

describe('memberRecords', () => {
    const all = [
        result(ann, '2024-05-01', road5k, 120000, { agegrade: 78 }),
        result(ann, '2026-07-01', road5k, 125000, { agegrade: 79 }),
        result(bea, '2020-05-01', road5k, 110000),
        result(cat, '2022-05-01', road5k, 118000),
        result(ann, '2025-05-01', road10k, 250000),
        result(ann, '2025-06-01', odd, 1000),
        result(ann, '2025-07-01', road5k, 90000, { isRecordEligible: false })
    ];
    const index = buildIndex(all);
    const theirs = all.filter(r => r.members[0]._id === 'ann');

    test('her best at each fixed distance, against the team and masters records', () => {
        const rec = memberRecords(index, ann, theirs, { now: NOW });
                const five = rec.distances.find(d => d.racetype.name === '5k');
        expect(five.best.time).toBe(120000);
        expect(five.team).toMatchObject({ held: false, gap: 10000, record: { member: { username: 'bea' } } });
        expect(five.team.percent).toBe(9.1);
        expect(five.masters).toMatchObject({ held: false, gap: 2000, record: { member: { username: 'cat' } } });
        // She holds the 10k records
        const ten = rec.distances.find(d => d.racetype.name === '10k');
        expect(ten.team).toMatchObject({ held: true, gap: 0, closeness: 100 });
        // Shortest first
        expect(rec.distances.map(d => d.racetype.name)).toEqual(['5k', '10k']);
    });

    test('no age today unless allowed', () => {
        const rec = memberRecords(index, ann, theirs, { now: NOW });
        expect(rec.age).toBeNull();
        expect(rec.distances[0].age).toBeUndefined();
        expect(rec.masters).toBe(true);
    });

    test('the record for her age today, against her best at that age', () => {
        const rec = memberRecords(index, ann, theirs, { now: NOW, withAge: true });
        expect(rec.age).toBe(46);
        const five = rec.distances.find(d => d.racetype.name === '5k');
        // Her 2026 run, at 46, is the age 46 record
        expect(five.age).toMatchObject({ age: 46, record: { time: 125000 }, best: { time: 125000 } });
        expect(five.age.comparison.held).toBe(true);
    });

    test('masters: against their best as a master, not a faster time from before 40', () => {
        const dee = { _id: 'dee', firstname: 'Dee', lastname: 'D', username: 'dee', sex: 'Female', dateofbirth: new Date('1980-01-01T00:00:00Z') };
        const rs = [
            result(dee, '2015-05-01', road5k, 100000),   // 35: open
            result(dee, '2023-05-01', road5k, 112000),   // 43: masters
            result(dee, '2016-05-01', road10k, 200000),  // 36: open only
            result(cat, '2022-05-01', road5k, 110000),
            result(cat, '2022-06-01', road10k, 210000)
        ];
        const rec = memberRecords(buildIndex(rs), dee, rs.filter(r => r.members[0]._id === 'dee'), { now: NOW });
        const five = rec.distances.find(d => d.racetype.name === '5k');
        expect(five.masters).toMatchObject({ held: false, gap: 2000, record: { member: { username: 'cat' } } });
        const ten = rec.distances.find(d => d.racetype.name === '10k');
        expect(ten.masters).toMatchObject({ notYet: true, record: { time: 210000 } });
    });

    test('the main distances not raced yet, with the records to aim for', () => {
        const mile = { _id: 'rtmile', name: '1 mile', surface: 'road', meters: 1609.34 };
        const rs = [
            result(bea, '2021-05-01', mile, 33000),
            result(cat, '2022-05-01', mile, 35000),
            result(ann, '2024-05-01', road5k, 120000)
        ];
        const rec = memberRecords(buildIndex(rs), ann, [rs[2]], { now: NOW, withAge: true });
        expect(rec.distances.map(d => [d.racetype.name, !!d.notRaced])).toEqual([['1 mile', true], ['5k', false]]);
        const m = rec.distances[0];
        expect(m.best).toBeNull();
        expect(m.team).toMatchObject({ notYet: true, record: { time: 33000 } });
        expect(m.masters).toMatchObject({ notYet: true, record: { time: 35000 } });
        // No age 46 mile record yet
        expect(m.age).toBeNull();
    });

    test('no masters comparison under 40', () => {
        const rec = memberRecords(index, bea, all.filter(r => r.members[0]._id === 'bea'), { now: NOW });
        expect(rec.masters).toBe(false);
        expect(rec.distances[0].masters).toBeNull();
    });

    test('age records held, by distance', () => {
        const rec = memberRecords(index, ann, theirs, { now: NOW });
        expect(rec.ageRecords.map(d => [d.name, d.ages.map(a => a.age)])).toEqual([['5k', [43, 46]], ['10k', [44]]]);
    });

    test('team records set, and whether each still stands', () => {
        const withAch = [
            result(ann, '2018-01-01', road5k, 130000, { achievements: [{ name: 'teamRecord', value: { racetypeId: 'rt5k', racetypeName: '5k', surface: 'road', category: 'Open', sex: 'Female' } }] }),
            result(bea, '2020-01-01', road5k, 110000, { achievements: [{ name: 'teamRecord', value: { racetypeId: 'rt5k', racetypeName: '5k', surface: 'road', category: 'Open', sex: 'Female' } }] }),
            result(ann, '2025-01-01', road10k, 250000, { achievements: [{ name: 'teamRecord', value: { racetypeId: 'rt10k', racetypeName: '10k', surface: 'road', category: 'Open', categories: ['Open', 'Master'], sex: 'Female' } }] })
        ];
        const idx = buildIndex(withAch);
        const rec = memberRecords(idx, ann, withAch.filter(r => r.members[0]._id === 'ann'), { now: NOW });
        expect(rec.teamRecords.map(r => [r.racetypeName, r.standing])).toEqual([['10k', true], ['5k', false]]);
        expect(rec.teamRecords[0]).toMatchObject({ racetypeId: 'rt10k', meters: 10000, standingIn: ['Open', 'Master'] });
        expect(rec.teamRecords[1].standingIn).toEqual([]);
        // Ann's 5k was beaten by Bea
        expect(rec.teamRecords[1].beatenBy.Open).toMatchObject({ time: 110000, member: { username: 'bea' } });
        expect(rec.teamRecords[0].beatenBy).toEqual({});
    });

    test('relays: after the solo distances, against the record they are filed under', () => {
        const relay = { _id: 'rtrelay', name: '4x400', surface: 'track', meters: 1600 };
        const value = sex => ({ racetypeId: 'rtrelay', racetypeName: '4x400', surface: 'track', category: 'Open', sex });
        const rs = [
            result(ann, '2024-05-01', road5k, 120000),
            // Ann's women's team, then a mixed team filed under its first runner (a man)
            result(ann, '2024-06-01', relay, 30000, { members: [ann, bea], achievements: [{ name: 'teamRecord', value: value('Female') }] }),
            result(ann, '2024-07-01', relay, 28000, { members: [dan, ann], achievements: [{ name: 'teamRecord', value: value('Male') }] }),
            // The men's record since
            result(dan, '2025-07-01', relay, 26000, { members: [dan, ed], achievements: [{ name: 'teamRecord', value: value('Male') }] })
        ];
        const rec = memberRecords(buildIndex(rs), ann, rs.filter(r => r.members.some(m => m._id === 'ann')), { now: NOW });
        expect(rec.distances.map(d => [d.racetype.name, !!d.relay, !!d.mixed])).toEqual([['5k', false, false], ['4x400', true, false], ['4x400', true, true]]);
        const [women, mixed] = rec.distances.filter(d => d.relay);
        expect(women.team).toMatchObject({ held: true });
        expect(women.best.team.map(m => m.username)).toEqual(['ann', 'bea']);
        expect(mixed.team).toMatchObject({ held: false, gap: 2000, record: { time: 26000 } });
        // Both in the team records she set, the mixed one since beaten
        expect(rec.teamRecords.map(r => [r.sex, r.standing])).toEqual([['Female', true], ['Male', false]]);
    });

    test('a record standing in one of its categories only', () => {
        const value = { racetypeId: 'rt5k', racetypeName: '5k', surface: 'road', category: 'Master', categories: ['Open', 'Master'], sex: 'Female' };
        const rs = [
            result(cat, '2021-01-01', road5k, 115000, { achievements: [{ name: 'teamRecord', value }] }),
            result(bea, '2022-01-01', road5k, 110000, { achievements: [{ name: 'teamRecord', value: Object.assign({}, value, { category: 'Open', categories: ['Open'] }) }] })
        ];
        const rec = memberRecords(buildIndex(rs), cat, [rs[0]], { now: NOW });
        expect(rec.teamRecords[0]).toMatchObject({ standing: true, standingIn: ['Master'] });
        expect(Object.keys(rec.teamRecords[0].beatenBy)).toEqual(['Open']);
    });
});

describe('equivalent performances', () => {
    test('an age grade as a time at each distance', () => {
        const results = [result(ann, '2024-05-01', road5k, 120000, { agegrade: 82 })];

        const standards = { '5k': 1000, '10k': 2079, 'marathon': 9000 };
        const eq = equivalents(results[0], standards, [{ racetype: road5k, best: { _id: 'r', time: 120000 } }]);
        expect(eq.basis).toMatchObject({ agegrade: 82, distance: '5k' });
        // 1000s at 82%: 1219.5s, to the second
        expect(eq.rows.map(r => [r.distance, r.time])).toEqual([['5k', 122000], ['10k', 253500], ['marathon', 1097600]]);
        expect(eq.rows[0].best.time).toBe(120000);
        expect(eq.rows[1].best).toBeNull();
    });

    test('nothing without an age grade or standards', () => {
        expect(equivalents(null, { '5k': 1000 })).toBeNull();
        expect(equivalents({ agegrade: 80 }, null)).toBeNull();
    });
});
