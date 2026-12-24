// What members send (/submit-result, /submit-volunteer, "Suggest a correction")
// and the result extractor
global.window = {
    raceLocations: require('../config/locations'),
    ResultSubmissions: require('../app/resultSubmissions'),
    CorrectionRequests: require('../app/correctionRequests')
};
const load = require('./support/ng');
const submit = load('pages/submit/submit.ts');
const { clockFrom, timeFrom, was } = load('pages/corrections/suggestion.ts');
const extractor = load('pages/result-extractor/extractor.ts');

const MEMBERS = [{ _id: 'm1', name: 'Robin Ashdown' }, { _id: 'm2', name: 'Tess Calloway-Rob' }, { _id: 'm3', name: 'Zoë Irvington' }];
const ROBIN = { memberId: 'm1', notListed: false, runnerName: '' };
const TYPED = { memberId: 'm1', notListed: true, runnerName: ' Sam Doe ' };

describe('who is sending', () => {
    let saved;
    beforeEach(() => {
        saved = {};
        global.localStorage = { getItem: key => saved[key] ?? null, setItem: (key, value) => { saved[key] = value; } };
    });

    test('the signed-in member, else the last one this browser sent, else nobody', () => {
        expect(submit.startingRunner(MEMBERS)).toEqual(submit.NOBODY);
        submit.remember({ ...ROBIN, memberId: 'm2' });
        expect(submit.startingRunner(MEMBERS).memberId).toBe('m2');
        expect(submit.startingRunner(MEMBERS, 'm1').memberId).toBe('m1');
        expect(submit.startingRunner(MEMBERS.slice(0, 1))).toEqual(submit.NOBODY);
        submit.remember(TYPED);
        expect(submit.startingRunner(MEMBERS)).toEqual({ memberId: '', notListed: true, runnerName: 'Sam Doe' });
    });

    test('a browser that keeps nothing, or something else', () => {
        global.localStorage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
        submit.remember(ROBIN);
        expect(submit.startingRunner(MEMBERS)).toEqual(submit.NOBODY);
        global.localStorage = { getItem: () => '{oops' };
        expect(submit.startingRunner(MEMBERS)).toEqual(submit.NOBODY);
    });

    test('a typed name is sent without the member picked before it', () => {
        expect(submit.whoSent(TYPED)).toEqual({ memberId: '', runnerName: 'Sam Doe' });
        expect(submit.whoSent({ ...ROBIN, runnerName: 'Sam' })).toEqual({ memberId: 'm1', runnerName: '' });
        expect(submit.firstNameOf(TYPED, MEMBERS)).toBe('Sam');
        expect(submit.firstNameOf(ROBIN, MEMBERS)).toBe('Robin');
        expect([submit.NOBODY, { ...TYPED, runnerName: ' ' }, ROBIN, TYPED].map(submit.runnerError)).toEqual([
            'Please pick your name from the list.', 'Please type your name.', '', '']);
    });

    test('every word typed starts a word of the name', () => {
        const named = text => submit.named(MEMBERS, text).map(({ _id }) => _id);
        expect(named('rob')).toEqual(['m1', 'm2']);
        expect(named('ash rob')).toEqual(['m1']);
        expect(named('down')).toEqual([]);
        expect(named(' ')).toEqual([]);
    });
});

test('races: the latest until something is typed, then those with every word', () => {
    const races = [{ _id: 'soon', racename: 'Summer Mile', racedate: '2027-07-01' }, { _id: 'a', racename: 'Matthew Henson 5K', racedate: '2027-06-01' }, { _id: 'b', racename: 'Cherry Pit 5K', racedate: '2027-04-10' }];
    const ids = text => submit.racesNamed(races, text, '2027-06-15').map(({ _id }) => _id);
    expect(ids('')).toEqual(['a', 'b']);
    expect(ids('5k HENS')).toEqual(['a']);
    expect(ids('mile')).toEqual(['soon']);
    expect(submit.dayLabel('2026-11-08')).toBe('Sun, Nov 8, 2026');
    expect(submit.dayLabel(null)).toBe('');
});

describe('distances', () => {
    const TYPES = [['1', '5k', 'road'], ['2', '50 miles', 'ultra'], ['3', '5 miles', 'road'], ['4', '5k', 'track'], ['5', 'Relay', 'beach']].map(([_id, name, surface]) => ({ _id, name, surface }));
    const labels = search => submit.distanceRows(TYPES, ['4', 'gone', '1'], search).map(row => submit.isOption(row) ? row.id : row.label);

    test('the most raced, "Other", then all by surface', () => {
        expect(labels('')).toEqual(['Most raced', '4', '1', 'other', 'Road', '1', '3', 'Track', '4', 'Ultra', '2', 'More', '5']);
    });

    test('searching: spaces don\'t count, the most raced first, "Other" last', () => {
        expect(labels('50m')).toEqual(['2', 'other']);
        expect(labels('5k')).toEqual(['4', '1', 'other']);
        expect(labels('miles')).toEqual(['2', '3', 'other']);
        expect(labels('zzz')).toEqual(['other']);
    });

    test('numbered in order, for the arrow keys', () => {
        expect(submit.distanceRows(TYPES, ['1'], '').filter(submit.isOption).map(({ n }) => n)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    });
});

describe('a result', () => {
    const GOOD = {
        racename: ' Oak 5K ', racedate: '2027-06-01', country: 'USA', state: 'MD', racetypeId: 't5', distanceText: 'left over', splits: 'left over', time: '35:54',
        resultlink: ' example.com/results ', noResultLink: false, photoLink: '', comments: ' Hot ', highlight: '', ranking: { overallrank: 3, overalltotal: 100, genderrank: null, gendertotal: null, agerank: null, agetotal: null }
    };
    const wrong = (values, runner = ROBIN) => Object.entries(submit.resultErrors(runner, { ...GOOD, ...values }, window.ResultSubmissions, '2027-06-15', '2013-01-01')).filter(([, text]) => text).map(([field]) => field);

    test('nothing wrong with it', () => { expect(wrong({})).toEqual([]); });

    test.each([
        [{ racename: ' ' }, 'racename'], [{ racedate: null }, 'racedate'], [{ racedate: '2027-06-16' }, 'racedate'], [{ racedate: '2012-12-31' }, 'racedate'],
        [{ state: '' }, 'state'], [{ racetypeId: '' }, 'distance'], [{ racetypeId: 'other', distanceText: ' ' }, 'distance'], [{ time: '1:75' }, 'time'], [{ time: '' }, 'time'],
        [{ resultlink: '' }, 'resultlink'], [{ resultlink: 'nope' }, 'resultlink'], [{ photoLink: 'ftp://x.y' }, 'photoLink'],
        [{ ranking: { ...GOOD.ranking, overallrank: 0 } }, 'overallrank'], [{ ranking: { ...GOOD.ranking, genderrank: 1.5 } }, 'genderrank'], [{ ranking: { ...GOOD.ranking, overallrank: 101 } }, 'overallrank']
    ])('%j', (values, field) => { expect(wrong(values)).toEqual([field]); });

    test('what is not needed', () => {
        expect(wrong({ country: 'DEU', state: '' })).toEqual([]);
        expect(wrong({ noResultLink: true, resultlink: '' })).toEqual([]);
        expect(wrong({ racedate: '2027-06-15' })).toEqual([]);
    });

    test('what is sent: no state abroad, no distance text or splits for a listed distance', () => {
        const sent = submit.resultSent(ROBIN, { ...GOOD, country: 'DEU' }, 'r1');
        expect(sent).toMatchObject({ memberId: 'm1', racename: 'Oak 5K', raceId: 'r1', racedate: '2027-06-01', state: '', racetypeId: 't5', distanceText: '', splits: '', resultlink: 'example.com/results', comments: 'Hot', overallrank: 3 });
        expect(submit.resultSent(ROBIN, { ...GOOD, racetypeId: 'other', distanceText: ' 7 miles ' }, '')).toMatchObject({ distanceText: '7 miles', splits: 'left over', state: 'MD' });
        expect(submit.resultSent(ROBIN, { ...GOOD, noResultLink: true }, '')).toMatchObject({ resultlink: '', noResultLink: true });
    });
});

test('a volunteer job: what is wrong, and the one-tap jobs', () => {
    const wrong = submit.jobErrors(submit.NOBODY, { eventName: '', jobDate: null, description: ' ' }, '2027-06-15', '2013-01-01');
    expect(Object.values(wrong).every(Boolean)).toBe(true);
    expect(submit.anyOf(submit.jobErrors(ROBIN, { eventName: 'Oak 5K', jobDate: '2027-06-15', description: 'Timing' }, '2027-06-15', '2013-01-01'))).toBe(false);
    expect(submit.hasJob('course marshal, Timing', 'Timing')).toBe(true);
    expect(submit.hasJob('Timing tent', 'Timing')).toBe(false);
    expect(submit.toggled('', 'Timing')).toBe('Timing');
    expect(submit.toggled('Course marshal,timing', 'Timing')).toBe('Course marshal');
});

test('a correction: a time in its parts, and what a field was', () => {
    for (const time of [0, 99, 372345]) expect(timeFrom(clockFrom(time))).toBe(time);
    expect(timeFrom(clockFrom(null))).toBeNull();
    expect(timeFrom({ hours: null, minutes: 3, seconds: null, centiseconds: null })).toBe(18000);
    expect(was({ field: 'time', label: 'Time', from: 95700, to: 96000 })).toBe('was 15:57');
});

describe('the result extractor', () => {
    test('what the page is called, less the year and "Results"', () => {
        expect(extractor.raceNameIn('2027 Lakeside 10K Results')).toBe('Lakeside 10K');
        expect(extractor.raceNameIn()).toBe('');
    });

    test('headings repeated in the first row are not a runner', () => {
        const heading = { Name: 'Name', Time: 'Time' }, runner = { Name: 'Ann Lee', Time: '20:00' };
        expect(extractor.withoutHeadings([heading, runner, heading])).toEqual([runner, heading]);
        expect(extractor.withoutHeadings([runner])).toEqual([runner]);
    });

    test('a field in two columns stays with the first', () => {
        expect(extractor.withoutRepeats({ A: 'time', B: 'name', C: 'time', D: null })).toEqual({ mapping: { A: 'time', B: 'name', C: null, D: null }, repeated: ['time'] });
    });

    const TYPE = { _id: 't5', name: '5k', surface: 'road', isVariable: false, meters: 5000, miles: 3.106 };
    const FORM = { racename: ' Oak 5K ', racedate: '2027-06-12', racetype: TYPE, distanceName: '', meters: '', miles: '', country: 'USA', state: 'MD', resultlink: 'x', noResultLink: false, isRecordEligible: true, clubRace: false };
    const MAPPING = { Name: 'name', Time: 'time', Group: 'ageGroup' };

    test('what is still missing', () => {
        expect(extractor.missingFrom(FORM, MAPPING)).toEqual([]);
        expect(extractor.missingFrom(FORM, { F: 'firstname', L: 'lastname', T: 'time' })).toEqual([]);
        expect(extractor.missingFrom({ ...FORM, racename: ' ', racedate: null, racetype: null, country: null, resultlink: '' }, { Name: 'name' })).toHaveLength(6);
        expect(extractor.missingFrom({ ...FORM, state: null, resultlink: ' ' }, MAPPING)).toEqual(['Please select a state for USA', extractor.LINK_NEEDED]);
        expect(extractor.missingFrom({ ...FORM, state: null, country: 'DEU', resultlink: '', noResultLink: true }, MAPPING)).toEqual([]);
    });

    test('the race sent: an odd distance has its own length', () => {
        expect(extractor.raceSent(FORM)).toEqual({ racename: 'Oak 5K', racedate: '2027-06-12T00:00:00.000Z', racetype: TYPE, location: { country: 'USA', state: 'MD' }, isMultisport: false, distanceName: undefined, clubRace: false });
        const odd = { _id: 'to', name: 'Odd road distance', surface: 'road', isVariable: true };
        const sent = extractor.raceSent({ ...FORM, racetype: odd, distanceName: '6 miles', miles: '6', meters: extractor.metersFrom('6') });
        expect(sent.racetype).toMatchObject({ _id: 'to', meters: 9656, miles: 6 });
        expect(sent.distanceName).toBe('6 miles');
        expect(odd.miles).toBeUndefined();
    });

    test('the team in the table: those on it that day, with a doubt about a namesake', () => {
        const member = (_id, firstname, lastname, start) => ({ _id, firstname, lastname, sex: 'Female', dateofbirth: '1980-01-01T00:00:00.000Z', membershipDates: [{ start: start + 'T00:00:00.000Z' }] });
        const members = [member('ann', 'Ann', 'Lee', '2020-01-01'), member('bea', 'Bea', 'Roe', '2025-09-01'), member('cat', 'Cat', 'Fox', '2020-01-01')];
        const rows = [['Ann Lee', '20:00.4', 'F45-49'], ['Bea Roe', '21:00', 'F45-49'], ['CAT FOX', '22:00', 'F20-24'], ['Cat Fox', 'DNF', 'F45-49'], ['No Body', '19:00', 'M30-34']].map(([Name, Time, Group]) => ({ Name, Time, Group }));
        const found = extractor.teamIn(rows, MAPPING, members, '2025-06-12', extractor.optionsFor(false));
        expect(found.map(({ member, time, suspicious }) => [member._id, time, suspicious.length])).toEqual([['ann', 120040, 0], ['cat', 132000, 1]]);
    });

    test('the bookmark: this site in it, and short enough for Firefox', () => {
        const script = require('fs').readFileSync(require('path').join(__dirname, '../public/bookmarklets/results.js'), 'utf8');
        const address = extractor.bookmarkAddress(script, 'https://team.example.com');
        expect(address).toMatch(/^javascript:/);
        expect(decodeURIComponent(address)).toContain('https://team.example.com');
        expect(address.length).toBeLessThan(65000);
        expect(extractor.bookmarkAddress('<html></html>', 'https://team.example.com')).toBeNull();
    });
});
