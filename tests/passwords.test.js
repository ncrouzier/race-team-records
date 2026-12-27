// Passwords saved by bcryptjs 2 (they start with $2a$) still log in with
// bcryptjs 3, which writes $2b$.
const User = require('../app/models/user');

const SAVED_BY_VERSION_2 = '$2a$08$quMd6tt38a4OBS54uqcze.YjzKYXgFWiT4gKQ20ZWCRNX84MYQKAe';

describe('passwords', () => {
    test('one saved by the previous version still works', async () => {
        const user = new User({ password: SAVED_BY_VERSION_2 });
        expect(await user.validPassword('Harvest moon 5k')).toBe(true);
        expect(await user.validPassword('harvest moon 5k')).toBe(false);
    });

    test('a new one works, and only that one', async () => {
        const user = new User();
        user.password = await user.generateHash('Été à 72 %');
        expect(user.password).toMatch(/^\$2b\$10\$.{53}$/);
        expect(await user.validPassword('Été à 72 %')).toBe(true);
        expect(await user.validPassword('Ete a 72 %')).toBe(false);
    });
});
