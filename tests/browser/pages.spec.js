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
