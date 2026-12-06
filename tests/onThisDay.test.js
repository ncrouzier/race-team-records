const { buildIndex, momentsOn, KINDS } = require('../app/onThisDay');

let n = 0;
const ann = { _id: 'ann', firstname: 'Ann', lastname: 'A', username: 'ann', sex: 'Female' };
const bob = { _id: 'bob', firstname: 'Bob', lastname: 'B', username: 'bob', sex: 'Male' };

function result(date, members, extra) {
    n++;
    return Object.assign({
        _id: 'r' + n,
        time: 100000,
        members: [].concat(members),
        race: { _id: extra && extra.raceId || 'race' + n, racename: 'Race ' + n, racedate: new Date(date + 'T00:00:00Z') }
    }, extra);
}

function record(time, category, sex) {
    return { name: 'teamRecord', value: { time, racetypeId: 'rt5k', racetypeName: '5k', category, sex } };
}

describe('momentsOn', () => {
    test('only that date, only in earlier years', () => {
        const index = buildIndex([
            result('2020-12-07', ann, { ranking: { genderrank: 1, gendertotal: 50 } }),
            result('2020-12-08', bob, { ranking: { genderrank: 1, gendertotal: 50 } }),
            result('2026-12-07', bob, { ranking: { genderrank: 1, gendertotal: 50 } })
        ]);
        const m = momentsOn(index, '2026-12-07');
        expect(m.win).toHaveLength(1);
        expect(m.win[0]).toMatchObject({ type: 'win', year: 2020, yearsAgo: 6, members: [{ username: 'ann' }] });
    });

    test('wins: first overall, or first woman or man; overall wins first, then the biggest field', () => {
        const index = buildIndex([
            result('2019-12-07', ann, { ranking: { genderrank: 2, gendertotal: 5000, overallrank: 9 } }),
            result('2020-12-07', ann, { ranking: { genderrank: 1, gendertotal: 80, overallrank: 4 } }),
            result('2021-12-07', ann, { ranking: { genderrank: 1, gendertotal: 900, overallrank: 12 } }),
            result('2022-12-07', bob, { ranking: { genderrank: 1, gendertotal: 40, overallrank: 1, overalltotal: 70 } })
        ]);
        expect(momentsOn(index, '2026-12-07').win.map(m => m.year)).toEqual([2022, 2021, 2020]);
    });

    test('no parkruns, of any kind', () => {
        const runners = Array.from({ length: 10 }, (_, i) => ({ _id: 'm' + i, firstname: 'M', lastname: String(i) }));
        const index = buildIndex(runners.map(r => result('2020-12-07', r, {
            raceId: 'pr', race: { _id: 'pr', racename: 'Kensington parkrun #300', racedate: new Date('2020-12-07T00:00:00Z') },
            ranking: { genderrank: 1, gendertotal: 30 }
        })));
        const m = momentsOn(index, '2026-12-07');
        KINDS.forEach(k => expect(m[k]).toEqual([]));
    });

    test('records: whether each still stands, standing ones first', () => {
        const index = buildIndex([
            result('2015-12-07', ann, { time: 1200, achievements: [record(1200, 'Open', 'Female')] }),
            result('2018-03-01', ann, { time: 1150, achievements: [record(1150, 'Open', 'Female')] }),
            result('2016-12-07', bob, { time: 1000, achievements: [record(1000, 'Master', 'Male')] })
        ]);
        const records = momentsOn(index, '2026-12-07').record;
        expect(records.map(m => [m.members[0].username, m.record.stillStands])).toEqual([['bob', true], ['ann', false]]);
    });

    test('a member\'s first race with the team', () => {
        const index = buildIndex([
            result('2019-12-07', ann),
            result('2020-12-07', ann),
            result('2018-05-01', bob),
            result('2021-12-07', bob)
        ]);
        const first = momentsOn(index, '2026-12-07').first;
        expect(first).toHaveLength(1);
        expect(first[0]).toMatchObject({ year: 2019, members: [{ username: 'ann' }] });
    });

    test('turnouts: at least 10 teammates, counted as runners', () => {
        const runners = Array.from({ length: 10 }, (_, i) => ({ _id: 'm' + i, firstname: 'M', lastname: String(i) }));
        const big = runners.map(r => result('2020-12-07', r, { raceId: 'big' }));
        const small = runners.slice(0, 9).map(r => result('2021-12-07', r, { raceId: 'small' }));
        const turnout = momentsOn(buildIndex(big.concat(small)), '2026-12-07').turnout;
        expect(turnout).toHaveLength(1);
        expect(turnout[0]).toMatchObject({ type: 'turnout', teammates: 10, race: { _id: 'big' } });
        expect(turnout[0].members).toBeUndefined();
    });

    test('age grade best: all time, at least 80%, after at least 10 age-graded results', () => {
        const earlier = d => Array.from({ length: d }, (_, i) => result('2010-01-' + String(i + 1).padStart(2, '0'), ann, { agegrade: 70 }));
        let index = buildIndex(earlier(10).concat([result('2020-12-07', ann, { agegrade: 81.2 })]));
        expect(momentsOn(index, '2026-12-07').agbest).toHaveLength(1);

        // Only 9 before it
        index = buildIndex(earlier(9).concat([result('2020-12-07', ann, { agegrade: 81.2 })]));
        expect(momentsOn(index, '2026-12-07').agbest).toHaveLength(0);

        // Under 80%
        index = buildIndex(earlier(10).concat([result('2020-12-07', ann, { agegrade: 79.9 })]));
        expect(momentsOn(index, '2026-12-07').agbest).toHaveLength(0);

        // Beaten later: no longer their best of all time
        index = buildIndex(earlier(10).concat([result('2020-12-07', ann, { agegrade: 81.2 }), result('2022-06-01', ann, { agegrade: 82 })]));
        expect(momentsOn(index, '2026-12-07').agbest).toHaveLength(0);
    });

    test('February 29th shows on the 28th in other years', () => {
        const index = buildIndex([result('2020-02-29', ann, { ranking: { genderrank: 1, gendertotal: 10 } })]);
        expect(momentsOn(index, '2027-02-28').win).toHaveLength(1);
        expect(momentsOn(index, '2028-02-28').win).toHaveLength(0);
        expect(momentsOn(index, '2028-02-29').win).toHaveLength(1);
    });

    test('a day with nothing has every kind, empty', () => {
        const m = momentsOn(buildIndex([]), '2026-12-07');
        expect(Object.keys(m).sort()).toEqual(KINDS.slice().sort());
        KINDS.forEach(k => expect(m[k]).toEqual([]));
    });
});
