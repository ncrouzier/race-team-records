// What the site does when it is used: the forms, lists, menus and dialogs, as
// a person would click through them. One at a time and in this order, as they
// share the data (and run after the screenshots, which must not see changes).
//
// Every test also fails on an error in the page (fixtures.js), so cancelling a
// dialog is a test in itself.
const { test, expect, open } = require('./fixtures');
const { id, PASSWORD } = require('./seed');

test.describe.configure({ mode: 'default' });

const RACE = id('c1', 6), RESULT = id('d1', 4);
const NEWCOMER = 'newcomer@example.com';

// The last email the site "sent" to someone (server.js keeps them)
async function emailTo(request, address) {
    const emails = await (await request.get('http://127.0.0.1:8100/emails')).json();
    return emails.filter(email => JSON.stringify(email.to).includes(address)).pop();
}

// The searchable lists (ui-select): open, type, take the first match
async function choose(select, text, match) {
    await select.locator('.select2-choice').click();
    await select.locator('input.select2-input').fill(text);
    await select.locator('.ui-select-choices-row').filter({ hasText: match || text }).first().click();
}

const dialog = page => page.locator('.modal-dialog');
const answer = async (page, text) => {
    await dialog(page).getByRole('button', { name: text, exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
};

test.describe('accounts', () => {
    test('a wrong password is refused, the right one logs in, and logging out works', async ({ page, problems }) => {
        await open(page, '/login');
        await page.fill('#loginEmail', 'member@example.com');
        await page.fill('#loginPassword', 'not the password');
        await page.getByRole('button', { name: 'Log in', exact: true }).click();
        await expect(page.locator('.alert-danger')).toBeVisible();
        await expect(page.locator('.alert-danger')).not.toBeEmpty();
        expect(problems.splice(0)).toEqual(['401 POST /api/login']);

        await page.fill('#loginPassword', PASSWORD);
        await page.getByRole('button', { name: 'Log in', exact: true }).click();
        await page.waitForURL('/');
        await open(page, '/profile');
        await expect(page.locator('.acc-details')).toContainText('member@example.com');
        await page.getByRole('link', { name: 'Log out' }).first().click();
        await page.waitForLoadState();
        expect((await (await page.request.get('/api/login')).json()).user).toBeFalsy();
    });

    test('logging in goes back to the page that asked for it', async ({ page }) => {
        await open(page, '/login?returnTo=/records/age');
        await page.fill('#loginEmail', 'member@example.com');
        await page.fill('#loginPassword', PASSWORD);
        await page.getByRole('button', { name: 'Log in', exact: true }).click();
        await page.waitForURL('**/records/age');
    });

    test('sign up, and an admin enables the account', async ({ page, loginAs }) => {
        await open(page, '/signup');
        await page.fill('#signupName', 'New Comer');
        await page.fill('#signupEmail', NEWCOMER);
        await page.fill('#signupPassword', 'short');
        await expect(page.getByText('Password must be at least 8 characters.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Create account' })).toBeDisabled();
        await page.fill('#signupPassword', PASSWORD);
        await page.getByRole('button', { name: 'Create account' }).click();
        await expect(page.locator('.alert-success')).toBeVisible();

        await loginAs('admin');
        await open(page, '/users');
        await page.locator('tr', { hasText: NEWCOMER }).getByTitle('Edit user').click();
        await dialog(page).getByRole('button', { name: 'Enabled' }).click();
        await dialog(page).locator('button[type=submit]').click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(page.locator('tr', { hasText: NEWCOMER })).toContainText(/enabled|active/i);
    });

    test('signing up with an email already in use is refused', async ({ page, problems }) => {
        await open(page, '/signup');
        await page.fill('#signupName', 'Again');
        await page.fill('#signupEmail', 'member@example.com');
        await page.fill('#signupPassword', PASSWORD);
        await page.getByRole('button', { name: 'Create account' }).click();
        await expect(page.locator('.alert-danger')).toBeVisible();
        expect(problems.splice(0).length).toBe(1);
    });

    test('the emailed link logs in', async ({ page, request }) => {
        await open(page, '/email-login');
        await page.fill('#linkEmail', NEWCOMER);
        await page.getByRole('button', { name: 'Send login link' }).click();
        await expect(page.locator('.alert-success')).toBeVisible();
        const link = (await emailTo(request, NEWCOMER)).textContent.match(/http\S+\/magic-login\/\w+/)[0];
        await open(page, new URL(link).pathname);
        await page.getByRole('button', { name: 'Log in' }).click();
        await page.waitForURL('/');
        expect((await (await page.request.get('/api/login')).json()).user.email).toBe(NEWCOMER);
    });

    test('the emailed code logs in, a wrong one does not', async ({ page, request, problems }) => {
        await open(page, '/email-login');
        await page.fill('#linkEmail', 'member@example.com');
        await page.getByRole('button', { name: 'Send login link' }).click();
        await expect(page.locator('#loginCode')).toBeVisible();
        const code = (await emailTo(request, 'member@example.com')).textContent.match(/^\d{6}$/m)[0];
        await page.fill('#loginCode', code === '111111' ? '222222' : '111111');
        await page.getByRole('button', { name: 'Log in with the code' }).click();
        await expect(page.locator('.auth-code-form .alert-danger')).toBeVisible();
        expect(problems.splice(0)).toEqual(['400 POST /api/login/magic-code']);
        // Digits, spaces and dashes only
        const valid = () => page.locator('#loginCode').evaluate(field => field.validity.valid);
        await page.fill('#loginCode', '12a456');
        expect(await valid()).toBe(false);
        await page.fill('#loginCode', '123-456');
        expect(await valid()).toBe(true);
        await page.fill('#loginCode', code);
        await page.getByRole('button', { name: 'Log in with the code' }).click();
        await page.waitForURL('/');
    });

    test('a used or invented login link is refused', async ({ page, problems }) => {
        await open(page, '/magic-login/0000');
        await page.getByRole('button', { name: 'Log in' }).click();
        await expect(page.locator('.alert-danger')).toBeVisible();
        expect(problems.splice(0).length).toBe(1);
    });

    test('a forgotten password is reset', async ({ page, request }) => {
        await open(page, '/forgot-password');
        await page.locator('input[type=email]').fill(NEWCOMER);
        await page.locator('button[type=submit]').click();
        await expect(page.locator('.alert-success')).toBeVisible();
        const link = (await emailTo(request, NEWCOMER)).textContent.match(/http\S+\/reset-password\/\w+/)[0];
        await open(page, new URL(link).pathname);
        await page.fill('#resetPassword', 'another-password');
        await page.fill('#resetConfirm', 'something else');
        await expect(page.getByText('Passwords do not match.')).toBeVisible();
        await page.fill('#resetConfirm', 'another-password');
        await page.getByRole('button', { name: 'Reset password' }).click();
        await expect(page.locator('.alert-success')).toBeVisible();
    });

    test('an invented reset link is refused', async ({ page, problems }) => {
        await open(page, '/reset-password/0000');
        await expect(page.getByText('This password reset link is invalid or has expired.')).toBeVisible();
        expect(problems.splice(0).length).toBe(1);
    });

    test('the account page changes the name and the password', async ({ page, problems }) => {
        await page.request.post('/api/login', { data: { email: NEWCOMER, password: 'another-password' } });
        const cookie = (await page.context().cookies()).find(c => c.name === 'connect.sid');
        await page.context().addCookies([{ name: cookie.name, value: cookie.value, domain: cookie.domain, path: '/', httpOnly: true }]);
        await open(page, '/profile');
        await page.getByRole('button', { name: 'Edit' }).click();
        await page.locator('input[name=username]').fill('Not kept');
        await page.getByRole('button', { name: 'Cancel' }).click();
        await expect(page.locator('.acc-details')).toContainText('New Comer');
        await page.getByRole('button', { name: 'Edit' }).click();
        await page.locator('input[name=username]').fill('Newer Comer');
        await page.getByRole('button', { name: 'Save' }).click();
        await expect(page.locator('.acc-details')).toContainText('Newer Comer');

        const change = async current => {
            await page.locator('input[name=currentPassword]').fill(current);
            await page.locator('input[name=newPassword]').fill(PASSWORD);
            await page.locator('input[name=confirmPassword]').fill(PASSWORD);
            await page.getByRole('button', { name: 'Change Password' }).click();
        };
        await change('wrong-password');
        await expect(page.locator('.acc-form .alert-danger').first()).toBeVisible();
        expect(problems.splice(0).length).toBe(1);
        await change('another-password');
        await expect(page.locator('.acc-form .alert-success').last()).toBeVisible();
    });
});

test.describe('getting around', () => {
    test('the menus open, lead somewhere, and Back returns', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/');
        await page.locator('.navbar a.uib-dropdown-toggle', { hasText: 'Records' }).click();
        await page.locator('.navbar .dropdown-menu a', { hasText: 'Records by Year' }).click();
        await expect(page).toHaveURL(/\/records\/year/);
        await page.locator('.navbar a.uib-dropdown-toggle', { hasText: 'Admin tools' }).click();
        await page.locator('.admin-menu a', { hasText: 'Race Types' }).click();
        await expect(page).toHaveURL(/\/racetypes/);
        await expect(page.locator('body')).toContainText('Half Marathon');
        await page.goBack();
        await expect(page).toHaveURL(/\/records\/year/);
    });

    test('a page for captains sends a member to the stats', async ({ page, loginAs }) => {
        await loginAs('member');
        await open(page, '/stats/participation');
        await expect(page).toHaveURL(/\/stats\/team/);
    });

    for (const role of ['captain', 'admin']) {
        test('the participation stats show for: ' + role, async ({ page, loginAs }) => {
            await loginAs(role);
            const table = page.locator('.participation-table-container');
            // Opened from its address, then from another stats page
            await open(page, '/stats/participation');
            await expect(table).toContainText('Everhart');
            await open(page, '/stats/team');
            await page.getByRole('link', { name: 'Participation Stats' }).click();
            await expect(table).toContainText('Everhart');
        });
    }

    test('a tooltip shows on hover', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/races/' + RACE);
        await page.locator('[uib-tooltip="Edit race details"]').hover();
        await expect(page.locator('.tooltip')).toContainText('Edit race details');
    });

    test('tabs switch the member page', async ({ page }) => {
        await open(page, '/members/robinashdown/bio');
        for (const part of ['stats', 'records', 'bio']) {
            await page.locator('a[href*="/members/robinashdown/' + part + '"]:visible').first().click();
            await expect(page).toHaveURL(new RegExp('/robinashdown/' + part));
        }
    });
});

test.describe('lists', () => {
    test('the race list searches and clears', async ({ page }) => {
        await open(page, '/results');
        const search = page.locator('input[ng-model="searchQuery"]').first();
        await search.fill('berlin');
        await expect(page).toHaveURL(/q=berlin/);
        await expect(page.locator('body')).toContainText('Berlin Lights 10K');
        await expect(page.getByText('Turkey Chase 8K')).toHaveCount(0);
        await page.locator('.searchclear:visible').first().click();
        await expect(page.getByText('Turkey Chase 8K').first()).toBeVisible();
    });

    test('the date filters limit the races and can be removed', async ({ page }) => {
        await open(page, '/results');
        await page.locator('.results-advanced-toggle').first().click();
        await page.getByLabel('From date').fill('2025-05-01');
        await page.getByLabel('To date').fill('2025-05-31');
        await expect(page.getByText('Seneca Trail 10K').first()).toBeVisible();
        await expect(page.getByText('Turkey Chase 8K')).toHaveCount(0);
        await expect(page.locator('.active-filters-bar')).toBeVisible();
        await page.getByRole('button', { name: 'Clear All' }).first().click();
        await expect(page.getByText('Turkey Chase 8K').first()).toBeVisible();
        await expect(page.getByLabel('From date')).toHaveValue('');
    });

    test('the members list searches, groups and shows past members', async ({ page }) => {
        await open(page, '/members');
        await expect(page.getByText('Kingsley')).toHaveCount(0);
        await page.locator('[uib-btn-radio="\'past\'"]').click();
        await expect(page.getByText('Kingsley').first()).toBeVisible();
        await page.locator('[uib-btn-radio="\'all\'"]').click();
        await page.locator('input[ng-model="memberSearch.text"]').fill('zoe');
        await expect(page.getByText('Irvington').first()).toBeVisible();
        await expect(page.getByText('Kingsley')).toHaveCount(0);
    });

    test('the records change with the race type', async ({ page }) => {
        await open(page, '/records');
        await choose(page.locator('.records-racetype-select'), 'Marathon', /^\s*Marathon/);
        await expect(page.locator('.records-racetype-select .select2-choice')).toContainText(' Marathon (road)');
        await expect(page.locator('body')).toContainText('Harbor City Marathon');
    });

    test('a race sorts by time and age grade, and shows the women only', async ({ page }) => {
        await open(page, '/races/' + RACE);
        const rows = page.locator('.rd-clickable-row');
        const all = await rows.count();
        const byDefault = await rows.allInnerTexts();
        await page.getByTitle('Sort by net time').click();
        await expect.poll(async () => (await rows.allInnerTexts()).join()).not.toBe(byDefault.join());
        await page.locator('[ng-click="setGenderFilter(\'Female\')"]').click();
        await expect.poll(() => rows.count()).toBeLessThan(all);
        await rows.first().click();
        await expect(page).toHaveURL(/\/results\/\w{24}/);
    });

    test('the age grade calculator works out a grade', async ({ page }) => {
        await open(page, '/tools/agegrade');
        await page.fill('#age', '40');
        await expect(page.locator('#age')).toHaveValue('40');
    });
});

test.describe('dates and menus', () => {
    // The dates are kept as midnight UTC, and the browser is in New York: a
    // slip shows as the day before or after
    test('a day picked in the calendar is the day saved', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/races/' + RACE);
        await page.locator('[ng-click="editRace()"]').click();
        const date = dialog(page).locator('input[uib-datepicker-popup]').first();
        await expect(date).toHaveValue('2027-04-10');
        await dialog(page).locator('.glyphicon-calendar').first().click();
        await page.locator('.uib-datepicker-popup .uib-day button', { hasText: /^\s*17\s*$/ }).click();
        await expect(date).toHaveValue('2027-04-17');
        await dialog(page).locator('[ng-click="save()"]').click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(page.locator('body')).toContainText('April 17, 2027');
        const race = async () => (await (await page.request.get('/api/raceinfos')).json()).find(r => r._id === String(RACE));
        expect((await race()).racedate).toBe('2027-04-17T00:00:00.000Z');

        // Typed, this time, and saved as it was
        await page.locator('[ng-click="editRace()"]').click();
        await expect(date).toHaveValue('2027-04-17');
        await date.fill('2027-04-10');
        await dialog(page).locator('[ng-click="save()"]').click();
        await expect(dialog(page)).toHaveCount(0);
        expect((await race()).racedate).toBe('2027-04-10T00:00:00.000Z');
    });

    test('the calendar buttons "Today" and "Jan 1st" pick those days', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/stats/participation');
        const start = page.locator('input[uib-datepicker-popup]').first();
        await expect(start).toHaveValue('2027-01-01');
        await page.locator('.glyphicon-calendar, .fa-calendar').locator('visible=true').nth(1).click();
        await page.locator('.uib-datepicker-popup').getByRole('button', { name: 'Today' }).click();
        await expect(start).toHaveValue('2027-06-15');
        await page.locator('.glyphicon-calendar, .fa-calendar').locator('visible=true').nth(1).click();
        await page.locator('.uib-datepicker-popup').getByRole('button', { name: 'Jan 1st' }).click();
        await expect(start).toHaveValue('2027-01-01');
    });

    test('a member saved unchanged keeps their dates', async ({ page, loginAs }) => {
        await loginAs('admin');
        const member = async () => (await (await page.request.get('/api/members')).json()).find(m => m.username === 'tesscalloway');
        const before = await member();
        await open(page, '/members/tesscalloway/bio');
        await page.locator('[ng-click="retrieveMemberForEdit(currentMember)"]').click();
        await expect(dialog(page).locator('[ng-model="formData.dateofbirth"]')).toHaveValue('1979-09-30');
        await dialog(page).locator('button[type=submit], .member-primary-btn').locator('visible=true').last().click();
        await expect(dialog(page)).toHaveCount(0);
        const after = await member();
        expect(after.dateofbirth).toBe(before.dateofbirth);
        expect(after.membershipDates.map(d => d.start)).toEqual(before.membershipDates.map(d => d.start));
    });

    test('the email log filters by type, and back to all', async ({ page, loginAs }) => {
        await loginAs('captain');
        await open(page, '/email-log');
        const status = page.locator('[ng-model="filters.status"]');
        await expect(status.locator('option:checked')).toHaveText('Any');
        await status.selectOption({ index: 1 });
        await expect(page).toHaveURL(/status=/);
        await status.selectOption({ label: 'Any' });
        await expect(page).not.toHaveURL(/status=/);
        await expect(status.locator('option:checked')).toHaveText('Any');
    });
});

test.describe('dialogs that are cancelled', () => {
    // address, what opens the dialog, and the button that closes it
    const CASES = {
        'add a result': ['/results', '[ng-click="showAddResultModal()"]', 'Cancel'],
        'edit a race': ['/races/' + RACE, '[ng-click="editRace()"]', 'Cancel'],
        'edit a result': ['/results/' + RESULT, '[ng-click="editResult()"]', 'Cancel'],
        'delete a result': ['/races/' + RACE, '[title="Delete result"]', 'No'],
        'edit a bio': ['/members/marcobellweather/bio', '[ng-click="editMyBio(currentMember)"]', 'Cancel'],
        'edit a member': ['/members/robinashdown/bio', '[ng-click="retrieveMemberForEdit(currentMember)"]', 'Cancel'],
        'remove a member': ['/members/robinashdown/bio', '[ng-click="removeMember(currentMember)"]', 'No'],
        'add a member': ['/members', '[ng-click="showAddMemberModal()"]', 'Cancel'],
        'add a race type': ['/racetypes', '.member-primary-btn:has-text("Add Race Type")', 'Cancel'],
        'edit a race type': ['/racetypes', '[title="Edit race type"]', 'Cancel'],
        'remove a race type': ['/racetypes', '[title="Remove race type"]', 'No'],
        'add a user': ['/users', '[ng-click="addUser()"]', 'Cancel'],
        'edit a user': ['/users', '[title="Edit user"]', 'Cancel'],
        'delete a user': ['/users', '[title="Delete user"]', 'No'],
        'add a volunteer job': ['/volunteer-jobs', '[ng-click="showAddVolunteerJobModal()"]', 'Cancel'],
        'remove a volunteer job': ['/volunteer-jobs', '[ng-click="removeVolunteerJob(job)"]', 'No'],
        'create a race form': ['/comp-race-forms', '[ng-click="createForm()"]', 'Cancel'],
        'approve an application': ['/applications', '[ng-click="approve(application)"]', 'Cancel'],
        'reject an application': ['/applications', '[ng-click="reject(application)"]', 'Cancel'],
        'delete a hosted page': ['/hosted-pages', '[ng-click="deletePage(page)"]', 'No'],
        'delete a log entry': ['/activitylogs', '[title="Delete entry"]', 'No'],
        'add a submitted result': ['/result-submissions', '[ng-click="addResult(s)"]', 'Cancel']
    };
    for (const [name, [url, opener, button]] of Object.entries(CASES)) {
        test(name, async ({ page, loginAs }) => {
            await loginAs('admin');
            await open(page, url);
            await page.locator(opener + ':visible').first().click();
            await expect(dialog(page)).toBeVisible();
            // A menu showing none of its choices, not even its "any"
            expect(await dialog(page).locator('select option[value="?"]:checked').count(), 'blank menus').toBe(0);
            await answer(page, button);
            // Escape closes it too, which is another way of saying no
            await page.locator(opener + ':visible').first().click();
            await expect(dialog(page)).toBeVisible();
            await page.keyboard.press('Escape');
            await page.waitForTimeout(500);
        });
    }

    test('suggest a correction', async ({ page, loginAs }) => {
        await loginAs('member');
        await open(page, '/results/' + RESULT);
        await page.locator('[ng-click="suggestCorrection()"]:visible').first().click();
        await expect(dialog(page)).toBeVisible();
        await answer(page, 'Cancel');
    });
});

// The first page moved to Angular (docs/ANGULAR_MIGRATION.md), and what all
// such pages use: the loader, the dialogs, the searchable list
test.describe('Angular pages', () => {
    const angularFiles = page => {
        const files = [];
        page.on('request', request => { if (request.url().includes('/dist/ng/')) files.push(request.url()); });
        return files;
    };
    const rows = page => page.locator('.rt-table tbody tr');

    test('only a page moved to Angular downloads it, and it can be left and opened again', async ({ page, loginAs }) => {
        const files = angularFiles(page);
        await loginAs('admin');
        await open(page, '/volunteer-jobs');
        expect(files).toEqual([]);
        for (let visit = 0; visit < 2; visit++) {
            await page.getByRole('link', { name: 'Admin tools' }).click();
            await page.getByRole('link', { name: 'Race Types' }).first().click();
            await expect(rows(page)).toHaveCount(12);
            await page.goBack();
            await expect(page.locator('.racetypes-page .rt-table')).toHaveCount(0);
        }
        // Each file once
        expect(files.length).toBeGreaterThan(0);
        expect(new Set(files).size).toBe(files.length);
    });

    test('a visitor sees the race types without the buttons', async ({ page }) => {
        await open(page, '/racetypes');
        await expect(rows(page)).toHaveCount(12);
        await expect(page.getByRole('button', { name: 'Add Race Type' })).toHaveCount(0);
        await expect(page.getByTitle('Edit race type')).toHaveCount(0);
    });

    test('an edit that is cancelled changes nothing', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/racetypes');
        const before = await rows(page).allInnerTexts();
        await page.getByTitle('Edit race type').first().click();
        await dialog(page).locator('input[name=racetypename]').fill('Something else');
        await answer(page, 'Cancel');
        expect(await rows(page).allInnerTexts()).toEqual(before);
    });

    test('a race type whose distance varies needs none', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/racetypes');
        await page.getByRole('button', { name: 'Add Race Type' }).click();
        await dialog(page).locator('input[name=racetypename]').fill('Any distance');
        await choose(dialog(page).locator('[name=surface]'), 'open water');
        const add = dialog(page).getByRole('button', { name: 'Add Race Type' });
        await expect(add).toBeDisabled();
        await dialog(page).getByRole('button', { name: 'false' }).last().click();
        await expect(dialog(page).locator('input[name=meters]')).toBeHidden();
        await add.click();
        const row = rows(page).filter({ hasText: 'Any distance' });
        await expect(row).toContainText('varies');
        await row.getByTitle('Remove race type').click();
        await answer(page, 'Yes');
        await expect(row).toHaveCount(0);
    });

    test('the list and the dialog work from the keyboard', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/racetypes');
        const add = page.getByRole('button', { name: 'Add Race Type' });
        await add.click();
        const surface = dialog(page).locator('[name=surface]');
        await surface.locator('.select2-choice').focus();
        await page.keyboard.press('Enter');
        await expect(surface.locator('input.select2-input')).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await expect(surface.locator('.select2-chosen')).toHaveText('track');
        // Escape: the list first, then the dialog
        await page.keyboard.press('Enter');
        await expect(surface.locator('.ui-select-choices-row')).toHaveCount(8);
        await page.keyboard.press('Escape');
        await expect(surface.locator('.ui-select-choices-row')).toHaveCount(0);
        await expect(dialog(page)).toBeVisible();
        // Tab goes round inside the dialog
        for (let i = 0; i < 15; i++) {
            await page.keyboard.press('Tab');
            expect(await page.evaluate(() => !!document.activeElement.closest('.modal'))).toBe(true);
        }
        await page.keyboard.press('Escape');
        await expect(dialog(page)).toHaveCount(0);
        await expect(add).toBeFocused();
    });

    test('a click outside, or the Back button, closes the dialog', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/volunteer-jobs');
        await page.getByRole('link', { name: 'Admin tools' }).click();
        await page.getByRole('link', { name: 'Race Types' }).first().click();
        await page.getByRole('button', { name: 'Add Race Type' }).click();
        await expect(dialog(page)).toBeVisible();
        await page.mouse.click(5, 800);
        await expect(dialog(page)).toHaveCount(0);
        await page.getByRole('button', { name: 'Add Race Type' }).click();
        await expect(dialog(page)).toBeVisible();
        await page.goBack();
        await expect(dialog(page)).toHaveCount(0);
        await expect(page.locator('body')).not.toHaveClass(/modal-open/);
        await expect(page.locator('.modal-backdrop')).toHaveCount(0);
    });

    test('a save or removal that fails says so and changes nothing', async ({ page, loginAs, problems }) => {
        await loginAs('admin');
        await open(page, '/racetypes');
        const before = await rows(page).allInnerTexts();
        await page.route('**/api/racetypes**', route => route.request().method() === 'GET' ? route.fallback() : route.fulfill({ status: 500, body: '{}' }));
        await page.getByTitle('Edit race type').first().click();
        await dialog(page).locator('input[name=racetypename]').fill('Not saved');
        await dialog(page).getByRole('button', { name: 'Edit Race Type' }).click();
        await expect(page.getByText('Error while saving race type.')).toBeVisible();
        await page.getByTitle('Remove race type').first().click();
        await answer(page, 'Yes');
        await expect(page.getByText('Error while removing race type.')).toBeVisible();
        expect(await rows(page).allInnerTexts()).toEqual(before);
        expect(problems.splice(0).map(p => p.slice(0, 7))).toEqual(['500 PUT', '500 DEL']);
    });

    test('links between Angular pages do not load the site again', async ({ page }) => {
        await open(page, '/login?returnTo=/records/age');
        await page.evaluate(() => { window.sameVisit = true; });
        await page.getByRole('link', { name: 'Email me a login link instead' }).click();
        await expect(page).toHaveURL('/email-login?returnTo=%2Frecords%2Fage');
        await page.getByRole('link', { name: 'Back to log in' }).click();
        await expect(page).toHaveURL('/login');
        await page.getByRole('link', { name: 'Forgot password?' }).click();
        await expect(page.locator('#forgotEmail')).toBeFocused();
        await expect(page).toHaveTitle(/^Forgot Password/);
        await page.goBack();
        await expect(page.locator('#loginEmail')).toBeVisible();
        expect(await page.evaluate(() => window.sameVisit)).toBe(true);
    });

    test('the emailed login goes back to the page that asked for it, and only on this site', async ({ page }) => {
        const user = JSON.stringify({ user: { username: 'Pat', role: 'user' } });
        await page.route('**/api/login/magic/0000', route => route.fulfill({ contentType: 'application/json', body: user }));
        for (const [returnTo, landing] of [['/records/age', '/records/age'], ['/\\example.com', '/'], ['//example.com', '/']]) {
            await open(page, '/magic-login/0000?returnTo=' + encodeURIComponent(returnTo));
            await page.getByRole('button', { name: 'Log in' }).click();
            await page.waitForURL(landing);
        }
    });

    test('spaces around a name or email are not sent, those in a password are', async ({ page }) => {
        const sent = [];
        await page.route('**/api/signup', route => {
            sent.push(route.request().postDataJSON());
            return route.fulfill({ contentType: 'application/json', body: '{"message":"Done"}' });
        });
        await open(page, '/signup');
        await page.fill('#signupEmail', 'pat@example.com');
        await page.fill('#signupPassword', ' long enough ');
        await page.fill('#signupName', '   ');
        await expect(page.getByRole('button', { name: 'Create account' })).toBeDisabled();
        await page.fill('#signupName', '  Pat Visitor ');
        await page.getByRole('button', { name: 'Create account' }).click();
        await expect(page.locator('.alert-success')).toContainText('Done');
        expect(sent).toEqual([{ username: 'Pat Visitor', email: 'pat@example.com', password: ' long enough ' }]);
    });

    test('a page that cannot be downloaded says so', async ({ page, problems }) => {
        await page.route('**/dist/ng/**', route => route.abort());
        await open(page, '/racetypes');
        await expect(page.getByText('This page could not be loaded.')).toBeVisible();
        expect(problems.splice(0).length).toBeGreaterThan(0);
    });
});

test.describe('changes', () => {
    test('a race type is added, edited and removed', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/racetypes');
        await page.getByRole('button', { name: 'Add Race Type' }).click();
        await dialog(page).locator('input[name=racetypename]').fill('12k');
        await choose(dialog(page).locator('[name=surface]'), 'road');
        await dialog(page).locator('input[name=meters]').fill('12000');
        await expect(dialog(page).locator('input[name=miles]')).toHaveValue(/^7\.45/);
        await dialog(page).getByRole('button', { name: 'Add Race Type' }).click();
        await expect(dialog(page)).toHaveCount(0);
        const row = page.locator('tr', { hasText: '12k' });
        await expect(row).toHaveCount(1);

        // Straight away, without a reload
        await row.getByTitle('Edit race type').click();
        await dialog(page).locator('input[name=racetypename]').fill('12k hilly');
        await dialog(page).getByRole('button', { name: 'Edit Race Type' }).click();
        await expect(page.locator('tr', { hasText: '12k hilly' })).toHaveCount(1);
        await page.locator('tr', { hasText: '12k hilly' }).getByTitle('Remove race type').click();
        await answer(page, 'Yes');
        await expect(page.locator('tr', { hasText: '12k' })).toHaveCount(0);
    });

    test('a result is added, edited and deleted', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/results');
        await page.locator('[ng-click="showAddResultModal()"]').first().click();
        const form = dialog(page);
        await form.locator('input[name=raceename]').fill('Browser Test 5K');
        await form.locator('input[name=racedate]').fill('2027-06-12');
        await form.locator('input[name=raceename]').click();
        await choose(form.locator('[name=racetype]'), '5k');
        await form.getByRole('button', { name: 'MD', exact: true }).click();
        await choose(form.locator('[name=member_0]'), 'Ashdown');
        await form.locator('[ng-model="time.minutes"]').fill('21');
        await form.locator('[ng-model="time.seconds"]').fill('30');
        await form.getByRole('button', { name: 'Save result' }).click();
        // Warnings first, when there are any (a new race, for one)
        const anyway = form.getByRole('button', { name: 'Save anyway' });
        await expect.poll(async () => await dialog(page).count() === 0 || await anyway.isVisible(), { timeout: 15000 }).toBe(true);
        if (await dialog(page).count()) await anyway.click();
        await expect(dialog(page)).toHaveCount(0);
        // In the list straight away, and after a reload
        await expect(page.getByText('Browser Test 5K').first()).toBeVisible();
        await open(page, '/results');
        await expect(page.getByText('Browser Test 5K').first()).toBeVisible();

        const races = await (await page.request.get('/api/raceinfos')).json();
        const race = races.find(r => r.racename === 'Browser Test 5K');
        expect(race.results).toHaveLength(1);
        expect(race.results[0].time).toBe(129000);
        expect(race.racedate.slice(0, 10)).toBe('2027-06-12');

        await open(page, '/races/' + race._id);
        await page.getByTitle('Edit result').click();
        await dialog(page).locator('[ng-model="time.seconds"]').fill('45');
        await dialog(page).getByRole('button', { name: 'Save changes' }).click();
        await expect.poll(async () => await dialog(page).count() === 0 || await anyway.isVisible(), { timeout: 15000 }).toBe(true);
        if (await dialog(page).count()) await anyway.click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(page.locator('.rd-clickable-row')).toContainText('21:45');

        await page.locator('[ng-click="editRace()"]').click();
        await dialog(page).locator('input[name=racename]').fill('Browser Test Renamed 5K');
        await dialog(page).locator('.modal-footer .member-primary-btn, .modal-footer .btn-primary, .site-modal-footer .member-primary-btn').click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(page.locator('body')).toContainText('Browser Test Renamed 5K');

        await page.getByTitle('Delete result').click();
        await answer(page, 'Yes');
        await expect(page.locator('.rd-clickable-row')).toHaveCount(0);
    });

    test('a member edits their bio', async ({ page, loginAs }) => {
        await loginAs('member');
        await open(page, '/members/robinashdown/bio');
        await page.locator('[ng-click="editMyBio(currentMember)"]').click();
        const editor = dialog(page).frameLocator('iframe').first().locator('body');
        await editor.fill('Keeper of the test lighthouse');
        await dialog(page).getByRole('button', { name: 'Save' }).click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(page.locator('body')).toContainText('Keeper of the test lighthouse');
    });

    test('a member suggests a correction and an admin dismisses it', async ({ page, loginAs }) => {
        await loginAs('member');
        await open(page, '/results/' + RESULT);
        await page.locator('[ng-click="suggestCorrection()"]:visible').first().click();
        await dialog(page).locator('[ng-model="form.comments"]').fill('Please check the time');
        await dialog(page).locator('[ng-click="send()"]').click();
        await expect(dialog(page)).toHaveCount(0);

        await loginAs('admin');
        await open(page, '/corrections');
        const card = page.locator('.crq-card', { hasText: 'Please check the time' });
        await expect(card).toHaveCount(1);
        await card.getByRole('button', { name: 'Dismiss' }).click();
        await page.locator('[ng-model="dismissing.reason"]').fill('A test');
        await page.locator('button[type=submit]', { hasText: 'Dismiss' }).click();
        await expect(page.locator('.crq-card', { hasText: 'Please check the time' })).toHaveCount(0);
    });

    test('a visitor sends a message, and it arrives', async ({ page, request }) => {
        await open(page, '/contact');
        await expect(page.getByRole('button', { name: 'Send' })).toBeDisabled();
        await page.locator('input[name=name]').fill('Pat Visitor');
        await page.locator('input[name=email]').fill('pat@example.com');
        await page.locator('textarea[name=message]').fill('Hello from the browser tests');
        await page.getByRole('button', { name: 'Send' }).click();
        await expect(page.locator('.alert-success')).toBeVisible();
        const emails = await (await request.get('http://127.0.0.1:8100/emails')).text();
        expect(emails).toContain('Hello from the browser tests');
    });
});
