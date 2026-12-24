// The logic of the home page (ng/pages/home) and of the runner on the podium
const load = require('./support/ng');

const ana = { _id: 'ana', firstname: 'Ana', lastname: 'A', username: 'ana', sex: 'Female' };
const ben = { _id: 'ben', firstname: 'Ben', lastname: 'B', username: 'ben', sex: 'Male' };

describe('the home page', () => {
    const { reviewYear, achievedAt, changesAmong, latestOf } = load('pages/home/home.ts');
    const race = (id, ...results) => ({ _id: id, racename: id, results });
    const earned = (name, value) => ({ name, value });

    test('the year in review shows from November 1 to January 15', () => {
        const at = (...day) => reviewYear(new Date(...day));
        expect(at(2027, 9, 31)).toBeNull();
        expect(at(2027, 10, 1)).toBe(2027);
        expect(at(2027, 11, 31)).toBe(2027);
        expect(at(2028, 0, 15)).toBe(2027);
        expect(at(2028, 0, 16)).toBeNull();
    });

    test('an achievement has its badge, and several at once have one of their own', () => {
        const [pb, count, long, several] = achievedAt([race('r',
            { members: [ana], achievements: [earned('pb', { time: 1 })] },
            { members: [ben], achievements: [earned('raceCount', { raceCount: 50 })] },
            { members: [ben], achievements: [earned('raceCount', { raceCount: 100 })] },
            { members: [ana], achievements: [earned('teamRecord', { categories: ['Open', 'Master'] }), earned('pb', {})] })]);
        expect(pb).toMatchObject({ member: ana, badge: { icon: '🧨', label: 'Personal Best' } });
        expect(count.badge).toEqual({ icon: '50', name: 'feed-icon-racecount raceCountBox', label: 'Race Count' });
        expect(long.badge.name).toContain('feed-icon-racecount-long');
        expect(several.badge.label).toBe('Multiple Achievements');
        expect(several.feats.map(feat => feat.category)).toEqual(['Open and Master', '']);
    });

    test('relays, birthdays and older races have no achievement', () => {
        expect(achievedAt([race('r',
            { members: [ana, ben], achievements: [earned('pb', {})] },
            { members: [ana], achievements: [earned('birthday', {})] },
            { members: [ana] })])).toEqual([]);
        const many = Array.from({ length: 30 }, (_, i) => race('r' + i, { members: [ana], achievements: [earned('pb', {})] }));
        expect(achievedAt(many)).toHaveLength(25);
    });

    test('who joined, came back and left in the last 60 days, latest first', () => {
        const now = new Date('2027-06-15T15:00:00Z');
        const changes = changesAmong([
            { ...ana, membershipDates: [{ start: '2027-06-01T00:00:00Z' }] },
            // The periods are not always in order
            { ...ben, membershipDates: [{ start: '2027-05-01T00:00:00Z', end: null }, { start: '2020-01-01T00:00:00Z', end: '2027-04-20T00:00:00Z' }] },
            { _id: 'old', membershipDates: [{ start: '2020-01-01T00:00:00Z', end: '2027-04-01T00:00:00Z' }] },
            { _id: 'none' }
        ], now);
        expect(changes.map(({ member, kind }) => [member._id, kind])).toEqual([['ana', 'joined'], ['ben', 'rejoined'], ['ben', 'left']]);
    });

    test('a member\'s latest result, in a relay too', () => {
        const races = [race('new', { _id: 1, members: [ben] }), race('relay', { _id: 2, members: [ben, ana] }), race('old', { _id: 3, members: [ana] })];
        expect(latestOf('ana', races)).toMatchObject({ race: { _id: 'relay' }, result: { _id: 2 } });
        expect(latestOf('nobody', races)).toBeNull();
    });
});

describe('on this day', () => {
    const { told, dayOf } = load('pages/home/moments.ts');
    const moment = (type, race, more) => ({ type, year: 2020, yearsAgo: 7, race: { _id: race, racename: race }, members: [ana], ...more });

    test('a record is named after its category, sex and distance', () => {
        const record = more => told(moment('record', 'r', { record: { racetypeName: '8k', categories: ['Master'], sex: 'Male', stillStands: true, ...more } })).recordName;
        expect(record()).toBe('masters men\'s 8k');
        expect(record({ categories: ['Open', 'Master'], sex: 'Female' })).toBe('women\'s 8k');
    });

    test('a win is overall, or the first of their sex, with the size of the field if known', () => {
        expect(told(moment('win', 'r', { yearsAgo: 1, result: { ranking: { overallrank: 1, overalltotal: 200, genderrank: 1, gendertotal: 90 } } })))
            .toMatchObject({ won: true, field: 200, among: 'runners', ago: 'A year ago' });
        expect(told(moment('win', 'r', { result: { ranking: { overallrank: 9, genderrank: 1, gendertotal: 90 } } })))
            .toMatchObject({ won: false, first: 'was the first woman', field: 90, among: 'women', ago: '7 years ago' });
        expect(told(moment('win', 'r', { members: [ana, ben], result: { ranking: { overallrank: 2, gendertotal: 90 } } })))
            .toMatchObject({ one: null, first: 'were first', field: null });
    });

    test('one moment by chance, the others by race', () => {
        const day = { win: [moment('win', 'a'), moment('win', 'b')], turnout: [moment('turnout', 'a', { members: undefined, teammates: 12 })], record: [] };
        const rolls = [0, 0.9], { headline, others, races } = dayOf(day, () => rolls.shift());
        expect(headline).toMatchObject({ type: 'win', race: { _id: 'b' } });
        expect(others).toBe(2);
        expect(races).toHaveLength(1);
        expect(races[0].moments.map(({ type }) => type)).toEqual(['win', 'turnout']);
        expect(dayOf({ record: [] })).toBeNull();
    });
});

describe('the runner on the podium', () => {
    const { choicesOf, lookOf, levelAt, hairFor, COLORS } = load('pages/tools/runner.ts');

    test('what was not chosen is random, and within what is offered', () => {
        const { male, female } = choicesOf({ female: { shorts: '#123456', hairStyle: 0 } });
        expect(male.shorts).toBe('random');
        expect(female).toMatchObject({ shorts: '#123456', skin: 'random' });
        const look = lookOf(female, 'female');
        expect(look.shorts).toBe('#123456');
        expect(look.style).toBe(hairFor('female')[0]);
        expect(COLORS.skin).toContain(look.skin);
        // A style there no longer is
        expect(hairFor('male')).toContain(lookOf({ ...male, hairStyle: 99 }, 'male').style);
    });

    test('the steps are the age grade classes', () => {
        expect([69.9, 70, 80, 90].map(levelAt)).toEqual(['local', 'regional', 'national', 'world']);
    });
});
