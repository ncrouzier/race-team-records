// What the larger admin pages moved to Angular work out, without a browser
const load = require('./support/ng');

describe('times, paces and places in words', () => {
    const { ordinalSuffix, paceText, placesText, timeText } = load('shared/format.ts');

    test('a time shows hours and hundredths only when it has some', () => {
        expect([5900, 121500, 121507, 366100, 3600000].map(timeText)).toEqual(['0:59', '20:15', '20:15.07', '1:01:01', '10:00:00']);
    });
    test('a pace of 60 seconds is the next minute', () => {
        expect(paceText(121500, 3.10686)).toBe('6:31');
        expect(paceText(42000 - 40, 1)).toBe('7:00');
        expect(paceText(41970, 1.0001)).toBe('7:00');
    });
    test('places', () => {
        expect([1, 2, 3, 4, 11, 12, 13, 21, 112].map(n => n + ordinalSuffix(n)).join(' ')).toBe('1st 2nd 3rd 4th 11th 12th 13th 21st 112th');
        expect(placesText({ agerank: 2, agetotal: 40, overallrank: 18 })).toBe('Age group rank: 2nd of 40, Overall rank: 18th');
        expect(placesText({ gendertotal: 50 })).toBe('');
    });
});

describe('race series', () => {
    const { matches, seriesNameFor, yearsOf } = load('pages/race-series/series.ts');

    test('a series is named after its race, without number or year', () => {
        expect(seriesNameFor({ racename: 'Kensington parkrun # 185' })).toBe('Kensington parkrun');
        expect(seriesNameFor({ racename: 'The 2027 Riverbend  5K' })).toBe('The Riverbend 5K');
    });
    test('a race on January 1 is of that year', () => {
        expect(yearsOf({ firstDate: '2026-01-01T00:00:00.000Z', lastDate: '2027-01-01T00:00:00.000Z' })).toBe('2026–2027');
        expect(yearsOf({ firstDate: '2026-01-01T00:00:00.000Z', lastDate: '2026-12-31T00:00:00.000Z' })).toBe('2026');
        expect(yearsOf({})).toBe('');
    });
    test('is found by any of its names', () => {
        expect(matches({ name: 'Riverbend', names: ['River Classic'] }, 'CLASS')).toBe(true);
        expect(matches({ name: 'Riverbend', names: [] }, 'lake')).toBe(false);
    });
});

describe('report', () => {
    const { htmlReport, llmReport, textReport } = load('pages/report/report.ts');
    const robin = { _id: 'm1', firstname: 'Robin', lastname: 'Ashdown', username: 'robin', dateofbirth: '1987-06-07T00:00:00.000Z' };
    const tess = { _id: 'm2', firstname: 'Tess', lastname: 'O<b>' };
    const race = { _id: 'r1', racename: 'Relay & <Co>', racedate: '2027-06-06T00:00:00.000Z', racetype: { name: '10k', miles: 6.2137 }, results: [
        { _id: 'x1', members: [robin, tess], time: 240000, ranking: { overallrank: 2, overalltotal: 90 }, agegrade: 80 }
    ] };
    const period = { from: '2027-06-01', to: '2027-06-07' };

    test('a relay counts once, and is shared between its runners', () => {
        const report = llmReport([race], [], period);
        expect(report.totals).toMatchObject({ races: 1, results: 1, runnerResults: 2, distinctRunners: 2, totalMilesRaced: 6.21, resultsWithAPodium: 1 });
        expect(report.races[0].results[0]).toMatchObject({ milesPerRunner: 3.11, ageGradeLevel: 'National class' });
        // The day before the birthday
        expect(report.races[0].results[0].runners[0].ageOnRaceDay).toBe(39);
    });
    test('a runner\'s note goes on their result, or is listed on its own', () => {
        const notes = [{ note: 'Mine', memberId: 'm1', racedate: '2027-06-06' }, { note: 'Lost', runner: 'Pat', racename: 'Elsewhere', racedate: '2027-06-02' }];
        const report = llmReport([race], notes, period);
        expect(report.races[0].results[0].insAndOutsNote).toBe('Mine');
        expect(report.highlights.runnerNotes.map(({ note, resultUrl }) => [note, !!resultUrl])).toEqual([['Mine', true], ['Lost', false]]);
    });
    test('names cannot put tags in the email', () => {
        expect(htmlReport([race])).toContain('Relay &amp; &lt;Co&gt; - 2027-06-06');
        expect(htmlReport([race])).not.toContain('O<b>');
        expect(textReport([race])).toBe('Relay & <Co> -- 2027-06-06\nRobin Ashdown & Tess O<b> 40:00 (Overall rank: 2nd of 90)\n\n');
    });
});

describe('requirements', () => {
    const rules = require('../config/teamRequirements');
    const { arrowOf, FIRST_SORT, requirementsOf, sortBy, sorted, summaryOf } = load('pages/requirements/requirements.ts');
    const member = (_id, lastname, start, end) => ({ _id, firstname: 'A', lastname, username: _id, membershipDates: [{ start, end }] });
    const members = [
        member('old', 'Young', '2020-01-01T00:00:00.000Z'), member('new', 'adams', '2027-01-01T00:00:00.000Z'),
        member('left', 'Gone', '2020-01-01T00:00:00.000Z', '2026-12-31T00:00:00.000Z'), { _id: 'never', lastname: 'Never' }
    ];
    const races = Array.from({ length: 8 }, (_, i) => ({ racedate: '2027-01-0' + (i + 1) + 'T00:00:00.000Z', racetype: { meters: 5000 },
        results: [{ members: [{ _id: 'old' }], agegrade: i ? 60 : 71 }, ...(i < 2 ? [{ members: [{ _id: 'new' }], agegrade: 73 }] : [])] }))
        .concat({ racedate: '2026-12-31T00:00:00.000Z', racetype: { meters: 5000 }, results: [{ members: [{ _id: 'old' }], agegrade: 99 }] });
    const jobs = [{ jobDate: '2027-01-01T00:00:00.000Z', member: { _id: 'new' } }, { jobDate: '2026-12-31T00:00:00.000Z', member: { _id: 'new' } }, { jobDate: '2027-01-01T00:00:00.000Z' }];
    const list = requirementsOf(rules, members, races, jobs, 2027);
    const names = all => all.map(({ member }) => member._id);

    test('each is judged on their own standard, on that year only', () => {
        expect(names(list)).toEqual(['old', 'new']);
        expect(list[0]).toMatchObject({ raceCount: 8, maxAgeGrade: 71, meetsAll: true, statusValue: 2, joinedDuringYear: false, inTransition: true, volunteerJobCount: 0 });
        expect(list[1]).toMatchObject({ raceCount: 2, qualifyingCount: 2, meetsAgeGrade: true, statusValue: 1, joinedDuringYear: true, inTransition: false, volunteerJobCount: 1 });
        expect(summaryOf(list)).toEqual({ total: 2, complete: 1, percentage: '50.0', avgRaces: '5.0', avgVolunteer: '0.5' });
        expect(summaryOf([]).percentage).toBe('0');
    });
    test('sorts by a column, then the other way', () => {
        expect(names(sorted(list, FIRST_SORT))).toEqual(['old', 'new']);
        const byName = sortBy(FIRST_SORT, 'lastname');
        expect([names(sorted(list, byName)), arrowOf(byName, 'lastname')]).toEqual([['new', 'old'], 'fa-sort-up']);
        expect(names(sorted(list, sortBy(byName, 'lastname')))).toEqual(['old', 'new']);
        const byJobs = sortBy(byName, 'volunteerJobCount');
        expect([names(sorted(list, byJobs)), arrowOf(byJobs, 'volunteerJobCount'), arrowOf(byJobs, 'lastname')]).toEqual([['new', 'old'], 'fa-sort-up', '']);
    });
});

describe('applications', () => {
    const { ageOf, clockText, decisionEmail, hasLongRace } = load('pages/applications/application.ts');

    test('an age, on the day before and on the birthday', () => {
        const born = { dateofbirth: '1991-06-16T00:00:00.000Z' };
        expect(ageOf(born, new Date('2027-06-15T12:00:00Z'))).toBe(35);
        expect(ageOf(born, new Date('2027-06-16T12:00:00Z'))).toBe(36);
        expect(ageOf({}, new Date())).toBe(null);
    });
    test('one race of 5k or longer, when the standard asks for it', () => {
        const mile = { racetype: { meters: 1609 } }, fiveK = { racetype: { meters: 5000 } };
        expect(hasLongRace({ races: [mile, fiveK] }, { minLong: 1, longMeters: 5000 })).toBe(true);
        expect(hasLongRace({ races: [mile, {}] }, { minLong: 1, longMeters: 5000 })).toBe(false);
        expect(hasLongRace({ races: [mile] }, { minLong: 0, longMeters: 5000 })).toBe(true);
    });
    test('the letter is the one of the decision', () => {
        expect(decisionEmail({ status: 'rejected', approvalEmail: 1, rejectionEmail: 2 })).toBe(2);
        expect(decisionEmail({ status: 'approved', approvalEmail: 1, rejectionEmail: 2 })).toBe(1);
    });
    test('times', () => expect([null, 104050, 366100].map(clockText)).toEqual(['—', '17:20', '1:01:01']));
});
