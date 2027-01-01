// The apply form offers the distances today's age grading tables cover, not
// every race type marked as age graded.
const service = require('../app/service');
const RaceType = require('../app/models/racetype');
const { start, quiet } = require('./support/routes');

let site;
beforeAll(async () => { site = await start(); });
afterAll(() => site.stop());
beforeEach(() => quiet());
afterEach(() => jest.restoreAllMocks());

test('a distance the current table dropped is left out', async () => {
    const types = [['1 mile', 'track', 1609.34], ['2 miles', 'track', 3218.69], ['5k', 'road', 5000], ['10k', 'trail', 10000]]
        .map(([name, surface, meters], i) => ({ _id: 'type' + i, name, surface, meters }));
    jest.spyOn(RaceType, 'find').mockReturnValue({ sort() { return this; }, select() { return this; }, lean: async () => types });
    jest.spyOn(service, 'getAgeGrading').mockImplementation(async (sex, age, surface) =>
        ({ track: { '1 mile': 250 }, road: { '5k': 900 } })[surface] || null);

    const { text: page } = await site.send('GET', '/apply');
    expect(page).toContain('1 mile');
    expect(page).toContain('type2');
    expect(page).not.toContain('2 miles');
    expect(page).not.toContain('type3');
    // (today's table, not that of an older race)
    service.getAgeGrading.mock.calls.forEach(([, , , date]) => expect(Date.now() - date).toBeLessThan(60000));
});
