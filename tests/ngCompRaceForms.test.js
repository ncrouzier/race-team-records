// Who gets a race's free entries, and when a form closes, without a browser
const load = require('./support/ng');

describe('the deadline, by the clock in Washington DC', () => {
    const { easternDate, easternText, fromEastern } = load('pages/comp-race-forms/eastern.ts');

    test('there and back, summer and winter', () => {
        expect(fromEastern('2027-08-31T23:59')).toBe('2027-09-01T03:59:00.000Z');
        expect(fromEastern('2027-01-15T00:00')).toBe('2027-01-15T05:00:00.000Z');
        expect(easternText('2027-09-01T03:59:00.000Z')).toBe('2027-08-31T23:59');
        expect(easternText('2027-01-15T05:00:00.000Z')).toBe('2027-01-15T00:00');
    });
    test('within hours of a clock change', () => {
        // March 14, 2027, 2 am and November 7, 2027, 2 am
        for (const text of ['2027-03-13T23:00', '2027-03-14T01:30', '2027-03-14T03:30', '2027-11-06T22:00', '2027-11-07T03:00']) {
            expect(easternText(fromEastern(text))).toBe(text);
        }
    });
    test('no time, or half of one', () => {
        expect(fromEastern('')).toBe(null);
        expect(fromEastern('2027-08')).toBe(null);
    });
    test('in words', () => {
        expect(easternDate('2027-09-01T03:59:00.000Z')).toBe('Aug 31, 2027, 11:59 PM EDT');
    });
});

describe('responses', () => {
    const { byColumn, byMethod, clockText, difference, emailsOf, found, slotsOf } = load('pages/comp-race-forms/responses.ts');
    const person = (name, sex, agegrade, projectedAgeGrade) => ({
        _id: name, member: { firstname: name, lastname: 'R', username: name, sex }, user: { username: name, email: name + '@example.com' },
        recentResult: { agegrade, race: { racename: 'Riverbend 5K' } }, projectedAgeGrade
    });
    const people = [person('ann', 'Female', 70, 80), person('bob', 'Male', 80, 72), person('cat', 'F', 75, 70), person('dan', 'M', 60, null)];
    const names = responses => responses.map(({ _id }) => _id).join(' ');
    const slots = places => [...slotsOf(people, places)].map(([{ _id }, slot]) => _id + ':' + slot).sort().join(' ');

    test('comps first, then discounts among those left', () => {
        expect(slots({ numComps: 1, numDiscounts: 2 })).toBe('ann:comp bob:discount cat:discount dan:cut');
        expect(slots({ splitCompsByGender: true, numCompsMale: 1, numCompsFemale: 1, numDiscounts: 1 })).toBe('ann:comp bob:comp cat:discount dan:cut');
        expect(slots({ numComps: 1, splitDiscountsByGender: true, numDiscountsMale: 1 })).toBe('ann:comp bob:discount cat:cut dan:cut');
        expect(slots({ splitCompsByGender: true, numComps: 3 })).toBe('');
    });
    test('orders', () => {
        expect(names(byMethod(people, 'recentAg', 1))).toBe('bob cat ann dan');
        expect(names(byMethod(people, 'blendEqual', 1))).toBe('ann bob cat dan');
        expect(names(byMethod(people, 'blendWeighted', 1))).toBe('bob ann cat dan');
        expect(names(byMethod(people, 'name', 1))).toBe('ann bob cat dan');
        expect(names(byColumn(people, 'recentAg', 1))).toBe('dan ann cat bob');
        expect(names(byMethod(people, 'random', 0.3))).toBe(names(byMethod(people, 'random', 0.3)));
        const orders = new Set(Array.from({ length: 20 }, (_, i) => names(byMethod(people, 'random', (i + 1) / 21))));
        expect(orders.size).toBeGreaterThan(3);
    });
    test('emails of a part of the comps', () => {
        const emails = group => emailsOf(group, people, { numComps: 3 }).map(email => email.split('@')[0]).join(' ');
        expect(['comp', 'comp-first', 'comp-second', 'comp-third1', 'comp-third2', 'comp-third3', 'cut'].map(emails))
            .toEqual(['ann bob cat', 'ann bob', 'cat', 'ann', 'bob', 'cat', 'dan']);
        expect(emailsOf('comp-male', people, { splitCompsByGender: true, numCompsMale: 2 })).toHaveLength(2);
    });
    test('searched by name or race', () => {
        expect(found(people[0], ' ANN r ')).toBe(true);
        expect(found(people[0], 'river')).toBe(true);
        expect(found(people[0], 'bob')).toBe(false);
    });
    test('times and differences', () => {
        expect([null, 0, 121599, 366100, -4000].map(clockText)).toEqual(['—', '0:00', '20:15', '1:01:01', '0:40']);
        expect(difference(71.23, 75.55)).toBe(4.3);
        expect(difference(null, 75)).toBe(null);
    });
});
