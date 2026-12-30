// Timed races: 3 hours, 24 hours... where each result is the distance run
// (app/timedRaces.js), on the server and in the pages
const load = require('./support/ng');
const { isTimed, milesRun, bestFirst, milesText, distanceFrom } = require('../app/timedRaces');
const { seriesStats } = require('../app/raceSeriesStats');
const { memberRaceCounts } = require('../app/memberRaceCounts');
const { checkResult } = require('../app/resultChecks');
const { formValues, changesBetween, describeChange } = require('../app/correctionRequests');
const { teamRecordOps } = require('../app/achievementUpdates');
const { buildIndex, memberRecords } = require('../app/memberRecords');
const { resultStanding } = require('../app/resultStanding');
const { memberYear } = require('../app/yearInReview');
const service = require('../app/service');

const HOUR = 360000;
const DAY_RACE = { _id: 't24', name: '24 hours', surface: 'trail', isVariable: true, duration: 24 * HOUR, meters: null, miles: null };
const ODD = { _id: 'odd', name: 'Odd trail distance', surface: 'trail', isVariable: true, meters: 24621, miles: 15.3 };
const FIVE_K = { _id: 't5', name: '5k', surface: 'road', isVariable: false, meters: 5000, miles: 3.106855 };
const ann = { _id: 'a', firstname: 'Ann', lastname: 'Fox', username: 'annfox', sex: 'Female' };
const ross = { _id: 'r', firstname: 'Ross', lastname: 'Hill', username: 'rosshill', sex: 'Male' };
const race = (id, year, more) => ({ _id: id, racename: 'Oak 24', racedate: new Date(year + '-05-01'), racetype: DAY_RACE, ...more });
const run = (_id, member, on, miles, time = 24 * HOUR) => ({ _id, members: [member], race: on, miles, meters: miles * 1609.344, time });

describe('the rules', () => {
    test('a race is timed when its type lasts a time', () => {
        expect([DAY_RACE, ODD, FIVE_K, { duration: 0 }, null, undefined].map(isTimed)).toEqual([true, false, false, false, false, false]);
        expect([milesRun({ miles: 80 }, DAY_RACE), milesRun({}, DAY_RACE), milesRun({ miles: 3.1 }, FIVE_K)]).toEqual([80, null, null]);
    });
    test('the farthest first, then the shorter time; any other race, the fastest', () => {
        const results = [{ id: 1, miles: 50, time: 9 }, { id: 2, miles: 80, time: 9 }, { id: 3, time: 1 }, { id: 4, miles: 80, time: 5 }];
        const order = type => results.slice().sort(bestFirst(type)).map(({ id }) => id);
        expect(order(DAY_RACE)).toEqual([4, 2, 1, 3]);
        expect(order(FIVE_K)).toEqual([3, 4, 1, 2]);
    });
    test('a distance is given in miles or in meters', () => {
        expect(distanceFrom({ miles: 10 })).toEqual({ miles: 10, meters: 16093.44 });
        expect(distanceFrom({ meters: '16093.44' }).miles).toBeCloseTo(10, 6);
        for (const none of [{}, null, { miles: 0 }, { miles: 'far' }, { miles: -2 }]) expect(distanceFrom(none)).toBeNull();
        expect([43.4, 80, 57.349, 57.355].map(milesText)).toEqual(['43.4 mi', '80 mi', '57.35 mi', '57.35 mi']);
    });
});

describe('a series', () => {
    const [r25, r26] = [race('r25', 2025), race('r26', 2026)];
    const stats = seriesStats({ editions: [{ race: r25 }, { race: r26 }], results: [
        run('1', ann, r25, 70), run('2', ross, r25, 65), run('3', ann, r26, 82.5, 23 * HOUR), run('4', ross, r26, 91)
    ] });
    test('its bests are the farthest', () => {
        expect(stats.summary.timed).toBe(true);
        expect(stats.bests.women.map(({ miles }) => miles)).toEqual([82.5]);
        expect(stats.bests.men.map(({ miles }) => miles)).toEqual([91]);
        const of26 = stats.editions.find(({ race: { _id } }) => _id === 'r26');
        expect([of26.fastest.miles, of26.fastestWoman.miles]).toEqual([91, 82.5]);
    });
    test('a member\'s best is their farthest, the others so many miles behind', () => {
        const { best, history } = stats.members.find(({ member }) => member._id === 'a');
        expect(best.miles).toBe(82.5);
        expect(history.map(h => [h.miles, !!h.bestTime, h.milesBehind]).sort()).toEqual([[70, false, 12.5], [82.5, true, 0]]);
    });
});

describe('bests and records', () => {
    const bea = { _id: 'b', firstname: 'Bea', lastname: 'Moss', username: 'beamoss', sex: 'Female' };
    const [r24, r25, r26] = [race('r24', 2024), race('r25', 2025), race('r26', 2026)];
    const eligible = (...args) => ({ ...run(...args), isRecordEligible: true, category: 'Open', achievements: [] });
    const history = [eligible('1', ann, r24, 70), eligible('2', ann, r25, 82.5), eligible('3', ann, r26, 75), eligible('4', bea, r25, 91, 23 * HOUR), eligible('5', ross, r25, 60)];

    test('a personal best is the farthest, for each surface', async () => {
        const id = '0123456789abcdef01234567', member = { ...ann, _id: id };
        const road = { ...race('road', 2026), racetype: { ...DAY_RACE, _id: 't24r', surface: 'road' } };
        const own = [...history.slice(0, 3), eligible('6', member, road, 50), eligible('7', member, race('none', 2026), undefined)].map(r => ({ ...r, members: [member] }));
        const { resultOps, memberOp } = await service.processMemberAchievements(member, own);
        const bests = memberOp.updateOne.update.$set.personalBests;
        expect(bests.map(({ name, surface, miles }) => [name, surface, miles])).toEqual([['24 hours', 'trail', 82.5], ['24 hours', 'road', 50]]);
        const earned = resultOps.flatMap(({ updateOne: { filter, update } }) => update.$set.achievements.filter(({ name }) => name === 'pb').map(({ value }) => [filter._id, value.miles]));
        expect(earned).toEqual([['1', 70], ['2', 82.5], ['6', 50]]);
    });

    test('a team record is the farthest so far, by a runner alone', () => {
        const relay = { ...eligible('9', bea, r26, 200), members: [bea, ann] };
        const set = teamRecordOps([history[0], history[1], history[3], history[4], history[2], relay], new Set());
        expect(set.map(({ updateOne: { filter, update } }) => [filter._id, update.$set.achievements[0].text, update.$set.achievements[0].value.miles])).toEqual([
            ['1', 'New team record: 24 hours (trail) : Open Female!', 70],
            ['4', 'New team record: 24 hours (trail) : Open Female!', 91],
            ['5', 'New team record: 24 hours (trail) : Open Male!', 60]
        ]);
    });

    test('for the same distance, the shorter time', () => {
        const set = teamRecordOps([eligible('1', ann, r24, 80), eligible('2', bea, r25, 80, 23 * HOUR), eligible('3', ann, r26, 80, 23 * HOUR)], new Set());
        expect(set.map(({ updateOne }) => updateOne.filter._id)).toEqual(['1', '2']);
    });

    test('the Records tab: so many miles from the record, after the distances, and no age records', () => {
        const five = { ...eligible('8', ann, race('r5', 2026, { racetype: FIVE_K })), time: 120000 };
        const all = [...history, five].map(r => ({ ...r, members: r.members.map(m => ({ ...m, dateofbirth: new Date('1990-01-01') })) }));
        const { distances, ageRecords } = memberRecords(buildIndex(all), ann, all.filter(r => r.members[0]._id === 'a'), { now: new Date('2026-12-01') });
        expect(distances.map(({ racetype }) => racetype.name)).toEqual(['5k', '24 hours']);
        expect(distances[1]).toMatchObject({ racetype: { duration: 24 * HOUR }, best: { miles: 82.5 }, team: { held: false, gap: 8.5, percent: 9.3, closeness: 90.7, record: { miles: 91 } } });
        expect(distances[0].best.miles).toBeUndefined();
        expect(ageRecords.map(({ name }) => name)).toEqual(['5k']);
    });

    test('how a distance stands: ranked by miles, and against the best before', () => {
        const sameDistance = history.map(({ _id, time, miles, members: [m], race: { racedate, racename } }) => ({ _id, time, miles, memberId: m._id, sex: m.sex, racedate, racename }));
        const { stats, distributions } = resultStanding({ result: history[2], race: r26, sameDistance });
        expect([stats.personal, stats.teamGender, stats.teamAllTime].map(({ rank, total }) => [rank, total])).toEqual([[2, 3], [3, 4], [3, 5]]);
        expect(stats.previousBest).toMatchObject({ _id: '2', miles: 82.5, improvement: -7.5 });
        expect(Object.values(distributions)).toEqual([null, null, null]);
        // Not without its distance, nor at an odd one
        expect(resultStanding({ result: { ...history[2], miles: undefined }, race: r26, sameDistance }).stats).toBeNull();
        expect(resultStanding({ result: history[2], race: { ...r26, racetype: ODD }, sameDistance }).stats).toBeNull();
    });

    test('the year in review has the farthest of the year', () => {
        const pb = miles => [{ name: 'pb', value: { memberId: 'a', miles } }];
        const results = [[1, 70], [2, 82.5]].map(([month, miles]) => ({ ...eligible(String(month), ann, race('m' + month, 2026, { racedate: new Date(Date.UTC(2026, month, 1)), location: {} }), miles), achievements: pb(miles) }));
        expect(memberYear({ member: ann, year: 2026, results, earlier: [], now: new Date('2026-12-01') }).pbs).toMatchObject([{ distance: '24 hours (trail)', miles: 82.5 }]);
    });
});

test('someone\'s editions: the farthest is the best, and the races of this kind are counted', () => {
    const [r25, r26] = [race('r25', 2025), race('r26', 2026)], history = [run('1', ann, r25, 82), run('2', ann, r26, 70)];
    const counts = memberRaceCounts({ result: history[1], history, series: { _id: 's', name: 'Oak 24', raceIds: new Set(['r25', 'r26']) } });
    expect(counts.distance).toEqual({ name: '24 hours', surface: 'trail', n: 2, of: 2 });
    expect(counts.series.editions.map(({ miles, best }) => [miles, !!best])).toEqual([[82, true], [70, false]]);
});

describe('the checks before saving', () => {
    const member = { ...ann, dateofbirth: new Date('1985-02-01'), membershipDates: [{ start: new Date('2019-01-01') }] };
    const codes = changes => checkResult({ ...run('1', member, race('r', 2026, { location: { country: 'USA', state: 'MD' } }), 80), ranking: {}, ...changes },
        { now: new Date('2026-05-10'), isNew: true, members: [member], ageGrades: {} }).map(({ code }) => code);
    test('a slow pace is fine, a time longer than the race is not', () => {
        expect(codes({})).toEqual([]);
        expect(codes({ miles: 20, meters: 32187 })).toEqual([]);
        expect(codes({ time: 25 * HOUR })).toEqual(['over-duration']);
    });
});

test('a correction may be about the distance run, at a timed race only', () => {
    const result = { ...run('1', ann, race('r', 2026), 80), legs: [] }, values = formValues(result);
    expect([values.miles, values.distance]).toEqual([80, '24 hours']);
    expect(changesBetween(values, { ...values, miles: '81.5' }).map(describeChange)).toEqual(['Miles run: 80 → 81.5']);
    expect(changesBetween(values, { ...values, miles: 80.001 })).toEqual([]);
    const other = formValues({ ...result, race: { ...result.race, racetype: FIVE_K } });
    expect('miles' in other).toBe(false);
    expect(changesBetween(other, { ...other, miles: 5 })).toEqual([]);
});

describe('in the pages', () => {
    const { resultText, lengthRun, orderTime, raceDistance, durationText } = load('shared/timed.ts');
    const { figuresOf, shownOf, dotsOf } = load('pages/results/race.ts');
    const { throughTheYears, behindText } = load('pages/results/standing.ts');
    const { distanceOf, editing, nextOne, raceFrom, raceOfResult, raceValues } = load('pages/results/forms/values.ts');
    const { sharedRaces, marginText } = load('pages/members/head-to-head.ts');
    const { ranked, gapShown, sortSent } = load('pages/records/record-list.ts');
    const { againstBest, standingsOf } = load('pages/results/standing.ts');
    const { behindRecord, bestCompared } = load('pages/members/records.ts');
    const { bestsOn } = load('pages/members/member-stats.ts');

    test('a result is its distance, with the pace of its own miles', () => {
        expect([resultText({ time: 24 * HOUR, miles: 80.256 }, DAY_RACE), resultText({ time: 24 * HOUR }, DAY_RACE), resultText({ time: 120000, miles: 3.1 }, FIVE_K)])
            .toEqual(['80.26 mi', '24:00:00', '20:00']);
        expect([lengthRun({ miles: 80 }, DAY_RACE), lengthRun({}, DAY_RACE), lengthRun({ miles: 9 }, FIVE_K)]).toEqual([80, 0, 3.106855]);
        expect(orderTime({ miles: 80 }, DAY_RACE)).toBeLessThan(orderTime({ miles: 70 }, DAY_RACE));
    });
    test('a race goes by its type\'s name, and an odd distance by its own', () => {
        expect([raceDistance({ racetype: DAY_RACE, distanceName: '15.3 miles' }), raceDistance({ racetype: ODD, distanceName: '15.3 miles' }), raceDistance({ racetype: FIVE_K })])
            .toEqual(['24 hours', '15.3 miles', '5k']);
        expect([HOUR, 3 * HOUR, 48 * HOUR, 144 * HOUR, 1.5 * HOUR].map(durationText)).toEqual(['1 hour', '3 hours', '48 hours', '6 days', '1:30:00']);
    });
    test('the race page: farthest, average, sorted and drawn by distance', () => {
        const at = race('r', 2026), results = [run('1', ann, at, 70), run('2', ross, at, 91), run('3', ross, at, undefined)];
        const { man, woman, average } = figuresOf(results, DAY_RACE);
        expect([man._id, woman._id, average]).toEqual(['2', '1', 80.5]);
        const ids = sort => shownOf(results, null, sort, DAY_RACE).map(({ _id }) => _id);
        expect([ids({ by: 'time', up: true }), ids({ by: 'time', up: false })]).toEqual([['2', '1', '3'], ['1', '2', '3']]);
        expect(dotsOf(results, DAY_RACE).map(({ x }) => x)).toEqual([70, 91]);
    });
    test('through the years: the farthest leads, the others so far behind', () => {
        const editions = [[2024, 70], [2025, 91], [2026, 80.5]].map(([year, miles]) => ({
            _id: String(year), raceId: 'r' + year, racename: 'Oak 24', racedate: year + '-05-01T00:00:00.000Z', time: 24 * HOUR, miles, best: miles === 91
        }));
        const { runs } = throughTheYears([{ member: ann, counts: { series: { _id: 's', name: 'Oak 24', editions } } }]);
        expect(runs.map(run => [run.year, run.bar, run.gap ? behindText(run) : ''])).toEqual([[2026, 58, '−10.5 mi'], [2025, 100, ''], [2024, 15, '−21 mi']]);
    });
    test('the records: asked for by distance, each so many miles behind the one above', () => {
        const at = race('r', 2026), rows = ranked([run('1', ann, at, 91), run('2', ross, at, 82.5), run('3', ann, at, 82.5)], 'time');
        expect(rows.map(row => [row.label, row.gap && gapShown(row)])).toEqual([['1', null], ['T2', '−8.5 mi'], ['T2', null]]);
        expect(gapShown(ranked([{ time: 1000, race: { racetype: FIVE_K } }, { time: 1700, race: { racetype: FIVE_K } }], 'time')[1])).toBe('+0:07');
        expect([sortSent('time', DAY_RACE), sortSent('time', FIVE_K), sortSent('-agegrade', FIVE_K)]).toEqual(['-miles time', 'time', '-agegrade']);
    });
    test('in words: farther than the best, short of a record', () => {
        expect([{ improvement: 8.5, miles: 82.5 }, { improvement: -2, miles: 82.5 }, { improvement: 700 }, { improvement: -700 }].map(againstBest))
            .toEqual(['8.5 mi farther than', '2 mi short of', '0:07 faster than', '0:07 off']);
        expect([behindRecord({ record: { miles: 91 }, gap: 8.5 }), behindRecord({ record: {}, gap: 7200 })]).toEqual(['−8.5 mi', '+1:12']);
        expect([[{ racetype: FIVE_K }], [{ racetype: FIVE_K }, { racetype: DAY_RACE }]].map(bestCompared)).toEqual(['best time at each distance', 'best result at each distance and duration']);
        const one = { rank: 1, total: 2, tied: 0 }, stats = { distanceLabel: '24 hours', sex: 'Male', year: 2026, personal: one, teamAllTime: one, teamYear: one, teamGender: one, teamGenderYear: one, teamAgeGroup: null };
        expect(standingsOf(run('1', ross, race('r', 2026), 91), stats)[0].text).toBe('farthest 24 hours of their 2 with the team');
    });
    test('personal bests: the timed races after the distances', () => {
        const bests = [{ name: '24 hours', distance: null, time: 24 * HOUR }, { name: '10k', distance: 10000 }, { name: '3 hours', time: 3 * HOUR }, { name: '5k', distance: 5000 }].map(best => ({ surface: 'trail', ...best }));
        expect(bestsOn(bests, 'trail').map(({ name }) => name)).toEqual(['5k', '10k', '3 hours', '24 hours']);
    });
    test('head to head: the farther one wins, by miles', () => {
        const at = race('r', 2026, { location: { country: 'USA' } });
        const [shared] = sharedRaces([run('1', ann, at, 70)], [run('2', ross, at, 91)], false);
        expect([shared.winner, marginText(shared)]).toEqual(['second', '21 mi']);
    });
    test('the forms: the race has no distance of its own, its results do', () => {
        const before = { _id: 'r', racename: 'Oak', racedate: '2026-05-01T00:00:00.000Z', racetype: ODD, distanceName: '15.3 miles', location: { country: 'USA', state: 'MD' } };
        const now = raceFrom({ ...raceValues(before), racetype: DAY_RACE }, before);
        expect(now).toMatchObject({ distanceName: '', racetype: { _id: 't24', duration: 24 * HOUR, meters: null, miles: null } });
        expect(raceOfResult(now).distanceName).toBeUndefined();
        // A stored result starts from the race's until it has its own; a new one from none
        const stored = { _id: '1', race: before, members: [ann], time: 3 * HOUR };
        expect(distanceOf(editing(stored))).toEqual({ miles: 15.3, meters: 24621 });
        expect(distanceOf(editing({ ...stored, miles: 17, meters: 27359 }))).toEqual({ miles: 17, meters: 27359 });
        expect(distanceOf(nextOne({ recall: key => key === 'race' ? before : null }))).toBeNull();
    });
});

describe('sent by the runner', () => {
    const rules = require('../app/resultSubmissions');
    const submit = load('pages/submit/submit.ts');
    const form = { memberId: 'a', racename: 'Oak 24', racedate: '2027-05-01', country: 'FRA', racetypeId: 't24', noResultLink: true };
    const clean = more => rules.clean({ ...form, ...more }, { today: '2027-06-01', racetype: DAY_RACE });

    test('the distance is the result, and the time the race\'s', () => {
        expect(clean({ miles: 88.5 }).values).toMatchObject({ miles: 88.5, time: 24 * HOUR });
        expect(clean({ meters: 100000 }).values.miles).toBeCloseTo(62.137, 3);
        expect(clean({ miles: 60, time: '22:10:00' }).values.time).toBe(22 * HOUR + 60000);
    });
    test('what is wrong with it, said by the page as by the server', () => {
        expect([clean({}), clean({ miles: 0 }), clean({ miles: 60, time: '1:75' }), clean({ miles: 60, time: '24:00:01' })].map(({ field }) => field)).toEqual(['miles', 'miles', 'time', 'time']);
        const wrong = (time, ran) => { const { miles, time: late } = submit.resultErrors({}, { ...form, ranking: {}, resultlink: '', photoLink: '', distanceText: '', time }, rules, '2027-06-01', '2013-01-01', { duration: 24 * HOUR, ran }); return [!!miles, !!late]; };
        const ran = { miles: 60, meters: 96560.64 };
        expect([wrong('', null), wrong('', ran), wrong('1:75', ran), wrong('24:00:01', ran), wrong('22:10:00', ran)]).toEqual([[true, false], [false, false], [false, true], [false, true], [false, false]]);
    });
    test('at any other race, a distance sent is not kept', () => {
        const { values } = rules.clean({ ...form, miles: 60, time: '20:00' }, { today: '2027-06-01', racetype: FIVE_K });
        expect(values.time).toBe(120000);
        expect(values.miles).toBeUndefined();
    });
    test('in words, and in the admin\'s form', () => {
        expect(rules.ranText({ miles: 88.5, time: 24 * HOUR }, DAY_RACE)).toBe(': 88.5 mi');
        expect(rules.ranText({ miles: 60, time: 22 * HOUR }, DAY_RACE)).toBe(': 60 mi in 22:00:00');
        expect(rules.ranText({ miles: 3.1, time: 120000 }, FIVE_K)).toBe(' in 20:00');
        expect(rules.formValues({ racename: 'Oak 24', racedate: '2027-05-01', racetype: DAY_RACE, miles: 60, meters: 96560.64, time: 22 * HOUR }, null)).toMatchObject({ miles: 60, meters: 96560.64 });
    });
});

describe('read from a results page', () => {
    const { mappedFor, parsed, fieldsFor, guessDistance } = load('shared/extraction.ts');
    const { proposalsFor } = load('pages/results/forms/proposals.ts');
    const { missingFrom, teamIn } = load('pages/result-extractor/extractor.ts');
    const rows = (headers, ...lines) => lines.map(line => Object.fromEntries(headers.map((header, i) => [header, line[i]])));
    const found = (headers, ...lines) => { const table = rows(headers, ...lines); return mappedFor(true, { Time: 'time' }, headers, table); };

    test('the column with the distances', () => {
        expect(found(['Name', 'Laps', 'Miles', 'Time'], ['Ann', '20', '88.5', '23:50:00']).Miles).toBe('miles');
        expect(found(['Name', 'Total Distance'], ['Ann', '88.5'])['Total Distance']).toBe('miles');
        expect(found(['Name', 'Distance'], ['Ann', '142.4 km']).Distance).toBe('km');
        expect(found(['Name', 'Km', 'Miles'], ['Ann', '142.4', '88.5'])).toMatchObject({ Miles: 'miles' });
        expect(found(['Name', 'Distance (km)'], ['Ann', '142,4'])['Distance (km)']).toBe('km');
        // Not the event's name, nor a pace
        expect(found(['Name', 'Distance', 'Min/Mile'], ['Ann', '24 Hour', '9:10'])).toEqual({ Time: 'time' });
        // Under "Time", as some have it
        const had = found(['Name', 'Time'], ['Ann', '15.39'], ['Bea', '5.1']);
        expect(had.Time).toBe('miles');
        expect(mappedFor(false, had, ['Name', 'Time'], [])).toEqual({ Time: 'time' });
        expect(found(['Name', 'Time'], ['Ann', '2:59:10'])).toEqual({ Time: 'time' });
        expect(fieldsFor({}, 'x').some(({ value }) => value === 'miles')).toBe(false);
    });

    test('a row: the distance, and a time that can be theirs', () => {
        const read = (miles, time, mapping = { Name: 'name', D: 'miles', Time: 'time' }) => { const row = { Name: 'Ann Fox', D: miles, Time: time }; const got = parsed(row, mapping, [row], { duration: 24 * HOUR }); return got && [Number(got.miles.toFixed(2)), got.time]; };
        expect(read('88.5', '')).toEqual([88.5, 24 * HOUR]);
        expect(read('88.5', '22:10:00')).toEqual([88.5, 22 * HOUR + 60000]);
        expect(read('88.5', '24:03:00')).toEqual([88.5, 24 * HOUR]);
        // Hours and minutes
        expect(read('88.5', '23:41')).toEqual([88.5, 23 * HOUR + 41 * 6000]);
        expect(read('100', '', { Name: 'name', D: 'km' })).toEqual([62.14, 24 * HOUR]);
        expect(read('100 mi', '', { Name: 'name', D: 'km' })).toEqual([100, 24 * HOUR]);
        for (const none of ['', '0', 'DNS']) expect(read(none, '20:00:00')).toBeNull();
    });

    test('the team in it, once the race type and the column are known', () => {
        const member = { ...ann, membershipDates: [{ start: '2020-01-01T00:00:00.000Z' }] };
        expect(teamIn([{ Name: 'Ann Fox', D: '88.5' }], { Name: 'name', D: 'miles' }, [member], '2025-05-01', { duration: 24 * HOUR })).toMatchObject([{ miles: 88.5, time: 24 * HOUR }]);
        const race = { racename: 'Oak', racedate: '2025-05-01', racetype: DAY_RACE, country: 'FRA', noResultLink: true, resultlink: '' };
        expect(missingFrom(race, { Name: 'name', D: 'km' })).toEqual([]);
        expect(missingFrom(race, { Name: 'name', D: 'time' })).toHaveLength(1);
    });

    test('against the results of the race: the distance, not how long it lasts', () => {
        const table = [{ Name: 'Ann Fox', D: '142.43' }, { Name: 'Ross Hill', D: '100' }], mapping = { Name: 'name', D: 'km' };
        const compare = miles => proposalsFor(table, mapping, { duration: 24 * HOUR }, [ann, ross], [{ members: [ann], time: 20 * HOUR, miles, ranking: {} }]);
        expect(compare(88.5).proposals).toEqual([]);
        expect(compare(80).proposals[0].changes).toMatchObject([{ key: 'miles', current: 80, wasEmpty: false, apply: false }]);
        expect(compare(88.5).additions).toMatchObject([{ member: ross, time: 24 * HOUR, miles: expect.closeTo(62.137, 2), places: '' }]);
    });

    test('its race type, suggested from the title', () => {
        const type = (hours, surface) => ({ _id: hours + surface, name: hours + ' hours', surface, isVariable: true, duration: hours * HOUR });
        const named = pageTitle => guessDistance([type(6, 'road'), type(24, 'road'), type(24, 'trail'), type(144, 'road'), FIVE_K], { pageTitle, headers: [], rows: [], mapping: {} }).map(({ racetype }) => racetype._id);
        expect(named('Oak Trail 24 Hour')).toEqual(['24trail', '24road']);
        expect(named('Cow Run 6-12-24 Hour 6hrs')).toEqual(['6road', '24road', '24trail']);
        expect(named('Six Days in the Dome')).toEqual(['144road']);
        expect(named('2027 Lakeside 5K')).toEqual(['t5']);
    });

    test('a table with distances and no times is one of results', () => {
        const { parseResultsTableFromHtml } = require('../app/resultTableParser');
        const row = cells => '<tr>' + cells.map(cell => '<td>' + cell + '</td>').join('') + '</tr>';
        const { headers, data } = parseResultsTableFromHtml('<table>' + row(['Place', 'Name', 'Miles']) + [1, 2, 3, 4].map(n => row([n, 'Runner Number' + n, 90 - n + '.25'])).join('') + '</table>');
        expect([headers, data.length, data[0].Miles]).toEqual([['Place', 'Name', 'Miles'], 4, '89.25']);
    });
});
