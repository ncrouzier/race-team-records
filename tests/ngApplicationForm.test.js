const loadNg = require('./support/ng');
const requirements = require('../config/teamRequirements');
const { applicationOf, daysFor, emptyApplicant, emptyRace, lacksLongRace, offered, problemsOf } = loadNg('forms/application-answers.ts');

const DISTANCES = [
    { _id: 'mile', name: '1 mile', surface: 'track', meters: 1609.34 }, { _id: '3k', name: '3000m', surface: 'track', meters: 3000 },
    { _id: '5r', name: '5k', surface: 'road', meters: 5000 }, { _id: '5t', name: '5000m', surface: 'track', meters: 5000 },
    { _id: '10k', name: '10k', surface: 'road', meters: 10000 }
];
// The standards as the server sends them, before and from January 1, 2027
const rulesOn = day => {
    const { minAgeGrade, minLong, longMeters } = requirements.standardForApplication(new Date(day));
    return { minAgeGrade, minLong, longMeters, commitment: requirements.minRaceCount, maxAgeDays: 365 };
};
const OLD = rulesOn('2026-12-30T12:00:00Z'), NEW = rulesOn('2027-01-02T12:00:00Z');
const DAYS = { oldest: '2026-06-16', today: '2027-06-15' };
const race = (racetype, change) => ({ ...emptyRace(), racename: 'Fern', racedate: '2027-05-01', racetype, time: '40:10', ...change });
const applicant = change => ({
    ...emptyApplicant(), firstname: ' Wren ', lastname: 'Applicant', email: ' wren@example.com ', sex: 'female', dateofbirth: '1988-06-15',
    motivation: 'To run', isClubMember: false, committedToRaces: false, ...change
});
const problems = (who, races, rules = NEW) => problemsOf(who, races, DISTANCES, rules, DAYS);

test('the standards of 2026 and 2027 reach the form', () => {
    expect([OLD.minAgeGrade, OLD.minLong, NEW.minAgeGrade, NEW.minLong]).toEqual([70, 0, 72, 1]);
});

describe('daysFor', () => {
    test('today is the visitor\'s, and the oldest day is one the server takes', () => {
        for (const now of [new Date(2027, 5, 15, 9), new Date(2027, 5, 15, 21, 30), new Date(2027, 0, 1, 0, 5)]) {
            const { oldest, today } = daysFor(365, now), limit = now.getTime() - 365 * 86400000;
            expect(new Date(oldest).getTime()).toBeGreaterThanOrEqual(limit);
            expect(new Date(oldest).getTime() - 86400000).toBeLessThan(limit);
            expect(Number(today.slice(8))).toBe(now.getDate());
        }
    });
});

test('the distance of the other race is not offered, whatever the surface', () => {
    expect(offered(DISTANCES, race('5r')).map(({ _id }) => _id)).toEqual(['mile', '3k', '10k']);
    expect(offered(DISTANCES, race(''))).toBe(DISTANCES);
});

test('one race of 5k or longer, from 2027 on', () => {
    expect(lacksLongRace([race('mile'), race('3k')], DISTANCES, NEW)).toBe(true);
    expect(lacksLongRace([race('mile'), race('3k')], DISTANCES, OLD)).toBe(false);
    expect(lacksLongRace([race('mile'), race('5t')], DISTANCES, NEW)).toBe(false);
    expect(lacksLongRace([race('mile'), race('')], DISTANCES, NEW)).toBe(false);
});

describe('problemsOf', () => {
    test('a complete application, "no" to both questions included', () => {
        expect(problems(applicant(), [race('mile'), race('10k')])).toEqual({});
    });

    test('an empty one: every field that is needed', () => {
        expect(Object.keys(problems(emptyApplicant(), [emptyRace(), emptyRace()])).sort()).toEqual([
            'clubmember', 'committed', 'dob', 'email', 'firstname', 'lastname', 'motivation',
            'racedate-0', 'racedate-1', 'racename-0', 'racename-1', 'racetype-0', 'racetype-1', 'sex', 'time-0', 'time-1'
        ]);
    });

    test('dates, times, distances and emails', () => {
        const wrong = (change, field) => problems(applicant(), [race('mile', change), race('10k')])[field];
        expect(wrong({ racedate: '2026-06-15' }, 'racedate-0')).toBe('Must be within the last 365 days.');
        expect(wrong({ racedate: DAYS.oldest }, 'racedate-0')).toBeUndefined();
        expect(wrong({ racedate: DAYS.today }, 'racedate-0')).toBeUndefined();
        expect(wrong({ racedate: '2027-06-16' }, 'racedate-0')).toBe('Can\'t be in the future.');
        for (const time of ['42', '11:75', '1:60:00', '0:00']) expect(wrong({ time }, 'time-0')).toMatch('valid finish time');
        expect(Object.keys(problems(applicant(), [race('mile'), race('3k')]))).toEqual(['racetype-0', 'racetype-1']);
        expect(problems(applicant(), [race('mile'), race('3k')], OLD)).toEqual({});
        for (const email of ['wren', 'wren@example', 'a b@c.de']) expect(problems(applicant({ email }), [race('mile'), race('10k')])).toHaveProperty('email');
    });
});

test('what is sent', () => {
    expect(applicationOf(applicant(), [race('mile', { time: '5:40', link: ' results.example.com ' }), race('10k', { time: '1:00:00' })])).toEqual({
        firstname: 'Wren', lastname: 'Applicant', email: 'wren@example.com', sex: 'female', dateofbirth: '1988-06-15',
        motivation: 'To run', isClubMember: false, committedToRaces: false,
        races: [{ racename: 'Fern', racedate: '2027-05-01', racetype_id: 'mile', timeCentiseconds: 34000, resultlink: 'results.example.com' },
            { racename: 'Fern', racedate: '2027-05-01', racetype_id: '10k', timeCentiseconds: 360000, resultlink: '' }]
    });
});
