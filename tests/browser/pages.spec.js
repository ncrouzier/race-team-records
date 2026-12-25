// Every page, as each kind of visitor sees it, on a computer and on a phone:
// it opens without an error and looks as it did when the screenshots were
// taken (npm run test:browser:update).
const fs = require('fs');
const { test, expect, open, still, SAMPLE_PHOTO } = require('./fixtures');
const { shiftClock } = require('./clock');
const { id } = require('./seed');

const RACE = id('c1', 6), MULTISPORT = id('c1', 51), RESULT = id('d1', 4), SERIES = id('f2', 1), FORM = id('f8', 1);

// Menus whose text Chrome draws a pixel higher or lower, by chance
const jumpy = page => [page.locator('.rs-details select, .requirements-page select, .crf-sort-select, .member-volunteer-filters select, .yir-page select, .most-races-heading select, .age-bucket-selector select, .submit-page select')];

const PAGES = {
    visitor: {
        'home': '/', 'members': '/members', 'member-bio': '/members/robinashdown/bio', 'member-stats': '/members/robinashdown/stats',
        'member-head-to-head': '/members/robinashdown/head-to-head', 'head-to-head': '/members/robinashdown/head-to-head/tesscalloway',
        'member-year-in-review': '/members/robinashdown/year-in-review/2026', 'member-records': '/members/robinashdown/records',
        'member-volunteering': '/members/robinashdown/volunteer-jobs', 'results': '/results', 'results-search': '/results?q=cherry',
        'individual-results': '/individualresults', 'individual-results-filtered': '/individualresults?sex=Female&surface=road&agmin=75',
        'race': '/races/' + RACE, 'race-multisport': '/races/' + MULTISPORT, 'result': '/results/' + RESULT,
        'records': '/records', 'records-age': '/records/age', 'records-year': '/records/year',
        'stats-team': '/stats/team', 'stats-volunteering': '/stats/volunteering', 'stats-us-map': '/stats/us-map',
        'stats-world-map': '/stats/world-map', 'stats-progress-map': '/stats/progress-map',
        'stats-year-in-review': '/stats/year-in-review/2026', 'stats-awards': '/stats/awards',
        'tools-agegrade': '/tools/agegrade', 'tools-pace': '/tools/paceAdjustment', 'about-agegrading': '/about-agegrading',
        'gallery': '/gallery', 'contact': '/contact', 'series': '/series', 'series-detail': '/series/' + SERIES,
        'submit-result': '/submit-result', 'submit-volunteer': '/submit-volunteer', 'login': '/login', 'signup': '/signup',
        'forgot-password': '/forgot-password', 'email-login': '/email-login', 'magic-login': '/magic-login/abc',
        'apply': '/apply', 'comp-form': '/form/browsertest1', 'notacult': '/notacult'
    },
    member: {
        'home': '/', 'members': '/members', 'member-bio': '/members/robinashdown/bio', 'result': '/results/' + RESULT,
        'profile': '/profile', 'submit-result': '/submit-result', 'comp-form': '/form/browsertest1'
    },
    captain: {
        'home': '/', 'stats-participation': '/stats/participation', 'stats-members': '/stats/members', 'requirements': '/stats/requirements',
        'applications': '/applications', 'comp-forms': '/comp-race-forms', 'comp-form-detail': '/comp-race-forms/detail?formId=' + FORM,
        'email-log': '/email-log'
    },
    admin: {
        'home': '/', 'stats-participation': '/stats/participation',
        'members': '/members', 'member-bio': '/members/robinashdown/bio', 'results': '/results', 'race': '/races/' + RACE,
        'result': '/results/' + RESULT, 'race-types': '/racetypes', 'users': '/users', 'banners': '/banners', 'activity-log': '/activitylogs',
        'agegrading-tables': '/agegrading-tables', 'volunteer-jobs': '/volunteer-jobs', 'requirements': '/stats/requirements',
        'result-extractor': '/tools/result-extractor', 'report': '/report', 'hosted-pages': '/hosted-pages', 'corrections': '/corrections',
        'result-submissions': '/result-submissions', 'volunteer-submissions': '/volunteer-submissions', 'race-series': '/race-series',
        'race-series-detail': '/race-series/' + SERIES
    }
};

for (const [role, pages] of Object.entries(PAGES)) {
    for (const [name, url] of Object.entries(pages)) {
        test(role + ': ' + name, async ({ page, loginAs }) => {
            await loginAs(role);
            await open(page, url);
            // A page the address did not lead to shows the home page instead
            if (url !== '/') expect(new URL(page.url()).pathname).toBe(url.split('?')[0]);
            await still(page);
            // Who logged in when: these tests themselves, just now
            const mask = [page.locator('.u-login, .u-active'), ...jumpy(page)];
            await expect(page).toHaveScreenshot(role + '-' + name + '.png', { fullPage: true, mask });
        });
    }
}

// The pop-ups of a page moved to Angular (docs/ANGULAR_MIGRATION.md), first
// pictured in AngularJS. The window only: what is behind it is pictured above.
test('admin: race type dialogs', async ({ page, loginAs }) => {
    await loginAs('admin');
    await open(page, '/racetypes');
    const dialog = page.locator('.modal-dialog');
    const picture = async name => {
        await page.mouse.move(0, 0);
        await page.waitForTimeout(600);
        await expect(page).toHaveScreenshot('race-type-' + name + '.png');
    };

    await page.locator('.member-primary-btn', { hasText: 'Add Race Type' }).click();
    await expect(dialog).toBeVisible();
    await picture('add');
    await dialog.locator('.select2-choice').click();
    await picture('surfaces');
    await dialog.locator('input.select2-input').fill('tr');
    await picture('surfaces-search');
    await dialog.locator('.ui-select-choices-row').filter({ hasText: 'track' }).click();
    await dialog.locator('input[name=racetypename]').fill('12k');
    await dialog.locator('input[name=meters]').fill('12000');
    await picture('filled');
    await dialog.locator('input[name=racetypename]').fill('');
    await picture('invalid');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);

    await page.getByTitle('Edit race type').first().click();
    await expect(dialog).toBeVisible();
    await picture('edit');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    await page.getByTitle('Remove race type').first().click();
    await expect(dialog).toBeVisible();
    await picture('remove');
});

// The simple pages, in the states they get into once used. The server's
// answers are given here, so that nothing is sent, saved or used up.
const answer = (page, url, status, body) =>
    page.route(url, route => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }));
const picture = async (page, name) => {
    await page.mouse.move(0, 0);
    await still(page);
    await expect(page).toHaveScreenshot('state-' + name + '.png', { fullPage: true, mask: jumpy(page) });
};
const STATES = {
    'contact': async (page, problems) => {
        await open(page, '/contact');
        await page.fill('input[name=email]', 'not an email');
        await picture(page, 'contact-invalid');
        await page.fill('input[name=name]', 'Pat Visitor');
        await page.fill('input[name=email]', 'pat@example.com');
        await page.fill('textarea[name=message]', 'Hello');
        await answer(page, '**/sendEmail', 429, { error: 'Too many messages. Please try again later.' });
        await page.getByRole('button', { name: 'Send' }).click();
        await picture(page, 'contact-refused');
        await answer(page, '**/sendEmail', 200, {});
        await page.getByRole('button', { name: 'Send' }).click();
        await expect(page.locator('.alert-success')).toBeVisible();
        await picture(page, 'contact-sent');
        expect(problems.splice(0)).toEqual(['429 POST /sendEmail']);
    },
    'login': async (page, problems) => {
        await open(page, '/login');
        await page.fill('#loginEmail', 'pat@example.com');
        await page.fill('#loginPassword', 'wrong');
        await page.route('**/api/login', route => route.request().method() === 'POST'
            ? route.fulfill({ status: 401, contentType: 'application/json', body: '["Wrong email or password."]' }) : route.fallback());
        await page.getByRole('button', { name: 'Log in', exact: true }).click();
        await picture(page, 'login-refused');
        expect(problems.splice(0)).toEqual(['401 POST /api/login']);
    },
    'signup': async (page, problems) => {
        await open(page, '/signup');
        await page.fill('#signupName', 'Pat Visitor');
        await page.fill('#signupEmail', 'pat@example.com');
        await page.fill('#signupPassword', 'short');
        await picture(page, 'signup-short');
        await page.fill('#signupPassword', 'long enough');
        await answer(page, '**/api/signup', 400, ['That email is already taken.']);
        await page.getByRole('button', { name: 'Create account' }).click();
        await picture(page, 'signup-refused');
        await answer(page, '**/api/signup', 200, { message: 'Account created. An admin will enable it.' });
        await page.getByRole('button', { name: 'Create account' }).click();
        await expect(page.locator('.alert-success')).toBeVisible();
        await picture(page, 'signup-done');
        expect(problems.splice(0)).toEqual(['400 POST /api/signup']);
    },
    'forgot password': async (page, problems) => {
        await open(page, '/forgot-password');
        await page.fill('#forgotEmail', 'pat@example.com');
        await answer(page, '**/api/forgot', 500, {});
        await page.getByRole('button', { name: 'Send reset link' }).click();
        await picture(page, 'forgot-failed');
        await answer(page, '**/api/forgot', 200, { message: 'If this account exists, an email is on its way.' });
        await page.getByRole('button', { name: 'Send reset link' }).click();
        await expect(page.locator('.alert-success')).toBeVisible();
        await picture(page, 'forgot-sent');
        expect(problems.splice(0)).toEqual(['500 POST /api/forgot']);
    },
    'reset password': async (page, problems) => {
        await open(page, '/reset-password/0000');
        await picture(page, 'reset-expired');
        await page.route('**/api/reset/0000', route => route.fulfill(route.request().method() === 'GET'
            ? { status: 200, contentType: 'application/json', body: '{}' }
            : { status: 500, contentType: 'application/json', body: '{"message":"Something went wrong."}' }));
        await open(page, '/reset-password/0000');
        await picture(page, 'reset');
        await page.fill('#resetPassword', 'short');
        await page.fill('#resetConfirm', 'other');
        await picture(page, 'reset-mismatch');
        await page.fill('#resetPassword', 'long enough');
        await page.fill('#resetConfirm', 'long enough');
        await page.getByRole('button', { name: 'Reset password' }).click();
        await picture(page, 'reset-failed');
        await answer(page, '**/api/reset/0000', 200, { message: 'Your password was changed.' });
        await page.getByRole('button', { name: 'Reset password' }).click();
        await expect(page.locator('.alert-success')).toBeVisible();
        await picture(page, 'reset-done');
        expect(problems.splice(0).length).toBe(2);
    },
    'email login': async (page, problems) => {
        await open(page, '/email-login');
        await page.fill('#linkEmail', 'pat@example.com');
        await answer(page, '**/api/login/magic', 200, { message: 'If this account exists, an email is on its way.' });
        await page.getByRole('button', { name: 'Send login link' }).click();
        await expect(page.locator('#loginCode')).toBeVisible();
        await picture(page, 'email-login-code');
        await page.fill('#loginCode', '123456');
        await answer(page, '**/api/login/magic-code', 400, { message: 'Wrong code.' });
        await page.getByRole('button', { name: 'Log in with the code' }).click();
        await picture(page, 'email-login-wrong');
        await answer(page, '**/api/login/magic-code', 400, { message: 'Too many tries. Ask for a new email.', cancelled: true });
        await page.getByRole('button', { name: 'Log in with the code' }).click();
        await expect(page.locator('#linkEmail')).toBeVisible();
        await picture(page, 'email-login-cancelled');
        expect(problems.splice(0).length).toBe(2);
    },
    'magic login': async (page, problems) => {
        await answer(page, '**/api/login/magic/0000', 400, { message: 'This login link has expired.' });
        await open(page, '/magic-login/0000?returnTo=/records/age');
        await page.getByRole('button', { name: 'Log in' }).click();
        await expect(page.locator('.alert-danger')).toBeVisible();
        await picture(page, 'magic-login-expired');
        expect(problems.splice(0).length).toBe(1);
    },
    'profile': async (page, problems) => {
        await open(page, '/profile');
        await page.getByRole('button', { name: 'Edit' }).click();
        await picture(page, 'profile-edit');
        await page.fill('input[name=username]', '');
        await page.fill('input[name=email]', 'not an email');
        await page.fill('input[name=newPassword]', 'short');
        await page.fill('input[name=confirmPassword]', 'other');
        await picture(page, 'profile-invalid');
        await page.fill('input[name=username]', 'Pat');
        await page.fill('input[name=email]', 'pat@example.com');
        await answer(page, '**/api/profile', 400, { message: 'That email is already taken.' });
        await page.getByRole('button', { name: 'Save' }).click();
        await page.fill('input[name=currentPassword]', 'wrong');
        await page.fill('input[name=newPassword]', 'long enough');
        await page.fill('input[name=confirmPassword]', 'long enough');
        await answer(page, '**/api/profile/change-password', 400, { message: 'The current password is wrong.' });
        await page.getByRole('button', { name: 'Change Password' }).click();
        await picture(page, 'profile-refused');
        await answer(page, '**/api/profile/change-password', 200, { message: 'Password changed.' });
        await page.getByRole('button', { name: 'Change Password' }).click();
        await expect(page.locator('.alert-success')).toBeVisible();
        await picture(page, 'profile-password-changed');
        expect(problems.splice(0).length).toBe(2);
    }
};
for (const [name, states] of Object.entries(STATES)) {
    test('states: ' + name, async ({ page, loginAs, problems }) => {
        if (name === 'profile') await loginAs('member');
        await states(page, problems);
    });
}

// Volunteer jobs: the calendar, the member and race lists, the pages of a long
// list and the tooltips, which other pages use too
const JOBS = Array.from({ length: 300 }, (_, i) => {
    const race = i % 4 ? { _id: 'aa000000000000000000' + String(1000 + i), racename: 'Job race ' + i } : undefined;
    return {
        _id: 'ab000000000000000000' + String(1000 + i), race, eventName: race ? race.racename : 'Club clinic ' + i,
        member: { _id: 'ac0000000000000000000001', firstname: 'Robin', lastname: 'Ashdown', username: 'robinashdown' },
        jobDate: new Date(Date.UTC(2027, 5, 1 - i * 2)).toISOString(), description: i % 3 ? 'Water stop' : 'Finish line'
    };
});
const snap = async (page, name) => {
    await page.mouse.move(0, 0);
    await page.waitForTimeout(600);
    await expect(page).toHaveScreenshot('volunteer-' + name + '.png');
};
const calendar = page => page.locator('.uib-datepicker-popup:visible');
const openList = page => page.locator('.ui-select-dropdown:visible');

test('volunteer jobs: a long list', async ({ page, loginAs }) => {
    await loginAs('captain');
    await answer(page, '**/api/volunteerjobs?*', 200, JOBS);
    await open(page, '/volunteer-jobs');
    await picture(page, 'jobs-year');
    await page.locator('.vj-filters select').selectOption({ label: 'All' });
    await picture(page, 'jobs-first');
    await page.locator('.pagination a', { hasText: /^5$/ }).click();
    await picture(page, 'jobs-fifth');
    await page.locator('.pagination a', { hasText: /^12$/ }).click();
    await picture(page, 'jobs-last');
    await page.locator('.vj-filters input').fill('clinic 10');
    await expect(page.locator('.member-results-count')).toHaveText('3 jobs');
    await picture(page, 'jobs-search');
    await page.locator('.vj-filters input').fill('nothing like it');
    await expect(page.locator('.member-results-count')).toHaveText('0 jobs');
    await picture(page, 'jobs-none');
});

test('volunteer jobs: dialogs', async ({ page, loginAs }) => {
    await loginAs('admin');
    await open(page, '/volunteer-jobs');
    await page.getByRole('button', { name: 'Add Volunteer Job' }).click();
    const dialog = page.locator('.modal-dialog');
    await expect(dialog).toBeVisible();
    await snap(page, 'add');

    await dialog.locator('.btn .fa-calendar').click();
    await expect(calendar(page)).toBeVisible();
    await snap(page, 'calendar');
    await calendar(page).locator('.uib-right').click();
    await snap(page, 'calendar-next');
    await calendar(page).locator('.uib-title').click();
    await snap(page, 'calendar-months');
    await calendar(page).locator('.uib-title').click();
    await snap(page, 'calendar-years');
    await calendar(page).getByRole('button', { name: 'Close' }).click();
    await expect(calendar(page)).toHaveCount(0);
    await snap(page, 'calendar-closed');

    const race = dialog.locator('.vj-event-fields .select2-choice');
    await race.click();
    await expect(openList(page).locator('.ui-select-choices-row').first()).toBeVisible();
    await snap(page, 'races');
    await openList(page).locator('input').fill('creek');
    await expect(openList(page).locator('.ui-select-highlight').first()).toBeVisible();
    await snap(page, 'races-search');
    await openList(page).locator('.ui-select-choices-row').first().click();
    await snap(page, 'race-chosen');
    await dialog.locator('.vj-event-fields input[type=text].form-control').fill('2027-01-01');
    await snap(page, 'not-race-day');

    const member = dialog.locator('.select2-choice').last();
    await member.click();
    await expect(openList(page).locator('.ui-select-choices-row').first()).toBeVisible();
    await snap(page, 'members');
    await openList(page).locator('input').fill('ar');
    await snap(page, 'members-search');
    await openList(page).locator('.ui-select-choices-row').first().click();
    await dialog.getByRole('button', { name: 'Add Another Volunteer' }).click();
    await dialog.getByRole('button', { name: 'Other event' }).click();
    await snap(page, 'two-rows');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);

    await page.getByTitle('Edit volunteer job').first().click();
    await expect(dialog).toBeVisible();
    await snap(page, 'edit');
    await dialog.locator('.select2-choice').first().click();
    await snap(page, 'edit-members');
    await openList(page).locator('input').press('Escape');
    await dialog.locator('.btn .fa-calendar').click();
    await expect(calendar(page)).toBeVisible();
    await snap(page, 'edit-calendar');
    await calendar(page).getByRole('button', { name: 'Clear' }).click();
    await snap(page, 'edit-no-date');
    await dialog.locator('textarea').fill('');
    await snap(page, 'edit-invalid');
});

test('volunteer submissions: states', async ({ page, loginAs, problems, isMobile }) => {
    const member = { _id: 'ac0000000000000000000001', firstname: 'Robin', lastname: 'Ashdown', username: 'robinashdown' };
    const submission = { member, eventName: 'Midsummer Mile', jobDate: '2027-06-05T00:00:00.000Z', description: 'Timing', createdAt: '2027-06-10T12:00:00.000Z', existingJobs: [] };
    const closed = { closedBy: { username: 'adminuser' }, closedAt: '2027-06-11T12:00:00.000Z' };
    const lists = {
        pending: [
            { ...submission, _id: 's1', race: { _id: 'aa0000000000000000000001' } },
            { ...submission, _id: 's2', member: undefined, runnerName: 'Pat Visitor', eventName: 'Club clinic' },
            { ...submission, _id: 's3', existingJobs: [{ eventName: 'Midsummer Mile', description: 'Water stop' }, { eventName: 'Midsummer Mile', description: 'Finish line' }] }
        ],
        done: [
            { ...submission, ...closed, _id: 's4', status: 'added' }, { ...submission, ...closed, _id: 's5', status: 'already' },
            { ...submission, ...closed, _id: 's6', status: 'dismissed', dismissReason: 'Sent twice' }
        ]
    };
    await loginAs('admin');
    await page.route(/api\/volunteer-submissions\?/, route => route.fulfill({ json: lists[new URL(route.request().url()).searchParams.get('status')] }));
    await open(page, '/volunteer-submissions');
    await picture(page, 'submissions-pending');
    await page.getByRole('button', { name: 'Already entered' }).first().hover();
    await expect(page.locator('.tooltip')).toBeVisible();
    await page.waitForTimeout(600);
    await expect(page).toHaveScreenshot('volunteer-tooltip.png');
    await page.mouse.move(0, 0);
    await expect(page.locator('.tooltip')).toHaveCount(0);
    if (!isMobile) {
        await page.getByText('not on the roster').hover();
        await expect(page.locator('.tooltip')).toContainText('Typed by the volunteer');
        await page.waitForTimeout(600);
        await expect(page).toHaveScreenshot('volunteer-tooltip-roster.png');
    }
    await page.getByRole('button', { name: 'Dismiss' }).last().click();
    await picture(page, 'submissions-dismiss');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Create job' }).nth(1).click();
    await expect(page.locator('.modal-dialog')).toBeVisible();
    await snap(page, 'submission-job');
    await page.locator('.modal-dialog').getByRole('button', { name: 'Cancel' }).click();
    await expect(page.locator('.modal-dialog')).toHaveCount(0);

    await page.getByRole('tab', { name: 'Done' }).click();
    await expect(page.locator('.crq-card')).toHaveCount(3);
    await picture(page, 'submissions-done');
    await page.locator('.crq-card-head').last().click({ position: { x: 5, y: 5 } });
    await picture(page, 'submissions-opened');

    lists.pending = [];
    await page.getByRole('tab', { name: 'To add' }).click();
    await picture(page, 'submissions-none');
    await answer(page, /api\/volunteer-submissions\?/, 500, {});
    await page.getByRole('tab', { name: 'Done' }).click();
    await picture(page, 'submissions-error');
    expect(problems.splice(0)).toEqual(['500 GET /api/volunteer-submissions']);
});

// The other admin lists. Everything they show comes from here, so that each
// kind of row is there.
const shot = async (page, name) => {
    await page.mouse.move(0, 0);
    await page.waitForTimeout(600);
    await expect(page).toHaveScreenshot('admin-' + name + '.png', { mask: jumpy(page) });
};
const tooltip = async (page, target, name) => {
    await target.hover();
    await expect(page.locator('.tooltip')).toBeVisible();
    await page.waitForTimeout(600);
    await expect(page).toHaveScreenshot('admin-' + name + '.png', { mask: jumpy(page) });
    await page.mouse.move(0, 0);
    await expect(page.locator('.tooltip')).toHaveCount(0);
};
const dialogOf = page => page.locator('.modal-dialog');
const cancel = async (page, name = 'Cancel') => {
    await dialogOf(page).getByRole('button', { name, exact: true }).click();
    await expect(dialogOf(page)).toHaveCount(0);
};
const ROBIN = { _id: id('b1', 1), firstname: 'Robin', lastname: 'Ashdown', username: 'robinashdown', sex: 'Male', memberStatus: 'current' };

test('users: states', async ({ page, loginAs }) => {
    const user = { role: 'user', enabled: true, createdAt: '2026-01-05T12:00:00.000Z', lastLogin: '2027-06-10T13:05:00.000Z', lastActive: '2027-06-12T22:40:00.000Z' };
    const users = [
        { ...user, _id: 'u1', username: 'Robin Ashdown', email: 'robin@example.com', member: ROBIN },
        { ...user, _id: 'u2', username: 'thecaptain', email: 'captain@example.com', role: 'captain', member: { ...ROBIN, _id: id('b1', 2), firstname: 'Tess', lastname: 'Calloway' } },
        { ...user, _id: 'u3', username: 'Anadmin', email: 'admin@example.com', role: 'admin', lastActive: null },
        { ...user, _id: 'u4', username: 'waiting', email: 'waiting@example.com', enabled: false, createdAt: undefined, lastLogin: undefined, lastActive: undefined }
    ];
    await loginAs('admin');
    await page.route('**/api/users', route => route.fulfill({ json: users }));
    await open(page, '/users');
    await picture(page, 'users');
    const names = page.locator('.users-name');
    if (await page.locator('.users-table thead').isVisible()) {
        const sort = title => page.locator('.users-table th', { hasText: title }).click();
        await sort('Last Login');
        await expect(names.last()).toHaveText('waiting');
        await picture(page, 'users-by-login');
        await sort('Last Login');
        await expect(names.last()).toHaveText('waiting');
        await sort('Member');
        await picture(page, 'users-by-member');
        await sort('Name');
        await expect(names.first()).toHaveText('Anadmin');
    }
    await page.locator('.users-filters select').selectOption({ label: 'captain' });
    await expect(names).toHaveCount(1);
    await picture(page, 'users-captains');
    await page.locator('.users-filters select').selectOption({ label: 'All' });
    await page.locator('.users-filters input').fill('disabled');
    await expect(names).toHaveCount(1);
    await picture(page, 'users-search');
    await page.locator('.users-filters input').fill('nobody like that');
    await expect(names).toHaveCount(0);
    await picture(page, 'users-none');
    await page.locator('.users-filters input').fill('');
    await expect(names).toHaveCount(4);

    const dialog = dialogOf(page);
    await page.getByRole('button', { name: 'Add User' }).click();
    await expect(dialog).toBeVisible();
    await shot(page, 'user-add');
    await dialog.locator('input[name=username]').fill('x');
    await dialog.locator('input[name=username]').fill('');
    await dialog.locator('input[name=email]').fill('not an email');
    await dialog.locator('input[name=password]').fill('short');
    await shot(page, 'user-invalid');
    await dialog.locator('.select2-choice').click();
    await expect(openList(page).locator('.ui-select-choices-row').first()).toBeVisible();
    await shot(page, 'user-members');
    await openList(page).locator('input').fill('ar');
    await shot(page, 'user-members-search');
    await openList(page).locator('.ui-select-choices-row').first().click();
    await shot(page, 'user-member-chosen');
    await dialog.locator('.select2-search-choice-close').click();
    await expect(dialog.locator('.select2-chosen').filter({ visible: true })).toContainText('Select a member');
    await shot(page, 'user-member-cleared');
    await cancel(page);

    const edit = async name => {
        await page.locator('.users-table tbody tr', { hasText: name }).getByTitle('Edit user').click();
        await expect(dialog).toBeVisible();
    };
    await edit('robin@example.com');
    await shot(page, 'user-edit');
    await dialog.getByRole('button', { name: 'Disabled' }).click();
    await shot(page, 'user-disabled');
    await cancel(page);
    await edit('waiting@example.com');
    await shot(page, 'user-waiting');
    await dialog.getByRole('button', { name: 'Enabled' }).click();
    await shot(page, 'user-approved');
    await cancel(page);
    await page.locator('.users-table tbody tr', { hasText: 'captain@example.com' }).getByTitle('Delete user').click();
    await expect(dialog).toBeVisible();
    await shot(page, 'user-delete');
});

test('activity log: states', async ({ page, loginAs }) => {
    const entry = { username: 'memberuser', targetType: 'member', targetName: 'Robin Ashdown', targetId: 't1', createdAt: '2027-06-12T22:15:30.000Z' };
    const form = { title: 'Lakeside comps', race: { racename: 'Lakeside', racedate: '2027-09-01T12:00:00.000Z' }, isOpen: true, numComps: 4, splitCompsByGender: false };
    const response = { recentResult: { racename: 'Pikes Creek 10K', time: 215000, agegrade: 77.123, isManual: false }, projectedTimeCentiseconds: 560000, comments: 'Aiming for a PB' };
    const logs = [
        ['bio_edit', 'Updated bio', { metadata: { targetUsername: 'robinashdown', oldValue: '<b>Runs</b> slowly<br>and <a href="https://example.com">far</a>', newValue: '<b>Runs</b> quickly<br>and <a href="https://example.com">very far</a>' }, unseen: true, ipAddress: '10.0.0.1' }],
        ['bio_edit', 'First bio', { metadata: { oldValue: '', newValue: '<i>Hello</i>' } }],
        ['comprace_response_edit', 'Edited an entry', { targetType: 'compraceform_response', targetName: 'Lakeside comps', metadata: { formId: 'f1', oldValue: response, newValue: { ...response, projectedTimeCentiseconds: 90000, comments: 'Aiming for a big PB' } } }],
        ['comprace_form_edit', 'Edited a form', { targetType: 'compraceform', targetName: 'Lakeside comps', metadata: { oldValue: form, newValue: { ...form, isOpen: false, numComps: 6, description: 'New' } } }],
        ['comprace_form_edit', 'Saved a form', { targetType: 'compraceform', targetName: 'Lakeside comps', metadata: { oldValue: form, newValue: form } }],
        ['comprace_form_create', 'Created a form', { targetType: 'compraceform', targetName: 'Lakeside comps', metadata: { newValue: form } }],
        ['comprace_response_submit', 'Submitted an entry', { targetType: 'compraceform_response', targetName: 'Lakeside comps', metadata: { formId: 'f1', newValue: response } }],
        ['photo_edit', 'Changed the photo', { metadata: { oldValue: '', newValue: 'photos/robin.jpg' } }],
        ['user_signup', 'New account: pat', { targetType: 'user', targetName: 'Pat Visitor', unseen: true }],
        ['application_submit', 'New application', { targetType: 'teamapplication', targetName: 'Hollis Quillfeather' }],
        ['login', 'Logged in', { targetType: undefined, targetName: undefined }]
    ].map(([action, description, more], i) => ({ ...entry, _id: 'l' + i, action, description, ...more }));
    await loginAs('admin');
    await page.route(/api\/activitylogs(\?|$)/, route => {
        const query = new URL(route.request().url()).searchParams;
        const found = query.get('username') ? [] : logs.filter(log => !query.get('action') || log.action === query.get('action'));
        const all = !query.get('action') && !query.get('username');
        return route.fulfill({ json: { logs: found, total: all ? 1111 : found.length, pages: all ? 23 : 1, page: Number(query.get('page')) } });
    });
    await answer(page, '**/api/activitylogs/actions', 200, ['user_signup', 'bio_edit', 'photo_edit']);
    await answer(page, '**/api/activitylogs/*/seen', 200, {});
    await answer(page, '**/api/activitylogs/unseen-count', 200, { count: 1 });
    await answer(page, '**/api/activitylogs/mark-seen', 200, {});
    await open(page, '/activitylogs');
    await expect(page.locator('.activity-log-table tbody tr')).toHaveCount(11);
    await picture(page, 'log');
    const view = page.getByTitle('View details');
    for (let i = 0; i < 8; i++) {
        await view.nth(i).click();
        await expect(dialogOf(page)).toBeVisible();
        await shot(page, 'log-detail-' + i);
        await cancel(page, 'Close');
    }
    await expect(page.locator('.crf-row-unseen')).toHaveCount(1);
    await page.getByTitle('Delete entry').first().click();
    await expect(dialogOf(page)).toBeVisible();
    await shot(page, 'log-delete');
    await cancel(page, 'No');
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.locator('.activity-log-pager')).toContainText('Page 2 of 23');
    await picture(page, 'log-second');
    await page.getByRole('button', { name: 'Mark all as seen' }).click();
    await expect(page.locator('.crf-row-unseen')).toHaveCount(0);
    await picture(page, 'log-seen');
    await page.locator('.activity-log-action').selectOption({ label: 'User signup' });
    await expect(page.locator('.activity-log-table tbody tr')).toHaveCount(1);
    await picture(page, 'log-signups');
    await page.locator('.activity-log-filters input[type=date]').first().fill('2027-06-01');
    await page.locator('.activity-log-filters input[type=text]').fill('nobody');
    await expect(page.getByText('No activity logs found.')).toBeVisible();
    await picture(page, 'log-none');
    await page.getByRole('button', { name: 'Clear' }).click();
    await expect(page.locator('.activity-log-table tbody tr')).toHaveCount(11);
});

test('email log: states', async ({ page, loginAs, problems, isMobile }) => {
    const email = {
        kind: 'application.approval', from: { name: 'Team', address: 'team@example.com' }, to: [{ name: 'Maren', address: 'maren@example.com' }, { address: 'two@example.com' }],
        cc: [], bcc: [], subject: 'Welcome to the team', status: 'sent', sentBy: { username: 'captainuser' }, createdAt: '2027-06-02T18:30:00.000Z'
    };
    const emails = [
        { ...email, _id: 'm1', about: { type: 'teamapplication', id: 'a1', name: 'Maren Stroud' } },
        { ...email, _id: 'm2', status: 'failed', error: 'Mailbox full', sentBy: { username: 'system' }, about: { type: 'member', id: 'x', name: 'Robin Ashdown' } },
        { ...email, _id: 'm3', status: 'off', subject: '', kind: 'unheard.of' },
        { ...email, _id: 'm4', about: { type: 'user', id: 'u', name: 'Pat & Co' } }
    ];
    const details = {
        m1: { ...emails[0], cc: [{ address: 'cc@example.com' }], bcc: [{ address: 'bcc@example.com' }], replyTo: { address: 'reply@example.com' }, providerMessageId: '<abc@example.com>',
            redacted: true, html: '<p>Welcome, <b>Maren</b>! <a href="https://example.com">Start here</a></p>' + '<p>And more.</p>'.repeat(12) },
        m2: { ...emails[1], text: 'Plain words\n  and an indent' }, m3: { ...emails[2], text: 'Off' }
    };
    const kinds = [{ kind: 'application.approval', label: 'Application approved' }, { kind: 'account.activated', label: 'Account activated' }];
    await loginAs('captain');
    await page.route(/api\/email-logs(\?|$)/, route => {
        const query = new URL(route.request().url()).searchParams;
        const found = query.get('q') ? [] : emails.filter(e => !query.get('status') || e.status === query.get('status'));
        return route.fulfill({ json: { emails: found, total: query.get('status') || query.get('q') ? found.length : 1200, pageSize: 50, kinds } });
    });
    await page.route(/api\/email-logs\/m\d/, route => {
        const found = details[route.request().url().slice(-2)];
        return found ? route.fulfill({ json: found }) : route.fulfill({ status: 500, json: {} });
    });
    await open(page, '/email-log');
    const rows = page.locator('.email-log-table tbody tr');
    await expect(rows).toHaveCount(4);
    await picture(page, 'emails');
    if (!isMobile) {
        await tooltip(page, page.getByText('Failed', { exact: true }).last(), 'email-failed');
        await tooltip(page, page.locator('.site-tag', { hasText: 'Not sent' }), 'email-off');
    }
    for (let i = 0; i < 4; i++) {
        await rows.nth(i).locator('.email-log-subject').click();
        await expect(dialogOf(page)).toBeVisible();
        await expect(page.locator('.email-log-loading')).toHaveCount(0);
        await shot(page, 'email-' + i);
        await cancel(page, 'Close');
    }
    // (the email's frame runs no scripts, the test clock's included)
    expect(problems.splice(0).filter(p => !p.includes('frame is sandboxed'))).toEqual(['500 GET /api/email-logs/m4']);
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page).toHaveURL('/email-log?page=2');
    await picture(page, 'emails-second');
    await page.locator('.email-log-filters select').last().selectOption({ label: 'Failed' });
    await expect(page).toHaveURL('/email-log?status=failed');
    await expect(rows).toHaveCount(1);
    await picture(page, 'emails-failed');
    await page.locator('.email-log-filters input[type=date]').first().fill('2027-06-01');
    await page.getByLabel('Hide automatic').check();
    await page.locator('.email-log-filters input[type=text]').fill('nothing');
    await expect(page).toHaveURL(/from=2027-06-01/);
    await expect(page.getByText('No email matches these filters.')).toBeVisible();
    await picture(page, 'emails-none');
    await page.getByRole('button', { name: 'Clear' }).click();
    await expect(page).toHaveURL('/email-log');
    await expect(rows).toHaveCount(4);
    await answer(page, /api\/email-logs(\?|$)/, 500, {});
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.locator('.alert-danger')).toBeVisible();
    await picture(page, 'emails-error');
    expect(problems.splice(0).length).toBe(1);
});

test('age grading tables: states', async ({ page, loginAs }) => {
    await loginAs('admin');
    await open(page, '/agegrading-tables');
    await expect(page.locator('.agt-table tbody tr').first()).toBeVisible();
    await page.getByRole('button', { name: 'Women', exact: true }).click();
    await page.getByRole('button', { name: 'Seconds' }).click();
    await expect(page.locator('.agt-table-what')).toContainText('Women');
    await picture(page, 'tables-women');
    await page.getByRole('button', { name: 'track', exact: true }).click();
    await page.getByRole('button', { name: 'Time', exact: true }).click();
    await expect(page.locator('.agt-table-what')).toContainText('track');
    await picture(page, 'tables-track');
    await answer(page, '**/api/agegrading/meta', 200, { tables: [] });
    await open(page, '/agegrading-tables');
    await picture(page, 'tables-none');
});

test('hosted pages: states', async ({ page, loginAs, problems, isMobile }) => {
    const hosted = { slug: 'handbook', title: 'Team handbook', description: 'How', access: 'members', published: true, trusted: false, showBanner: true, filename: 'handbook.html', size: 60, updatedBy: { username: 'adminuser' }, updatedAt: '2027-01-01T12:00:00.000Z' };
    let list = [
        { ...hosted, _id: 'h1' }, { ...hosted, _id: 'h2', title: 'Draft', slug: 'draft', access: 'public', published: false, size: 20480 },
        { ...hosted, _id: 'h3', title: 'App', slug: 'app', access: 'admin', trusted: true, size: 3500000, updatedBy: undefined }, { ...hosted, _id: 'h4', title: 'Captains', slug: 'captains', access: 'captains' }
    ];
    await loginAs('admin');
    await page.route('**/api/hosted-pages', route => route.request().method() === 'GET' ? route.fulfill({ json: list }) : route.fulfill({ status: 400, json: { error: 'That address is taken.' } }));
    await open(page, '/hosted-pages');
    await picture(page, 'hosted');
    if (!isMobile) {
        await tooltip(page, page.locator('.hp-table .fa-link').first(), 'hosted-copy');
        await tooltip(page, page.locator('.hp-table .fa-eye-slash').first(), 'hosted-unpublish');
        await tooltip(page, page.locator('.site-tag', { hasText: 'Trusted' }), 'hosted-trusted');
    }
    await page.locator('.hp-table .fa-trash').first().click();
    await expect(dialogOf(page)).toBeVisible();
    await shot(page, 'hosted-delete');
    await cancel(page, 'No');
    await page.locator('.hp-table .fa-pencil').first().click();
    await expect(page.locator('.hp-editor')).toBeVisible();
    await picture(page, 'hosted-edit');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Upload a page' }).click();
    await page.locator('.hp-editor button[type=submit]').click();
    await picture(page, 'hosted-no-file');
    await page.locator('input[type=file]').setInputFiles({ name: 'plan.html', mimeType: 'text/html', buffer: Buffer.from('<title>Été 2027 &  Plan</title>' + 'x'.repeat(3000)) });
    await expect(page.locator('.hp-editor input[maxlength="80"]')).toHaveValue('ete-2027-plan');
    await page.getByRole('button', { name: 'Everyone' }).click();
    await page.getByLabel('Trusted').check();
    await page.locator('.hp-editor button[type=submit]').click();
    await expect(page.locator('.alert-danger')).toBeVisible();
    await picture(page, 'hosted-refused');
    expect(problems.splice(0)).toEqual(['400 POST /api/hosted-pages']);
    list = [];
    await open(page, '/hosted-pages');
    await picture(page, 'hosted-none');
    await answer(page, '**/api/hosted-pages', 500, {});
    await open(page, '/hosted-pages');
    await picture(page, 'hosted-error');
    expect(problems.splice(0).length).toBe(1);
});

const RACE_REF = { _id: RACE, racename: 'Riverbend 5K', racedate: '2027-06-06T00:00:00.000Z' };
const CLOSED = { closedBy: { username: 'adminuser' }, closedAt: '2027-06-13T12:00:00.000Z' };

test('corrections: states', async ({ page, loginAs, problems }) => {
    const request = { result: RESULT, race: RACE_REF, sender: { member: ROBIN }, runners: [ROBIN], savedKinds: [], status: 'open', createdAt: '2027-06-12T12:00:00.000Z' };
    const time = { field: 'time', label: 'Time', from: 121500, to: 120831, raceWide: false };
    const name = { field: 'racename', label: 'Race name', from: 'Riverbend 5K', to: '', raceWide: true };
    const lists = {
        open: [
            { ...request, _id: 'c1', changes: [time], note: 'The gun time was entered.' },
            { ...request, _id: 'c2', changes: [name], runners: [ROBIN, ROBIN] },
            { ...request, _id: 'c3', changes: [time, name], savedKinds: ['result'] },
            { ...request, _id: 'c4', changes: [], note: 'Only words' }
        ],
        done: [
            { ...request, ...CLOSED, _id: 'c5', status: 'handled', changes: [time] },
            { ...request, ...CLOSED, _id: 'c6', status: 'declined', changes: [name], dismissReason: 'It was right' },
            { ...request, _id: 'c7', status: 'withdrawn', changes: [], closedAt: CLOSED.closedAt }
        ]
    };
    await loginAs('admin');
    await page.route(/api\/corrections\?/, route => route.fulfill({ json: lists[new URL(route.request().url()).searchParams.get('status')] }));
    await open(page, '/corrections');
    await expect(page.locator('.crq-card')).toHaveCount(4);
    await picture(page, 'corrections-open');
    await page.getByRole('button', { name: 'Dismiss' }).nth(1).click();
    await picture(page, 'corrections-dismiss');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('tab', { name: 'Done' }).click();
    await expect(page).toHaveURL('/corrections?tab=done');
    await expect(page.locator('.crq-card')).toHaveCount(3);
    await picture(page, 'corrections-done');
    lists.open = [];
    await page.getByRole('tab', { name: 'Open' }).click();
    await picture(page, 'corrections-none');
    await answer(page, /api\/corrections\?/, 500, {});
    await page.getByRole('tab', { name: 'Done' }).click();
    await picture(page, 'corrections-error');
    expect(problems.splice(0).length).toBe(1);
});

test('result submissions: states', async ({ page, loginAs, problems, isMobile }) => {
    const submission = {
        member: ROBIN, racename: 'Riverbend 5K', racedate: '2027-06-06T00:00:00.000Z', location: { country: 'USA', state: 'MD' }, racetype: { _id: 't1', name: '5k', surface: 'road' },
        time: 121500, ranking: {}, status: 'pending', createdAt: '2027-06-11T12:00:00.000Z', checks: [], existingResults: [], sameDayRaces: []
    };
    const race = { ...RACE_REF, racetype: { name: '5k' }, location: { country: 'USA', state: 'MD' } };
    const lists = {
        pending: [
            { ...submission, _id: 'r1', ranking: { agerank: 2, agetotal: 40, overallrank: 18, gendertotal: 90 }, resultlink: 'https://example.com/riverbend', photoLink: 'https://example.com/photos',
                comments: 'First race back.', highlight: 'Won the raffle', splits: '3:10, 3:12', race: RACE_REF, sameDayRaces: [race, { ...race, _id: 'x', racename: 'Abroad', distanceName: '12 km', location: { country: 'France' } }],
                checks: [{ level: 'danger', message: 'Much faster than usual' }, { level: 'warning', message: 'No age group' }] },
            { ...submission, _id: 'r2', member: undefined, runnerName: 'Pat Visitor', racetype: undefined, distanceText: 'about 7k', distance: 'about 7k', location: { country: 'France' } },
            { ...submission, _id: 'r3', time: 512345, existingResults: [{ _id: RESULT, racename: 'Riverbend 5K', distance: '5k', time: 121500 }, { _id: 'y', racename: 'Relay', time: 60000 }] }
        ],
        done: [
            { ...submission, ...CLOSED, _id: 'r4', status: 'added', result: RESULT }, { ...submission, ...CLOSED, _id: 'r5', status: 'already' },
            { ...submission, ...CLOSED, _id: 'r6', status: 'dismissed', dismissReason: 'Sent twice' }
        ]
    };
    await loginAs('admin');
    await page.route(/api\/result-submissions\?/, route => route.fulfill({ json: lists[new URL(route.request().url()).searchParams.get('status')] }));
    await open(page, '/result-submissions');
    await expect(page.locator('.crq-card')).toHaveCount(3);
    await picture(page, 'results-pending');
    if (!isMobile) {
        await tooltip(page, page.getByRole('button', { name: 'Already entered' }).first(), 'results-already');
        await tooltip(page, page.getByText('not on the roster'), 'results-roster');
        await tooltip(page, page.getByText('race on the site', { exact: true }), 'results-race');
    }
    await page.getByRole('button', { name: 'Dismiss' }).first().click();
    await picture(page, 'results-dismiss');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('tab', { name: 'Done' }).click();
    await expect(page.locator('.crq-card')).toHaveCount(3);
    await picture(page, 'results-done');
    await page.locator('.crq-card-head').last().click({ position: { x: 5, y: 5 } });
    await expect(page.locator('.crq-card-body')).toHaveCount(1);
    await picture(page, 'results-opened');
    lists.pending = [];
    await page.getByRole('tab', { name: 'To add' }).click();
    await picture(page, 'results-none');
    await answer(page, /api\/result-submissions\?/, 500, {});
    await page.getByRole('tab', { name: 'Done' }).click();
    await picture(page, 'results-error');
    expect(problems.splice(0).length).toBe(1);
});

// Batch 3 of the migration: the larger admin pages
test('race series: states', async ({ page, loginAs, problems, isMobile }) => {
    const series = {
        name: 'Cherry Pit 5K', names: ['Cherry Pit 5K'], racetype: { _id: 't1', name: '5k', surface: 'road' }, location: 'MD', clubRace: false, clubRaces: 0,
        firstDate: '2022-04-10T00:00:00.000Z', lastDate: '2027-04-10T00:00:00.000Z', total: 6, pending: 0, flagged: 0, offDistance: 0
    };
    const all = [
        { ...series, _id: 'g1', pending: 2, clubRace: true, clubRaces: 6 },
        { ...series, _id: 'g2', name: 'Riverbend', names: ['Riverbend', 'Riverbend 5K', 'Riverbend Run', 'The Riverbend', 'Riverbend Classic', 'Riverbend XL'], pending: 6, flagged: 2, location: '' },
        { ...series, _id: 'g3', name: 'Lakeside Half', offDistance: 2, clubRaces: 3, lastDate: '2022-09-10T00:00:00.000Z' },
        ...Array.from({ length: 55 }, (_, i) => ({ ...series, _id: 'h' + i, name: 'Series ' + (i + 1), names: ['Series ' + (i + 1)], pending: i < 27 ? 1 : 0 }))
    ];
    const race = { _id: RACE, racename: 'Riverbend 5K #12 2027', racedate: '2027-06-06T00:00:00.000Z', racetype: { name: '5k' }, location: 'MD' };
    const loose = [race, { ...race, _id: 'x2', racename: 'Moonlight Dash', location: 'PA' }];
    const pairs = [
        { first: { _id: 'g1', name: 'Cherry Pit 5K', count: 6 }, second: { type: 'series', _id: 'g2', name: 'Riverbend', count: 6 }, distance: '5k', why: 'similar names' },
        { first: { _id: 'g1', name: 'Cherry Pit 5K', count: 6 }, second: { type: 'race', _id: RACE, race }, distance: '5k', why: 'same words' }
    ];
    await loginAs('admin');
    await page.route(/api\/race-series(\/[a-z0-9-]+)*(\?|$)/, route => {
        const { pathname, searchParams } = new URL(route.request().url());
        if (route.request().method() !== 'GET') return route.fulfill({ status: 400, json: { error: 'Someone else changed it.' } });
        if (pathname.endsWith('/pending-count')) return route.fulfill({ json: { series: 29 } });
        if (pathname.endsWith('/ungrouped')) return route.fulfill({ json: searchParams.get('q') === 'none' ? { total: 0, races: [] } : { total: 240, races: loose } });
        if (pathname.endsWith('/possible-merges')) return route.fulfill({ json: pairs });
        return route.fulfill({ json: all });
    });
    await open(page, '/race-series');
    const rows = page.locator('.rs-table tbody tr'), search = page.locator('.rs-search');
    await expect(rows).toHaveCount(25);
    await picture(page, 'series-review');
    if (!isMobile) {
        await tooltip(page, page.getByText('2 flagged'), 'series-flagged');
        await tooltip(page, page.getByRole('button', { name: /Confirm all$/ }).first(), 'series-confirm');
    }
    await page.getByRole('button', { name: /Confirm all 28 unflagged/ }).click();
    await expect(dialogOf(page)).toBeVisible();
    await shot(page, 'series-bulk');
    await cancel(page, 'No');
    await page.getByLabel(/Only series with flagged/).check();
    await expect(rows).toHaveCount(1);
    await search.fill('nothing');
    await picture(page, 'series-review-none');
    await search.fill('');
    await page.getByRole('button', { name: /Confirm all$/ }).click();
    await expect(page.locator('.alert-danger')).toBeVisible();
    await picture(page, 'series-refused');

    await page.getByText('All series', { exact: true }).click();
    await expect(page).toHaveURL('/race-series?tab=all');
    await expect(rows).toHaveCount(50);
    await picture(page, 'series-all');
    await page.getByLabel(/club races only/).check();
    await expect(rows).toHaveCount(1);
    await page.getByLabel(/club races only/).uncheck();
    await search.fill('classic');
    await expect(rows).toHaveCount(1);
    await picture(page, 'series-all-search');

    await page.getByText('Ungrouped races', { exact: true }).click();
    await expect(rows).toHaveCount(2);
    await picture(page, 'series-ungrouped');
    await rows.first().locator('input').check();
    await expect(page.locator('.rs-selection input').first()).toHaveValue('Riverbend 5K');
    await picture(page, 'series-ungrouped-one');
    await page.locator('.rs-selection .select2-choice').click();
    await expect(openList(page).locator('.ui-select-choices-row').first()).toBeVisible();
    await openList(page).locator('input').fill('river');
    await shot(page, 'series-ungrouped-list');
    await openList(page).locator('.ui-select-choices-row').first().click();
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.locator('.rs-selection .alert-danger')).toBeVisible();
    await picture(page, 'series-ungrouped-refused');
    await page.locator('.rs-toolbar .rs-search').fill('none');
    await expect(rows).toHaveCount(0);
    await picture(page, 'series-ungrouped-none');

    await page.getByText('Possible merges', { exact: true }).click();
    await expect(rows).toHaveCount(2);
    await picture(page, 'series-merges');
    await page.getByRole('button', { name: 'Different races' }).last().click();
    await expect(rows.locator('.text-danger')).toBeVisible();
    await picture(page, 'series-merges-refused');
    pairs.length = 0;
    await open(page, '/race-series?tab=merges');
    await picture(page, 'series-merges-none');
    expect(problems.splice(0).length).toBe(3);
    await answer(page, '**/api/race-series', 500, {});
    await open(page, '/race-series');
    await picture(page, 'series-error');
    expect(problems.splice(0).length).toBe(1);
});

test('a race series: states', async ({ page, loginAs, problems, isMobile }) => {
    const type = { _id: 'a1', name: '5k', surface: 'road' };
    const race = { _id: RACE, racename: 'Riverbend 5K', racedate: '2027-06-06T00:00:00.000Z', racetype: type, location: 'MD', clubRace: false };
    const link = { race, status: 'confirmed', confirmedBy: 'adminuser', results: 12, offDistance: false };
    const series = {
        _id: SERIES, name: 'Riverbend', racetype: type, races: [
            { ...link, status: 'suggested', reason: 'Same name and distance', confirmedBy: undefined },
            { ...link, race: { ...race, _id: 'x2', clubRace: true, racedate: '2026-06-07T00:00:00.000Z' } },
            { ...link, race: { ...race, _id: 'x3', racetype: { name: '6k' }, racedate: '2025-06-01T00:00:00.000Z' }, offDistance: true, confirmedBy: undefined }
        ]
    };
    await loginAs('admin');
    await page.route(/api\/race-series(\/[a-z0-9-]+)*(\?|$)/, route => {
        const { pathname, searchParams } = new URL(route.request().url());
        if (route.request().method() !== 'GET') return route.fulfill({ status: 400, json: { error: 'Someone else changed it.' } });
        if (pathname.endsWith('/pending-count')) return route.fulfill({ json: { series: 1 } });
        if (pathname.endsWith('/ungrouped')) return route.fulfill({ json: { total: 1, races: searchParams.get('q') === 'none' ? [] : [{ ...race, _id: 'x9' }] } });
        if (pathname.endsWith('/race-series')) return route.fulfill({ json: [{ ...series, total: 3 }, { _id: 'g2', name: 'Cherry Pit 5K', racetype: type, total: 6 }] });
        return route.fulfill({ json: series });
    });
    await answer(page, /api\/racetypes/, 200, [type, { _id: 'a2', name: '10k', surface: 'trail' }]);
    await open(page, '/race-series/' + SERIES);
    const rows = page.locator('.rs-table tbody tr');
    await expect(rows).toHaveCount(3);
    await picture(page, 'one-series');
    if (!isMobile) {
        await tooltip(page, rows.first().getByText('same distance'), 'one-series-distance');
        await tooltip(page, page.locator('.rs-back'), 'one-series-back');
    }
    await page.getByText(/^to review \(1\)$/).click();
    await expect(rows.first().locator('.rs-check input')).toBeChecked();
    await picture(page, 'one-series-selected');
    await page.locator('.rs-selection .select2-choice').click();
    await shot(page, 'one-series-move');
    await openList(page).locator('.ui-select-choices-row').first().click();
    await page.getByRole('button', { name: 'Move', exact: true }).click();
    await expect(page.locator('.alert-danger')).toBeVisible();
    await picture(page, 'one-series-refused');
    await page.getByText('none', { exact: true }).click();
    await page.getByPlaceholder(/Search races that are/).fill('river');
    await expect(rows).toHaveCount(4);
    await picture(page, 'one-series-add');
    await page.getByPlaceholder(/Search races that are/).fill('none');
    await expect(page.getByText('No ungrouped race matches.')).toBeVisible();
    await page.locator('.rs-section .select2-choice').click();
    await openList(page).locator('.ui-select-choices-row').first().click();
    await page.getByRole('button', { name: 'Merge', exact: true }).click();
    await expect(dialogOf(page)).toBeVisible();
    await shot(page, 'one-series-merge');
    await cancel(page, 'No');
    await page.getByRole('button', { name: 'Delete series' }).click();
    await expect(dialogOf(page)).toBeVisible();
    await shot(page, 'one-series-delete');
    await cancel(page, 'No');
    series.races.forEach(l => { l.race = { ...l.race, clubRace: true }; l.status = 'confirmed'; });
    await open(page, '/race-series/' + SERIES);
    await picture(page, 'one-series-club');
    expect(problems.splice(0).length).toBe(1);
    await answer(page, '**/api/race-series/' + SERIES, 404, {});
    await open(page, '/race-series/' + SERIES);
    await picture(page, 'one-series-gone');
    expect(problems.splice(0).length).toBe(1);
});

test('report: states', async ({ page, loginAs }) => {
    await page.addInitScript(() => {
        // Kept, not put on this computer's clipboard
        window.copied = [];
        Object.defineProperty(navigator, 'clipboard', { value: {
            writeText: async text => { window.copied.push(text); },
            write: async items => { for (const type of items[0].types) window.copied.push(await (await items[0].getType(type)).text()); }
        } });
    });
    await loginAs('admin');
    await answer(page, /api\/result-submissions\/highlights/, 200, [
        { note: 'Won the raffle', memberId: id('b1', 1), racedate: '2027-05-30', runner: 'Robin Ashdown', racename: 'Berlin Lights 10K' },
        { note: 'Ran abroad', runner: 'Pat Visitor', racedate: '2027-06-01', racename: 'Elsewhere' }
    ]);
    await open(page, '/report');
    await page.getByRole('button', { name: 'Generate Reports' }).click();
    await expect(page.locator('.report-empty')).toBeVisible();
    await picture(page, 'report-empty');
    const from = page.locator('.report-date input').first();
    await from.fill('2027-05');
    await expect(page.getByRole('button', { name: 'Generate Reports' })).toBeDisabled();
    await from.fill('2027-05-01');
    await page.getByRole('button', { name: 'Generate Reports' }).click();
    await expect(page.locator('.report-rendered table')).toBeVisible();
    // (the time it was made, in the first one)
    await page.locator('textarea').first().evaluate(box => { box.value = box.value.replace(/"generatedAt": "[^"]+"/, '"generatedAt": ""'); });
    await picture(page, 'report');
    await page.getByRole('button', { name: 'Copy' }).first().click();
    await expect(page.getByRole('button', { name: 'Copied' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Copied' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Copy' }).nth(1).click();
    await page.getByRole('button', { name: /Copy|Copied/ }).nth(2).click();
    await page.getByRole('button', { name: /Copy|Copied/ }).nth(3).click();
    await expect.poll(() => page.evaluate(() => window.copied.length)).toBe(5);
    // Word for word what AngularJS wrote
    expect((await page.evaluate(() => window.copied)).join('\n=====\n').replace(/"generatedAt": "[^"]+"/, '')).toMatchSnapshot('report.txt');
});

test('requirements: states', async ({ page, loginAs, isMobile }) => {
    await loginAs('admin');
    await open(page, '/stats/requirements');
    const rows = page.locator('.requirements-page .member-table tbody tr');
    await expect(rows.first()).toBeVisible();
    if (!isMobile) {
        await tooltip(page, page.getByText('Transition', { exact: true }).first(), 'requirements-transition');
        await tooltip(page, rows.first().locator('[data-label="Qualifying"] .hoverhand').first(), 'requirements-needs');
        const orders = [];
        for (const title of ['Member', 'Member', 'Races', 'Races', 'Qualifying', 'Best Age Grade', 'Best Age Grade', 'Volunteer Jobs', 'Volunteer Jobs', 'Status', 'Status', 'Status']) {
            await page.locator('.requirements-page th', { hasText: title }).click();
            await page.waitForTimeout(100);
            const arrows = await page.locator('.requirements-page th i').evaluateAll(all => all.map(i => i.className.replace('fa', '').trim()).join('|'));
            orders.push(title + ' ' + arrows + ': ' + (await rows.locator('.pc-main a').allTextContents()).map(name => name.replace(/\s+/g, ' ').trim()).join(', '));
        }
        expect(orders.join('\n')).toMatchSnapshot('requirements-orders.txt');
    }
    await rows.locator('[data-label="Volunteer jobs"] .hoverhand').first().click();
    await expect(dialogOf(page)).toBeVisible();
    await shot(page, 'requirements-jobs');
    await cancel(page, 'Close');
    await page.locator('.requirements-page select').selectOption({ label: '2026' });
    await expect(page.locator('.card-header')).toContainText('2026');
    await picture(page, 'requirements-2026');
    await page.locator('.requirements-page select').selectOption({ label: '2013' });
    await expect(page.locator('.empty-container')).toBeVisible();
    await picture(page, 'requirements-none');
});

test('requirements: ready for 2028', async ({ page, loginAs }) => {
    await loginAs('captain');
    await open(page, '/stats/requirements');
    await page.getByRole('tab', { name: 'Ready for 2028?' }).click();
    await expect(page.locator('.req-ready-table tbody tr').first()).toBeVisible();
    await picture(page, 'requirements-ready');
    await page.locator('.req-group:enabled').last().click();
    await page.mouse.move(0, 0);
    await picture(page, 'requirements-ready-group');
});

test('comp race forms: states', async ({ page, loginAs, problems, isMobile }) => {
    const race = { racename: 'Lakeside Half Marathon', racedate: '2027-09-19T00:00:00.000Z' };
    const form = { title: 'Lakeside Half comp entries', race, uniqueId: 'lakeside', isOpen: true, createdAt: '2027-06-01T16:00:00.000Z', responseCount: 4 };
    const forms = [
        { ...form, _id: 'f1', description: '<p>Two free entries for <b>members</b>, and a discount for everybody else.</p>', closesAt: '2027-08-01T03:59:00.000Z' },
        { ...form, _id: 'f2', title: 'Only a title', race: null, isOpen: false, responseCount: 1 }, { ...form, _id: 'f3', description: 'Short', race: { racename: 'No date' }, responseCount: 0 }
    ];
    await loginAs('captain');
    await page.route(/api\/comprace-forms(\?|$)/, route => route.request().method() === 'GET' ? route.fulfill({ json: forms }) : route.fulfill({ status: 400, json: { error: 'That URL ID is taken.' } }));
    await open(page, '/comp-race-forms');
    await expect(page.locator('.crf-form-item')).toHaveCount(3);
    await picture(page, 'forms');
    await page.getByRole('button', { name: 'New Form' }).click();
    const dialog = dialogOf(page), field = label => dialog.locator('.form-group', { hasText: label }).locator('input:not([type=checkbox])').first();
    await expect(dialog.locator('select option')).toHaveCount(13);
    await shot(page, 'form-new');
    await dialog.getByRole('button', { name: 'Create Form' }).click();
    await shot(page, 'form-no-title');
    await field('Form Title').fill('Harbor comps');
    await field('Race Name').fill(' Harbor City: Marathon! ');
    await expect(field('Form URL ID')).toHaveValue('harbor-city-marathon');
    await field('Form URL ID').fill('Harbor--2027 x');
    await expect(field('Form URL ID')).toHaveValue('harbor-2027x');
    await field('Race Date').fill('2027-10-17');
    await dialog.locator('select').selectOption({ label: 'Marathon (road)' });
    await field('Closes at').fill('2027-09-01T20:30');
    await dialog.locator('.crf-chip', { hasText: 'Closed' }).click();
    await dialog.getByLabel('Split comps by gender').check();
    await dialog.getByLabel('Split discounts by gender').check();
    await shot(page, 'form-filled');
    await dialog.getByRole('button', { name: 'Create Form' }).click();
    await expect(dialog.locator('.alert-danger')).toBeVisible();
    await page.locator('.modal').evaluate(box => { box.scrollTop = 0; });
    await shot(page, 'form-refused');
    await cancel(page);
    forms.length = 0;
    await open(page, '/comp-race-forms');
    await picture(page, 'forms-none');
    await answer(page, /api\/comprace-forms(\?|$)/, 500, {});
    await open(page, '/comp-race-forms');
    await picture(page, 'forms-error');
    expect(problems.splice(0).length).toBe(2);
});

test('a comp race form: states', async ({ page, loginAs, problems, isMobile }) => {
    const past = { _id: RACE, racename: 'Riverbend 5K', racedate: '2027-05-06T00:00:00.000Z' };
    const person = (n, firstname, sex, time, agegrade, projectedTimeCentiseconds, projectedAgeGrade, more) => ({
        _id: 'p' + n, member: { _id: 'm' + n, firstname, lastname: 'Runner', username: 'runner' + n, sex, membershipDates: [{ start: '20' + (10 + n) + '-01-01T00:00:00.000Z' }] },
        user: { username: 'user' + n, email: firstname.toLowerCase() + '@example.com' }, recentResult: { race: past, time, agegrade }, projectedTimeCentiseconds, projectedAgeGrade,
        submittedAt: '2027-06-0' + n + 'T1' + n + ':05:00.000Z', ...more
    });
    const responses = [
        person(1, 'Ann', 'Female', 121500, 71.23, 560000, 75.55, { comments: 'Aiming for a PB, as last year, on a flat course' }),
        person(2, 'Bob', 'Male', 111500, 81.2, 500000, 80.1, { recentResult: { race: { racename: 'Typed in', racedate: past.racedate }, time: 111500, agegrade: 81.2 } }),
        person(3, 'Cid', 'Male', 131500, 61.2, null, null), person(4, 'Dee', 'Female', 125500, 74.9, 590000, 74.9),
        person(5, 'Eve', 'Female', 0, 0, 610000, 70, { recentResult: null, member: undefined }), person(6, 'Fay', 'F', 128500, null, 570000, 72.31, { submittedAt: null })
    ];
    const form = {
        _id: FORM, title: 'Lakeside Half comp entries', description: '<p>Two <b>free</b> entries.</p>', uniqueId: 'lakeside', isOpen: true, closesAt: '2027-08-01T03:59:00.000Z',
        race: { racename: 'Lakeside Half Marathon', racedate: '2027-09-19T00:00:00.000Z', racetype: { _id: id('a1', 4), name: 'Half Marathon', surface: 'road' } },
        numComps: 2, numDiscounts: 1, resultsLookbackMonths: 24, createdAt: '2027-06-01T16:00:00.000Z'
    };
    const reply = { form, responses };
    await page.addInitScript(() => {
        window.copied = [];
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied.push(text); } } });
    });
    await loginAs('captain');
    await page.route('**/api/comprace-forms/**', route => route.request().method() === 'GET' ? route.fulfill({ json: reply }) : route.fulfill({ status: 400, json: { error: 'That URL ID is taken.' } }));
    await open(page, '/comp-race-forms/detail?formId=' + FORM);
    const rows = page.locator('.crf-detail-table tbody tr');
    await expect(rows).toHaveCount(6);
    await picture(page, 'form');
    // Every way to sort, with who gets what
    const orders = [];
    const note = async what => orders.push(what + ': ' + (await rows.evaluateAll(all => all.map(row =>
        row.querySelector('.crf-td-name').innerText.trim().split(' ')[0] + ' ' + row.className.replace(/ng-\S+|crf-row-/g, '').split(/\s+/).filter(Boolean).sort().join('+')))).join(', '));
    const sorts = page.locator('.crf-sort-select');
    for (const label of (await sorts.locator('option').allTextContents()).map(text => text.trim())) {
        if (label === 'Random') continue;
        await sorts.selectOption({ label });
        await page.waitForTimeout(100);
        await note(label);
    }
    if (!isMobile) {
        for (const title of ['Member', 'Member', 'Recent Race', 'AG%', 'Proj. Time', 'Submitted']) {
            await page.locator('.crf-th-sortable', { hasText: title }).first().click();
            await page.waitForTimeout(100);
            await note('Column ' + title);
        }
        await picture(page, 'form-column');
        await tooltip(page, page.locator('.crf-comment-icon'), 'form-comment');
        await tooltip(page, page.locator('.crf-chip-discount-email'), 'form-emails');
    }
    await page.getByPlaceholder('Search by name or race').fill('typed');
    await expect(rows).toHaveCount(1);
    await note('Search');
    await page.getByPlaceholder('Search by name or race').fill('');
    await sorts.selectOption({ label: 'Name (alphabetical)' });
    const menu = page.locator('.crf-email-dropdown > button');
    await menu.click();
    await shot(page, 'form-menu');
    await menu.click();
    for (const name of ['All comp emails', 'First half', 'Second half', 'First third', 'Second third', 'Last third']) {
        await menu.click();
        await page.locator('.crf-email-dropdown-item', { hasText: name }).click();
    }
    await page.locator('.crf-chip-discount-email').click();
    await page.getByRole('button', { name: 'No comp/discount emails' }).click();
    // (two comps make no last third: an alert says so instead)
    await expect.poll(() => page.evaluate(() => window.copied.length)).toBe(7);
    expect(orders.concat(await page.evaluate(() => window.copied)).join('\n')).toMatchSnapshot('comp-form.txt');
    await expect(page.getByText('Copied!')).toHaveCount(0);

    await page.getByRole('button', { name: 'Edit', exact: false }).first().click();
    await expect(page.locator('.crf-edit-form select option')).toHaveCount(13);
    await picture(page, 'form-edit');
    await page.locator('.crf-edit-form .select2-choice').click();
    await expect(openList(page).locator('.ui-select-choices-row').first()).toBeVisible();
    await openList(page).locator('input').fill('tide');
    await expect(openList(page).locator('.ui-select-choices-row')).toHaveCount(5);
    // (on a phone, the tab bar comes and goes while typing)
    if (!isMobile) await shot(page, 'form-races');
    await openList(page).locator('.ui-select-choices-row').first().click();
    await page.getByLabel('Split comps by gender').check();
    await page.getByLabel(/Split discounts by/).check();
    await page.locator('.crf-edit-form').getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('.crf-edit-form .alert-danger')).toBeVisible();
    await picture(page, 'form-edit-refused');
    expect(problems.splice(0).length).toBe(1);

    // Split by gender, and linked to the race once run
    Object.assign(form, { splitCompsByGender: true, splitDiscountsByGender: true, numCompsMale: 1, numCompsFemale: 1, numDiscountsMale: 1, numDiscountsFemale: 1, isOpen: false, closesAt: null, description: '' });
    form.race.linkedRace = RACE;
    responses[0].actualResult = { time: 550000, agegrade: 76.5 };
    responses[1].actualResult = { time: 510000, agegrade: 79 };
    responses[3].actualResult = { time: 590000, agegrade: 74.9 };
    await open(page, '/comp-race-forms/detail?formId=' + FORM);
    await expect(rows).toHaveCount(6);
    await picture(page, 'form-split');
    Object.assign(form, { numCompsMale: 0, numCompsFemale: 0, numDiscountsMale: 0, numDiscountsFemale: 0 });
    responses.length = 0;
    await open(page, '/comp-race-forms/detail?formId=' + FORM);
    await picture(page, 'form-no-responses');
    await answer(page, '**/api/comprace-forms/**', 500, {});
    await open(page, '/comp-race-forms/detail?formId=' + FORM);
    await picture(page, 'form-error');
    expect(problems.splice(0).length).toBe(1);
});

const APPLICATIONS = () => {
    const standard = { minAgeGrade: 72, minLong: 1, longMeters: 5000 }, by = 'captainuser', at = '2027-06-10T14:05:00.000Z';
    const races = [
        { racename: 'Riverbend 5K', racedate: '2027-04-10T00:00:00.000Z', racetype: { name: '5k', meters: 5000 }, timeCentiseconds: 104000, agegrade: 74.46, resultlink: 'https://example.com/r1' },
        { racename: 'Harbor Mile', racedate: '2027-04-11T00:00:00.000Z', racetype: { name: '1 mile', meters: 1609 }, timeCentiseconds: 366100, agegrade: 71.4 }
    ];
    const one = {
        sex: 'male', email: 'hollis@example.com', dateofbirth: '1991-06-16T00:00:00.000Z', races, standard, status: 'pending', isClubMember: true, committedToRaces: true,
        motivation: 'I like running\nwith other people.', createdAt: '2027-06-01T16:00:00.000Z'
    };
    const reviewed = { reviewedByUsername: by, reviewedAt: '2027-06-08T16:00:00.000Z' };
    const email = { subject: 'Welcome to the team', body: '<p>Hi Maren,</p><p style="color: #c00">Welcome! See <a href="https://example.com">the site</a>.</p><ul><li>One</li></ul>', sentAt: at, sentByUsername: by };
    return [
        { ...one, _id: 'a1', firstname: 'Hollis', lastname: 'Quillfeather' },
        { ...one, _id: 'a2', firstname: 'Ida', lastname: 'Late', sex: 'female', isClubMember: false, committedToRaces: false, motivation: '', races: [races[1], { ...races[1], agegrade: null, timeCentiseconds: null }] },
        { ...one, ...reviewed, _id: 'a3', firstname: 'Maren', lastname: 'Stroud', status: 'approved', isClubMember: undefined, member: { firstname: 'Maren', lastname: 'Stroud', username: 'marenstroud' }, isReturningMember: true,
            approvalEmail: email, teamNotified: true, teamNotifiedByUsername: by, teamNotifiedAt: at, addedToGroupsIo: true, addedToGroupsIoAt: at, signalInvited: true, signalInvitedAt: at, signalInvitedByUsername: by, signalEmail: { sentAt: at } },
        { ...one, ...reviewed, _id: 'a4', firstname: 'Ned', lastname: 'New', status: 'approved' },
        { ...one, ...reviewed, _id: 'a5', firstname: 'Oda', lastname: 'Out', status: 'rejected', reviewNotes: 'Too slow for now.\nAsk again in a year.', standard: undefined },
        { ...one, ...reviewed, reviewedByUsername: undefined, _id: 'a6', firstname: 'Per', lastname: 'Post', status: 'rejected', rejectionEmail: { ...email, subject: 'Your application' } }
    ];
};
const routeApplications = async (page, state) => {
    await page.route(/api\/team-applications(\?|$)/, route => {
        const status = new URL(route.request().url()).searchParams.get('status');
        return state.failed ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: {
            applications: state.applications.filter(one => !status || one.status === status), statusCounts: { pending: 2, approved: 2, rejected: 2 }, minAgeGrade: 70, raceCommitment: 8
        } });
    });
};

test('applications: states', async ({ page, loginAs, problems, isMobile }) => {
    const state = { applications: APPLICATIONS() };
    await routeApplications(page, state);
    await loginAs('admin');
    await open(page, '/applications');
    await expect(page.locator('.feed-item')).toHaveCount(2);
    await picture(page, 'applications');
    await page.getByRole('tab', { name: 'All' }).click();
    await expect(page.locator('.feed-item')).toHaveCount(6);
    await picture(page, 'applications-all');
    for (const name of ['Hollis Quillfeather', 'Ida Late', 'Maren Stroud', 'Oda Out', 'Per Post']) await page.getByText(name, { exact: true }).first().click();
    await expect(page.locator('.ta-detail')).toHaveCount(5);
    await picture(page, 'applications-opened');
    if (!isMobile) {
        await tooltip(page, page.locator('.ta-result-link').first(), 'application-link');
        await tooltip(page, page.locator('.feed-item').nth(2).getByRole('button', { name: 'Signal' }), 'application-signal');
        await tooltip(page, page.locator('.feed-item').nth(2).getByRole('button', { name: 'Email sent' }), 'application-sent');
    }
    await open(page, '/applications?id=a4');
    await expect(page.locator('.ta-detail')).toHaveCount(1);
    await picture(page, 'applications-one');
    state.applications = [];
    await page.getByRole('tab', { name: 'Pending' }).click();
    await expect(page.locator('.feed-item')).toHaveCount(0);
    await picture(page, 'applications-none');
    await page.getByRole('tab', { name: 'Rejected' }).click();
    await picture(page, 'applications-none-rejected');
    state.failed = true;
    await page.getByRole('tab', { name: 'Approved' }).click();
    await picture(page, 'applications-error');
    expect(problems.splice(0).length).toBe(1);
});

test('application dialogs: states', async ({ page, loginAs, problems }) => {
    await routeApplications(page, { applications: APPLICATIONS() });
    const refused = { status: 400, json: { error: 'The server said no.' } };
    let matches = [];
    await page.route('**/member-matches', route => route.fulfill({ json: { matches } }));
    await page.route(/team-applications\/a\d\/(approve|reject|send-email|flags.*)$/, route => route.fulfill(refused));
    let sentBefore = null;
    await page.route('**/email-template?*', route => route.fulfill({ json: {
        subject: 'Welcome to the team', body: '<p>Hi,</p>\n<p style="color: #c00">Welcome! See <a href="https://example.com">the site</a>.</p>', previouslySentAt: sentBefore,
        copy: sentBefore ? { mode: 'Cc', address: 'captains@example.com' } : { mode: 'Bcc', address: 'captains@example.com' }
    } }));
    await loginAs('admin');
    await open(page, '/applications');
    await page.getByRole('tab', { name: 'All' }).click();
    const row = name => page.locator('.feed-item', { hasText: name });
    const button = name => dialogOf(page).getByRole('button', { name });

    await row('Hollis').getByRole('button', { name: 'Approve' }).click();
    await expect(dialogOf(page)).toContainText('No existing member');
    await shot(page, 'approve-new');
    await button('Approve & Create Member').click();
    await expect(dialogOf(page)).toContainText('The server said no.');
    await cancel(page);
    matches = [
        { ...ROBIN, dateofbirth: '1980-02-03T00:00:00.000Z', memberStatus: 'past', membershipDates: [{ start: '2015-01-15T12:00:00.000Z', end: '2017-05-15T12:00:00.000Z' }, { start: '2019-02-15T12:00:00.000Z' }], matchedOn: 'name' },
        { _id: 'm2', firstname: 'Hollis', lastname: 'Old', memberStatus: 'current', dateofbirth: '1991-06-16T00:00:00.000Z', alternateFullNames: ['Hollis Quillfeather', 'H. Q.'], matchedOn: 'alternate', matchedAlternateName: 'Hollis Quillfeather', membershipDates: [] }
    ];
    await row('Hollis').getByRole('button', { name: 'Approve' }).click();
    await expect(dialogOf(page).getByRole('radio')).toHaveCount(3);
    await shot(page, 'approve-matches');
    await button('Approve & Create Member').click();
    await expect(dialogOf(page)).toContainText('Please choose');
    await dialogOf(page).getByRole('radio').nth(1).check();
    await expect(button('Approve as Returning Member')).toBeVisible();
    await page.locator('.modal').evaluate(box => { box.scrollTop = box.scrollHeight; });
    await shot(page, 'approve-returning');
    await cancel(page);

    await row('Ida').getByRole('button', { name: 'Reject' }).click();
    await shot(page, 'reject');
    await button('Reject Application').click();
    await expect(dialogOf(page)).toContainText('The server said no.');
    await shot(page, 'reject-refused');
    await cancel(page);

    await row('Ned').getByRole('button', { name: 'Send approval' }).or(row('Ned').locator('.crf-chip-primary')).first().click();
    await expect(dialogOf(page).locator('.ta-email-preview')).toContainText('Welcome!');
    await shot(page, 'email');
    await dialogOf(page).locator('.ta-email-tabs button', { hasText: 'Edit' }).click();
    await shot(page, 'email-edit');
    await dialogOf(page).getByLabel('Subject').fill(' ');
    await button('Send Email').click();
    await expect(dialogOf(page)).toContainText('needs both');
    await cancel(page);
    await row('Ned').locator('.ta-chip-pending').last().click();
    await expect(button('Mark as done')).toBeVisible();
    await shot(page, 'email-signal');
    await cancel(page);
    sentBefore = '2027-06-10T14:05:00.000Z';
    await row('Maren').locator('.crf-actions .crf-chip-open').last().click();
    await expect(button('Send Again')).toBeVisible();
    await shot(page, 'email-again');
    await button('Untick').click();
    await expect(dialogOf(page)).toContainText('The server said no.');
    await cancel(page);

    // Asked before
    await row('Per').locator('.fa-undo').click();
    await expect(dialogOf(page)).toBeVisible();
    await shot(page, 'application-reopen');
    await cancel(page, 'No');
    await row('Maren').locator('.crf-chip-danger').click();
    await expect(dialogOf(page)).toBeVisible();
    await shot(page, 'application-delete');
    await cancel(page, 'No');
    expect(problems.splice(0).length).toBe(3);
});

test('email templates: states', async ({ page, loginAs, problems }) => {
    const template = { subject: 'Welcome, {{firstname}}', body: '<p>Hi {{firstname}},</p>\n<p>Welcome to the team.</p>', isCustom: false };
    const templates = [
        { ...template, key: 'k1', type: 'confirmation', label: 'Confirmation' },
        { ...template, key: 'k2', type: 'approval', label: 'Approval', isCustom: true, updatedByUsername: 'captainuser', updatedAt: '2027-06-10T14:05:00.000Z' },
        { ...template, key: 'k3', type: 'rejection', label: 'Rejection', isCustom: true }
    ];
    await routeApplications(page, { applications: [] });
    let unknownTokens = [];
    await page.route('**/api/email-templates', route => route.fulfill({ json: { templates, placeholders: [{ token: 'firstname', description: 'Their first name' }, { token: 'minAgeGrade', description: 'The standard' }] } }));
    await page.route('**/api/email-templates/*/preview', route => route.fulfill({ json: { subject: 'Welcome, Alex', body: '<p>Hi Alex,</p><p>Welcome to the team.</p>', sampleApplicant: 'Alex Runner', unknownTokens } }));
    await page.route(/email-templates\/\w+$/, route => route.request().method() === 'PUT' && route.request().postDataJSON().subject
        ? route.fulfill({ json: { ...templates[1], ...route.request().postDataJSON() } }) : route.fulfill({ status: 400, json: { error: 'The template needs a subject' } }));
    await loginAs('captain');
    await open(page, '/applications');
    await page.getByRole('button', { name: 'Email templates' }).or(page.locator('.ta-header-first')).first().click();
    const box = dialogOf(page), button = name => box.getByRole('button', { name });
    await expect(box.getByLabel('Subject')).toHaveValue('Welcome, {{firstname}}');
    await shot(page, 'templates');
    await button('Approval').click();
    await shot(page, 'templates-edited');
    await box.locator('#et-body').fill('<p>Hi {{frstname}},</p>');
    await expect(button('Save template')).toBeEnabled();
    unknownTokens = ['frstname', 'naem'];
    await box.locator('.ta-email-tabs button', { hasText: 'Preview' }).click();
    await expect(box).toContainText('Unknown placeholders');
    await shot(page, 'templates-preview');
    await button('Save template').click();
    await expect(box).toContainText('Template saved.');
    await expect(button('Save template')).toBeDisabled();
    await page.locator('.modal').evaluate(modal => { modal.scrollTop = modal.scrollHeight; });
    await shot(page, 'templates-saved');
    await box.getByLabel('Subject').fill('');
    await button('Save template').click();
    await expect(box).toContainText('The template needs a subject');
    await cancel(page, 'Close');
    expect(problems.splice(0).length).toBe(1);
});

const PHOTO = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="#7ab"/><circle cx="350" cy="350" r="150" fill="#fc8"/><rect x="250" y="500" width="200" height="400" fill="#358"/></svg>';
const svg = (page, url, body = PHOTO) => page.route(url, route => route.fulfill({ contentType: 'image/svg+xml', body }));
const DRAFT = {
    draftId: 'd1', suggestedName: 'riverbend-start', width: 1200, height: 900, crop: { x: 60, y: 120, width: 1000 }, autoCrop: { x: 60, y: 120, width: 1000 },
    limits: { minWidth: 400, maxWidth: 1200, reachShare: 0.6 }, layout: { width: 2280, height: 592, wideVisible: 0.845 }, photoUrl: '/uploads/photo.svg', notice: null
};

test('banners: states', async ({ page, loginAs, problems, isMobile }) => {
    const banner = { url: '/uploads/banners/one.jpg', copyright: { name: 'Pat Lens', url: 'https://example.com', color: '#ffffff' }, titlePosition: 'right', pinned: false, disabled: false };
    const former = { _id: 'gone', firstname: 'Greta', lastname: 'Gone', memberStatus: 'past' };
    const banners = [
        { ...banner, _id: 'n1', filename: 'finish.jpg', members: [ROBIN], pinned: true },
        { ...banner, _id: 'n2', filename: 'group-photo.jpg', members: [ROBIN, former], titlePosition: 'center', copyright: { name: '', url: '', color: '#ff0000' } },
        { ...banner, _id: 'n3', filename: 'old.jpg', members: [], disabled: true, titlePosition: 'left', fileMissing: true }, { ...banner, _id: 'n4', filename: 'start.jpg', members: [], copyright: undefined, titlePosition: undefined }
    ];
    await svg(page, '**/uploads/banners/**');
    await page.route('**/api/admin/banners', route => route.fulfill({ json: banners }));
    await page.route('**/api/admin/banners/n*', route => {
        const id = route.request().url().split('/').pop(), sent = route.request().postDataJSON();
        if (id === 'name-available') return route.fulfill({ json: { available: true, name: 'x' } });
        if (id === 'n2' || sent && sent.name) return route.fulfill({ status: 409, json: { error: 'Another banner is already called "start".' } });
        return route.fulfill({ json: { ...banners.find(one => one._id === id), ...sent, members: [] } });
    });
    await loginAs('admin');
    await open(page, '/banners');
    const cards = page.locator('.banner-card'), card = name => cards.filter({ hasText: name });
    await expect(cards).toHaveCount(4);
    await picture(page, 'banners');
    await page.getByRole('button', { name: /Current members without a banner/ }).click();
    await picture(page, 'banners-without');
    await page.getByRole('button', { name: /Current members without a banner/ }).click();
    await page.getByRole('button', { name: /Former members/ }).click();
    await expect(cards).toHaveCount(1);
    await picture(page, 'banners-former');
    await page.getByRole('button', { name: /Former members/ }).click();
    await page.getByPlaceholder('Search by image name').fill('nothing');
    await expect(cards).toHaveCount(0);
    await picture(page, 'banners-no-match');
    await page.getByPlaceholder('Search by image name').press('Escape');
    await expect(cards).toHaveCount(4);

    // A card changed, shown in the header, refused and renamed
    await card('start.jpg').locator('.banner-preview').click();
    await card('start.jpg').getByRole('button', { name: 'Left' }).click();
    await card('start.jpg').getByPlaceholder('Name').fill('Sam Shutter');
    await card('start.jpg').getByRole('button', { name: 'Pin' }).click();
    await card('start.jpg').getByRole('button', { name: 'Shown' }).click();
    await picture(page, 'banners-changed');
    await card('start.jpg').getByRole('button', { name: /Save$/ }).click();
    await expect(card('start.jpg').getByRole('button', { name: /Saved$/ })).toBeVisible();
    await card('group-photo').getByRole('button', { name: 'Right' }).click();
    await card('group-photo').getByRole('button', { name: /Save$/ }).click();
    await expect(card('group-photo').getByRole('button', { name: /Error$/ })).toBeVisible();
    await card('finish').getByRole('button', { name: 'Rename' }).click();
    const rename = page.locator('.banner-rename');
    await rename.locator('input').fill('start');
    await rename.locator('[type=submit]').click();
    await expect(rename).toContainText('already called');
    await picture(page, 'banners-refused');

    // Tagging members
    const tags = card('group-photo').locator('.banner-members-select');
    await tags.locator('input').click();
    await expect(tags.locator('.ui-select-choices-row').first()).toBeVisible();
    if (!isMobile) await shot(page, 'banner-members');
    await tags.locator('input').fill('a');
    await expect(tags.locator('.ui-select-choices-row')).not.toHaveCount(0);
    if (!isMobile) await shot(page, 'banner-members-search');
    await tags.locator('input').press('Enter');
    await expect(tags.locator('.select2-search-choice')).toHaveCount(3);
    await page.locator('.banner-subtitle').click();
    await picture(page, 'banners-tagged');
    await card('old.jpg').locator('.crf-chip-danger').click();
    await expect(dialogOf(page)).toBeVisible();
    await shot(page, 'banner-delete');
    await cancel(page, 'No');
    expect(problems.splice(0).length).toBe(2);
});

test('banner editor: states', async ({ page, loginAs, problems, isMobile }) => {
    await svg(page, '**/uploads/photo.svg');
    let draft = DRAFT, name = { available: true, name: 'riverbend-start' };
    await page.route('**/api/admin/banner-drafts?*', route => route.fulfill({ json: draft }));
    await page.route('**/api/admin/banner-drafts/d1**', route => route.fulfill({ json: {} }));
    await page.route('**/api/admin/banner-drafts/d1/preview', route => route.fulfill({ contentType: 'image/svg+xml', body: PHOTO }));
    await page.route('**/api/admin/banner-drafts/d1/save', route => route.fulfill({ status: 500, json: { error: 'The banner could not be saved (EACCES).' } }));
    await page.route('**/api/admin/banners/name-available?*', route => route.fulfill({ json: name }));
    await loginAs('admin');
    await open(page, '/banners');
    await page.getByRole('button', { name: 'New banner' }).click();
    const box = dialogOf(page), file = box.locator('input[type=file]'), photo = { name: 'IMG.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('photo') };
    await expect(file).toBeAttached();
    await shot(page, 'editor');
    await file.setInputFiles({ ...photo, name: 'IMG.HEIC', mimeType: 'image/heic' });
    await expect(box).toContainText('HEIC photos are not accepted. Export');
    await shot(page, 'editor-heic');
    await file.setInputFiles(photo);
    await expect(box).toContainText('Saved as riverbend-start.jpg');
    await shot(page, 'editor-photo');
    const at = async () => (await box.locator('.bstage-photo').evaluate(img => [img.style.left, img.style.top, img.style.width].map(value => Math.round(parseFloat(value))))).join(' ');
    const places = [await at()];
    const note = async () => { await page.waitForTimeout(150); places.push(await at()); };
    await page.locator('.modal-title').click();
    for (const key of ['ArrowLeft', 'Shift+ArrowUp', 'ArrowRight', 'ArrowDown']) await page.keyboard.press(key);
    await note();
    await box.locator('.bstage-zoom input').fill('600');
    await note();
    if (!isMobile) {
        const stage = await box.locator('.bstage').boundingBox();
        await page.mouse.move(stage.x + 300, stage.y + 150);
        await page.mouse.down();
        await page.mouse.move(stage.x + 360, stage.y + 130, { steps: 5 });
        await page.mouse.up();
        await note();
        await page.mouse.wheel(0, -200);
        await note();
        await page.mouse.wheel(0, 9000);
        await note();
    }
    await box.locator('.bstage-zoom input').fill('300');
    await note();
    expect(places.join('\n')).toMatchSnapshot('banner-framing.txt');
    await box.getByRole('button', { name: 'Wide screen' }).click();
    await box.getByLabel('Show title').uncheck();
    await shot(page, 'editor-wide');
    await box.getByRole('button', { name: 'Narrow screen' }).click();
    await box.getByRole('button', { name: 'Preview the banner' }).click();
    await expect(box.getByAltText('Banner preview')).toBeVisible();
    await box.getByRole('button', { name: 'Automatic framing' }).click();
    await expect(box).toContainText('framing changed since');
    await expect(box.getByRole('button', { name: 'Automatic framing' })).toBeDisabled();
    name = { available: false, reason: 'Another banner is already called "start".' };
    await box.getByLabel('Banner name').fill('start');
    await expect(box).toContainText('already called');
    await expect(box.getByRole('button', { name: 'Save banner' })).toBeDisabled();
    await page.locator('.modal').evaluate(modal => { modal.scrollTop = 0; });
    await shot(page, 'editor-name-taken');
    name = { available: true, name: 'finish' };
    await box.getByLabel('Banner name').fill('finish');
    await expect(box).toContainText('Saved as finish.jpg');
    await box.getByRole('button', { name: 'Save banner' }).click();
    await expect(box).toContainText('EACCES');
    await page.locator('.modal').evaluate(modal => { modal.scrollTop = modal.scrollHeight; });
    await shot(page, 'editor-refused');
    draft = { ...DRAFT, notice: 'No face was found in this photo: the framing starts from the whole width. Move it so the runner is on the left.' };
    await box.getByRole('button', { name: 'Another photo' }).click();
    await file.setInputFiles(photo);
    await expect(box).toContainText('No face was found');
    await page.locator('.modal').evaluate(modal => { modal.scrollTop = 0; });
    await shot(page, 'editor-notice');
    await cancel(page);
    expect(problems.splice(0).length).toBe(1);
});


// The public pages, first pictured in AngularJS
const window1 = async (page, name) => {
    await page.waitForTimeout(600);
    await expect(page).toHaveScreenshot('public-' + name + '.png', { mask: jumpy(page) });
};
// What the server gives, changed on its way: change(data) => data
const changed = (page, url, change) => page.route(url, async route => {
    const response = await route.fetch();
    await route.fulfill({ response, json: change(await response.json()) });
});

for (const [name, url] of [['age', '/records/age'], ['year', '/records/year']]) {
    test('record grids: ' + name, async ({ page, loginAs, isMobile }) => {
        // (the colours are dealt by chance)
        await page.addInitScript(() => { Math.random = () => 0; });
        await loginAs('member');
        await open(page, url);
        const button = text => page.locator('.age-records-filters label').getByText(text, { exact: true });
        await picture(page, 'grid-' + name);
        const cell = page.locator('td.record-cell.has-record').nth(3);
        if (!isMobile) {
            await cell.hover();
            await expect(page.locator('.tooltip')).toBeVisible();
            await expect(page).toHaveScreenshot('public-grid-' + name + '-tooltip.png');
        }
        await page.locator('.member-grid .member-badge').first().click();
        await picture(page, 'grid-' + name + '-member');
        await button('Age Grade').click();
        await button('Women').click();
        await picture(page, 'grid-' + name + '-women-agegrade');
        await button('Custom').click();
        await picture(page, 'grid-' + name + '-custom');
        await page.locator('.custom-distance-header-actions').getByText('None').click();
        await picture(page, 'grid-' + name + '-none');
        await page.locator('.custom-distance-group').first().getByText('All', { exact: true }).click();
        await expect(page.locator('.custom-distance-option input').first()).toBeChecked();
        await page.locator('.custom-distance-option input').first().uncheck();
        await page.locator('.custom-filter-toggle').click();
        await picture(page, 'grid-' + name + '-folded');
        // All of it is remembered
        await open(page, url);
        await picture(page, 'grid-' + name + '-again');
        await button('Track').click();
        await button('Time').click();
        await picture(page, 'grid-' + name + '-track');
    });
}

test('awards: states', async ({ page }) => {
    const roy = (name, text, img) => ({ name, text, value: img ? { img } : undefined });
    await svg(page, '**/uploads/roy.svg');
    await changed(page, '**/api/members?*', members => members.map((member, i) => ({
        ...member,
        achievements: [
            [roy('ROY', 'Runner of the Year Open Female 2025', '/uploads/roy.svg'), roy('MUTROY', 'Mountain/Ultra/Trail Runner of the Year Female 2025')],
            [roy('ROY', 'Runner of the Year Open Male 2025', '/uploads/roy.svg')], [roy('ROY', 'Runner of the Year Master Female 2024')], [roy('ROY', 'Runner of the Year')]
        ][i] || []
    })));
    await open(page, '/stats/awards');
    await expect(page.locator('.award-tile')).toHaveCount(5);
    await picture(page, 'awards');
});

// The Stats pages on a phone, with real touches: whatever the pace, the page
// swiped to is on the screen in the end, with nothing left over it
const fingers = async page => {
    const cdp = await page.context().newCDPSession(page);
    const send = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    // 1: to the next tab, -1: to the previous one
    const swipe = async (way, y = 700) => {
        const from = way > 0 ? 340 : 50;
        await send('touchStart', [from, y]);
        for (let i = 1; i <= 8; i++) {
            await send('touchMove', [from - way * 260 * i / 8, y + i]);
            await page.waitForTimeout(12);
        }
        await send('touchEnd');
    };
    return { send, swipe };
};
const settledOn = async (page, tab) => {
    await expect(page).toHaveURL(new RegExp('/stats/' + tab + '$'));
    await expect(page.locator('.stats-swipe-panel')).toHaveCount(0, { timeout: 10000 });
    await expect(page.locator('.stats-shell .nav-tabs .nav-link.active')).toHaveCount(1);
    await expect.poll(() => page.locator('.stats-view .jumbotron').first().evaluate(el => Math.round(el.getBoundingClientRect().left))).toBe(0);
};
test('stats: swiped at any pace', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'on a phone only');
    test.setTimeout(60000);
    const { swipe } = await fingers(page);
    await open(page, '/stats/team');
    for (const pause of [500, 3300, 3500, 3700]) {
        await swipe(1);
        await page.waitForTimeout(pause);
        await swipe(1);
        await settledOn(page, 'us-map');
        await swipe(-1);
        await page.waitForTimeout(pause);
        await swipe(-1);
        await settledOn(page, 'team');
    }
});
test('stats: swiped before the page is there, on a slow connection', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'on a phone only');
    const { swipe } = await fingers(page);
    await open(page, '/stats/awards');
    await page.route('**/dist/ng/**', async route => { await new Promise(done => setTimeout(done, 2000)); await route.continue(); });
    await swipe(-1, 400);
    await expect(page).toHaveURL(/year-in-review$/);
    // The cover stays while there is nothing under it
    await page.waitForTimeout(1000);
    if (!await page.locator('.stats-view .jumbotron').count()) await expect(page.locator('.stats-swipe-panel')).toHaveCount(1);
    await settledOn(page, 'year-in-review');
});
test('stats: swiped on a chart, but not on a map', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'on a phone only');
    const { swipe } = await fingers(page);
    const middle = async what => {
        await page.locator(what).first().evaluate(el => el.scrollIntoView({ block: 'center' }));
        const { y, height } = await page.locator(what).first().boundingBox();
        return y + height / 2;
    };
    await open(page, '/stats/team');
    await swipe(1, await middle('.d3-pie-svg'));
    await settledOn(page, 'volunteering');
    await swipe(1, await middle('.vs-chart canvas'));
    await settledOn(page, 'us-map');
    await swipe(1, await middle('.race-map svg'));
    await page.waitForTimeout(500);
    await settledOn(page, 'us-map');
});
test('stats: a swipe given up, by a second finger or a page drawn again', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'on a phone only');
    const { send, swipe } = await fingers(page);
    await open(page, '/stats/team');
    await send('touchStart', [300, 700]);
    await send('touchMove', [260, 700]);
    await send('touchMove', [150, 700]);
    await expect(page.locator('.stats-swipe-panel')).toHaveCount(1);
    await send('touchStart', [150, 700], [200, 500]);
    await send('touchEnd');
    await settledOn(page, 'team');
    await swipe(1);
    await settledOn(page, 'volunteering');
    // What the finger is on goes, in the middle of the swipe
    await send('touchStart', [340, 700]);
    await send('touchMove', [300, 700]);
    await page.evaluate(() => document.elementFromPoint(300, 700).remove());
    for (const x of [250, 200, 120, 80]) await send('touchMove', [x, 700]);
    await send('touchEnd');
    await settledOn(page, 'us-map');
    // A short one goes back
    await send('touchStart', [300, 700]);
    for (const x of [280, 270, 260]) { await send('touchMove', [x, 700]); await page.waitForTimeout(120); }
    await send('touchEnd');
    await settledOn(page, 'us-map');
});

test('about age grading: states', async ({ page, isMobile }) => {
    await open(page, '/about-agegrading');
    const graph = page.locator('.agx-plot svg');
    if (!isMobile) {
        for (const [i, x, name] of [[0, 0.3, 'young'], [0, 0.9, 'old'], [2, 0.55, 'distance']]) {
            await graph.nth(i).scrollIntoViewIfNeeded();
            const box = await graph.nth(i).boundingBox();
            await page.mouse.move(box.x + box.width * x, box.y + box.height * 0.5);
            await expect(page.locator('.agx-readout')).toBeVisible();
            await window1(page, 'about-' + name);
        }
        await page.mouse.down();
        await page.mouse.up();
    }
    await page.locator('.about-ag-tryit').getByRole('button', { name: 'Women' }).click();
    await page.locator('#agxAge').fill('81');
    await page.locator('#agxDistance').selectOption({ label: '30K' });
    await expect(page.locator('.about-ag-steps')).toContainText('An 81-year-old woman');
    await picture(page, 'about-women');
    await page.locator('#agxDistance').selectOption({ label: '5 mi' });
    await page.locator('.agx-ruler-mark').filter({ hasText: '4 mi' }).locator('.agx-hit').click({ force: true });
    await expect(page.locator('#agxDistance')).toHaveValue(/4 miles/);
    await picture(page, 'about-picked');
});

test('not a cult: states', async ({ page, isMobile }) => {
    const places = Array.from({ length: 12 }, (_, i) => ['Oak Park', 'Mill Pond', 'Bay View', 'Cedar Hill', 'North Fork', 'Elm Bridge'][i % 6] + (i > 5 ? ' West' : ''));
    await changed(page, '**/api/raceinfos?*', races => {
        const real = races.find(race => (race.results || []).length > 5);
        return races.concat(places.flatMap((place, i) => Array.from({ length: i % 3 + 1 }, (_, n) => ({
            ...real, _id: 'p' + i + '-' + n, racename: place + ' parkrun #' + (n + 7), racedate: (2023 + (i + n) % 4) + '-05-0' + (n + 1) + 'T00:00:00.000Z',
            location: [{ country: 'USA', state: 'MD' }, { country: 'GBR', state: null }, { country: 'USA', state: 'VA' }][i % 3],
            results: real.results.slice(0, (i * 2 + n) % 6).map((result, k) => ({
                ...result, _id: 'r' + i + n + k, time: 110000 + ((i * 7 + k * 13 + n) % 29) * 1000, ranking: k === i % 4 ? { overallrank: 1 } : { genderrank: 3 }
            }))
        }))));
    });
    await open(page, '/notacult');
    await picture(page, 'notacult');
    await page.locator('.fa-chevron-right').last().click();
    await page.getByRole('button', { name: 'Women' }).click();
    if (!isMobile) await page.locator('.parkrun-list-item').first().hover();
    await still(page);
    await expect(page).toHaveScreenshot('state-notacult-more.png', { fullPage: true });
});

test('series: states', async ({ page, loginAs, isMobile }) => {
    await loginAs('member');
    await open(page, '/series');
    await page.getByPlaceholder('Race series...').fill('cherry');
    await expect(page.locator('.sl-row.resultlistrow')).toHaveCount(1);
    await picture(page, 'series-search');
    await page.locator('.searchclear').click();
    await page.getByRole('button', { name: /club races only/ }).click();
    if (!isMobile) await page.locator('.ir-head').getByText('SERIES').click();
    await picture(page, 'series-club');
    await page.getByPlaceholder('Race series...').fill('nothing');
    await expect(page.getByText('No race series match.')).toBeVisible();
    await picture(page, 'series-none');

    await open(page, '/series/' + SERIES);
    await picture(page, 'series-member');
    await page.getByText('Show me').click();
    await page.waitForTimeout(1000);
    await picture(page, 'series-history');
    if (!isMobile) {
        await tooltip(page, page.locator('.rd-figure').filter({ hasText: 'vs usual' }), 'series-course');
        await page.locator('.sd-members-table th').getByText('BEST TIME').click();
    }
    await page.getByPlaceholder('Find a member').fill('gran');
    await picture(page, 'series-found');
});

// A relay, run over another distance once, with places
test('series: a relay', async ({ page, loginAs, isMobile }) => {
    const [ann, bo, cy] = ['Ann', 'Bo', 'Cy'].map((firstname, i) => ({ _id: 'm' + i, firstname, lastname: 'Runner', username: firstname.toLowerCase() }));
    const race = (n, more) => ({ _id: 'e' + n, racename: 'Relay ' + n, racedate: '202' + n + '-06-01T00:00:00.000Z', clubRace: n === 5, racetype: { name: 'Marathon', isVariable: n === 4 }, distanceName: '40K', ...more });
    const run = (n, more) => ({ date: race(n).racedate, racename: 'Relay ' + n, resultId: 'x' + n, team: true, teammates: [bo, cy], offDistance: false, distance: '40K', time: 1000000 + n * 5000, pace: 6.5, place: null, ...more });
    const relay = {
        _id: 'relay', name: 'The Long and Winding Relay Along the River', clubRace: false, location: 'MD', racetype: { name: 'Marathon', surface: 'road' },
        stats: {
            summary: { editions: 2, results: 3, runners: 3, genderPodiums: 0, teamSeries: true, hasAgeGrades: false, firstYear: 2024, lastYear: 2025 },
            bests: { men: [], women: [], ageGrade: [], teams: [{ members: [ann, bo, cy], time: 1002000, date: race(5).racedate, resultId: 'x5' }] },
            course: null,
            editions: [
                { race: race(5), offDistance: false, results: 1, fastest: { time: 1002000, team: true, members: [ann, bo, cy] }, fastestMan: null, fastestWoman: null },
                { race: race(4), offDistance: true, results: 0, fastest: null, fastestMan: null, fastestWoman: null }
            ],
            members: [{
                member: ann, count: 2, firstYear: 2024, lastYear: 2025, best: { time: 1002000, team: true }, bestAgeGrade: null,
                history: [
                    run(5, { bestTime: true, behindBest: 0, runs: 2, otherTimes: [1100000], place: { overallrank: 4, overalltotal: 90, genderrank: 2 } }),
                    run(4, { offDistance: true, teammates: [], behindBest: 65000, place: { genderrank: 3, gendertotal: 12 } })
                ]
            }, { member: bo, count: 1, firstYear: 2025, lastYear: 2025, best: null, bestAgeGrade: null, history: [] }]
        }
    };
    await page.route('**/api/series/relay', route => route.fulfill({ json: relay }));
    await loginAs('admin');
    await open(page, '/series/relay');
    await page.locator('.sd-members-table tbody tr').first().click();
    await picture(page, 'series-relay');
    if (!isMobile) await tooltip(page, page.locator('.sd-history').getByText('(2 runs)'), 'series-runs');
});

test('series: not there', async ({ page, problems }) => {
    await open(page, '/series/' + id('f2', 99));
    await picture(page, 'series-not-found');
    await page.route('**/api/series*', route => route.fulfill({ status: 500, json: {} }));
    await open(page, '/series');
    await picture(page, 'series-failed');
    problems.length = 0;
});

test('tools: age grade', async ({ page, loginAs, isMobile }) => {
    // The runner's look is random: this one each time
    await chance(page, 0);
    await loginAs('member');
    await open(page, '/tools/agegrade');
    await page.locator('#age').fill('3');
    await picture(page, 'agegrade-too-young');
    await page.getByRole('button', { name: 'Use my info' }).click();
    await expect(page.locator('.ag-targets')).toBeVisible();
    await picture(page, 'agegrade-no-time');
    await page.locator('#agTime').pressSequentially('2030');
    await expect(page.locator('#agTime')).toHaveValue('20:30');
    await page.getByRole('button', { name: /Equivalent times/ }).click();
    await picture(page, 'agegrade-result');
    await page.locator('.ag-equiv-all input').check();
    await page.locator('#agDistance').selectOption({ label: '10K' });
    await picture(page, 'agegrade-10k');
    await page.locator('#agTime').fill('193');
    await expect(page.locator('.ag-error')).toBeVisible();
    await picture(page, 'agegrade-wrong');
    await page.locator('.ag-time-clear').click();
    await page.getByRole('button', { name: /Track/ }).click();
    await page.locator('#agTime').pressSequentially('1530');
    await picture(page, 'agegrade-track');
    await page.getByText('All standards').click();
    await page.locator('.ag-row-time').nth(3).pressSequentially('230');
    await page.locator('.ag-row-time').nth(5).pressSequentially('99');
    await picture(page, 'agegrade-table');
});

test('tools: pace adjustment', async ({ page, isMobile }) => {
    await open(page, '/tools/paceAdjustment');
    await page.locator('#paceInput').fill('7:30');
    await page.locator('#tempInput').fill('72');
    await page.locator('#dewInput').fill('63');
    await picture(page, 'pace-custom');
    if (!isMobile) {
        await page.locator('td').filter({ hasText: '–' }).nth(20).hover();
        await expect(page.locator('.tooltip')).toBeVisible();
        await window1(page, 'pace-hover');
    }
    await page.locator('#dewInput').fill('80');
    await picture(page, 'pace-wrong');
    await page.locator('#tempInput').fill('100');
    await page.locator('#dewInput').fill('90');
    await picture(page, 'pace-not-recommended');
    await page.locator('#paceInput').fill('');
    await page.locator('td').filter({ hasText: '2–3%' }).first().click();
    await picture(page, 'pace-percent');
    // Conditions where they are, then a failure
    await page.context().grantPermissions(['geolocation']);
    await page.context().setGeolocation({ latitude: 39.08, longitude: -77.15, accuracy: 40 });
    await page.route('**/api/weather/current?*', route => route.fulfill({ json: {
        temperature: 71.6, dewPoint: 60.2, humidity: 67, weatherCode: 2, observedAt: '2027-06-15T11:15', timezone: 'America/New_York', latitude: 39.1, longitude: -77.17
    } }));
    await page.getByRole('button', { name: /current conditions/ }).click();
    await expect(page.locator('.leaflet-marker-icon')).toHaveCount(2);
    await picture(page, 'pace-weather');
});

// The member pages (batch 5), first pictured in AngularJS
test('members: the views and filters', async ({ page, loginAs, isMobile }) => {
    await loginAs('admin');
    await open(page, '/members');
    const button = text => page.locator('.members-filter-card .mcrrc-btn').filter({ hasText: text }).first();
    await page.locator('.members-view-switch a').filter({ hasText: 'Cards' }).click();
    await picture(page, 'members-cards');
    await page.locator('.members-view-switch a').filter({ hasText: 'A–Z' }).click();
    await picture(page, 'members-az');
    await button('Off').click();
    await expect(page.locator('.team-requirement-bar').first()).toBeVisible();
    await picture(page, 'members-az-requirements');
    await page.locator('.members-view-switch a').filter({ hasText: 'By category' }).click();
    await picture(page, 'members-requirements');
    if (!isMobile) {
        await tooltip(page, page.locator('.members-section-req').first(), 'members-section');
        await tooltip(page, page.locator('.team-requirement-bar').first(), 'members-bar');
    }
    await page.locator('.members-filter').nth(1).getByText('Past', { exact: true }).click();
    await picture(page, 'members-past');
    await page.locator('.members-filter').nth(1).getByText('All', { exact: true }).click();
    await button('Masters W').click();
    await picture(page, 'members-masters');
    await page.getByPlaceholder('Search').fill('at');
    await expect(page.locator('.members-past').first()).toBeVisible();
    await picture(page, 'members-search');
    await page.getByPlaceholder('Search').fill('nobody');
    await expect(page.locator('.members-empty')).toBeVisible();
    await picture(page, 'members-none');
});

// Someone with awards, a photo, a long bio, and who came back to the team
const withEverything = page => page.route(url => ['/api/members/' + id('b1', 1), '/api/members/robinashdown'].includes(url.pathname), async route => {
    if (route.request().method() !== 'GET') return route.fallback();
    const response = await route.fetch();
    await route.fulfill({ response, json: {
        ...await response.json(),
        bio: '<span class="bold">Occupation: </span>Lighthouse keeper<br>' + '<span class="bold">Goals: </span>To run <a href="https://example.com/far" target="_blank">far</a>.<br>'.repeat(50),
        pictureLink: '/images/roy.svg',
        achievements: [
            { name: 'ROY', text: 'Runner of the Year Open Female 2024', value: { img: '/images/roy.svg' } },
            { name: 'Star', text: 'A <b>star</b> in 2025', value: { icon: 'fa-star', color: '#fc0' } },
            { name: 'Kind', text: 'Always kind', value: null }
        ],
        membershipDates: [
            { start: '2024-03-01T00:00:00.000Z' },
            { start: '2018-01-01T00:00:00.000Z', end: '2019-12-31T00:00:00.000Z' },
            { start: '2021-01-01T00:00:00.000Z', end: '2022-06-30T00:00:00.000Z' }
        ]
    } });
});
test('member bio: everything there can be', async ({ page, loginAs, isMobile }) => {
    await withEverything(page);
    await loginAs('member');
    await open(page, '/members/robinashdown/bio');
    await expect(page.locator('.member-picture')).toBeVisible();
    await picture(page, 'bio-full');
    if (!isMobile) await tooltip(page, page.locator('.member-award').nth(1), 'bio-award');
    await page.locator('.show-more-toggle').click();
    await picture(page, 'bio-more');
    await page.locator('.show-more-toggle').click();
    await picture(page, 'bio-less');
});
test('member bio: the results', async ({ page, loginAs, isMobile }) => {
    await loginAs('admin');
    await open(page, '/members/robinashdown/bio');
    const list = async name => {
        await page.mouse.move(0, 0);
        await still(page);
        await expect(page.locator('.member-results-card')).toHaveScreenshot('state-bio-results-' + name + '.png');
    };
    await page.locator('.pagination a').filter({ hasText: '2' }).first().click();
    await list('page-2');
    if (!isMobile) {
        const head = text => page.locator('.resultlistheader .listheader').filter({ hasText: text });
        await head('PACE').click();
        await list('by-pace');
        await head('NET TIME').click();
        await list('by-time');
        await head('NET TIME').click();
        await list('by-time-down');
        await page.locator('.resultlistheader .agesort').click();
        await list('by-agegrade');
        await head('EVENT').click();
        await list('by-date');
        await tooltip(page, page.locator('.resultlistrow .rr-place .hoverhand:visible').first(), 'bio-place');
        await tooltip(page, page.locator('.resultlistrow .resultPace .hoverhand:visible').first(), 'bio-pace');
        await tooltip(page, page.locator('.resultlistrow .resultEvent').first(), 'bio-event');
        await page.locator('.resultlistrow').first().hover();
        await expect(page.locator('.member-results-card')).toHaveScreenshot('state-bio-results-hover.png');
    }
    await page.getByPlaceholder('Filter results').fill('half');
    await page.waitForTimeout(300);
    await list('search');
    await page.getByPlaceholder('Filter results').fill('');
    await page.locator('.member-results-filters .select2-choice').click();
    await list('types');
    await page.locator('.member-results-filters input.select2-input').fill('ro');
    await page.waitForTimeout(400);
    await list('types-search');
    await page.locator('.member-results-filters .ui-select-choices-row').first().click();
    await list('one-type');
    await page.getByPlaceholder('Filter results').fill('nothing');
    await page.waitForTimeout(300);
    await list('none');
});

test('member records: as those who see ages', async ({ page, loginAs, isMobile }) => {
    await loginAs('member');
    await open(page, '/members/robinashdown/records');
    await picture(page, 'records-own');
    await loginAs('admin');
    for (const name of ['tesscalloway', 'marcobellweather']) {
        await open(page, '/members/' + name + '/records');
        await picture(page, 'records-' + name);
    }
});
// Made up: every kind of comparison, and records since beaten
test('member records: every case', async ({ page, loginAs, isMobile }) => {
    const [ann, bo] = ['Ann', 'Bo'].map(firstname => ({ _id: firstname, firstname, lastname: 'Runner', username: firstname.toLowerCase() }));
    const race = (racename, date) => ({ racename, racedate: date + 'T00:00:00.000Z' });
    const type = (name, surface, meters) => ({ _id: name + surface, name, surface, meters });
    const record = (time, member = bo, more) => ({ _id: 'r' + time, time, member, ...more });
    const best = time => ({ _id: 'b' + time, time, race: race('Cherry Pit', '2026-04-04') });
    const off = (time, gap, percent, more) => ({ held: false, record: record(time, bo, more), gap, percent, closeness: 100 - percent * 2 });
    const held = { held: true };
    const team = (racetypeName, surface, meters, date, categories, standingIn, beatenBy, more) => ({
        racetypeName, surface, meters, categories, standingIn, beatenBy, result: { _id: 't' + date, time: 120000 + meters, race: race('Race of ' + date, date) }, ...more
    });
    const beat = (member, date) => ({ member, race: race('Later', date) });
    await page.route('**/api/members/robinashdown/records', route => route.fulfill({ json: {
        member: { firstname: 'Robin', sex: 'Female' },
        records: {
            masters: true, age: 41,
            distances: [
                { racetype: type('1 mile', 'road', 1609), best: best(33000), team: held, masters: held, age: { age: 41, comparison: held } },
                { racetype: type('5k', 'road', 5000), best: best(120000), team: off(110000, 10049, 9.14), masters: held, age: { age: 41, record: record(130000), comparison: null } },
                { racetype: type('10k', 'road', 10000), notRaced: true, best: null, team: { notYet: true, record: record(230000) }, masters: { notYet: true, record: record(240000) }, age: null },
                { racetype: type('5000m', 'track', 5000), best: best(119000), team: off(100000, 366000, 31.2), masters: { notYet: true, record: record(118000) }, age: { age: 41, comparison: off(118000, 1000, 0.85) } },
                { racetype: type('Marathon', 'road', 42195), relay: true, mixed: true, best: { ...best(900000), team: [ann, bo] }, team: off(890000, 10000, 1.12, { team: [bo, ann, ann] }), masters: null, age: null }
            ],
            teamRecords: [
                team('5k', 'road', 5000, '2019-05-01', ['Open', 'Master'], ['Open'], { Master: beat(ann, '2022-07-01') }),
                team('5k', 'road', 5000, '2021-05-01', ['Open', 'Master'], [], { Open: beat(ann, '2023-07-01'), Master: beat(ann, '2023-07-01') }),
                team('10k', 'trail', 10000, '2020-05-01', ['Open', 'Master'], [], { Open: beat(ann, '2023-07-01'), Master: beat(bo, '2024-07-01') }),
                team('Marathon', 'road', 42195, '2020-06-01', ['Open'], [], {}, { relay: true }),
                team('Mile', 'road', 1609, '2022-06-01', ['Open'], ['Open'], {})
            ],
            ageRecords: [
                { name: '3000m', surface: 'track', meters: 3000, ages: [{ age: 38, time: 70000, resultId: 'x1' }] },
                { name: '5k', surface: 'road', meters: 5000, ages: [{ age: 36, time: 118000, resultId: 'x2' }, { age: 37, time: 117050, resultId: 'x3' }] },
                { name: '10k', surface: 'road', meters: 10000, ages: [{ age: 41, time: 250000, resultId: 'x4' }] }
            ]
        }
    } }));
    await loginAs('admin');
    await open(page, '/members/robinashdown/records');
    await page.locator('.member-records-collapse').click();
    await picture(page, 'records-every-case');
    await page.locator('.member-records-toggle button').filter({ hasText: 'relay' }).click();
    await picture(page, 'records-relays');
    if (!isMobile) {
        await tooltip(page, page.locator('.member-records-grid-dot').nth(1), 'records-dot');
        await tooltip(page, page.locator('.member-records-who').filter({ hasText: '+2' }), 'records-team');
    }
});
test('member records: refused', async ({ page, problems }) => {
    await page.route('**/api/members/robinashdown/records', route => route.fulfill({ status: 500, json: {} }));
    await open(page, '/members/robinashdown/records');
    await expect(page.locator('.alert-danger')).toBeVisible();
    await picture(page, 'records-refused');
    problems.length = 0;
});

test('member volunteer jobs', async ({ page, loginAs }) => {
    await loginAs('captain');
    await page.route(/\/api\/members\/[^/]+\/volunteerjobs/, route => route.fulfill({ json: [
        { _id: 'j1', eventName: 'Midsummer Mile', jobDate: '2025-06-05T00:00:00.000Z', description: 'Timing', race: { _id: RACE } },
        { _id: 'j2', eventName: 'Track night', jobDate: '2026-01-01T00:00:00.000Z', description: 'Lap counting', race: null },
        { _id: 'j3', eventName: 'Cleanup', jobDate: '2026-09-05T00:00:00.000Z', description: 'Carrying the mile markers', race: null }
    ] }));
    await open(page, '/members/robinashdown/volunteer-jobs');
    await picture(page, 'volunteering-latest');
    await page.locator('.member-volunteer-filters select').selectOption({ label: 'All' });
    await picture(page, 'volunteering-all');
    await page.locator('.member-volunteer-search input').fill('mile');
    await expect(page.locator('.member-results-count')).toHaveText('2 jobs');
    await picture(page, 'volunteering-search');
    await page.locator('.member-volunteer-search input').fill('nothing');
    await expect(page.locator('.member-results-count')).toHaveText('0 jobs');
    await picture(page, 'volunteering-no-match');
});
test('member volunteer jobs: none', async ({ page, loginAs }) => {
    await loginAs('captain');
    await page.route(/\/api\/members\/[^/]+\/volunteerjobs/, route => route.fulfill({ json: [] }));
    await open(page, '/members/robinashdown/volunteer-jobs');
    await picture(page, 'volunteering-none');
});

// The second half of the member pages
const settledChart = async page => { await page.mouse.move(0, 0); await page.waitForTimeout(1500); };
test('member stats: a visitor', async ({ page, isMobile }) => {
    await open(page, '/members/robinashdown/stats');
    await settledChart(page);
    const panel = text => page.locator('.card').filter({ has: page.locator('h4', { hasText: text }) }).first();
    await page.locator('.stat-carousel-nav .fa-chevron-right').click();
    await page.waitForTimeout(700);
    await picture(page, 'stats-tiles-2');
    const shot = async (what, name) => {
        await page.mouse.move(0, 0);
        await still(page);
        await expect(what).toHaveScreenshot('state-stats-' + name + '.png');
    };
    await panel('Personal').getByText('track', { exact: true }).click();
    await shot(panel('Personal'), 'pbs-track');
    const chart = panel('Performances');
    await chart.getByRole('button', { name: 'Best per Year' }).click();
    await settledChart(page);
    await shot(chart, 'chart-best');
    await chart.locator('input[type=checkbox]').click();
    await settledChart(page);
    await shot(chart, 'chart-no-levels');
    await chart.locator('.select2-choice').click();
    await shot(chart, 'chart-types');
    await chart.locator('input.select2-input').fill('tr');
    await page.waitForTimeout(400);
    await shot(chart, 'chart-types-search');
    await chart.locator('.ui-select-choices-row').first().click();
    await chart.getByRole('button', { name: 'All Performances' }).click();
    await settledChart(page);
    await shot(chart, 'chart-other-type');
    if (isMobile) return;
    await page.locator('.stat-carousel-nav .fa-chevron-left').click();
    await page.waitForTimeout(700);
    await page.mouse.move(0, 0);
    await expect(page.locator('.tooltip')).toHaveCount(0);
    await tooltip(page, page.locator('.member-since').first(), 'stats-since');
    await tooltip(page, page.locator('.stat-box').filter({ hasText: 'Total Miles' }).first(), 'stats-miles');
    await tooltip(page, panel('Personal').locator('.pb-name:visible a').first(), 'stats-pb');
    await tooltip(page, panel('Racing Calendar').locator('.cal-clickable:visible').first(), 'stats-day');
    await tooltip(page, page.locator('.team-member-count').first(), 'stats-teammate');
    await page.locator('.d3-pie-svg path').first().hover();
    await page.waitForTimeout(800);
    await expect(panel('Distribution')).toHaveScreenshot('state-stats-pie-hover.png');
    await page.mouse.move(0, 0);
    await page.waitForTimeout(800);
    await page.locator('.d3-pie-legend .legend-item').nth(1).hover();
    await page.waitForTimeout(800);
    await expect(panel('Distribution')).toHaveScreenshot('state-stats-pie-legend.png');
});
test('member stats: the requirements', async ({ page, loginAs, isMobile }) => {
    await loginAs('admin');
    for (const name of ['tesscalloway', 'zoeirvington', 'gretakingsley']) {
        await open(page, '/members/' + name + '/stats');
        await settledChart(page);
        await picture(page, 'stats-' + name);
    }
    await open(page, '/members/marcobellweather/stats');
    if (!isMobile) await tooltip(page, page.locator('.stat-box').filter({ hasText: 'Age Grade (' }).first(), 'stats-requirement');
    await page.locator('.stat-carousel-dot').nth(1).click();
    await settledChart(page);
    await picture(page, 'stats-admin-tiles-2');
});

test('head to head: the list', async ({ page, isMobile }) => {
    await open(page, '/members/robinashdown/head-to-head');
    if (!isMobile) {
        await page.locator('th').filter({ hasText: 'Team Member' }).click();
        await page.locator('th').filter({ hasText: 'Team Member' }).click();
        await picture(page, 'h2h-by-name');
        await page.locator('th').filter({ hasText: 'Win Rate' }).click();
        await picture(page, 'h2h-by-rate');
    }
    await page.getByRole('button', { name: 'Women Only' }).click();
    await picture(page, 'h2h-women');
    await page.getByRole('button', { name: 'Age Grade Mode' }).click();
    await picture(page, 'h2h-age-grade');
    if (!isMobile) await tooltip(page, page.getByRole('button', { name: 'Regular Mode' }), 'h2h-mode');
    await page.locator('.h2h-year-select .select2-choice').click();
    await picture(page, 'h2h-years');
    await page.locator('.h2h-year-select .ui-select-choices-row').filter({ hasText: '2022' }).click();
    await picture(page, 'h2h-2022');
    await page.locator('.h2h-member-select .select2-choice').click();
    await picture(page, 'h2h-members');
    await page.locator('.h2h-member-select input.select2-input').fill('all');
    await page.waitForTimeout(400);
    await picture(page, 'h2h-members-search');
});
test('head to head: two members', async ({ page, isMobile }) => {
    await open(page, '/members/robinashdown/head-to-head/gretakingsley');
    await settledChart(page);
    await picture(page, 'h2h-pair');
    if (!isMobile) await tooltip(page, page.locator('h3.member-2-color'), 'h2h-pair-name');
    await page.getByRole('button', { name: 'Age Grade Mode' }).click();
    await settledChart(page);
    await picture(page, 'h2h-pair-age-grade');
    await page.getByRole('button', { name: 'Regular Mode' }).click();
    await page.locator('.h2h-year-select .select2-choice').click();
    await page.locator('.h2h-year-select .ui-select-choices-row').filter({ hasText: '2027' }).click();
    await picture(page, 'h2h-pair-2027');
    await open(page, '/members/zoeirvington/head-to-head/gretakingsley');
    await picture(page, 'h2h-pair-never');
});

// Made up: everything a year can have
const YEAR_RACE = { resultId: 'r1', racename: 'Cherry Pit 5K', racedate: '2026-04-10T00:00:00.000Z', time: 120050 };
const withFullYear = page => page.route('**/api/year-in-review/members/robinashdown/2026', async route => {
    const y = await (await route.fetch()).json();
    await route.fulfill({ json: {
        ...y, partial: true, firstYear: true, volunteerJobs: 1,
        awards: [{ name: 'ROY', text: 'Runner of the Year' }, { name: 'Kind' }],
        teamRecords: [{ ...YEAR_RACE, text: 'New team record: 5k!' }], milestones: [{ count: 100, resultId: 'r2', racename: 'Midsummer Mile' }],
        birthdayRaces: [{ resultId: 'r3', racename: 'Birthday Dash' }],
        ranking: { ...y.ranking, wins: 1, genderPodiums: 2, overallPodiums: 1, ageWins: 3 },
        totals: { ...y.totals, newPlaces: ['Ohio', 'France'], countries: [{ code: 'USA', name: 'USA' }, { code: 'FRA', name: 'France' }] },
        member: { ...y.member, hasPhoto: true }
    } });
});
const image = page => page.route('**/api/year-in-review/**/image.*', route => route.fulfill({ path: 'public/images/app-icon-512.png' }));
test('year in review: a member', async ({ page }) => {
    await image(page);
    await withFullYear(page);
    await open(page, '/members/robinashdown/year-in-review/2026');
    await picture(page, 'year-full');
    await page.getByRole('button', { name: 'Age group' }).click();
    await page.getByRole('button', { name: 'Bio photo' }).click();
    await page.locator('#yirStat').selectOption({ index: 2 });
    await page.locator('#yirFood').selectOption({ index: 2 });
    await page.locator('#yirRace').selectOption({ index: 3 });
    await picture(page, 'year-picks');
    await open(page, '/members/robinashdown/year-in-review/2015');
    await picture(page, 'year-none');
});
test('year in review: not there', async ({ page, problems }) => {
    await open(page, '/members/nobody/year-in-review/2026');
    await picture(page, 'year-unknown');
    await answer(page, '**/api/year-in-review/team/2026', 500, {});
    await open(page, '/stats/year-in-review/2026');
    await picture(page, 'year-refused');
    problems.length = 0;
});
test('year in review: the team', async ({ page }) => {
    await image(page);
    await page.route('**/api/year-in-review/team/2027', async route => {
        const y = await (await route.fetch()).json();
        await route.fulfill({ json: {
            ...y, volunteer: { jobs: 5, volunteers: 1 }, teamRecords: [{ ...YEAR_RACE, text: 'New team record: 5k!', names: 'Robin Ashdown' }],
            joined: { new: [{ name: 'Ann Runner' }], returning: [{ name: 'Bo Runner' }] },
            totals: { ...y.totals, newMembers: 1, returning: 1, newPlaces: ['Ohio'] }
        } });
    });
    await open(page, '/stats/year-in-review/2027');
    await picture(page, 'year-team');
});

// The forms about a member, on a window high enough to show them whole
const openForm = async (page, isMobile, button) => {
    await page.setViewportSize({ width: isMobile ? 390 : 1280, height: 2000 });
    await open(page, '/members/robinashdown/bio');
    await button().click();
    await expect(page.locator('.modal-content')).toBeVisible();
};
const formPicture = async (page, name) => {
    await page.mouse.move(0, 0);
    await still(page);
    await expect(page.locator('.modal-content')).toHaveScreenshot('state-' + name + '.png');
};
test('member form: edit', async ({ page, loginAs, isMobile }) => {
    await withEverything(page);
    await loginAs('admin');
    await openForm(page, isMobile, () => page.getByTitle('edit user'));
    const form = page.locator('.member-modal');
    await formPicture(page, 'member-form-edit');
    const name = page.getByPlaceholder('Type name and press Enter');
    for (const one of ['Robin Of Ashdown', 'R. Ashdown']) {
        await name.fill(one);
        await name.press('Enter');
    }
    await form.locator('.fa-plus').nth(0).click();
    await form.locator('.fa-plus').nth(1).click();
    await expect(form.locator('.caret')).toHaveCount(4);
    await form.locator('.caret').last().click();
    await formPicture(page, 'member-form-preset');
    await form.getByText('MUTROY', { exact: true }).locator('visible=true').last().click();
    await form.locator('.remove-bubble').first().click();
    await form.getByText('Women', { exact: true }).click();
    await formPicture(page, 'member-form-more');
    await form.locator('input[name=firstname]').fill('');
    await formPicture(page, 'member-form-invalid');
});
test('member form: add', async ({ page, loginAs, isMobile }) => {
    await loginAs('admin');
    await page.setViewportSize({ width: isMobile ? 390 : 1280, height: 2000 });
    await open(page, '/members');
    await page.getByTitle('Add member').click();
    await expect(page.locator('.modal-content')).toBeVisible();
    await formPicture(page, 'member-form-add');
});
test('member form: bio', async ({ page, loginAs, isMobile }) => {
    await withEverything(page);
    await loginAs('admin');
    await openForm(page, isMobile, () => page.getByRole('button', { name: 'Edit Bio' }));
    await expect(page.locator('.tox-tinymce')).toHaveCount(10);
    await expect(page.locator('.tox-tinymce').last()).toBeVisible();
    await expect(page.frameLocator('.tox-tinymce iframe').first().locator('body')).toContainText('Lighthouse');
    await formPicture(page, 'member-form-bio');
    await page.locator('.tox-tinymce').last().getByLabel('Insert Strava link').click();
    await still(page);
    await expect(page.locator('.tox-dialog')).toHaveScreenshot('state-member-form-bio-strava.png');
});
const BIO_PHOTO = '/sample-photo.jpg'; // (fixtures.js)
const withPhoto = async (page, pictureLink) => {
    await page.route(url => ['/api/members/' + id('b1', 1), '/api/members/robinashdown'].includes(url.pathname), async route => {
        const response = await route.fetch();
        await route.fulfill({ response, json: { ...await response.json(), pictureLink } });
    });
    await page.route('**/thumbnail-crop', route => route.fulfill({ json: { crop: { left: 0.3, top: 0.1, size: 0.6 }, chosen: false } }));
    await page.route('**/api/members/*/photo', route => route.fulfill({ json: { pictureLink: BIO_PHOTO, thumbCrop: null } }));
};
const photoButton = page => () => page.locator('.member-edit-photo-btn');
test('member form: a first photo', async ({ page, loginAs, isMobile }) => {
    await withPhoto(page, '');
    await loginAs('admin');
    await openForm(page, isMobile, photoButton(page));
    await formPicture(page, 'member-form-photo-none');
    const choose = (name, mimeType) => page.locator('.photo-edit-modal input[type=file]').setInputFiles({ name, mimeType, buffer: fs.readFileSync(SAMPLE_PHOTO) });
    await choose('from-iphone.heic', 'image/heic');
    await formPicture(page, 'member-form-photo-refused');
    await choose('finish line.jpg', 'image/jpeg');
    await expect(page.locator('.photo-preview-tag')).toBeVisible();
    await formPicture(page, 'member-form-photo-chosen');
    await page.getByRole('button', { name: 'Save photo, next' }).click();
    await expect(page.locator('.tcrop-box')).toBeVisible();
    await formPicture(page, 'member-form-thumb-new');
});
test('member form: another photo', async ({ page, loginAs, isMobile }) => {
    await withPhoto(page, BIO_PHOTO);
    await loginAs('admin');
    await openForm(page, isMobile, photoButton(page));
    await formPicture(page, 'member-form-photo');
    await page.getByRole('button', { name: 'Adjust the thumbnail only' }).click();
    await expect(page.locator('.tcrop-box')).toBeVisible();
    await formPicture(page, 'member-form-thumb');
    const box = await page.locator('.tcrop-box').boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 40, box.y + 30, { steps: 3 });
    await page.mouse.up();
    await page.locator('#tcropSize').fill('0.5');
    await formPicture(page, 'member-form-thumb-moved');
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Remove photo' }).click();
    await formPicture(page, 'member-form-photo-remove');
});

// The Stats pages
const statsPanel = (page, title) => page.locator('.card').filter({ has: page.locator('h4', { hasText: title }) }).first();
const panelShot = async (page, what, name) => {
    await page.mouse.move(0, 0);
    await page.waitForTimeout(400);
    await expect(what).toHaveScreenshot('state-' + name + '.png', { mask: jumpy(page) });
};
const pickFrom = async (list, text) => {
    await list.locator('.select2-choice').click();
    await list.locator('.ui-select-choices-row').filter({ hasText: text }).first().click();
};
test('team stats: a year, and what each panel can show', async ({ page, isMobile }) => {
    await open(page, '/stats/team');
    const races = statsPanel(page, 'Most Races Completed');
    await races.locator('select').selectOption({ label: '5k' });
    await panelShot(page, races, 'team-5k');
    await statsPanel(page, 'Milestone').getByRole('button', { name: 'Women' }).click();
    await panelShot(page, statsPanel(page, 'Milestone'), 'team-milestones-women');
    await statsPanel(page, 'Milestone').getByRole('button', { name: 'Age grade' }).click();
    await panelShot(page, statsPanel(page, 'Milestone'), 'team-milestones-age-grade');
    await statsPanel(page, 'Toughest').getByRole('button', { name: 'Toughest' }).click();
    await panelShot(page, statsPanel(page, 'Toughest'), 'team-toughest');
    const best = statsPanel(page, 'Team Best Times');
    await best.getByRole('button', { name: 'Women' }).click();
    await best.locator('.list-group-item').first().locator('.text-end').first().click();
    await panelShot(page, best, 'team-best-times-open');
    await best.locator('input[type=checkbox]').click();
    await panelShot(page, best, 'team-best-times-no-parkrun');
    if (!isMobile) {
        await tooltip(page, races.locator('a.hoverhandandunderline').first(), 'team-races');
        await tooltip(page, statsPanel(page, 'Loyal').locator('.series-stats-info'), 'team-loyal');
        await tooltip(page, statsPanel(page, 'Milestone').locator('.ms-tier').nth(3), 'team-milestone');
        await tooltip(page, page.locator('.cal-clickable:visible').nth(3), 'team-day');
        await tooltip(page, statsPanel(page, 'Club Race').locator('.list-group a.hoverhandandunderline').first(), 'team-club');
        await page.locator('.d3-pie-svg path').first().hover();
        await page.waitForTimeout(800);
        await expect(statsPanel(page, 'General Stats')).toHaveScreenshot('state-team-pie-hover.png');
    }
    const years = page.locator('.stats-year-select');
    await years.locator('.select2-choice').click();
    await page.waitForTimeout(400);
    await expect(page).toHaveScreenshot('state-team-years.png', { mask: jumpy(page) });
    await page.keyboard.press('Escape');
    await pickFrom(years, '2026');
    await picture(page, 'team-2026');
    await pickFrom(years, '2014');
    await picture(page, 'team-2014');
});
test('team stats: one\'s own rows', async ({ page, loginAs }) => {
    await loginAs('member');
    await open(page, '/stats/team');
    await picture(page, 'team-own');
});
test('team stats: the series refused', async ({ page, problems }) => {
    await page.route('**/api/series/**', route => route.fulfill({ status: 500, json: {} }));
    await page.route('**/api/series?*', route => route.fulfill({ status: 500, json: {} }));
    await open(page, '/stats/team');
    await picture(page, 'team-series-refused');
    problems.length = 0;
});
test('volunteering stats: every state', async ({ page, isMobile, problems }) => {
    const year = await (await page.request.get('/api/stats/volunteering?year=2027')).json();
    await open(page, '/stats/volunteering');
    const list = page.locator('.stats-year-select');
    if (await page.locator('.vs-row').count()) {
        await page.locator('.vs-row').first().click();
        await picture(page, 'volunteering-stats-jobs');
    }
    if (!isMobile) await tooltip(page, page.locator('.vs-figure').last(), 'volunteering-share');
    await pickFrom(list, 'All Time');
    await picture(page, 'volunteering-stats-all');
    await page.route('**/api/stats/volunteering?*', route => route.fulfill({ json: {
        ...year, events: Array.from({ length: 13 }, (_, i) => ({ name: 'Event ' + (i + 1), raceId: i % 3 ? null : RACE, jobs: 14 - i, volunteers: 1 + i % 4 }))
    } }));
    await pickFrom(list, '2027');
    await picture(page, 'volunteering-stats-events');
    await page.locator('.vs-more').click();
    await picture(page, 'volunteering-stats-more-events');
    await page.route('**/api/stats/volunteering?*', route => route.fulfill({ json: {
        ...year, totals: { jobs: 0, volunteers: 0, events: 0, currentVolunteers: 0, currentMembers: 10 }, volunteers: [], events: [], timeline: []
    } }));
    await pickFrom(list, 'All Time');
    await picture(page, 'volunteering-stats-none');
    await page.route('**/api/stats/volunteering?*', route => route.fulfill({ status: 500, json: {} }));
    await pickFrom(list, '2027');
    await picture(page, 'volunteering-stats-refused');
    problems.length = 0;
});
for (const map of ['us', 'world']) {
    test('the ' + map + ' map: the team\'s and one member\'s', async ({ page, isMobile }) => {
        await open(page, '/stats/' + map + '-map');
        const list = page.locator('.map-member-select');
        await list.locator('.select2-choice').click();
        await page.waitForTimeout(500);
        await expect(page).toHaveScreenshot('state-' + map + '-map-members.png');
        await list.locator('input.select2-input').fill('ro');
        await page.waitForTimeout(400);
        await expect(page).toHaveScreenshot('state-' + map + '-map-search.png');
        await list.locator('.ui-select-choices-row').first().click();
        await page.waitForTimeout(500);
        await picture(page, map + '-map-member');
        await page.locator('.map-picker-reset').click();
        await page.waitForTimeout(500);
        await expect(page.locator('.map-picker-reset')).toHaveCount(0);
        if (isMobile) return;
        await tooltip(page, page.locator('table a.hoverhandandunderline').first(), map + '-map-count');
        await page.locator('.race-map [data-code=' + (map === 'us' ? 'MD' : 'CAN') + ']').hover({ force: true });
        await page.waitForTimeout(400);
        await expect(page).toHaveScreenshot('state-' + map + '-map-hover.png');
    });
}
test('captain: the participation, sorted and between dates', async ({ page, loginAs, isMobile }) => {
    await loginAs('captain');
    await open(page, '/stats/participation');
    for (const [column, name] of isMobile ? [] : [['Age', 'age'], ['Races', 'races'], ['Best AG%', 'age-grade'], ['Member', 'member']]) {
        await page.locator('th a.sortable-header', { hasText: column }).click();
        await panelShot(page, statsPanel(page, 'Rankings'), 'participation-by-' + name);
    }
    await page.locator('.date-range-panel button').first().click();
    await page.waitForTimeout(400);
    await expect(page).toHaveScreenshot('state-participation-calendar.png');
    await page.keyboard.press('Escape');
    const from = page.locator('.date-range-panel input').first();
    await from.fill('2025-03-01');
    await from.press('Tab');
    await page.locator('h2').first().click();
    await picture(page, 'participation-from-2025');
});
test('captain: the team members\' ages', async ({ page, loginAs, isMobile }) => {
    await loginAs('captain');
    await open(page, '/stats/members');
    const ages = statsPanel(page, 'Age Distribution'), grades = statsPanel(page, 'AG by Age');
    await ages.locator('select').selectOption({ label: '5' });
    await panelShot(page, ages, 'ages-by-5');
    await grades.locator('select').selectOption({ label: 'Members\' Average AG' });
    await panelShot(page, grades, 'ages-average');
    await grades.getByRole('button', { name: 'Zoom' }).click();
    await panelShot(page, grades, 'ages-zoomed');
    for (const [column, name] of isMobile ? [] : [['Age', 'age'], ['Date of Birth', 'birth'], ['Days on Team', 'days'], ['Member', 'member']]) {
        await page.locator('th a.sortable-header', { hasText: column }).click();
        await panelShot(page, statsPanel(page, 'Team Members').last(), 'ages-by-' + name);
    }
    await page.locator('.status-toggle-option', { hasText: 'Past' }).click();
    await picture(page, 'ages-past');
    await page.locator('.status-toggle-option', { hasText: 'All' }).click();
    await picture(page, 'ages-all');
});
test('the progress map: every view', async ({ page, isMobile }) => {
    await open(page, '/stats/progress-map');
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: 'Waypoints' }).click();
    await picture(page, 'progress-waypoints');
    if (!isMobile && await page.locator('td .hoverhand').count()) await tooltip(page, page.locator('td .hoverhand').first(), 'progress-reached');
    await page.getByRole('button', { name: 'Member Segments' }).first().click();
    await picture(page, 'progress-members');
    await page.getByRole('button', { name: 'Waypoints' }).click();
    await picture(page, 'progress-waypoints-members');
    await page.getByRole('button', { name: 'Show on map' }).click();
    await page.waitForTimeout(800);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await expect(page).toHaveScreenshot('state-progress-next.png');
    await page.getByRole('button', { name: 'Reset Map' }).click();
    await page.waitForTimeout(800);
    const lists = page.locator('.stats-year-select');
    await pickFrom(lists.last(), 'Perimeter');
    await page.waitForTimeout(800);
    await picture(page, 'progress-perimeter');
    await pickFrom(lists.first(), '2014');
    await page.waitForTimeout(800);
    await picture(page, 'progress-2014');
});
test('the progress map: all the way', async ({ page }) => {
    await page.route('**/data/routes/crossCountry2.json', async route => {
        const response = await route.fetch(), all = await response.json();
        const [first, second] = all.orderedStops, at = all.geometry.coordinates.findIndex(([lng]) => lng < second.lng);
        const near = all.geometry.coordinates.slice(0, Math.floor(at / 10));
        await route.fulfill({ response, json: { ...all, geometry: { coordinates: near }, orderedStops: [first, { ...second, name: 'Frederick, MD', lat: near[near.length - 1][1], lng: near[near.length - 1][0], mileMarker: 9 }] } });
    });
    await open(page, '/stats/progress-map');
    await page.waitForTimeout(600);
    await picture(page, 'progress-done');
});

// ---- A race, a result and the records ----

// Without the list of every race that the browser keeps, these pages ask the
// server for what they show: its answers can then be changed here
const noRaceList = page => page.route(url => url.pathname === '/api/raceinfos' && !url.searchParams.get('raceId'), route => route.fulfill({ json: [] }));
const patched = (page, url, change) => page.route(url, async route => {
    const response = await route.fetch(), json = await response.json();
    await route.fulfill({ response, json: change(json) || json });
});
const oneRace = (page, change) => patched(page, url => url.pathname === '/api/raceinfos' && !!url.searchParams.get('raceId'), ([race]) => { if (race) change(race); });
const runner = (n, firstname, lastname, sex = 'Female') => ({ _id: id('b9', n), firstname, lastname, username: (firstname + lastname).toLowerCase(), sex, dateofbirth: '1988-03-0' + n + 'T00:00:00.000Z' });
const TEAM = [['Ada', 'Quimby'], ['Bea', 'Rowntree'], ['Cy', 'Sotheby', 'Male'], ['Dee', 'Thackeray'], ['Eli', 'Underhill', 'Male'], ['Fay', 'Vickers'], ['Gus', 'Wetherby', 'Male'], ['Ida', 'Yarrow']]
    .map(([first, last, sex], i) => runner(i + 1, first, last, sex));
const DOT = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="16" height="16"%3E%3Ccircle cx="8" cy="8" r="7" fill="purple"/%3E%3C/svg%3E';

test('a race: every case', async ({ page, loginAs, isMobile }) => {
    await loginAs('member');
    await noRaceList(page);
    await oneRace(page, race => {
        race.racename = 'The Forty-Third Annual Cherry Pit Memorial 5K and Relay';
        race.racedate = '2024-07-04T00:00:00.000Z';
        race.photoLinks = [{ url: 'https://example.com/a', label: 'By the finish' }, { url: ' ' }, { url: 'https://example.com/b' }];
        race.customOptions = [{ name: 'raceIcon', value: DOT, text: 'A purple race' }, { name: 'raceText', value: '★', text: 'A star' }];
        race.achievements = [1, 2].map(() => ({ name: 'newLocation', text: 'First team race in MD!' }));
        const [model] = race.results;
        race.results = [0, 1, 2, 3, 4].map(n => ({ ...model, ...race.results[n], _id: id('d4', n + 1), time: 120000 + n * 1500, ranking: { ...model.ranking }, achievements: [], customOptions: [], comments: null }));
        const [first, second, third] = race.results;
        first.ranking = { overallrank: 1, overalltotal: 200, genderrank: 1, gendertotal: 90, agerank: 1, agetotal: 9 };
        first.achievements = [{ name: 'raceCount', text: first.members[0].firstname + "'s 175th race!", value: { raceCount: 175 } }, { name: 'teamRecord', text: 'New team record: 5k (road)!' },
            { name: 'birthday', text: 'Raced on their birthday!' }, { name: 'oddity', text: 'Something else' }];
        second.ranking = { overallrank: 3, overalltotal: 200, genderrank: 2, gendertotal: 90 };
        second.members = TEAM.slice(0, 4);
        second.agegrade = null;
        second.customOptions = [{ name: 'resultIcon', value: DOT, text: 'A purple result', width: '20px', height: '20px' }, { name: 'resultText', value: '✌', text: 'Two' }];
        third.ranking = {};
        third.comments = 'Lost a <b>shoe</b>';
    });
    await open(page, '/races/' + id('c1', 3));
    await picture(page, 'race-every-case');
    await page.locator('.rd-photo-link').click();
    await picture(page, 'race-photos');
    await page.locator('h2').first().click();
    if (!isMobile) {
        await tooltip(page, page.locator('.club-mark'), 'race-club');
        await tooltip(page, page.locator('.rd-series-step').first(), 'race-edition-before');
        await tooltip(page, page.locator('.rd-series-nav a').nth(1), 'race-in-series');
        await tooltip(page, page.locator('.rd-results-table .fa-comment-o'), 'race-comment');
        await tooltip(page, page.locator('.rd-results-table td[data-label=Overall] .hoverhand').first(), 'race-place');
        await tooltip(page, page.locator('.rd-results-table .pc-main a').nth(1), 'race-relay');
        await tooltip(page, page.locator('.achievement-feed .feed-icon').first(), 'race-achievement');
        await page.locator('#raceTimesChart, .rd-strip-container canvas').hover({ position: { x: 102, y: 65 } });
        await page.waitForTimeout(500);
        await expect(page).toHaveScreenshot('state-race-time-dot.png');
    }
    await page.locator('.agesort, .rd-phone-sort').locator('visible=true').first().click();
    await picture(page, 'race-by-agegrade');
    await page.getByRole('button', { name: 'Women only' }).click();
    await picture(page, 'race-women');
});
test('a race: in another country, and one with nobody', async ({ page }) => {
    await noRaceList(page);
    await oneRace(page, race => {
        race.photoLinks = [{ url: 'https://example.com/a' }];
        race.racetype = { ...race.racetype, name: 'Odd road distance', isVariable: true };
        race.distanceName = '7.3 miles';
    });
    await open(page, '/races/' + id('c1', 53));
    await picture(page, 'race-abroad');
    await page.unrouteAll();
    await noRaceList(page);
    await oneRace(page, race => { race.results = []; });
    await open(page, '/races/' + RACE);
    await picture(page, 'race-nobody');
    await open(page, '/races/' + id('c9', 9));
    await picture(page, 'race-not-found');
});
test('a race: as its runner, the legs, and removing a result', async ({ page, loginAs }) => {
    await loginAs('member');
    await open(page, '/races/' + RACE);
    await picture(page, 'race-mine');
    await open(page, '/races/' + MULTISPORT);
    await page.getByText('View details').first().click();
    await expect(dialogOf(page)).toBeVisible();
    await picture(page, 'race-legs');
    await loginAs('admin');
    await open(page, '/races/' + RACE);
    await page.getByTitle('Delete result').first().click();
    await expect(dialogOf(page)).toBeVisible();
    await picture(page, 'race-delete');
});

const detail = (page, change) => patched(page, /api\/results\/\w+\/detail/, json => { change(json); });
const standing = (rank, total, tied = 0) => ({ rank, total, tied });

test('a result: ties, a weekly race and the times', async ({ page, isMobile }) => {
    await noRaceList(page);
    await detail(page, ({ result, stats, memberCounts, distributions }) => {
        const [{ counts }] = memberCounts;
        result.race.racename = 'The Forty-Third Annual Cherry Pit Memorial 5K and Relay';
        stats.personal = standing(1, 3, 1);
        stats.teamGender = standing(1234, 2345, 2);
        stats.previousBest = { _id: id('d1', 9), time: 125912, racename: 'Riverbend 5K', racedate: '2021-06-01T00:00:00.000Z', improvement: 12 };
        counts.previous = { resultId: id('d1', 9), racename: 'Riverbend 5K', racedate: '2022-04-03T00:00:00.000Z', days: 7 };
        distributions.member = { ...distributions.all, total: 9 };
        const run = (day, time, more) => ({ resultId: id('d2', Number(day.replace(/\D/g, '')) % 1e6), racename: 'Riverbend parkrun', racedate: day + 'T00:00:00.000Z', time, agegrade: 80 + time % 7 / 3, ...more });
        counts.series = { ...counts.series, n: 5, of: 6, editions: [run('2020-02-01', 131000), run('2020-02-08', 129912), run('2021-03-06', 0, { agegrade: null }),
            run('2022-04-03', 128000, { offDistance: true }), run('2022-04-10', 125900, { current: true, best: true }), run('2023-01-07', 126500), run('2023-01-14', 127000)] };
    });
    await open(page, '/results/' + RESULT);
    await picture(page, 'result-weekly');
    await page.locator('.rd-years-yearrow').nth(1).click();
    await page.locator('.rd-years-yearrow').last().click();
    await page.getByRole('button', { name: 'Lucia', exact: true }).click();
    await picture(page, 'result-weekly-open');
    await page.getByRole('button', { name: 'All members' }).click();
    await picture(page, 'result-all-times');
    if (!isMobile) {
        await tooltip(page, page.locator('.rd-count-link').last(), 'result-race-before');
        await tooltip(page, page.locator('.rd-achievement-icon').first(), 'result-achievement');
        await tooltip(page, page.locator('.rd-equiv-best a').nth(1), 'result-best');
        await page.locator('.rd-chart-container canvas').hover({ position: { x: 300, y: 270 } });
        await page.waitForTimeout(500);
        await expect(page).toHaveScreenshot('state-result-bar.png');
    }
});
test('a result: a man\'s, slower than before', async ({ page }) => {
    await noRaceList(page);
    await detail(page, ({ result, stats, memberCounts }) => {
        result.members[0].sex = stats.sex = 'Male';
        result.agegrade = 91.2;
        result.comments = null;
        result.resultlink = null;
        result.achievements = [];
        stats.teamAllTime = standing(12, 40, 1);
        stats.teamYear = standing(2, 9);
        stats.teamGender = standing(11, 30);
        stats.teamAgeGroup = { age: 56, ...standing(2, 3, 1) };
        stats.previousBest = { _id: id('d1', 9), time: 124900, racename: 'Riverbend 5K', racedate: '2021-06-01T00:00:00.000Z', improvement: -1000 };
        memberCounts[0].counts.previous = { resultId: id('d1', 9), racename: 'Riverbend 5K', racedate: '2022-04-10T00:00:00.000Z', days: 0 };
        memberCounts[0].counts.series.editions[1].offDistance = true;
    });
    await open(page, '/results/' + RESULT);
    await picture(page, 'result-man');
});
test('a result: a team\'s, and a triathlon', async ({ page, problems }) => {
    await noRaceList(page);
    const change = members => json => {
        json.result.members = members;
        json.result.ranking = {};
        json.result.agegrade = null;
        json.stats = json.distributions = null;
        json.memberCounts = members.slice(0, 2).map(member => ({ ...json.memberCounts[0], member }));
    };
    await detail(page, change(TEAM));
    await open(page, '/results/' + RESULT);
    await picture(page, 'result-team');
    await page.unrouteAll();
    await noRaceList(page);
    const [race] = await (await page.request.get('/api/raceinfos?limit=1&raceId=' + MULTISPORT)).json();
    await open(page, '/results/' + race.results[0]._id);
    await picture(page, 'result-triathlon');
    await open(page, '/results/' + id('d9', 9));
    await expect(page.locator('.rd-empty')).toBeVisible();
    await page.waitForTimeout(6000); // (the notice about it goes)
    await picture(page, 'result-not-found');
    problems.length = 0;
});

// The server's answer about a correction to the result shown
const correction = (page, change) => patched(page, /api\/results\/\w+\/correction/, json => { change(json); });

test('member: a correction to a result', async ({ page, loginAs, problems }) => {
    await loginAs('member');
    await open(page, '/results/' + RESULT);
    const dialog = dialogOf(page), field = (label, n = 0) => dialog.locator('.form-group', { has: page.locator('label', { hasText: label }) }).locator('input, select').nth(n);
    await page.getByText('Suggest a correction').click();
    await expect(dialog).toBeVisible();
    await picture(page, 'correction');
    await field('Race name').fill('Cherry Pit 5000');
    await field('Date').fill('2022-04-11');
    await field('Distance').fill('5.2 miles');
    await field('Surface').selectOption({ label: 'trail' });
    await dialog.locator('.crq-time input').nth(2).fill('12');
    await dialog.locator('.crq-table input').first().fill('8');
    await pickFrom(dialog.locator('.select2-container').nth(1), 'Virginia');
    await page.waitForTimeout(500); // (the list takes the focus back, a moment later)
    await dialog.locator('textarea').fill('See the official results');
    await picture(page, 'correction-changes');
    await dialog.evaluate(box => box.parentElement.scrollTo(0, 9999));
    await picture(page, 'correction-changes-below');
    await answer(page, /api\/results\/\w+\/correction/, 500, {});
    await dialog.getByRole('button', { name: /Send suggestion/ }).click();
    await expect(dialog.locator('.alert')).toBeVisible();
    await dialog.evaluate(box => box.parentElement.scrollTo(0, 9999));
    await picture(page, 'correction-refused');
    await page.unrouteAll();
    await answer(page, /api\/results\/\w+\/correction/, 409, { by: 'Owen Fairbanks' });
    await dialog.getByRole('button', { name: /Send suggestion/ }).click();
    await expect(dialog.locator('.alert-info')).toBeVisible();
    await picture(page, 'correction-too-late');
    problems.length = 0;
    await dialog.locator('.crq-time input').nth(1).fill('75');
    await picture(page, 'correction-invalid');
});
test('member: a correction sent before', async ({ page, loginAs }) => {
    await loginAs('member');
    await correction(page, status => {
        status.role = 'own-pending';
        status.request = { _id: id('f4', 9), changes: [{ field: 'time', label: 'Time', from: status.values.time, to: status.values.time - 700, raceWide: false }], note: 'The gun time was entered.' };
    });
    await open(page, '/results/' + RESULT);
    await picture(page, 'correction-pending');
    await page.locator('.crq-pill a').click();
    await expect(dialogOf(page)).toBeVisible();
    await picture(page, 'correction-update');
    await dialogOf(page).evaluate(box => box.parentElement.scrollTo(0, 9999));
    await picture(page, 'correction-update-below');
    await page.unrouteAll();
    await correction(page, status => { status.role = 'other-pending'; });
    await open(page, '/results/' + RESULT);
    await picture(page, 'correction-others');
});
test('member: a correction to a triathlon', async ({ page, loginAs }) => {
    await loginAs('member');
    const [race] = await (await page.request.get('/api/raceinfos?limit=1&raceId=' + MULTISPORT)).json();
    await open(page, '/results/' + race.results[0]._id);
    await page.getByText('Suggest a correction').click();
    const dialog = dialogOf(page);
    await dialog.locator('.crq-table').last().locator('input').nth(0).fill('800m');
    await dialog.locator('.crq-table').last().locator('input').nth(2).fill('16');
    await dialog.evaluate(box => box.parentElement.scrollTo(0, 9999));
    await picture(page, 'correction-legs');
});

test('the records: every choice', async ({ page, loginAs, isMobile }) => {
    await loginAs('member');
    await open(page, '/records');
    await picture(page, 'team-records-none');
    const [types, sizes] = [page.locator('.records-racetype-select'), page.locator('.records-size-select')];
    await types.locator('.select2-choice').click();
    await picture(page, 'team-records-types');
    await page.keyboard.press('Escape');
    await patched(page, url => url.pathname === '/api/results', results => {
        results[1].time = results[0].time;
        results[2].comments = 'Lost a <b>shoe</b>';
        results[3].members = [{ ...results[3].members[0], firstname: 'Wilhelmina Alexandrina', lastname: 'Featherstonehaugh' }];
    });
    await pickFrom(types, '5k');
    await expect(page.locator('.resultlistrow')).toHaveCount(5);
    await picture(page, 'team-records-5k');
    if (!isMobile) {
        await tooltip(page, page.locator('.rc-links .fa-list-ol').first(), 'team-records-places');
        await tooltip(page, page.locator('.rc-name a').nth(3), 'team-records-name');
    }
    await page.unrouteAll();
    await page.getByText('Women', { exact: true }).click();
    await page.getByText('Master', { exact: true }).click();
    await page.getByText('Age graded', { exact: true }).click();
    await page.getByText('No', { exact: true }).click();
    await pickFrom(sizes, '10');
    await page.waitForTimeout(500);
    await picture(page, 'team-records-chosen');
    await pickFrom(types, '10k (trail)');
    await page.waitForTimeout(500);
    await picture(page, 'team-records-no-grades');
});
test('admin: the records, all of them', async ({ page, loginAs }) => {
    await loginAs('admin');
    await patched(page, url => url.pathname === '/api/results', results => Array.from({ length: 230 }, (_, i) => ({ ...results[0], _id: id('d3', i + 1), time: 120000 + i * 4000 })));
    await open(page, '/records');
    await pickFrom(page.locator('.records-racetype-select'), '5k');
    await pickFrom(page.locator('.records-size-select'), 'All');
    await expect(page.locator('.resultlistrow')).toHaveCount(100);
    await picture(page, 'team-records-all');
    await page.locator('.records-pager').getByText('3', { exact: true }).click();
    await expect(page.locator('.resultlistrow')).toHaveCount(30);
    await picture(page, 'team-records-page-3');
    await page.getByTitle('Remove result').first().click();
    await expect(dialogOf(page)).toBeVisible();
    await picture(page, 'team-records-remove');
});

// ---- The results, by race and by result ----

const allRaces = (page, change) => patched(page, url => url.pathname === '/api/raceinfos' && !url.searchParams.get('raceId'), change);
// The first few races, each with something of its own
const oddRaces = races => {
    const [one, two, three, four, five] = races;
    const legs = races.find(race => race.isMultisport).results[0].legs;
    one.racename = 'The Forty-Third Annual Midsummer Memorial Mile and Relay for Everybody';
    one.photoLinks = [{ url: 'https://example.com/a', label: 'By the finish' }];
    one.customOptions = [{ name: 'raceIcon', value: DOT, text: 'A purple race' }, { name: 'raceText', value: '★', text: 'A star' }];
    one.achievements = [{ name: 'newLocation', text: 'First team race in MD!', value: { state: 'MD' } }];
    one.racedate = '2027-07-04T00:00:00.000Z';
    const model = one.results[0];
    one.results = [0, 1, 2, 3].map(n => ({ ...model, ...one.results[n], _id: id('d4', n + 1), time: 30000 + n * 1234, ranking: { ...model.ranking }, achievements: [], customOptions: [], comments: undefined, resultlink: undefined }));
    const [first, second, third, fourth] = one.results;
    first.ranking = { overallrank: 1, overalltotal: 200, genderrank: 1, gendertotal: 90, agerank: 1, agetotal: 9 };
    first.achievements = [{ name: 'raceCount', text: "Somebody's 175th race!", value: { raceCount: 175 } }, { name: 'teamRecord', text: 'New team record: 1 mile!' }, { name: 'pb', text: 'A personal best' },
        { name: 'agegrade', text: 'Best age grade' }, { name: 'birthday', text: 'Raced on their birthday!' }];
    first.agegrade = 91.2;
    second.ranking = { overallrank: 2, overalltotal: 200, genderrank: 3 };
    second.members = TEAM.slice(0, 4);
    second.agegrade = null;
    second.resultlink = 'https://example.com/second';
    third.ranking = {};
    third.comments = 'Lost a <b>shoe</b>';
    third.agegrade = 81;
    fourth.agegrade = 72.5;
    fourth.customOptions = [{ name: 'resultIcon', value: DOT, text: 'A purple result', width: '20px', height: '20px' }];
    two.photoLinks = [{ url: 'https://example.com/b', label: 'Start' }, { url: ' ' }, { url: 'https://example.com/c' }];
    two.achievements = [{ name: 'newLocation', text: 'First team race in Germany!', value: { country: 'DEU' } }];
    three.isMultisport = true;
    three.racetype = { ...races.find(race => race.racetype.name === 'Multisport').racetype };
    three.results.forEach(result => { result.legs = [...legs, { order: 3, legName: 'T1', isTransition: true, legType: 'transition', time: 4500 }]; });
    four.racetype = { ...four.racetype, name: 'Swim', surface: 'swim', meters: 1500, miles: 0.93 };
    four.results = four.results.slice(0, 1);
    five.racetype = { ...five.racetype, name: 'Odd road distance', isVariable: true };
    five.distanceName = '7.3 miles';
};
const rowOf = (page, n) => page.locator('.resultlistrow:has(> div > .race-list-row)').nth(n);
const lit = async (page, target, name) => {
    await target.hover();
    await page.waitForTimeout(600);
    await expect(page).toHaveScreenshot('state-' + name + '.png', { mask: jumpy(page) });
    await page.mouse.move(0, 0);
};

test('results by race: every case', async ({ page, loginAs, isMobile }) => {
    await loginAs('member');
    await allRaces(page, oddRaces);
    await open(page, '/results');
    await picture(page, 'by-race');
    for (const n of [0, 2, 3]) await rowOf(page, n).locator('.race-expand-toggle').click();
    await picture(page, 'by-race-opened');
    if (!isMobile) {
        await lit(page, rowOf(page, 0).locator('.resultlistrow').nth(1).locator('.resultTime'), 'by-race-lit');
        const first = rowOf(page, 0);
        await tooltip(page, first.locator('.rl-ach').getByText('🏆'), 'by-race-winner');
        await tooltip(page, first.locator('.rl-ach img'), 'by-race-place-new');
        await tooltip(page, first.locator('.rl-ach i').first(), 'by-race-world-class');
        await tooltip(page, first.locator('.race-photos-icon'), 'by-race-photo');
        await tooltip(page, first.locator('.rr-place .hoverhand').nth(1), 'by-race-rank');
        await tooltip(page, first.locator('.resultPace .hoverhand').first(), 'by-race-pace');
        await tooltip(page, first.locator('.fa-comment-o:visible'), 'by-race-comment');
    }
    await rowOf(page, 1).locator('.race-photos-icon').click();
    await picture(page, 'by-race-albums');
    await page.keyboard.press('Escape');
    await rowOf(page, 0).locator('.agesort').first().click({ force: true });
    await picture(page, 'by-race-by-age-grade');
    await rowOf(page, 2).getByText('View details').first().click();
    await expect(dialogOf(page)).toBeVisible();
    await picture(page, 'by-race-legs');
});
test('results by race: sorted, opened, a page and its size', async ({ page, isMobile }) => {
    await open(page, '/results');
    if (!isMobile) {
        for (const column of ['DISTANCE', '# RACERS', 'EVENT']) {
            await page.locator('.race-list-head').getByText(column).click();
            await picture(page, 'by-race-on-' + column.replace(/\W/g, '').toLowerCase());
        }
        await page.locator('.race-list-head').getByText('EVENT').click();
        await page.getByTitle('Expand/Collapse all races').click();
        await picture(page, 'by-race-all-opened');
        await page.getByTitle('Expand/Collapse all races').click();
    }
    await page.locator('.results-pager .pagination a', { hasText: /^3$/ }).click();
    await picture(page, 'by-race-page-3');
    await page.locator('.results-page-size select').selectOption({ label: '25' });
    await picture(page, 'by-race-25');
    await open(page, '/results');
    await picture(page, 'by-race-25-again');
});
const EVERY_FILTER = '?q=a&types=5k|road,10k|road&from=2023-01-01&to=2027-12-31&minmi=1&maxmi=20&agmin=60.5&agmax=95&agemin=30&agemax=60&country=DEU&state=MD,DC&runner=robinashdown:1-90,marcobellweather';
test('results by race: the filters', async ({ page, isMobile }) => {
    await open(page, '/results' + EVERY_FILTER);
    await picture(page, 'by-race-filtered');
    await page.locator('.results-advanced-toggle').first().click();
    await picture(page, 'by-race-panel');
    await page.locator('.filter-controls button').last().click();
    await picture(page, 'by-race-panel-folded');
    await page.locator('.filter-controls button').last().click();
    await page.locator('.filter-controls button').first().click();
    await picture(page, 'by-race-cleared');
    const lists = page.locator('.filter-content .select2-container');
    for (const [n, name, text] of [[0, 'types', 'road'], [1, 'countries', 'ger'], [2, 'states', 'v'], [3, 'members', 'ash']]) {
        await lists.nth(n).locator('.select2-choice').click();
        await picture(page, 'by-race-pick-' + name);
        await page.locator('.select2-drop-active:visible input.select2-input').fill(text);
        await picture(page, 'by-race-pick-' + name + '-search');
        await page.locator('.select2-drop-active:visible .ui-select-choices-row').first().click();
        await picture(page, 'by-race-picked-' + name);
        await page.waitForTimeout(1500);
    }
    if (!isMobile) await tooltip(page, page.locator('.filter-label', { hasText: 'Members' }), 'by-race-members-tip');
    await open(page, '/results?month=7&day=4');
    await picture(page, 'by-race-a-day');
    await open(page, '/results?q=nothing+like+it');
    await picture(page, 'by-race-none');
});
test('results by race: as an admin', async ({ page, loginAs, isMobile }) => {
    await loginAs('admin');
    await allRaces(page, oddRaces);
    await open(page, '/results?missing=any');
    await page.locator('.results-advanced-toggle').first().click();
    await picture(page, 'by-race-admin-missing');
    await rowOf(page, 0).locator('.race-expand-toggle').click();
    await rowOf(page, 0).locator('.result-checkbox').nth(1).check();
    await picture(page, 'by-race-admin-ticked');
    // (the heading of an opened race, which a phone does not show)
    if (!isMobile) {
        await rowOf(page, 0).getByTitle('Select/Unselect all').click();
        await picture(page, 'by-race-admin-all-ticked');
        await rowOf(page, 0).getByTitle('Delete selected results').click();
        await expect(dialogOf(page)).toBeVisible();
        await picture(page, 'by-race-admin-delete');
        await cancel(page, 'No');
    }
    await rowOf(page, 0).getByTitle('Remove race').click();
    await expect(dialogOf(page)).toBeVisible();
    await picture(page, 'by-race-admin-remove-race');
    await cancel(page, 'No');
    await rowOf(page, 0).getByTitle('Remove result').first().click();
    await expect(dialogOf(page)).toBeVisible();
    await picture(page, 'by-race-admin-remove-result');
});
test('results by race and by result: loading, and out of reach', async ({ page, problems }) => {
    let answer;
    const answered = new Promise(resolve => { answer = resolve; });
    await page.route(url => url.pathname === '/api/raceinfos', async route => { await answered; await route.fulfill({ status: 500, json: { error: 'No' } }); });
    for (const [path, name] of [['/results', 'by-race'], ['/individualresults', 'by-result']]) {
        await page.goto(path);
        if (name === 'by-race') {
            await expect(page.locator('.race-results-card .fa-spinner')).toBeVisible();
            await page.waitForTimeout(700);
            await page.addStyleTag({ content: '#loading-bar, #loading-bar-spinner { display: none !important; }' });
            await expect(page).toHaveScreenshot('state-' + name + '-loading.png');
            answer();
        }
        await expect(page.locator('.fa-exclamation-triangle:visible').first()).toBeVisible();
        await picture(page, name + '-failed');
    }
    problems.splice(0);
});

test('results by result: every case', async ({ page, loginAs, isMobile }) => {
    await loginAs('member');
    await allRaces(page, oddRaces);
    await open(page, '/individualresults');
    await expect(page).toHaveScreenshot('state-by-result.png', { mask: jumpy(page) });
    await open(page, '/individualresults?q=forty-third');
    await picture(page, 'by-result-odd');
    if (!isMobile) {
        const row = page.locator('.ir-list .resultlistrow').first();
        await tooltip(page, row.locator('.ir-place'), 'by-result-place');
        await tooltip(page, row.locator('.ir-race'), 'by-result-cut-off');
        await tooltip(page, row.locator('.ir-flags [data-tip]').first(), 'by-result-flag');
        await lit(page, row.locator('.ir-time'), 'by-result-lit');
        for (const column of ['RUNNER', 'AGE', 'RACE', 'TIME', 'PACE', 'AG ', 'PLACE', 'DATE']) {
            await page.locator('.ir-head > span', { hasText: new RegExp('^\\s*' + column.trim() + '\\s*$') }).click();
            await picture(page, 'by-result-on-' + column.trim().toLowerCase());
        }
        await page.locator('.ir-head > span', { hasText: 'DATE' }).click();
        await picture(page, 'by-result-on-date-up');
    }
});
test('results by result: the filters', async ({ page }) => {
    await open(page, '/individualresults' + EVERY_FILTER.replace('&from', '&missing=any&from'));
    await picture(page, 'by-result-filtered');
    await page.locator('.results-advanced-toggle').first().click();
    await picture(page, 'by-result-panel');
    await page.locator('.ir-clear').click();
    await expect(page).toHaveScreenshot('state-by-result-cleared.png', { mask: jumpy(page) });
    for (const [name, query] of [
        ['link', 'race=' + id('c1', 6) + '&sex=f&division=master&eligible=1&under=1:30:00&atleast=16:00&agmin=60'], ['day', 'year=2026&month=4&day=25&club=0&win=1'], ['month', 'month=4&club=1'],
        ['every-day', 'month=6&day=5&division=open'], ['year', 'year=2025&variable=1'], ['some-day', 'day=5&sex=m&age=42'], ['month-year', 'year=2026&month=9&agemin=40'], ['up-to', 'agemax=30&agmax=70&sort=time&dir=desc'],
        ['none', 'q=nothing+like+it']
    ]) {
        await open(page, '/individualresults?' + query);
        await picture(page, 'by-result-from-' + name);
    }
});
test('results by result: a result pointed at, and the pages', async ({ page }) => {
    await open(page, '/individualresults?highlight=' + RESULT);
    await page.waitForTimeout(300);
    await expect(page).toHaveScreenshot('state-by-result-pointed.png', { mask: jumpy(page) });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('.records-pager .pagination a', { hasText: /^1$/ }).click();
    await page.waitForTimeout(600);
    await expect(page).toHaveScreenshot('state-by-result-pointed-page-1.png', { mask: jumpy(page) });
    await page.locator('.selected-item-highlight a').click();
    await page.waitForTimeout(600);
    await expect(page).toHaveScreenshot('state-by-result-pointed-again.png', { mask: jumpy(page) });
    await open(page, '/individualresults?q=tidewater&highlight=' + RESULT);
    await picture(page, 'by-result-pointed-left-out');
});
test('results by result: as an admin', async ({ page, loginAs }) => {
    await loginAs('admin');
    await open(page, '/individualresults?q=cherry');
    await page.locator('.results-advanced-toggle').first().click();
    await picture(page, 'by-result-admin');
    await page.locator('.ir-admin button').nth(1).click();
    await picture(page, 'by-result-admin-menu');
    await page.locator('.ir-admin.show .ir-admin-delete').first().click();
    await expect(dialogOf(page)).toBeVisible();
    await picture(page, 'by-result-admin-delete');
});

// ---- The forms to add or edit a result and a race ----

const bigWindow = (page, isMobile, height = 2600) => page.setViewportSize({ width: isMobile ? 390 : 1280, height });
const formChoice = async (page, name, text, found = text) => {
    const list = page.locator('.modal-content [name=' + name + ']');
    await list.locator('.select2-choice').click();
    await list.locator('.select2-input').fill(text);
    await list.locator('.ui-select-choices-row').filter({ hasText: found }).first().click();
};
// What the race is, on the server: looked up while the form is filled in
const lookedUp = page => page.waitForTimeout(900);
const typeDay = async (page, day) => {
    const field = page.locator('.modal-content input[aria-label="Race date"]');
    await field.fill(day);
    await page.locator('.modal-title').first().click();
};
const withAllSeries = page => page.route('**/api/race-series', async route => {
    const all = await (await route.fetch()).json();
    await route.fulfill({ json: all.slice(0, 6).map((one, i) => ({ ...one, location: i ? 'MD' : '' })) });
});

test('result form: a new one', async ({ page, loginAs, isMobile }) => {
    await loginAs('admin');
    await withAllSeries(page);
    await bigWindow(page, isMobile);
    await open(page, '/results');
    await page.getByTitle('Add a result', { exact: true }).click();
    const form = page.locator('.modal-content');
    await expect(form).toBeVisible();
    await formPicture(page, 'result-form-new');
    await form.locator('[name=racetype] .select2-choice').click();
    await formPicture(page, 'result-form-types');
    await form.locator('[name=racetype] .select2-input').fill('mar');
    await formPicture(page, 'result-form-types-search');
    await form.locator('[name=racetype] .ui-select-choices-row').first().click();
    await form.locator('[name=racetype] .select2-choice').click();
    await form.locator('[name=racetype] .select2-input').fill('odd');
    await form.locator('[name=racetype] .ui-select-choices-row').first().click();
    await form.locator('input[name=racename]').fill('Browser Test Trail');
    await form.locator('input[name=distanceName]').fill('7.5 miles');
    await form.locator('input[name=miles]').first().fill('7.5');
    await lookedUp(page);
    await formPicture(page, 'result-form-odd');
    // One on the site, in a series; then one of another year
    await formChoice(page, 'racetype', '5k');
    await form.locator('input[name=racename]').fill('Cherry Pit 5K');
    await typeDay(page, '2026-04-10');
    await lookedUp(page);
    await formPicture(page, 'result-form-there');
    await typeDay(page, '2027-06-10');
    await lookedUp(page);
    await formPicture(page, 'result-form-series');
    await form.locator('.rsp-other-select .select2-choice').click();
    await formPicture(page, 'result-form-series-others');
    await form.locator('.rsp-other-select .ui-select-choices-row').nth(2).click();
    await formPicture(page, 'result-form-series-other');
    // Elsewhere: no state
    await formChoice(page, 'country', 'germ', 'Germany');
    await lookedUp(page);
    await formPicture(page, 'result-form-abroad');
    await form.getByRole('button', { name: 'DC', exact: true }).click();
    await form.locator('[name=state] .select2-choice').click();
    await form.locator('[name=state] .select2-input').fill('vir');
    await formPicture(page, 'result-form-states');
    await form.locator('[name=state] .ui-select-choices-row').first().click();
    // Two runners
    await form.getByTitle('Add a racer').click();
    await form.locator('[name=member_0] .select2-choice').click();
    await formPicture(page, 'result-form-members');
    await form.locator('[name=member_0] .select2-input').fill('ash');
    await formPicture(page, 'result-form-members-search');
    await form.locator('[name=member_0] .ui-select-choices-row').first().click();
    await formChoice(page, 'member_1', 'tess');
    await form.getByText('show more').click();
    await form.getByTitle('Add custom option').click();
    await form.getByTitle('Add custom option').click();
    await form.locator('.caret').first().click();
    await formPicture(page, 'result-form-preset');
    await form.getByText('resultIcon', { exact: true }).locator('visible=true').click();
    await formPicture(page, 'result-form-more');
    await form.locator('input[name=racename]').fill('');
    await formPicture(page, 'result-form-invalid');
    await form.getByTitle('Clear form').first().click();
    await formPicture(page, 'result-form-cleared');
});
test('result form: several sports', async ({ page, loginAs, isMobile }) => {
    await loginAs('admin');
    await bigWindow(page, isMobile, 3600);
    await open(page, '/results');
    await page.getByTitle('Add a result', { exact: true }).click();
    const form = page.locator('.modal-content');
    await form.locator('input[name=racename]').fill('Browser Test Triathlon');
    await form.locator('label', { hasText: 'Is MultiSport?' }).locator('xpath=following-sibling::input').check();
    await lookedUp(page);
    await formPicture(page, 'result-form-multisport');
    await form.getByTitle('Create Triathlon template').click();
    await formPicture(page, 'result-form-triathlon');
});
test('result form: the checks before saving', async ({ page, loginAs, isMobile }) => {
    await loginAs('admin');
    await bigWindow(page, isMobile);
    await page.route('**/api/results/checks', route => route.fulfill({ json: { warnings: [
        { level: 'danger', message: 'Robin Ashdown already has a result in this race.' }, { level: 'warning', message: 'This time would be a world record.' },
        { level: 'warning', message: 'A race of that name is on the site already.', race: { _id: id('c1', 2), racename: 'Cherry Pit 5K', racedate: '2023-04-10T00:00:00.000Z', location: { country: 'USA', state: 'VA' }, racetype: { _id: id('a1', 1) } } }
    ] } }));
    await open(page, '/races/' + RACE);
    await page.getByTitle('Edit result').first().click();
    const form = page.locator('.modal-content');
    await expect(form).toBeVisible();
    await lookedUp(page);
    await formPicture(page, 'result-form-edit');
    await form.getByRole('button', { name: 'Save changes' }).click();
    await expect(form.locator('.result-checks')).toBeVisible();
    await formPicture(page, 'result-form-checks');
    await form.locator('input[name=agerank]').fill('9');
    await formPicture(page, 'result-form-checks-stale');
    await form.getByRole('button', { name: 'Use this race' }).click();
    await lookedUp(page);
    await formPicture(page, 'result-form-used');
});
test('result form: from what a member asked, and one of several sports', async ({ page, loginAs, isMobile }) => {
    await loginAs('admin');
    await bigWindow(page, isMobile, 3600);
    await open(page, '/corrections');
    await page.getByRole('button', { name: /Edit result/ }).first().click();
    await expect(page.locator('.crq-reference')).toBeVisible();
    await lookedUp(page);
    await formPicture(page, 'result-form-correction');
    await open(page, '/result-submissions');
    await page.locator('.crq-card .member-primary-btn, .crq-actions .member-primary-btn, .member-primary-btn:has(.fa-plus)').first().click();
    await expect(page.locator('.rsb-reference')).toBeVisible();
    await lookedUp(page);
    await formPicture(page, 'result-form-submission');
    await open(page, '/results?q=bay+tri');
    await page.locator('.race-expand-toggle').first().click();
    await page.getByTitle('Edit result').first().click();
    await expect(page.locator('.modal-content')).toBeVisible();
    await lookedUp(page);
    await formPicture(page, 'result-form-edit-multisport');
});

const TABLE = {
    success: true, headers: ['Place', 'Name', 'Net Time', 'Sex/Tot', 'Div/Tot', 'City'],
    tables: [{ index: 0, label: 'Overall', rows: 4, columns: 6 }, { index: 1, label: 'Relay', rows: 2, columns: 5 }],
    data: [
        { Place: '1', Name: 'Someone Else', 'Net Time': '15:01', 'Sex/Tot': '1/200', 'Div/Tot': '1/30', City: 'Rockville' },
        { Place: '4', Name: 'Marco Bellweather', 'Net Time': '16:20', 'Sex/Tot': '4/200', 'Div/Tot': '2/30', City: 'Bethesda' },
        { Place: '9', Name: 'Tess Calloway', 'Net Time': '18:33', 'Sex/Tot': '2/180', 'Div/Tot': '1/25', City: 'Olney' },
        { Place: '31', Name: 'Ivo Drummond', 'Net Time': '20:45.6', 'Sex/Tot': '25/200', 'Div/Tot': '3/28', City: 'Olney' },
        { Place: '44', Name: 'Lucia Grantham', 'Net Time': '21:10', 'Sex/Tot': '12/180', 'Div/Tot': '1/9', City: '' },
        { Place: '45', Name: 'Greta Kingsley', 'Net Time': '21:11', 'Sex/Tot': '13/180', 'Div/Tot': '4/19', City: '' },
        { Place: '46', Name: 'Owen Fairbanks', 'Net Time': '21:12', 'Sex/Tot': '33/200', 'Div/Tot': '6/29', City: '' },
        { Place: '47', Name: 'Robin Ashdown', 'Net Time': '21:14', 'Sex/Tot': '14/180', 'Div/Tot': '5/19', City: '' }
    ]
};
const openRaceForm = async (page, isMobile, race = RACE) => {
    await bigWindow(page, isMobile, 3600);
    await open(page, '/races/' + race);
    await page.getByLabel('Edit race details').click();
    await expect(page.locator('.modal-content')).toBeVisible();
    await lookedUp(page);
};
const section = (page, name) => page.locator('.section-header h4', { hasText: name });
test('race form: its parts', async ({ page, loginAs, isMobile }) => {
    await loginAs('admin');
    await withAllSeries(page);
    await patched(page, url => url.pathname === '/api/races/' + RACE, race => ({
        ...race, achievements: [{ name: 'newLocation', text: 'First in MD', value: { state: 'MD' } }, { name: 'other', text: 'Something', value: 'plain' }],
        customOptions: [{ name: 'raceIcon', text: 'Windy', value: '/images/x.png' }], photoLinks: [{ url: 'https://example.com/album', label: 'Finish' }]
    }));
    await openRaceForm(page, isMobile);
    await formPicture(page, 'race-form');
    await page.getByRole('button', { name: 'Add Photo Link' }).click();
    await page.getByRole('button', { name: 'Add Custom Option' }).click();
    await section(page, 'Achievements').click();
    await page.getByRole('button', { name: 'Add Achievement' }).click();
    await page.locator('.custom-option-item .caret').last().click();
    await formPicture(page, 'race-form-more');
    await page.getByText('raceText', { exact: true }).locator('visible=true').click();
    for (const button of ['.photo-link-item .btn-danger', '.custom-option-item .btn-danger', '.achievement-item .btn-danger']) await page.locator(button).first().click();
    await formPicture(page, 'race-form-less');
    await page.locator('.rsp-other input[type=radio]').check();
    await formPicture(page, 'race-form-series');
    await formChoice(page, 'racetype', 'odd');
    await page.locator('input[name=meters]').fill('9000');
    await page.locator('input[name=racename]').fill('');
    await lookedUp(page);
    await formPicture(page, 'race-form-invalid');
});
test('race form: its results, from a link', async ({ page, loginAs, isMobile, problems }) => {
    await loginAs('admin');
    await openRaceForm(page, isMobile);
    await section(page, 'Results').click();
    await formPicture(page, 'race-form-results');
    const link = page.locator('.result-extraction input[type=text]');
    await link.fill('https://example.com/results');
    await page.route('**/api/extract-table', route => route.fulfill({ status: 400, json: { success: false, error: 'No table on that page.' } }));
    await page.getByRole('button', { name: 'Retrieve' }).click();
    await expect(page.locator('.result-extraction .alert-danger')).toBeVisible();
    await page.getByText('Paste the page source instead').click();
    await formPicture(page, 'race-form-refused');
    expect(problems.splice(0)).toEqual(['400 POST /api/extract-table']);
    await page.unroute('**/api/extract-table');
    await page.route('**/api/extract-table', route => route.fulfill({ json: TABLE }));
    await page.locator('.paste-source textarea').fill('<html></html>');
    await page.getByRole('button', { name: 'Read pasted source' }).click();
    await expect(page.locator('.proposed-changes')).toBeVisible();
    await formPicture(page, 'race-form-proposed');
    await page.getByText('Column mapping').click();
    await page.locator('.column-mapping-table select').nth(3).selectOption({ label: '— ignore —' });
    await page.getByRole('button', { name: 'Select all' }).click();
    await formPicture(page, 'race-form-mapping');
    await page.getByRole('button', { name: /Apply/ }).click();
    await expect(page.locator('.proposed-changes')).toHaveCount(0);
    await page.waitForTimeout(400);
    await formPicture(page, 'race-form-applied');
});
test('race form: the states of its series', async ({ page, loginAs, isMobile }) => {
    await loginAs('admin');
    await openRaceForm(page, isMobile);
    await formPicture(page, 'race-form-suggested');
    await page.locator('.rsp-current button').click();
    await formPicture(page, 'race-form-confirming');
    await open(page, '/corrections');
    await page.getByRole('button', { name: /Edit race/ }).first().click();
    await expect(page.locator('.crq-reference')).toBeVisible();
    await lookedUp(page);
    await formPicture(page, 'race-form-correction');
});

// ---- What members send, and the results read from a page ----

const pageOf = page => page.locator('.submit-page');
const submitShot = async (page, name) => {
    await page.mouse.move(0, 0);
    await still(page);
    await expect(pageOf(page)).toHaveScreenshot('state-' + name + '.png', { animations: 'disabled', mask: jumpy(page) });
};
const tall = async (page, isMobile, url, height = 2800) => {
    await page.setViewportSize({ width: isMobile ? 390 : 1280, height });
    await open(page, url);
};
const pickRunner = async (page, text = 'rob ash') => {
    await page.locator('#runner-search').fill(text);
    await page.locator('#runner-list li').first().click();
};
const found = (page, what, more) => answer(page, '**/api/' + what + '-submissions/check*', 200, more);
const OFF_TEAM = { firstname: 'Robin', on: 'April 10, 2026', membership: 'since May 1, 2026' };

test('submit a result: who and where', async ({ page, isMobile }) => {
    await tall(page, isMobile, '/submit-result');
    await submitShot(page, 'submit-result');
    await page.locator('#runner-search').fill('a');
    await submitShot(page, 'submit-result-names');
    await page.locator('#runner-search').press('ArrowDown');
    await page.locator('#runner-search').fill('zzz');
    await submitShot(page, 'submit-result-nobody');
    await page.locator('#runner-search').fill('');
    await page.getByRole('button', { name: 'I\'m not on the list' }).click();
    await submitShot(page, 'submit-result-past');
    await pickRunner(page, 'f');
    await submitShot(page, 'submit-result-past-picked');
    await page.getByRole('button', { name: 'Change' }).click();
    await page.getByRole('button', { name: 'Not on this list either?' }).click();
    await submitShot(page, 'submit-result-typed-name');
    await page.getByRole('button', { name: 'Pick my name' }).click();
    await pickRunner(page);
    await page.locator('#racename').click();
    await submitShot(page, 'submit-result-recent-races');
    await page.locator('#racename').fill('pit che');
    await page.locator('#racename').press('ArrowDown');
    await submitShot(page, 'submit-result-races');
    await page.locator('#racename').press('Escape');
    await page.locator('#country').selectOption({ label: 'Germany' });
    await submitShot(page, 'submit-result-abroad');
    await page.locator('#country').selectOption({ label: 'United States' });
    await page.locator('.srf-quick-btn', { hasText: 'VA' }).click();
    await page.getByRole('button', { name: 'Today' }).click();
    await page.locator('#distance').click();
    await page.waitForTimeout(200);
    await submitShot(page, 'submit-result-distances');
    await page.locator('.srf-dist-search').fill('half');
    await submitShot(page, 'submit-result-distance-search');
    await page.locator('.srf-dist-search').fill('zzz');
    await submitShot(page, 'submit-result-no-distance');
    await page.locator('.srf-dist-search').press('Enter');
    await page.locator('#distance-text').fill('Sprint triathlon');
    await page.locator('#time').pressSequentially('12500');
    await submitShot(page, 'submit-result-other');
});
test('submit a result: what is wrong with it', async ({ page, isMobile, problems }) => {
    await found(page, 'result', { results: [], inRace: [], pending: 0 });
    await tall(page, isMobile, '/submit-result');
    await page.getByRole('button', { name: 'Submit Result' }).click();
    await page.waitForTimeout(800);
    await submitShot(page, 'submit-result-errors');
    await pickRunner(page);
    await page.locator('#racename').fill('Browser Test 5K');
    await page.locator('#racedate').fill('2012-05-05');
    await page.locator('#distance').click();
    await page.locator('#distance-list li', { hasText: 'Other' }).click();
    await expect(page.locator('#distance-text')).toBeFocused();
    await page.locator('#time').fill('1:75');
    await page.getByLabel('Gender place').fill('12');
    await page.getByLabel('Gender finishers').fill('5');
    await page.getByLabel('Overall place').fill('0');
    await page.locator('#resultlink').fill('nope');
    await page.locator('#photolink').fill('ftp://x.y');
    await page.getByRole('button', { name: 'Submit Result' }).click();
    await page.waitForTimeout(800);
    await submitShot(page, 'submit-result-more-errors');
    await page.getByLabel('No results online').check();
    await page.locator('#racedate').fill('2027-06-01');
    await page.locator('#distance-text').fill('5 miles');
    await page.locator('#time').fill('3554');
    await page.getByLabel('Gender finishers').fill('50');
    await page.getByLabel('Overall place').fill('');
    await page.locator('#photolink').fill('');
    await answer(page, '**/api/result-submissions', 409, { error: 'This result was already sent. It is waiting for an admin to add it.' });
    await page.getByRole('button', { name: 'Submit Result' }).click();
    await expect(page.locator('.srf-alert')).toBeVisible();
    await submitShot(page, 'submit-result-refused');
    await page.unroute('**/api/result-submissions');
    await answer(page, '**/api/result-submissions', 400, { error: 'Please pick the state the race was in.', field: 'state' });
    await page.getByRole('button', { name: 'Submit Result' }).click();
    await page.waitForTimeout(800);
    await submitShot(page, 'submit-result-refused-field');
    await page.unroute('**/api/result-submissions');
    await answer(page, '**/api/result-submissions', 201, { success: true });
    await page.getByRole('button', { name: 'Submit Result' }).click();
    await expect(page.locator('.srf-success')).toBeVisible();
    await page.waitForTimeout(600);
    await submitShot(page, 'submit-result-sent');
    await page.getByRole('button', { name: 'Submit another result' }).click();
    await page.waitForTimeout(600);
    await submitShot(page, 'submit-result-another');
    expect(problems.splice(0)).toEqual(['409 POST /api/result-submissions', '400 POST /api/result-submissions']);
});
test('submit a result: there already', async ({ page, isMobile }) => {
    const RESULTS = [{ _id: RESULT, raceId: RACE, racename: 'Riverbend 5K', distance: '5k', time: '20:00' }, { _id: id('d1', 5), racename: 'Oak Mile', distance: '', time: '5:10' }];
    const states = { 'in-race': { results: RESULTS, inRace: RESULTS.slice(0, 1), pending: 0 }, 'same-day': { results: RESULTS, inRace: [], pending: 1, offTeam: OFF_TEAM }, 'waiting': { results: [], inRace: [], pending: 2 }, 'off-team': { results: [], inRace: [], pending: 0, offTeam: OFF_TEAM } };
    await tall(page, isMobile, '/submit-result');
    await pickRunner(page);
    await page.locator('#racename').click();
    await page.locator('#race-list li.srf-event-row').first().click();
    await page.locator('#time').fill('2000');
    await page.getByLabel('No results online').check();
    for (const [name, state] of Object.entries(states)) {
        await page.unroute('**/api/result-submissions/check*');
        await found(page, 'result', state);
        await page.getByRole('button', { name: 'Submit Result' }).click();
        await expect(dialogOf(page)).toBeVisible();
        await formPicture(page, 'submit-result-ask-' + name);
        await cancel(page, 'Don\'t send');
        await submitShot(page, 'submit-result-note-' + name);
    }
});
test('submit a result: a mistake in the one there', async ({ page, loginAs, isMobile }) => {
    const there = { results: [], inRace: [{ _id: RESULT, racename: 'Riverbend 5K', distance: '5k', time: '20:00' }], pending: 0 };
    await loginAs('member');
    await found(page, 'result', there);
    await tall(page, isMobile, '/submit-result');
    await page.locator('#racename').click();
    for (const role of ['can-send', 'own-pending', 'other-pending', 'none']) {
        await page.unroute(/api\/results\/\w+\/correction/);
        await answer(page, /api\/results\/\w+\/correction/, 200, { role });
        await page.locator('#racedate').fill(role === 'can-send' ? '2027-06-02' : role === 'own-pending' ? '2027-06-03' : role === 'none' ? '2027-06-05' : '2027-06-04');
        await page.waitForTimeout(300);
        await submitShot(page, 'submit-result-correct-' + role);
    }
    await page.locator('#racename').fill('Riverbend 5K');
    await page.locator('#distance').click();
    await page.locator('.srf-dist-search').fill('5k');
    await page.locator('.srf-dist-search').press('Enter');
    await page.locator('#time').fill('2000');
    await page.getByLabel('No results online').check();
    await page.getByRole('button', { name: 'Submit Result' }).click();
    await formPicture(page, 'submit-result-ask-none');
    await cancel(page, 'Don\'t send');
    for (const role of ['can-send', 'own-pending', 'other-pending']) {
        await page.unroute(/api\/results\/\w+\/correction/);
        await answer(page, /api\/results\/\w+\/correction/, 200, { role });
        await page.locator('#racedate').fill(role === 'can-send' ? '2027-06-02' : role === 'own-pending' ? '2027-06-03' : '2027-06-04');
        await page.waitForTimeout(300);
        await page.getByRole('button', { name: 'Submit Result' }).click();
        await formPicture(page, 'submit-result-ask-' + role);
        await cancel(page, 'Don\'t send');
    }
});
test('report a volunteer job', async ({ page, isMobile, problems }) => {
    await found(page, 'volunteer', { jobs: [], pending: 0 });
    await tall(page, isMobile, '/submit-volunteer', 2000);
    await submitShot(page, 'submit-volunteer');
    await page.getByRole('button', { name: 'Submit Volunteer Job' }).click();
    await page.waitForTimeout(800);
    await submitShot(page, 'submit-volunteer-errors');
    await pickRunner(page);
    await page.locator('#event').click();
    await submitShot(page, 'submit-volunteer-recent');
    await page.locator('#event-list li.srf-event-row').nth(1).click();
    await page.locator('#jobdate').fill('2027-06-01');
    if (await page.locator('.srf-chip').count()) await page.locator('.srf-chip').first().click();
    await page.locator('#description').fill('Course marshal, Timing');
    await submitShot(page, 'submit-volunteer-filled');
    for (const [name, state] of Object.entries({ jobs: { jobs: [{ eventName: 'Riverbend 5K', description: 'Timing' }], pending: 0 }, pending: { jobs: [], pending: 1 }, 'off-team': { jobs: [], pending: 0, offTeam: OFF_TEAM } })) {
        await page.unroute('**/api/volunteer-submissions/check*');
        await found(page, 'volunteer', state);
        await page.locator('#jobdate').fill(name === 'jobs' ? '2027-06-02' : name === 'pending' ? '2027-06-03' : '2027-06-04');
        await page.waitForTimeout(300);
        await submitShot(page, 'submit-volunteer-' + name);
    }
    await page.getByRole('button', { name: 'Submit Volunteer Job' }).click();
    await formPicture(page, 'submit-volunteer-ask');
    await answer(page, '**/api/volunteer-submissions', 500, {});
    await dialogOf(page).getByRole('button', { name: 'Send anyway' }).click();
    await expect(page.locator('.srf-alert')).toBeVisible();
    await submitShot(page, 'submit-volunteer-refused');
    await page.unroute('**/api/volunteer-submissions');
    await answer(page, '**/api/volunteer-submissions', 201, { success: true });
    await page.getByRole('button', { name: 'Submit Volunteer Job' }).click();
    await dialogOf(page).getByRole('button', { name: 'Send anyway' }).click();
    await expect(page.locator('.srf-success')).toBeVisible();
    await page.waitForTimeout(600);
    await submitShot(page, 'submit-volunteer-sent');
    await page.getByRole('button', { name: 'Report another job' }).click();
    await page.waitForTimeout(600);
    await submitShot(page, 'submit-volunteer-another');
    expect(problems.splice(0)).toEqual(['500 POST /api/volunteer-submissions']);
});
for (const [name, url] of [['result', '/submit-result'], ['volunteer', '/submit-volunteer']]) {
    test('submit a ' + name + ': the form cannot be loaded', async ({ page, isMobile, problems }) => {
        await answer(page, '**/api/' + name + '-submissions/form', 500, {});
        await tall(page, isMobile, url, 900);
        await submitShot(page, 'submit-' + name + '-failed');
        problems.splice(0);
    });
}

const VALUES = {
    racename: 'Bay Tri', racedate: '2027-05-01', country: 'USA', state: 'MD', distance: 'Sprint', surface: 'road', time: 372345, resultlink: 'https://example.com/results', comments: 'Windy',
    overallrank: 10, overalltotal: 200, genderrank: 8, gendertotal: null, agerank: null, agetotal: null,
    legs: [{ order: 0, legName: 'Swim', isTransition: false, distance: '750 m', time: 80000 }, { order: 1, legName: 'Transition 1', isTransition: true, distance: null, time: 9000 }, { order: 2, legName: 'Run', isTransition: false, distance: '5k', time: 130000 }]
};
const openCorrection = async (page, isMobile, status) => {
    await page.unroute(/api\/results\/\w+\/correction/);
    await answer(page, /api\/results\/\w+\/correction/, 200, status);
    await bigWindow(page, isMobile, 2400);
    await open(page, '/results/' + RESULT);
    await page.locator('.crq-actions a, a.crq-actions').locator('visible=true').first().click();
    await expect(dialogOf(page)).toBeVisible();
};
test('correction form', async ({ page, loginAs, isMobile, problems }) => {
    const person = (firstname, lastname) => ({ firstname, lastname });
    await loginAs('member');
    await openCorrection(page, isMobile, { role: 'can-send', request: null, values: { ...VALUES, legs: [] }, runners: [person('Robin', 'Ashdown')], isMultisport: false });
    await formPicture(page, 'correction-form');
    const form = dialogOf(page), inputs = form.locator('.modal-body');
    await inputs.locator('.crq-time input').nth(1).fill('75');
    await formPicture(page, 'correction-form-invalid');
    await inputs.locator('.crq-time input').nth(1).fill('3');
    await inputs.locator('input[type=text].form-control-sm').first().fill('Bay Triathlon');
    await inputs.locator('input[type=date]').fill('2027-05-02');
    await inputs.locator('.select2-container').first().locator('.select2-choice').click();
    await inputs.locator('.select2-container').first().locator('.select2-input').fill('germ');
    await formPicture(page, 'correction-form-countries');
    await inputs.locator('.ui-select-choices-row').first().click();
    await inputs.locator('select').selectOption({ label: 'trail' });
    await inputs.locator('.crq-table input').nth(3).fill('150');
    await inputs.locator('textarea').fill('See the official page');
    await formPicture(page, 'correction-form-changed');
    await page.unroute(/api\/results\/\w+\/correction/);
    await answer(page, /api\/results\/\w+\/correction/, 500, {});
    await form.getByRole('button', { name: /Send suggestion/ }).click();
    await expect(form.locator('.alert-danger')).toBeVisible();
    await formPicture(page, 'correction-form-failed');
    await page.unroute(/api\/results\/\w+\/correction/);
    await answer(page, /api\/results\/\w+\/correction/, 409, { by: 'Tess Calloway' });
    await form.getByRole('button', { name: /Send suggestion/ }).click();
    await expect(form.locator('.alert-info')).toBeVisible();
    await formPicture(page, 'correction-form-blocked');
    expect(problems.splice(0)).toEqual([expect.stringMatching(/^500 POST/), expect.stringMatching(/^409 POST/)]);
    // One sent already, of several sports and runners
    await openCorrection(page, isMobile, {
        role: 'own-pending', values: VALUES, runners: [person('Robin', 'Ashdown'), person('Tess', 'Calloway')], isMultisport: true,
        request: { _id: 'q1', note: 'My watch says so', changes: [
            { field: 'time', label: 'Time', from: 372345, to: 372000, raceWide: false }, { field: 'legTime', legOrder: 2, part: 'time', label: 'Run time', from: 130000, to: 129000, raceWide: false }
        ].slice(0, 1) }
    });
    await inputs.locator('.crq-table').last().locator('input[type=text]').first().fill('800 m');
    await inputs.locator('.crq-table').last().locator('.crq-time input').nth(1).fill('14');
    await formPicture(page, 'correction-form-pending');
});

// ---- The result extractor ----

const EXTRACTED = {
    success: true, fetchedVia: 'direct', source: 'generic', sourceUrl: 'https://www.mcrrc.org/results/', pageTitle: '2027 Lakeside 10K Results', wholeField: true, headers: ['Place', 'Bib', 'Name', 'Net Time', 'Pace', 'Sex', 'Sex/Tot', 'Div/Tot', 'Age Group'],
    data: [
        { Place: '1', Bib: '12', Name: 'Someone Else', 'Net Time': '31:01', Pace: '5:00', Sex: 'M', 'Sex/Tot': '1/200', 'Div/Tot': '1/30', 'Age Group': 'M20-24' },
        { Place: '4', Bib: '7', Name: 'Marco Bellweather', 'Net Time': '33:20', Pace: '5:22', Sex: 'M', 'Sex/Tot': '4/200', 'Div/Tot': '2/30', 'Age Group': 'M45-49' },
        { Place: '9', Bib: '22', Name: 'Tess Calloway', 'Net Time': '38:33', Pace: '6:12', Sex: 'M', 'Sex/Tot': '2/180', 'Div/Tot': '1/25', 'Age Group': 'M20-24' },
        { Place: '31', Bib: '9', Name: 'Ivo Drummond', 'Net Time': '40:45.6', Pace: '6:34', Sex: 'M', 'Sex/Tot': '25/200', 'Div/Tot': '3/28', 'Age Group': 'M50-54' },
        { Place: '32', Bib: '10', Name: 'No Body', 'Net Time': '40:46', Pace: '6:34', Sex: 'F', 'Sex/Tot': '26/180', 'Div/Tot': '3/28', 'Age Group': 'F50-54' },
        { Place: '33', Bib: '11', Name: 'Robin Ashdown', 'Net Time': '40:50', Pace: '6:35', Sex: 'M', 'Sex/Tot': '27/200', 'Div/Tot': '4/28', 'Age Group': 'M35-39' }
    ]
};
const extractorShot = async (page, name) => {
    await page.mouse.move(0, 0);
    await page.waitForTimeout(700);
    await still(page);
    await expect(page.locator('.result-extractor-tool')).toHaveScreenshot('state-' + name + '.png', { animations: 'disabled', mask: jumpy(page) });
};
// (it scrolls to what it loads, and says what it did above everything)
const quiet = page => page.addStyleTag({ content: '.cg-notify-message { display: none !important; }' });
test('result extractor: from a page to the results', async ({ page, loginAs, isMobile, problems }) => {
    await loginAs('admin');
    await tall(page, isMobile, '/tools/result-extractor', 3400);
    await quiet(page);
    await page.locator('#urlInput').fill('https://example.com/results');
    await answer(page, '**/api/extract-table', 200, { success: false, needsChoice: true, pageTitle: 'Lakeside', resultSets: [{ id: 1, year: 2027, name: '10K' }, { id: 2, year: 2026, name: '5K' }] });
    await page.getByRole('button', { name: 'Load Table' }).click();
    await expect(page.locator('.rx-result-sets')).toBeVisible();
    await extractorShot(page, 'extractor-sets');
    await page.unroute('**/api/extract-table');
    await answer(page, '**/api/extract-table', 200, EXTRACTED);
    await page.locator('.rx-result-sets button').first().click();
    await expect(page.locator('#rx-map-card')).toBeVisible();
    await extractorShot(page, 'extractor-loaded');
    await page.getByRole('button', { name: 'Today' }).click();
    await page.locator('.rx-col-name').nth(1).click();
    await page.locator('.rx-suggest-btn').first().click();
    await page.locator('#rx-map-card').getByRole('button', { name: 'VA', exact: true }).click();
    await page.locator('#rx-map-card .rx-check input').last().check();
    await expect(page.locator('.rx-results-table')).toBeVisible();
    await lookedUp(page);
    await extractorShot(page, 'extractor-results');
    await page.locator('.rx-results-table input[type=checkbox]').first().uncheck();
    await page.locator('.rx-num-xs').nth(1).fill('99');
    await page.locator('#rxResultLink').fill('');
    await extractorShot(page, 'extractor-missing-link');
    await page.getByLabel('No result link online').check();
    await page.locator('.rx-col-map select').nth(3).selectOption({ label: '??' });
    await extractorShot(page, 'extractor-no-time');
    await page.locator('.rx-col-map select').nth(3).selectOption({ label: 'Time' });
    await formOdd(page);
    await lookedUp(page);
    await extractorShot(page, 'extractor-odd');
    await page.locator('#urlInput').fill('');
    await page.locator('#htmlSourceInput').fill('<html></html>');
    await page.unroute('**/api/extract-table');
    await answer(page, '**/api/extract-table', 500, { error: 'No table on that page.' });
    await page.getByRole('button', { name: 'Load Table' }).click();
    await extractorShot(page, 'extractor-failed');
    expect(problems.splice(0)).toEqual(['500 POST /api/extract-table']);
});
const formOdd = async page => {
    const list = page.locator('.rx-racetype-row .select2-container');
    await list.locator('.select2-choice').click();
    await list.locator('.select2-input').fill('odd');
    await list.locator('.ui-select-choices-row').first().click();
    const distance = page.locator('#rx-map-card .row', { hasText: 'Distance display name' }).locator('input');
    await distance.nth(0).fill('6 miles');
    await distance.nth(2).fill('6');
};
test('result extractor: the parkrun check', async ({ page, loginAs, isMobile, problems }) => {
    await loginAs('admin');
    await answer(page, '**/api/parkrun-check', 200, { minRuns: 10, recentDays: 180, parkruns: ['Oakridge', 'Elm Creek', 'Pinewood', 'Mapleton', 'Far Away'].map((name, i) => ({
        name: name + ' parkrun', runs: i ? 5 * i : 1, latestUrl: i === 4 ? null : 'https://www.parkrun.us/' + i + '/results/latestresults/', location: { country: 'USA', state: 'MD' },
        lastEvent: i === 4 ? null : { eventNumber: 100 + i }, lastDate: '2027-05-0' + (i + 1) + 'T00:00:00.000Z'
    })) });
    const event = { success: true, source: 'parkrun', fetchedVia: 'parkrun-proxy', headers: ['Position', 'parkrunner', 'Time', 'Gender', 'Age Group'], raceDay: '2027-06-12', eventNumber: 388, requests: 1, pageTitle: 'Oakridge parkrun #388' };
    const data = names => names.map((name, i) => ({ Position: String(i + 1), parkrunner: name, Time: '2' + i + ':10', Gender: 'Male', 'Age Group': 'VM35-39' }));
    await page.route('**/api/parkrun-check/latest', route => {
        const n = Number(/us\/(\d)/.exec(route.request().postDataJSON().url)[1]), resultUrl = 'https://www.parkrun.us/' + n + '/results/388/';
        if (route.request().postDataJSON().date) return route.fulfill({ json: { success: true, noEvent: true, requests: 1 } });
        if (n === 3) return route.fulfill({ status: 502, json: { success: false, requests: 2, error: 'The page is not a parkrun results page' } });
        return route.fulfill({ json: { ...event, resultUrl, data: data(n === 1 ? ['No Body'] : ['Marco Bellweather', 'No Body', 'Tess Calloway']), alreadyAdded: n === 2, fetchedVia: n === 1 ? 'parkrun-direct' : 'parkrun-proxy' } });
    });
    await tall(page, isMobile, '/tools/result-extractor', 3400);
    await quiet(page);
    await page.locator('.rx-parkrun-toggle').click();
    await expect(page.locator('.rx-parkrun-table tr')).toHaveCount(5);
    await extractorShot(page, 'extractor-parkruns');
    await page.getByRole('button', { name: 'Check all' }).click();
    await expect(page.locator('.rx-parkrun-total')).toBeVisible();
    await extractorShot(page, 'extractor-parkruns-checked');
    await page.locator('.rx-parkrun-actions .is-on').first().click();
    await expect(page.locator('.rx-results-table')).toBeVisible();
    await lookedUp(page);
    await extractorShot(page, 'extractor-parkrun-open');
    await page.locator('#rxParkrunDate, .rx-parkrun-date input').first().fill('2027-06-05');
    await page.locator('.rx-parkrun-bar label').click();
    await page.locator('.rx-parkrun-actions button').first().click();
    await expect(page.locator('.rx-parkrun-status', { hasText: 'No event on' })).toHaveCount(1);
    await extractorShot(page, 'extractor-parkrun-day');
    expect(problems.splice(0)).toEqual(['502 POST /api/parkrun-check/latest']);
});
test('results for an email', async ({ page }) => {
    await open(page, '/mcrrcreport?from=2027-04-01&to=2027-06-30');
    await expect(page.getByText('Finish Place').first()).toBeVisible();
    await picture(page, 'mcrrcreport');
});

// Home (batch 8), first pictured in AngularJS. By chance: which moment "On this
// day" opens with, so the tests say.
const teammate = (firstname, lastname, sex = 'Female') => ({ _id: id('b1', firstname.length), firstname, lastname, username: (firstname + lastname).toLowerCase(), sex });
const chance = (page, value) => page.addInitScript('Math.random = () => ' + value);
const cards = async (page, selector, name) => {
    await page.mouse.move(0, 0);
    await still(page);
    await expect(page.locator(selector)).toHaveScreenshot('state-' + name + '.png');
};
const ran = (n, more = {}) => ({ _id: id('d1', n), time: 123456, agegrade: 83.42, ranking: { overallrank: 1, overalltotal: 1234, genderrank: 1, gendertotal: 612 }, ...more });
const was = (type, n, years, more = {}) => ({
    type, year: 2027 - years, yearsAgo: years, race: { _id: id('c1', n), racename: 'Old Race No. ' + n, racedate: 2027 - years + '-06-15T00:00:00.000Z' },
    result: ran(n), members: [teammate('Robin', 'Ashdown')], ...more
});
const MOMENTS = {
    record: [
        was('record', 1, 1, { record: { racetypeName: '10k', categories: ['Open', 'Master'], sex: 'Female', stillStands: true } }),
        was('record', 2, 3, { record: { racetypeName: 'half marathon', categories: ['Master'], sex: 'Male', stillStands: false }, members: [teammate('Marco', 'Bellweather', 'Male')] })
    ],
    win: [
        was('win', 1, 1),
        was('win', 3, 2, { result: ran(3, { ranking: { overallrank: 7, overalltotal: 1234, genderrank: 1, gendertotal: 612 } }), members: [teammate('Tess', 'Calloway', 'Female')] }),
        was('win', 4, 4, { result: ran(4, { ranking: { overallrank: 2, genderrank: 1 } }), members: [teammate('Marco', 'Bellweather', 'Male'), teammate('Ivo', 'Drummond', 'Male')] })
    ],
    first: [was('first', 3, 2, { members: [teammate('Nadia', 'Everhart')] })],
    turnout: [{ ...was('turnout', 1, 1, { teammates: 14 }), result: undefined, members: undefined }],
    agbest: [was('agbest', 4, 4, { members: [teammate('Lucia', 'Grantham')] })]
};
test('home: on this day', async ({ page, loginAs }) => {
    await page.route('**/api/on-this-day*', route => route.fulfill({ json: { moments: MOMENTS } }));
    const card = page.locator('.on-this-day');
    await chance(page, 0);
    await open(page, '/');
    await expect(card).toContainText('Also on this day (7)');
    await cards(page, '.on-this-day', 'home-day-record');
    await card.getByText('Also on this day').click();
    await expect(card).toContainText('Show less');
    await cards(page, '.on-this-day', 'home-day-open');
    for (const [name, value] of [['win', 0.35], ['first', 0.5], ['turnout', 0.7], ['agbest', 0.9]]) {
        await chance(page, value);
        await open(page, '/');
        await expect(card).toBeVisible();
        await cards(page, '.on-this-day', 'home-day-' + name);
    }
    // Admins see the card on a day with none, and go to others
    const asked = [];
    await page.route('**/api/on-this-day*', route => {
        asked.push(new URL(route.request().url()).searchParams.get('date'));
        return route.fulfill({ json: { moments: {} } });
    });
    await open(page, '/');
    await expect(card).toHaveCount(0);
    await loginAs('admin');
    await open(page, '/');
    await expect(card).toContainText('Nothing on this day');
    await card.getByTitle('Previous day').click();
    await expect(card).toContainText('June 14');
    await cards(page, '.on-this-day', 'home-day-admin');
    await card.getByTitle('Next day').click();
    await card.getByTitle('Next day').click();
    await expect(card).toContainText('June 16');
    await expect.poll(() => asked).toEqual(['2027-06-15', '2027-06-15', '2027-06-14', '2027-06-15', '2027-06-16']);
});

const YEAR_AGO = { year: 2027, raceCount: 5, volunteerJobCount: 1, maxAgeGrade: 71.3, qualifyingCount: 1, longQualifyingCount: 1, standard: 'legacy' };
const STANDINGS = {
    'transition': { ...YEAR_AGO, next: { standard: '2027', qualifyingCount: 0, longQualifyingCount: 0 } },
    'transition-met': { ...YEAR_AGO, raceCount: 9, volunteerJobCount: 2, next: { standard: '2027', qualifyingCount: 3, longQualifyingCount: 1 } },
    'new': { ...YEAR_AGO, raceCount: 8, standard: '2027', qualifyingCount: 1, longQualifyingCount: 0 },
    'new-met': { ...YEAR_AGO, raceCount: 12, standard: '2027', qualifyingCount: 2, longQualifyingCount: 2 },
    'none': { ...YEAR_AGO, raceCount: 0, volunteerJobCount: 0, maxAgeGrade: 'N/A', qualifyingCount: 0, longQualifyingCount: 0, standard: '2027' }
};
test('home: a member\'s own card', async ({ page, loginAs }) => {
    await loginAs('member');
    let teamRequirementStats;
    await page.route('**/api/members/robinashdown', async route => {
        const response = await route.fetch(), member = await response.json();
        return route.fulfill({ response, json: { ...member, teamRequirementStats } });
    });
    for (const [name, stats] of Object.entries(STANDINGS)) {
        teamRequirementStats = stats;
        await open(page, '/');
        await expect(page.locator('.requirement-block')).toHaveCount(2);
        await cards(page, '.feed-card-dashboard', 'home-mine-' + name);
    }
    // Neither those figures nor a race
    teamRequirementStats = undefined;
    await page.route('**/api/raceinfos*', route => route.fulfill({ json: [] }));
    await page.evaluate(() => indexedDB.databases().then(all => Promise.all(all.map(({ name }) => new Promise(done => { indexedDB.deleteDatabase(name).onsuccess = done; setTimeout(done, 500); })))));
    await open(page, '/');
    await expect(page.locator('.feed-card-dashboard')).toContainText('No race results');
    await picture(page, 'home-nothing');
});

test('home: the year in review', async ({ page, loginAs }) => {
    await page.addInitScript('(' + shiftClock + ')("2027-11-20T17:00:00.000Z")');
    await open(page, '/');
    await expect(page.locator('.yir-promo')).toBeVisible();
    await cards(page, '.yir-promo', 'home-year-visitor');
    await loginAs('member');
    await open(page, '/');
    await expect(page.locator('.yir-promo-dashboard')).toBeVisible();
    await cards(page, '.feed-card-dashboard', 'home-year-member');
    await page.addInitScript('(' + shiftClock + ')("2028-01-10T17:00:00.000Z")');
    await open(page, '/');
    await expect(page.locator('.yir-promo-dashboard')).toContainText('Your 2027 in review');
    await page.addInitScript('(' + shiftClock + ')("2028-01-20T17:00:00.000Z")');
    await open(page, '/');
    await expect(page.locator('.feed-card-dashboard')).toBeVisible();
    await expect(page.locator('.yir-promo')).toHaveCount(0);
});

const did = {
    pb: { name: 'pb', text: 'PB', value: { time: 111100 } }, count: { name: 'raceCount', text: '10th', value: { raceCount: 10 } },
    hundred: { name: 'raceCount', text: '102nd', value: { raceCount: 102 } }, grade: { name: 'agegrade', text: 'AG', value: { agegrade: 81.25 } },
    record: { name: 'teamRecord', text: 'TR', value: { time: 111100, category: 'Open', categories: ['Open', 'Master'], sex: 'Female' } },
    older: { name: 'teamRecord', text: 'TR', value: { time: 111100, category: 'Master', sex: 'Male' } }, birthday: { name: 'birthday', text: 'Birthday' }
};
test('home: achievements, ins and outs', async ({ page, isMobile }) => {
    // (those of the first races, and no one else's)
    const sets = [['pb'], ['count'], ['hundred'], ['grade'], ['record'], ['older'], ['pb', 'count', 'grade', 'record', 'birthday'], ['older', 'birthday'], ['pb'], ['pb'], ['grade'], ['count']].map(names => names.map(name => did[name]));
    await page.route('**/api/raceinfos*', async route => {
        const response = await route.fetch(), races = await response.json();
        const left = [...sets];
        races.forEach(race => race.results.forEach(result => { result.achievements = left.shift() ?? []; }));
        return route.fulfill({ response, json: races });
    });
    await page.route('**/api/members?*', async route => {
        const response = await route.fetch(), members = await response.json();
        // (whatever order they come in)
        const joined = ({ membershipDates: [{ start }], firstname }) => start + firstname;
        members.sort((a, b) => joined(a) < joined(b) ? 1 : -1).forEach((member, i) => {
            const on = days => new Date(Date.parse('2027-06-14T00:00:00.000Z') - days * 864e5).toISOString();
            member.membershipDates = i % 3 === 0 ? [{ start: on(i) }] : i % 3 === 1 ? [{ start: on(i) }, { start: on(900), end: on(500) }] : [{ start: on(900), end: on(i) }];
        });
        return route.fulfill({ response, json: members });
    });
    await open(page, '/');
    const [achievements, changes] = [page.locator('.feed-card-compact'), page.locator('.feed-card').filter({ hasText: 'Latest Ins' })];
    await expect(achievements).toContainText('1 / 2');
    await picture(page, 'home-feeds');
    await achievements.locator('.pagination a').last().click();
    await changes.locator('.pagination a').last().click();
    await picture(page, 'home-feeds-second');
    await achievements.locator('.pagination a').first().click();
    await expect(achievements).toContainText('1 / 2');
    if (!isMobile) {
        await achievements.locator('.feed-icon-teamrecord').first().hover();
        await expect(page.locator('.tooltip')).toBeVisible();
        await window1(page, 'home-tip');
    }
});

test('home: the latest races', async ({ page, loginAs }) => {
    await loginAs('admin');
    await open(page, '/');
    await page.locator('.race-expand-toggle').first().click();
    await picture(page, 'home-race-open');
    await page.locator('.listheader', { hasText: '# RACERS' }).click();
    await page.locator('.race-list-head .fa-expand').click();
    await picture(page, 'home-races-sorted');
});

test('the runner on the podium, and their looks', async ({ page, isMobile }) => {
    const looks = { hairStyle: 1, hair: '#6b4423', skin: '#dda874', shorts: '#123a6b', shoes: '#d64545' };
    await page.addInitScript(looks => localStorage.setItem('mcrrcApp.tools.agegrade.runner', JSON.stringify({ male: looks, female: looks })), looks);
    await open(page, '/tools/agegrade');
    await page.locator('#age').fill('40');
    for (const [sex, times] of [['Women', ['3000', '2230', '2200', '2000', '1700']], ['Men', ['3000', '2000', '1930', '1730', '1500']]]) {
        await page.getByRole('button', { name: sex, exact: true }).click();
        for (const time of times) {
            await page.locator('#agTime').fill('');
            await page.locator('#agTime').pressSequentially(time);
            await expect(page.locator('.ag-podium-runner')).toBeVisible();
            await page.waitForTimeout(700);
            await cards(page, '.ag-podium', 'podium-' + sex.toLowerCase() + '-' + time);
        }
        await page.locator('.ag-podium-shuffle').click();
        await expect(page.locator('.rs-preview-svg')).toBeVisible();
        await page.waitForTimeout(500);
        await window1(page, 'looks-' + sex.toLowerCase());
        await page.locator('.rs-hair').nth(3).click();
        await page.locator('.rs-group').nth(1).locator('.rs-swatch').nth(6).click();
        await page.locator('.rs-group').nth(2).locator('input[type=color]').fill('#ff00aa');
        await page.locator('.rs-group').nth(4).locator('.rs-swatch').nth(5).click();
        await window1(page, 'looks-changed-' + sex.toLowerCase());
        await page.locator('.modal-footer .btn-primary').click();
        await expect(page.locator('.modal-dialog')).toHaveCount(0);
        await cards(page, '.ag-podium', 'podium-changed-' + sex.toLowerCase());
    }
    if (isMobile) return;
    await page.locator('.ag-podium-shuffle').click();
    await page.getByRole('button', { name: 'Reset to all random' }).click();
    await expect(page.locator('.rs-swatch-random.is-on')).toHaveCount(4);
});

test('the weather map: another place picked', async ({ page }) => {
    const asked = [];
    await page.context().grantPermissions(['geolocation']);
    await page.context().setGeolocation({ latitude: 39.08, longitude: -77.15, accuracy: 400 });
    await page.route('**/api/weather/current?*', route => {
        const { lat, lon } = Object.fromEntries(new URL(route.request().url()).searchParams);
        asked.push([lat, lon].map(Number));
        return route.fulfill({ json: { temperature: 71.6, dewPoint: 60.2, humidity: 67, weatherCode: 2, observedAt: '2027-06-15T11:15', timezone: 'America/New_York', latitude: 39.1, longitude: -77.17 } });
    });
    await open(page, '/tools/paceAdjustment');
    await page.getByRole('button', { name: /current conditions/ }).click();
    const map = page.locator('.weather-map-container');
    await expect(map.locator('.leaflet-marker-icon')).toHaveCount(2);
    await cards(page, '.weather-map-container', 'weather-map');
    // Not without the crosshair
    await map.click({ position: { x: 60, y: 120 } });
    await page.locator('.weather-pick-control a').click();
    await cards(page, '.weather-map-container', 'weather-map-picking');
    await map.click({ position: { x: 60, y: 120 } });
    await expect.poll(() => asked.length).toBe(2);
    expect(asked[1][0]).not.toBe(asked[0][0]);
    await expect(map.locator('.fa-map-marker')).toHaveCount(1);
    await cards(page, '.weather-map-container', 'weather-map-picked');
});

// What is around the pages: the menus, the birthdays, the banner, the notices.
// The window only.
const frame = async (page, name, options = {}) => {
    await page.waitForTimeout(400);
    await expect(page).toHaveScreenshot('frame-' + name + '.png', { mask: jumpy(page), ...options });
};
const TOP = { clip: { x: 0, y: 0, width: 1280, height: 800 } };
// The counts of what waits for an admin, which come with every answer
const waiting = async (page, counts) => {
    await page.route('**/api/**', async route => {
        const answer = await route.fetch();
        await route.fulfill({ response: answer, headers: { ...answer.headers(), ...counts } });
    });
};
const ALL_WAITING = {
    'x-unseen-activity-count': '12', 'x-pending-series-count': '3', 'x-pending-corrections-count': '1',
    'x-pending-submissions-count': '2', 'x-pending-volunteer-submissions-count': '1'
};
for (const role of ['visitor', 'member', 'captain', 'admin']) {
    test('frame: the menus, ' + role, async ({ page, loginAs, isMobile }) => {
        await loginAs(role);
        if (role === 'admin') await waiting(page, ALL_WAITING);
        await open(page, '/contact');
        if (isMobile) {
            const bar = page.locator('.mobile-tabbar');
            await frame(page, role + '-tabs');
            await bar.getByRole('button', { name: 'More' }).click();
            await frame(page, role + '-more');
            await page.locator('.mobile-more-sheet').evaluate(sheet => { sheet.scrollTop = sheet.scrollHeight; });
            await frame(page, role + '-more-end');
            if (role === 'visitor') return;
            await bar.getByRole('button', { name: 'Account' }).click();
            await frame(page, role + '-account');
            await page.locator('.mobile-more-close').click();
            await expect(page.locator('.mobile-more-sheet')).toHaveCount(0);
            return;
        }
        const toggles = page.locator('.navbar .dropdown-toggle'), count = await toggles.count();
        for (let i = 0; i < count; i++) {
            await toggles.nth(i).click();
            await page.mouse.move(0, 0);
            await frame(page, role + '-menu-' + i, TOP);
        }
        await page.keyboard.press('Escape');
        await expect(page.locator('.navbar .show')).toHaveCount(0);
        await page.locator('.submit-btn').click();
        await page.mouse.move(0, 0);
        await frame(page, role + '-submit', TOP);
        if (role !== 'admin') return;
        await page.mouse.click(5, 700);
        await page.locator('.navbar .crf-nav-dot').first().hover();
        await expect(page.locator('.tooltip')).toBeVisible();
        await frame(page, role + '-waiting', TOP);
    });
}
test('frame: the menu entry of the page one is on', async ({ page, loginAs, isMobile }) => {
    await loginAs('admin');
    for (const [name, url, menu] of [['records', '/records/age', 'Records'], ['results', '/results', 0], ['stats', '/stats/awards', 0], ['admin', '/race-series', 'Admin tools'], ['profile', '/profile', 0]]) {
        await open(page, url);
        if (menu && !isMobile) await page.locator('.navbar .dropdown-toggle', { hasText: menu }).click();
        await page.mouse.move(0, 0);
        const box = isMobile ? page.locator('.mobile-tabbar') : page.locator('.navbar');
        await expect(box).toHaveScreenshot('frame-active-' + name + '.png');
    }
});
test('frame: birthdays', async ({ page, isMobile }) => {
    const NAMES = [['Robin', 'Ashdown'], ['Marco', 'Bellweather'], ['Tess', 'Calloway'], ['Ivo', 'Drummond'], ['Nadia', 'Everhart'], ['Owen', 'Fairbanks'], ['Lucia', 'Grantham'], ['Pavel', 'Holloway'],
        ['Zoë', 'Irvington'], ['Greta', 'Kingsley'], ['Felix', 'Lattimore'], ['Quentin', 'Montgomery'], ['Bernadette', 'Northcott'], ['Alexandria', 'Oakhurst'],
        ...'Annabelle Benedict Christina Dominique Elisabeth Frederick Genevieve Henrietta Isabella Josephine'.split(' ').map(first => [first, 'Pemberton'])].map(([first, last], n) => ({ ...teammate(first, last), _id: id('b1', n + 1) }));
    let many = 0;
    await page.route('**/api/members?filters*dateofbirth*', route => route.fulfill({ json: NAMES.slice(0, many) }));
    for (many of [0, 1, 2, 3, 5, 9, 12]) {
        await open(page, '/contact');
        await frame(page, 'birthdays-' + many, isMobile ? {} : TOP);
    }
    // (those all fit on a computer's: more of them)
    if (!isMobile) {
        many = 24;
        await open(page, '/contact');
    }
    await page.locator('.birthday-ribbon-more .dropdown-toggle').click();
    await page.mouse.move(0, 0);
    await frame(page, 'birthdays-list');
    if (isMobile) return;
    // The window made narrower, and wide again
    many = 5;
    await open(page, '/contact');
    await page.setViewportSize({ width: 800, height: 900 });
    await frame(page, 'birthdays-narrow');
    await page.setViewportSize({ width: 1280, height: 900 });
    await frame(page, 'birthdays-5', TOP);
});
test('frame: the banner', async ({ page, isMobile }) => {
    const picture = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1140" height="250"><rect width="1140" height="250" fill="#357"/><circle cx="900" cy="120" r="90" fill="#fc6"/></svg>');
    let banner;
    await page.route('**/api/banners?*', route => route.fulfill({ json: [banner] }));
    for (const [name, more] of [['left', { titlePosition: 'left', copyright: { name: 'A. Photographer', url: 'https://example.com/', color: '#ff0' } }], ['plain', {}], ['center', { titlePosition: 'center', copyright: { name: 'No Color', url: 'https://example.com/' } }]]) {
        banner = { url: picture, ...more };
        await open(page, '/contact');
        await frame(page, 'banner-' + name, isMobile ? {} : TOP);
    }
});
test('frame: the footer, and a page that cannot be loaded', async ({ page, problems }) => {
    await open(page, '/contact');
    await expect(page.locator('footer')).toHaveScreenshot('frame-footer.png');
    await page.route('**/dist/ng/**', route => route.abort());
    await page.locator('footer').getByText('About Age Grading').click();
    await expect(page.getByText('This page could not be loaded.')).toBeVisible();
    await frame(page, 'not-loaded');
    expect(problems.splice(0).length).toBeGreaterThan(0);
});
test('frame: the notices', async ({ page, loginAs, problems }) => {
    await loginAs('admin');
    await open(page, '/racetypes');
    await page.route('**/api/racetypes/**', route => route.fulfill({ status: 500, json: {} }));
    for (let i = 0; i < 2; i++) {
        await page.getByTitle('Remove race type').first().click();
        await page.locator('.modal-dialog').getByRole('button', { name: 'Yes' }).click();
        await expect(page.locator('.cg-notify-message')).toHaveCount(i + 1);
    }
    await page.mouse.move(0, 0);
    await page.waitForTimeout(700);
    await expect(page.locator('.cg-notify-message').first()).toHaveScreenshot('frame-notice.png');
    const places = await page.locator('.cg-notify-message').evaluateAll(all => all.map(one => { const at = one.getBoundingClientRect(); return [at.top, at.right].map(Math.round); }));
    expect(places).toEqual([[expect.any(Number), page.viewportSize().width - 15], [10, page.viewportSize().width - 15]]);
    await expect(page.locator('.cg-notify-message')).toHaveCount(0);
    problems.splice(0);
});

// The two forms with pages of their own, outside the site's frame. What they
// send is answered here: nothing is saved.
async function fillRace(page, i, { name, date, distance, time }) {
    await page.locator('#racename-' + i).fill(name);
    await page.locator('#racedate-' + i).fill(date);
    await page.locator('#racetype-' + i).selectOption({ label: distance });
    await page.locator('#time-' + i).pressSequentially(time);
}

async function fillApplication(page) {
    await page.getByText('Yes, I\'m a current MCRRC member').click();
    await page.locator('#firstname').fill('Wren');
    await page.locator('#lastname').fill('Applicant');
    await page.locator('#email').fill('wren@example.com');
    await page.locator('#sex').selectOption('female');
    await page.locator('#dob').fill('1988-06-15');
    await page.getByText('Yes, I can commit').click();
    await page.locator('#motivation').fill('To run with others.');
}

test('apply: states', async ({ page, problems }) => {
    const shot = async name => {
        await page.mouse.move(0, 0);
        await still(page);
        await page.waitForTimeout(700);
        await expect(page).toHaveScreenshot('state-apply-' + name + '.png', { fullPage: true });
    };
    await open(page, '/apply');
    const send = page.getByRole('button', { name: 'Submit Application' });
    await send.click();
    await expect(page.getByText('Please enter your first name.')).toBeVisible();
    await shot('errors');
    await page.getByText('No, not yet').click();
    await page.getByText('No, I can\'t commit').click();
    await page.locator('#sex').selectOption('other');
    await shot('noes');

    await fillApplication(page);
    await fillRace(page, 0, { name: 'Browser Mile', date: '2027-05-02', distance: '1 mile (track)', time: '540' });
    await fillRace(page, 1, { name: 'Browser 3000', date: '2027-05-09', distance: '3000m (track)', time: '1500' });
    await expect(page.locator('.taf-ag-badge.taf-ag-low:visible, .taf-ag-badge.taf-ag-good:visible')).toHaveCount(2);
    await shot('short-races');
    await fillRace(page, 1, { name: 'Browser 10K', date: '2027-05-09', distance: '10k (road)', time: '4000' });
    await page.locator('#link-1').fill('results.example.com/10k');
    await expect(page.getByText('One of your races is under')).toBeHidden();
    await page.waitForTimeout(1000);
    await shot('filled');

    problems.length = 0;
    await answer(page, '**/api/team-applications', 409, { error: 'You already have an application under review. The captains will be in touch.' });
    await send.click();
    await expect(page.locator('.alert-danger')).toBeVisible();
    await shot('refused');
    problems.length = 0;
    await answer(page, '**/api/team-applications', 201, { success: true });
    await send.click();
    await expect(page.getByText('Application received')).toBeVisible();
    await shot('sent');
});

test('comp form: states for a visitor', async ({ page, problems }) => {
    const shot = async name => {
        await page.mouse.move(0, 0);
        await page.waitForTimeout(500);
        await expect(page).toHaveScreenshot('state-comp-form-' + name + '.png', { fullPage: true });
    };
    await open(page, '/form/browsertest1');
    await answer(page, '**/api/login', 401, ['Oops! Wrong password.']);
    await page.locator('#login-email').fill('member@example.com');
    await page.locator('#login-password').fill('wrong');
    await page.getByRole('button', { name: 'Log In & Continue' }).click();
    await expect(page.locator('.alert-danger')).toContainText('Wrong password');
    await shot('login-refused');
    await page.getByRole('button', { name: 'Email me a login link instead' }).click();
    await shot('link');
    await answer(page, '**/api/login/magic', 200, { message: 'If an account with that email exists, a login link has been sent.' });
    await page.getByRole('button', { name: 'Send Login Link' }).click();
    await expect(page.locator('.alert-success')).toBeVisible();
    await shot('link-sent');
    await page.getByRole('button', { name: 'Create a MCRRC' }).click();
    await page.locator('#reg-username').fill('Wren Applicant');
    await page.locator('#reg-email').fill('wren@example.com');
    await page.locator('#reg-password').fill('long enough');
    await shot('register');
    await answer(page, '**/api/signup', 200, { message: 'Account created.' });
    await page.getByRole('button', { name: 'Create Account' }).click();
    await expect(page.locator('.alert-success')).toBeVisible();
    await expect(page.locator('#reg-username')).toHaveValue('');
    await shot('registered');
    problems.length = 0;
});

test('comp form: states for a member', async ({ page, loginAs, problems }) => {
    const shot = async (name, options) => {
        await page.mouse.move(0, 0);
        await page.waitForTimeout(500);
        await expect(page).toHaveScreenshot('state-comp-form-' + name + '.png', { fullPage: true, ...options });
    };
    await loginAs('member');
    await open(page, '/form/browsertest1');
    await page.getByRole('button', { name: 'Edit my response' }).click();
    await expect(page.getByRole('button', { name: 'Save Changes' })).toBeVisible();
    await shot('edit');
    const pick = page.locator('.crf-result-select');
    await pick.selectOption({ index: 1 });
    await expect(page.locator('.crf-result-info:visible')).toHaveCount(2);
    await shot('result');
    await pick.selectOption({ label: '\u270e Enter a result manually' });
    await shot('manual');
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.locator('.alert-danger')).toContainText('race name');
    await page.locator('#projected-time-input').fill('1:29:00');
    await page.waitForTimeout(1200);
    await shot('manual-error');
    await page.evaluate(() => {
        document.body.classList.add('crf-has-banner');
        document.body.style.backgroundImage = 'url(/sample-photo.jpg)';
    });
    await page.waitForTimeout(500);
    await shot('banner');

    // Someone with nothing lately, and no answer yet
    await answer(page, '**/my-response', 200, { submitted: false, response: null });
    await answer(page, '**/api/members/me/results?*', 200, { results: [], recentCount: 0 });
    await open(page, '/form/browsertest1');
    await expect(pick).toBeVisible();
    await shot('no-results');
    problems.length = 0;
});
