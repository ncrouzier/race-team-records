// Every page, as each kind of visitor sees it, on a computer and on a phone:
// it opens without an error and looks as it did when the screenshots were
// taken (npm run test:browser:update).
const { test, expect, open, still } = require('./fixtures');
const { id } = require('./seed');

const RACE = id('c1', 6), MULTISPORT = id('c1', 51), RESULT = id('d1', 4), SERIES = id('f2', 1), FORM = id('f8', 1);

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
            const mask = [page.locator('.u-login, .u-active')];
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
    await expect(page).toHaveScreenshot('state-' + name + '.png', { fullPage: true });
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

    await dialog.locator('.glyphicon-calendar').click();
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
    await dialog.locator('.glyphicon-calendar').click();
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
