const loadNg = require('./support/ng');
const { MANUAL, NONE, answersOf, gradeText, noAnswers, payloadOf, problemOf, resultLabel, sentLabel } = loadNg('forms/sign-up-answers.ts');
const { timeOf } = loadNg('forms/typed.ts');

const manual = change => ({ ...noAnswers(), picked: MANUAL, racename: 'Fern 10K', racedate: '2027-04-04', time: '40:10', ...change });

describe('timeOf', () => {
    test.each([
        ['42:30', 255000], [' 1:25:00 ', 510000], ['4:05.5', 24550],
        // Not a time, or not a clear one
        ['', null], ['42', null], ['1:75', null], ['1:61:00', null], ['40:', null], ['0:00', null], ['-1:00', null], ['fast', null], ['1:2:3:4', null]
    ])('%j is %j', (text, hundredths) => expect(timeOf(text)).toBe(hundredths));
});

describe('a race sign-up', () => {
    test('what is wrong, one thing at a time', () => {
        expect(problemOf(noAnswers())).toMatch('select or enter a recent race result');
        expect(problemOf(manual({ racename: ' ' }))).toMatch('race name');
        expect(problemOf(manual({ racedate: '' }))).toMatch('race date');
        expect(problemOf(manual({ time: '40' }))).toMatch('valid time');
        expect(problemOf(manual({ projected: 'soon' }))).toMatch('Projected time');
        for (const good of [manual(), manual({ projected: ' ' }), { ...noAnswers(), picked: NONE }, { ...noAnswers(), picked: 'r1', projected: '1:28:30' }]) expect(problemOf(good)).toBe('');
    });

    test('what is sent for each kind of result', () => {
        expect(payloadOf(manual({ projected: '1:28:30', comments: 'Hi' }))).toEqual({
            projectedTimeCentiseconds: 531000, comments: 'Hi', manualResult: { racename: 'Fern 10K', racedate: '2027-04-04', time: 241000 }
        });
        expect(payloadOf({ ...noAnswers(), picked: 'r1' })).toEqual({ projectedTimeCentiseconds: null, comments: '', recentResultId: 'r1' });
        expect(payloadOf({ ...noAnswers(), picked: NONE })).toEqual({ projectedTimeCentiseconds: null, comments: '' });
    });

    test('a response comes back as it was typed', () => {
        const race = { racename: 'Fern 10K', racedate: '2027-04-04T00:00:00.000Z' };
        expect(answersOf({ recentResult: { isManual: true, race, time: 241000 }, projectedTimeCentiseconds: 531000, comments: 'Hi' }))
            .toEqual(manual({ projected: '1:28:30', comments: 'Hi' }));
        expect(answersOf({ recentResult: { _id: 'r1', race, time: 241000 } }).picked).toBe('r1');
        // Nothing projected stays empty: a dash there could not be sent again
        const none = answersOf({ recentResult: null, projectedTimeCentiseconds: null });
        expect(none).toEqual({ ...noAnswers(), picked: NONE });
        expect(problemOf(none)).toBe('');
    });

    test('how a result is shown', () => {
        const result = { time: 241000, agegrade: 71.2, race: { racename: 'Fern 10K', racedate: '2027-04-04T00:00:00.000Z' } };
        expect(resultLabel(result)).toBe('Fern 10K (Apr 4, 2027, 40:10, 71.20%)');
        expect(sentLabel(result)).toBe('Fern 10K — (40:10, 71.20%)');
        expect(resultLabel({ time: 241000, race: null })).toBe('Unknown race (40:10)');
        expect(sentLabel({ time: 241000, race: { racename: 'Fern 10K' } })).toBe('Fern 10K — (40:10)');
        expect([gradeText(null), gradeText(undefined), gradeText(70)]).toEqual(['—', '—', '70.00%']);
    });
});
