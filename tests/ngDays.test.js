// The days of the pages moved to Angular (ng/shared/days.ts): the calendar,
// and dates that must never move by one
const days = require('./support/ng')('shared/days.ts');

describe('days', () => {
    test('a stored date is the day it stands for, and goes back as it came', () => {
        for (const stored of ['2027-06-15T00:00:00.000Z', '2027-01-01T00:00:00.000Z', '2028-02-29T00:00:00.000Z']) {
            expect(days.midnight(days.dayOf(stored))).toBe(stored);
        }
        // Older ones have a time of day too
        expect(days.dayOf('2019-03-10T23:59:59.000Z')).toBe('2019-03-10');
        expect(days.dayOf(new Date('2027-06-15T00:00:00.000Z'))).toBe('2027-06-15');
        for (const none of [null, undefined, '', 'not a date']) expect(days.dayOf(none)).toBeNull();
    });

    test('today is by the calendar on the wall', () => {
        expect(days.today(new Date(2027, 5, 15, 23, 59))).toBe('2027-06-15');
        expect(days.today(new Date(2027, 0, 1, 0, 0))).toBe('2027-01-01');
    });

    test('only days that exist, written in full, are taken', () => {
        expect(days.parseDay(' 2028-02-29 ')).toBe('2028-02-29');
        for (const wrong of ['2027-02-29', '2027-04-31', '2027-13-01', '2027-00-10', '2027-6-1', '27-06-01', '06/01/2027', '2027-06', '']) {
            expect(days.parseDay(wrong)).toBeNull();
        }
    });

    test('moving by days crosses months, years and the clock changes', () => {
        expect(days.addDays('2027-03-14', 1)).toBe('2027-03-15');
        expect(days.addDays('2027-11-07', 1)).toBe('2027-11-08');
        expect(days.addDays('2027-12-31', 1)).toBe('2028-01-01');
        expect(days.addDays('2028-03-01', -1)).toBe('2028-02-29');
        let day = '2027-01-01';
        for (let i = 0; i < 365; i++) day = days.addDays(day, 1);
        expect(day).toBe('2028-01-01');
    });

    test('moving by months keeps the date when the month has it', () => {
        expect(days.addMonths('2027-01-31', 1)).toBe('2027-02-28');
        expect(days.addMonths('2027-01-15', -1)).toBe('2026-12-15');
        expect(days.addMonths('2028-02-29', 12)).toBe('2029-02-28');
        expect(days.addMonths('2027-06-15', -30)).toBe('2024-12-15');
    });

    test('a month is six weeks from a Sunday', () => {
        const june = days.weeksOf('2027-06-15');
        expect(june.map(week => week.length)).toEqual([7, 7, 7, 7, 7, 7]);
        expect([june[0][0], june[5][6]]).toEqual(['2027-05-30', '2027-07-10']);
        expect(days.weeksOf('2027-08-20')[0][0]).toBe('2027-08-01');   // starts on a Sunday
    });

    test('weeks are numbered as ISO 8601 does', () => {
        for (const [day, week] of [['2027-06-03', 22], ['2027-01-01', 53], ['2027-01-04', 1], ['2026-12-31', 53], ['2024-12-30', 1], ['2025-12-28', 52]]) {
            expect([day, days.weekNumber(day)]).toEqual([day, week]);
        }
    });
});
