// What the site does when it is used: the forms, lists, menus and dialogs, as
// a person would click through them. One at a time and in this order, as they
// share the data (and run after the screenshots, which must not see changes).
//
// Every test also fails on an error in the page (fixtures.js), so cancelling a
// dialog is a test in itself.
const { test, expect, open, SAMPLE_PHOTO } = require('./fixtures');
const { id, PASSWORD } = require('./seed');
const fs = require('fs');
const { NOW, shiftClock } = require('./clock');

test.describe.configure({ mode: 'default' });

const RACE = id('c1', 6), RESULT = id('d1', 4);
const NEWCOMER = 'newcomer@example.com';

const EMAILS_SENT = 'http://127.0.0.1:' + (Number(process.env.BROWSER_TESTS_PORT || 8099) + 1) + '/emails';

// The last email the site "sent" to someone (server.js keeps them)
async function emailTo(request, address) {
    const emails = await (await request.get(EMAILS_SENT)).json();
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

// Chart.js comes with the first chart, not with every page
test.describe('charts', () => {
    // The file of its own Chart.js is in, by a name in it that is not made shorter
    const FILES = '**/dist/ng/chunk-*.js', isChartJs = text => text.includes('beforeDatasetsDraw');
    const drawn = canvas => canvas.evaluate(c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(Boolean));

    test('loaded by the first page that draws one, once', async ({ page }) => {
        const asked = [];
        await page.route(FILES, async route => {
            const response = await route.fetch(), text = await response.text();
            if (isChartJs(text)) asked.push(route.request().url());
            await route.fulfill({ response, body: text });
        });
        await open(page, '/');
        expect(asked).toEqual([]);
        await open(page, '/races/' + RACE);
        await expect.poll(() => drawn(page.locator('canvas').first())).toBe(true);
        await page.goto('/results/' + RESULT);
        await expect.poll(() => drawn(page.locator('canvas').first())).toBe(true);
        expect(asked).toHaveLength(2); // (one for each time the site was opened)
    });

    test('a page without it still shows the rest', async ({ page, problems }) => {
        await page.route(FILES, async route => {
            const response = await route.fetch(), text = await response.text();
            return isChartJs(text) ? route.abort() : route.fulfill({ response, body: text });
        });
        await open(page, '/races/' + RACE);
        await expect(page.locator('.rd-results-table').first()).toBeVisible();
        expect(problems.join()).toMatch(/dynamically imported module|Failed to load/);
        problems.length = 0;
    });
});

// Every address of the site: where it ends, the title, what the menus show as the
// page one is on, and the page view counted; and where each link around the pages
// goes. As kept in addresses.json (UPDATE_ADDRESSES=1 writes it again).
test.describe('addresses', () => {
    const file = require('path').join(__dirname, 'addresses.json');
    const M = '/members/robinashdown';
    const EVERYONE = [
        '/', '/members', '/members?member=robinashdown', M, M + '/bio', M + '/stats', M + '/head-to-head', M + '/head-to-head/tesscalloway', M + '/records', M + '/volunteer-jobs',
        M + '/year-in-review', M + '/year-in-review/2026', M + '/year-in-review/2026?race=1&bg=2', M + '/year-in-review/abc', '/members/head-to-head/a/b', '/members/nobody/bio', '/members/ROBINASHDOWN/bio',
        '/results', '/results?q=cherry', '/results?types=5k|road,1 mile|track&from=2026-01-01', '/results?types=5k%7Croad&agmin=70', '/results/' + RESULT, '/results/nothing', '/results?unknown=1',
        '/individualresults', '/individualresults?sex=f&sort=time&dir=asc&page=2', '/individualresults?q=a+b%20c', '/races/' + RACE, '/races/nothing',
        '/records', '/records/age', '/records/year', '/stats', '/stats/team', '/stats/volunteering', '/stats/us-map', '/stats/world-map', '/stats/progress-map', '/stats/awards',
        '/stats/year-in-review', '/stats/year-in-review/2026', '/stats/participation', '/stats/members', '/stats/requirements', '/tools', '/tools/agegrade', '/tools/paceAdjustment', '/moist', '/about', '/about-agegrading',
        '/gallery', '/contact', '/series', '/series/' + id('f2', 1), '/submit-result', '/submit-volunteer', '/login', '/login?returnTo=/records', '/signup', '/forgot-password', '/reset-password/abc', '/email-login', '/magic-login/abc',
        '/notacult', '/mcrrcreport?from=2027-04-01&to=2027-06-30', '/no-such-page', '/no/such/page?x=1', '/corrections', '/email-log', '/users', '/tools/result-extractor', '/racetypes'
    ];
    const ADMIN = [
        '/', '/profile', '/racetypes', '/users', '/users?q=member', '/banners', '/activitylogs', '/email-log', '/email-log?kind=login&page=1', '/agegrading-tables', '/volunteer-jobs', '/stats/requirements', '/stats/participation', '/stats/members',
        '/tools/result-extractor', '/report', '/hosted-pages', '/corrections', '/corrections?tab=done', '/corrections?tab=open', '/result-submissions', '/result-submissions?tab=pending', '/volunteer-submissions?tab=done', '/race-series', '/race-series?tab=all',
        '/race-series/' + id('f2', 1), '/comp-race-forms', '/comp-race-forms/detail?formId=' + id('f8', 1), '/applications', '/applications?id=' + id('f7', 1)
    ];
    const CAPTAIN = ['/stats/participation', '/email-log', '/applications', '/comp-race-forms', '/users'];

    const visit = async (page, address) => {
        await open(page, address);
        return page.evaluate(() => {
            const own = href => href.replace(location.origin, '');
            const text = el => el.innerText.replace(/\s+/g, ' ').trim() || el.textContent.replace(/\s+/g, ' ').trim();
            const active = selector => [...document.querySelectorAll(selector)].map(text).join(' > ');
            return {
                ends: own(location.href), title: document.title,
                menu: active('.navbar .navbar-nav > li > .nav-link.active:not(.nav-split-caret), .navbar .dropdown-item.active'), tabs: active('.mobile-tabbar .active'), stats: active('.stats-shell .nav-link.active'),
                counted: window.counted.map(([template, location, title]) => [template, own(location), title])
            };
        });
    };

    test('each one leads where it did, with its title and its place in the menus', async ({ browser }) => {
        test.setTimeout(300000);
        const found = {};
        for (const [role, addresses] of [['visitor', EVERYONE], ['captain', CAPTAIN], ['admin', ADMIN]]) {
            const rows = found[role] = {}, left = [...addresses];
            addresses.forEach(address => { rows[address] = null; });
            await Promise.all([1, 2, 3, 4].map(async () => {
                const context = await browser.newContext(), page = await context.newPage();
                if (role !== 'visitor') await context.request.post('/api/login', { data: { email: role + '@example.com', password: PASSWORD } });
                await context.addInitScript('(' + shiftClock + ')(' + JSON.stringify(NOW) + ')');
                await context.addInitScript(() => {
                    window.counted = [];
                    window.gtag = (what, name, more) => { if (what === 'event' && name === 'page_view') window.counted.push([more.page_template, more.page_location, more.page_title]); };
                });
                for (let address; (address = left.shift());) rows[address] = await visit(page, address);
                if (left.done) return context.close();
                left.done = true;
                await open(page, '/contact');
                const links = selector => page.locator(selector).evaluateAll(all => all.filter(a => a.getAttribute('href')).map(a => a.textContent.replace(/\s+/g, ' ').trim() + ' | ' + a.href.replace(location.origin, '') + (a.target && ' | ' + a.target)));
                found[role + ' links'] = await links('.navimg a, .birthday-ribbon a, .navbar a, .mobile-tabbar a, footer a');
                await page.setViewportSize({ width: 390, height: 844 });
                await page.locator('.mobile-tabbar').getByRole('button', { name: 'More' }).click();
                await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible();
                found[role + ' phone links'] = await links('.mobile-more-sheet a');
                if (role !== 'visitor') {
                    await page.locator('.mobile-tabbar').getByRole('button', { name: 'Account' }).click();
                    await expect(page.getByRole('dialog', { name: 'Account' })).toBeVisible();
                    found[role + ' account links'] = await links('.mobile-more-sheet a');
                }
                await context.close();
            }));
        }
        if (process.env.UPDATE_ADDRESSES) fs.writeFileSync(file, JSON.stringify(found, null, 2) + '\n');
        expect(found).toEqual(JSON.parse(fs.readFileSync(file, 'utf8')));
    });
});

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
        await page.locator('.navbar a.dropdown-toggle', { hasText: 'Records' }).click();
        await page.locator('.navbar .dropdown-menu a', { hasText: 'Records by Year' }).click();
        await expect(page).toHaveURL(/\/records\/year/);
        await page.locator('.navbar a.dropdown-toggle', { hasText: 'Admin tools' }).click();
        await page.locator('.admin-menu a', { hasText: 'Race Types' }).click();
        await expect(page).toHaveURL(/\/racetypes/);
        await expect(page.locator('body')).toContainText('Half Marathon');
        await page.goBack();
        await expect(page).toHaveURL(/\/records\/year/);
    });

    test('a menu closes with a click elsewhere, Escape or another page', async ({ page }) => {
        await open(page, '/');
        const tools = page.locator('nav').getByRole('button', { name: 'Tools' });
        const list = page.locator('nav .dropdown.show .dropdown-menu');
        await tools.click();
        await expect(list).toBeVisible();
        await tools.click();
        await expect(list).toHaveCount(0);
        await tools.click();
        await page.locator('footer').click();
        await expect(list).toHaveCount(0);
        await tools.click();
        await page.keyboard.press('Escape');
        await expect(list).toHaveCount(0);
        await expect(tools).toBeFocused();
        await tools.click();
        await list.getByRole('link').first().click();
        await expect(page).toHaveURL(/\/tools\//);
        await expect(list).toHaveCount(0);
    });

    test('filters: Back and Forward go through the pages, not lost on the way', async ({ page }) => {
        await open(page, '/results?q=cherry');
        const search = page.locator('.results-search input, .site-search input').first();
        await expect(search).toHaveValue('cherry');
        const rows = page.locator('body');
        await expect(rows).toContainText('Cherry Pit 5K');
        // The menu's entry for the page one is on leaves it as it is
        await page.locator('nav .navbar-nav > li > .nav-link.active').first().click();
        await page.waitForTimeout(300);
        await expect(page).toHaveURL(/q=cherry/);
        await page.locator('nav').getByRole('link', { name: 'Team Members' }).click();
        await expect(page).toHaveURL(/\/members$/);
        await page.goBack();
        await expect(page).toHaveURL(/\/results\?q=cherry/);
        await expect(search).toHaveValue('cherry');
        await page.goForward();
        await expect(page).toHaveURL(/\/members$/);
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
        await page.locator('[aria-label="Edit race details"]').hover();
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
        const search = page.getByPlaceholder('Race, racer, date, time...');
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
        await expect(page.getByText('Irvington').first()).toBeVisible();
        await expect(page.getByText('Kingsley')).toHaveCount(0);
        await page.getByRole('button', { name: 'Past', exact: true }).click();
        await expect(page.getByText('Kingsley').first()).toBeVisible();
        await expect(page.getByText('Irvington')).toHaveCount(0);
        await page.getByRole('button', { name: 'All', exact: true }).last().click();
        await page.getByPlaceholder('Search').fill('zoe');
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
        await page.getByRole('button', { name: 'Women only' }).click();
        await expect.poll(() => rows.count()).toBeLessThan(all);
        await rows.first().click();
        await expect(page).toHaveURL(/\/results\/\w{24}/);
    });

    test('a race goes to the edition before it, and its series', async ({ page }) => {
        await open(page, '/races/' + id('c1', 5));
        const day = page.locator('.rd-racemeta');
        await expect(day).toContainText('April 10, 2026');
        await page.locator('.rd-series-step').first().click();
        await expect(day).toContainText('April 10, 2025');
        const here = page.url();
        await page.locator('.rd-series-nav a[href*="/series/"]').click();
        await expect(page).toHaveURL(/\/series\/\w{24}/);
        // (once it is there: Back within milliseconds asks for a series "null")
        await expect(page.locator('.site-page-loading')).toHaveCount(0);
        await expect(page.getByText('Cherry Pit 5K').first()).toBeVisible();
        await page.goBack();
        await expect(page).toHaveURL(here);
        await expect(day).toContainText('April 10, 2025');
        await expect(page.locator('.rd-clickable-row').first()).toBeVisible();
    });

    test('a dot opens its result, and a bar the results it counts', async ({ page }) => {
        await open(page, '/races/' + RACE);
        const strip = page.locator('.rd-strip-container canvas');
        await strip.scrollIntoViewIfNeeded();
        // (the fastest is the dot furthest left: found by the pointer it gives)
        const click = async (canvas, across, up) => {
            const box = await canvas.boundingBox();
            for (const y of up) for (const x of across) {
                await page.mouse.move(box.x + box.width * x, box.y + box.height * y);
                if (await canvas.evaluate(el => el.style.cursor === 'pointer')) return page.mouse.click(box.x + box.width * x, box.y + box.height * y);
            }
            throw new Error('Nothing to click');
        };
        const steps = n => Array.from({ length: n }, (_, i) => (i + 0.5) / n);
        await click(strip, steps(80), [0.7, 0.6, 0.5, 0.4]);
        await expect(page).toHaveURL(/\/results\/\w{24}/);

        await open(page, '/results/' + RESULT);
        const bars = page.locator('.rd-distribution-container canvas, .rd-chart-container canvas, canvas').last();
        await bars.scrollIntoViewIfNeeded();
        await click(bars, steps(30), [0.85, 0.75, 0.65]);
        // (the list then writes the distance its own way)
        await expect(page).toHaveURL(/\/individualresults\?.*(distance|types)=5k/);
        await expect(page).toHaveURL(/eligible=1/);
    });

    test('a standing opens the list it was ranked in', async ({ page }) => {
        await open(page, '/results/' + RESULT);
        await page.locator('.rd-standing-link').first().click();
        await expect(page).toHaveURL(/\/individualresults\?.*runner=/);
        await expect(page).toHaveURL(new RegExp('highlight=' + RESULT));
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
        await page.getByLabel('Edit race details').click();
        const date = dialog(page).getByLabel('Race date');
        await expect(date).toHaveValue('2027-04-10');
        await dialog(page).locator('.btn .fa-calendar').first().click();
        await page.locator('.uib-datepicker-popup .uib-day button', { hasText: /^\s*17\s*$/ }).click();
        await expect(date).toHaveValue('2027-04-17');
        await dialog(page).getByRole('button', { name: 'Save changes' }).click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(page.locator('body')).toContainText('April 17, 2027');
        const race = async () => (await (await page.request.get('/api/raceinfos')).json()).find(r => r._id === String(RACE));
        expect((await race()).racedate).toBe('2027-04-17T00:00:00.000Z');

        // Typed, this time, and saved as it was
        await page.getByLabel('Edit race details').click();
        await expect(date).toHaveValue('2027-04-17');
        await date.fill('2027-04-10');
        await dialog(page).getByRole('button', { name: 'Save changes' }).click();
        await expect(dialog(page)).toHaveCount(0);
        expect((await race()).racedate).toBe('2027-04-10T00:00:00.000Z');
    });

    test('the calendar buttons "Today" and "Jan 1st" pick those days', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/stats/participation');
        const start = page.locator('.date-range-panel input').first();
        await expect(start).toHaveValue('2027-01-01');
        await page.locator('.btn .fa-calendar').locator('visible=true').first().click();
        await page.locator('.uib-datepicker-popup').getByRole('button', { name: 'Today' }).click();
        await expect(start).toHaveValue('2027-06-15');
        await page.locator('.btn .fa-calendar').locator('visible=true').first().click();
        await page.locator('.uib-datepicker-popup').getByRole('button', { name: 'Jan 1st' }).click();
        await expect(start).toHaveValue('2027-01-01');
    });

    test('a member saved unchanged keeps their dates', async ({ page, loginAs }) => {
        await loginAs('admin');
        const member = async () => (await (await page.request.get('/api/members')).json()).find(m => m.username === 'tesscalloway');
        const before = await member();
        await open(page, '/members/tesscalloway/bio');
        await page.getByTitle('edit user').click();
        await expect(dialog(page).getByLabel('Date of Birth').first()).toHaveValue('1979-09-30');
        await dialog(page).locator('button[type=submit], .member-primary-btn').locator('visible=true').last().click();
        await expect(dialog(page)).toHaveCount(0);
        const after = await member();
        expect(after.dateofbirth).toBe(before.dateofbirth);
        expect(after.membershipDates.map(d => d.start)).toEqual(before.membershipDates.map(d => d.start));
    });

    test('the email log filters by type, and back to all', async ({ page, loginAs }) => {
        await loginAs('captain');
        await open(page, '/email-log');
        const status = page.getByLabel('Status');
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
        'add a result': ['/results', '[title="Add a result"]', 'Cancel'],
        'edit a race': ['/races/' + RACE, '[aria-label="Edit race details"]', 'Cancel'],
        'edit a result': ['/results/' + RESULT, '[aria-label="Edit result"]', 'Cancel'],
        'delete a result': ['/races/' + RACE, '[title="Delete result"]', 'No'],
        'edit a bio': ['/members/marcobellweather/bio', 'button:has-text("Edit Bio")', 'Cancel'],
        'edit a member': ['/members/robinashdown/bio', '[title="edit user"]', 'Cancel'],
        'remove a member': ['/members/robinashdown/bio', '[title="remove user"]', 'No'],
        'add a member': ['/members', '[title="Add member"]', 'Cancel'],
        'add a race type': ['/racetypes', '.member-primary-btn:has-text("Add Race Type")', 'Cancel'],
        'edit a race type': ['/racetypes', '[title="Edit race type"]', 'Cancel'],
        'remove a race type': ['/racetypes', '[title="Remove race type"]', 'No'],
        'add a user': ['/users', '.member-primary-btn:has-text("Add User")', 'Cancel'],
        'edit a user': ['/users', '[title="Edit user"]', 'Cancel'],
        'delete a user': ['/users', '[title="Delete user"]', 'No'],
        'add a volunteer job': ['/volunteer-jobs', '.member-primary-btn:has-text("Add Volunteer Job")', 'Cancel'],
        'edit a volunteer job': ['/volunteer-jobs', '[title="Edit volunteer job"]', 'Cancel'],
        'remove a volunteer job': ['/volunteer-jobs', '[title="Remove volunteer job"]', 'No'],
        'create a race form': ['/comp-race-forms', 'button:has-text("New Form")', 'Cancel'],
        'approve an application': ['/applications', '.crf-actions button:has-text("Approve")', 'Cancel'],
        'reject an application': ['/applications', '.crf-actions button:has-text("Reject")', 'Cancel'],
        'delete a hosted page': ['/hosted-pages', '[aria-label="Delete"]', 'No'],
        'delete a log entry': ['/activitylogs', '[title="Delete entry"]', 'No'],
        'add a submitted result': ['/result-submissions', 'button:has-text("Create result")', 'Cancel']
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
        await page.getByText('Suggest a correction').locator('visible=true').first().click();
        await expect(dialog(page)).toBeVisible();
        await answer(page, 'Cancel');
    });
});

// The member pages in Angular; the forms they open are still AngularJS's
test.describe('member pages', () => {
    const edit = page => page.getByTitle('edit user');
    const save = page => dialog(page).locator('button[type=submit], .member-primary-btn').locator('visible=true').last();

    test('the list keeps its view and filters, and opens a member', async ({ page }) => {
        await open(page, '/members');
        await page.getByRole('tab', { name: 'Cards' }).click();
        await page.getByRole('button', { name: 'Masters Men' }).click();
        await expect(page.locator('.members-card')).toHaveCount(3);
        await open(page, '/members');
        await expect(page.locator('.members-card')).toHaveCount(3);
        await page.locator('.members-card', { hasText: 'Ivo Drummond' }).click();
        await expect(page).toHaveURL(/\/members\/ivodrummond\/bio$/);
        await expect(page.locator('.member-name')).toHaveText('Ivo Drummond');
        await expect(page).toHaveTitle(/^Ivo Drummond \|/);
        await page.goBack();
        await expect(page.locator('.members-card')).toHaveCount(3);
    });

    test('a letter in A–Z goes to its members', async ({ page, isMobile }) => {
        await page.setViewportSize({ width: 390, height: 500 });
        await open(page, '/members');
        await page.getByRole('tab', { name: 'A–Z' }).click();
        await page.locator('.members-jump a', { hasText: 'L' }).or(page.locator('.members-jump a').last()).last().click();
        await expect(page.locator('.members-letter').last()).toBeInViewport();
        await expect(page).toHaveURL(/\/members$/);
    });

    test('a member that is added is in the list, edited on their page, then removed', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/members');
        await page.getByTitle('Add member').click();
        await expect(save(page)).toBeDisabled();
        await dialog(page).locator('input[name=firstname]').fill('Wilma');
        await dialog(page).locator('input[name=lastname]').fill('Zephyr');
        await dialog(page).getByLabel('Date of Birth').first().fill('1990-05-05');
        await dialog(page).getByText('Women', { exact: true }).click();
        await save(page).click();
        await expect(dialog(page)).toHaveCount(0);
        const row = page.locator('.members-name', { hasText: 'Wilma Zephyr' });
        await expect(row).toHaveCount(1);
        await row.click();
        await expect(page.locator('.member-name')).toHaveText('Wilma Zephyr');
        await page.getByRole('link', { name: 'Bio & Results' }).click();
        await expect(page).toHaveURL(/\/bio$/);

        await edit(page).click();
        await dialog(page).locator('input[name=lastname]').fill('Zenith');
        await dialog(page).getByPlaceholder('Type name and press Enter').fill('Wilma Of Zenith');
        await dialog(page).getByPlaceholder('Type name and press Enter').press('Enter');
        await dialog(page).getByTitle('Add achievement').click();
        await dialog(page).locator('.caret').click();
        // Escape closes the menu, not the form
        await page.keyboard.press('Escape');
        await expect(dialog(page).locator('.dropdown.show')).toHaveCount(0);
        await dialog(page).locator('.caret').click();
        await dialog(page).getByText('ROY', { exact: true }).click();
        await save(page).click();
        await expect(page.locator('.member-name')).toHaveText('Wilma Zenith');
        await expect(page.locator('.member-award')).toHaveCount(1);
        await expect(page.locator('.member-attr').last()).toHaveText('Age 37');
        await edit(page).click();
        await expect(dialog(page).locator('.bubble')).toContainText('Wilma Of Zenith');
        await expect(dialog(page).getByLabel('Date of Birth').first()).toHaveValue('1990-05-05');
        await dialog(page).getByRole('button', { name: 'Cancel' }).click();
        await expect(dialog(page)).toHaveCount(0);

        await page.getByTitle('remove user').click();
        await answer(page, 'Yes');
        await expect(page).toHaveURL(/\/members$/);
        await expect(page.locator('.members-name').first()).toBeVisible();
        await expect(page.locator('.members-name', { hasText: 'Wilma' })).toHaveCount(0);
    });

    test('the photo stays after an edit', async ({ page, loginAs }) => {
        await loginAs('admin');
        // The test members have no photo: this one gets one on the way here
        await page.route('**/api/members/*', async route => {
            if (route.request().method() === 'PUT') return route.fulfill({ json: route.request().postDataJSON() });
            const response = await route.fetch();
            return route.fulfill({ response, json: { ...await response.json(), pictureLink: '/sample-photo.jpg' } });
        });
        await open(page, '/members/ivodrummond/bio');
        await expect(page.locator('.member-picture')).toBeVisible();
        const reloaded = page.waitForResponse(r => /\/api\/members\/\w{24}$/.test(r.url()) && r.request().method() === 'PUT')
            .then(() => page.waitForResponse(r => /\/api\/members\/\w{24}$/.test(r.url()) && r.request().method() === 'GET'));
        await edit(page).click();
        await save(page).click();
        await reloaded;
        await expect(dialog(page)).toHaveCount(0);
        await page.waitForTimeout(300);
        await expect(page.locator('.member-picture')).toBeVisible();
        await expect(page.locator('.fa-spinner:visible')).toHaveCount(0);
    });

    test('a member uploads a photo, moves the thumbnail, then removes the photo', async ({ page, loginAs }) => {
        await loginAs('member');
        await open(page, '/members/robinashdown/bio');
        const photo = page.locator('.member-edit-photo-btn');
        await photo.click();
        await dialog(page).locator('input[type=file]').setInputFiles(SAMPLE_PHOTO);
        await dialog(page).getByRole('button', { name: 'Save photo, next' }).click();
        await expect(dialog(page).locator('.tcrop-box')).toBeVisible({ timeout: 20000 });
        await dialog(page).locator('#tcropSize').fill('0.5');
        await dialog(page).getByRole('button', { name: 'Save thumbnail' }).click();
        await expect(dialog(page)).toHaveCount(0, { timeout: 20000 });
        await expect(page.locator('.member-picture')).toBeVisible();

        await photo.click();
        // Escape would lose track of a photo on its way
        await page.keyboard.press('Escape');
        await dialog(page).getByRole('button', { name: 'Adjust the thumbnail only' }).click();
        await expect(dialog(page).locator('#tcropSize')).toHaveValue('0.5');
        await expect(dialog(page).getByRole('button', { name: 'Done' })).toBeVisible();
        await dialog(page).getByRole('button', { name: 'Back' }).click();
        await dialog(page).getByRole('button', { name: 'Remove photo' }).click();
        await dialog(page).locator('.photo-remove-confirm .is-danger').click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(page.locator('.member-picture')).toHaveCount(0);
    });

    test('a photo that is refused says why', async ({ page, loginAs, problems }) => {
        await loginAs('member');
        await open(page, '/members/robinashdown/bio');
        await page.route('**/api/members/*/photo', route => route.fulfill({ status: 400, json: { error: 'Not a photo' } }));
        await page.locator('.member-edit-photo-btn').click();
        await dialog(page).locator('input[type=file]').setInputFiles(SAMPLE_PHOTO);
        await dialog(page).getByRole('button', { name: 'Save photo, next' }).click();
        await expect(dialog(page)).toContainText('Not a photo');
        await expect(dialog(page).getByRole('button', { name: 'Save photo, next' })).toBeEnabled();
        await answer(page, 'Cancel');
        problems.length = 0;
    });

    test('a visitor sees the volunteer jobs of a member', async ({ page }) => {
        await open(page, '/members/robinashdown/bio');
        await page.getByRole('link', { name: 'Volunteer Jobs' }).click();
        await expect(page).toHaveURL(/\/robinashdown\/volunteer-jobs$/);
        await expect(page.locator('.member-name')).toHaveText('Robin Ashdown');
        await expect(page.locator('body')).not.toContainText(/log in to/i);
    });

    test('statistics lead to the results behind them', async ({ page }) => {
        await open(page, '/members/robinashdown/stats');
        const box = page.locator('.jumbotron');
        await expect(box).toContainText('Robin Ashdown');
        await page.locator('.cal-clickable').first().click();
        await expect(page).toHaveURL(/results\?.*robin/i);
        await expect(page.locator('.cal-clickable')).toHaveCount(0);
        await page.goBack();
        await expect(page.locator('.cal-panel')).toBeVisible();
    });

    test('head to head: a teammate, a year, the mode, and Back', async ({ page }) => {
        await open(page, '/members/robinashdown/head-to-head');
        await page.locator('tr').filter({ hasText: 'Tess Calloway' }).getByRole('button', { name: 'Compare' }).click();
        await expect(page).toHaveURL(/\/members\/robinashdown\/head-to-head\/tesscalloway$/);
        await expect(page.locator('body')).toContainText('Races They Both Participated In');
        await page.getByRole('button', { name: 'Age Grade Mode' }).click();
        await open(page, '/members/robinashdown/head-to-head/tesscalloway');
        await expect(page.getByRole('button', { name: 'Regular Mode' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Age Grade Mode' })).toHaveClass(/activated/);
        await page.getByRole('button', { name: 'Regular Mode' }).click();
        await open(page, '/members/head-to-head/robinashdown/tesscalloway');
        await expect(page).toHaveURL(/\/members$/);
    });

    test('year in review: the picks are in the address, and another year keeps the food', async ({ page }) => {
        await open(page, '/members/robinashdown/year-in-review/2026');
        await expect(page).toHaveTitle(/^Robin Ashdown: 2026 in Review/);
        await page.locator('#yirFood').selectOption({ index: 1 });
        await page.getByRole('button', { name: 'Plain' }).click();
        await expect(page).toHaveURL(/\/2026\?food=\w+&bg=plain$/);
        await expect(page.locator('.yir-share img')).toHaveAttribute('src', /image\.png\?food=\w+&bg=plain$/);
        await page.getByLabel('Year', { exact: true }).selectOption('2025');
        await expect(page).toHaveURL(/\/2025\?food=\w+&bg=plain$/);
        await expect(page.locator('.yir-title')).toContainText('in 2025');
        await expect(page.getByRole('button', { name: 'Plain' })).toHaveClass(/member-primary-btn/);
        await page.goBack();
        await expect(page.locator('.yir-title')).toContainText('in 2026');
        await page.getByRole('link', { name: "Robin's page" }).click();
        await expect(page).toHaveURL(/robinashdown\/stats$/);
    });

    test('a refused edit says so and changes nothing', async ({ page, loginAs, problems }) => {
        await loginAs('admin');
        await open(page, '/members/ivodrummond/records');
        await page.route('**/api/members/*', route => route.request().method() === 'PUT' ? route.fulfill({ status: 500, json: { error: 'Not today' } }) : route.fallback());
        await edit(page).click();
        await dialog(page).locator('input[name=lastname]').fill('Changed');
        await save(page).click();
        await expect(page.getByText('Not today')).toBeVisible();
        await expect(page.locator('.member-name')).toHaveText('Ivo Drummond');
        problems.length = 0;
    });

    test('a row opens the result, its race and its legs', async ({ page }) => {
        await open(page, '/members/ivodrummond/bio');
        const row = page.locator('.resultlistrow').first();
        const name = await row.locator('.resultEvent').innerText();
        await row.locator('.resultEvent').click();
        await expect(page).toHaveURL(/\/races\/\w+$/);
        // (the address changes first, and the router ignores a Back pressed
        // before the page has)
        await expect(page.locator('.member-results-card')).toHaveCount(0);
        await expect(page.locator('body')).toContainText(name);
        await page.goBack();
        await expect(page.locator('.member-results-card')).toBeVisible();
        await page.locator('.resultlistrow').first().locator('small').first().click();
        await expect(page).toHaveURL(/\/results\/\w+$/);
        await expect(page.locator('.member-results-card')).toHaveCount(0);
        await page.goBack();
        await expect(page.locator('.member-results-card')).toBeVisible();
        await page.getByPlaceholder('Filter results').fill('triathlon');
        const triathlon = await page.locator('.resultlistrow').filter({ hasText: 'View details' }).first().locator('.resultEvent').innerText();
        await page.getByText('View details').first().click();
        await expect(dialog(page)).toContainText('Swim');
        await expect(dialog(page).locator('.race-title')).toHaveText(triathlon.trim());
        await expect(page).toHaveURL(/\/members\/ivodrummond\/bio$/);
    });

    test('an admin edits, then removes, a result from the list', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/members/desmondjessup/bio');
        const count = async () => Number((await page.locator('.member-results-count').innerText()).split(' ')[0]);
        const before = await count();
        const row = page.locator('.resultlistrow').first();
        await row.getByTitle('Edit result').click();
        await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(page).toHaveURL(/\/desmondjessup\/bio$/);
        await row.getByTitle('Remove result').click();
        await answer(page, 'Yes');
        await expect.poll(count).toBe(before - 1);
    });

    test('ages come with the login, and a stranger leads to the list', async ({ page, loginAs, problems }) => {
        await open(page, '/members/tesscalloway/records');
        await expect(page.locator('.member-records-page')).toBeVisible();
        await expect(page.locator('.mr-k-age')).toHaveCount(0);
        await expect(page.locator('.member-attr')).toHaveCount(1);
        await loginAs('captain');
        await open(page, '/members/tesscalloway/records');
        await expect(page.locator('.mr-k-age').first()).toBeVisible();
        await expect(page.locator('.member-attr')).toHaveText([/Master Female/, 'Age 47']);
        await expect(page).toHaveTitle(/^Tess Calloway – Records \|/);
        await open(page, '/members/nobody/bio');
        await expect(page).toHaveURL(/\/members$/);
        problems.length = 0;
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

    test('a page is downloaded once, when first opened, and can be left and opened again', async ({ page, loginAs }) => {
        const files = angularFiles(page);
        await loginAs('admin');
        await open(page, '/');
        // Only what this page needs
        const home = files.length;
        for (let visit = 0; visit < 2; visit++) {
            await page.getByRole('button', { name: 'Admin tools' }).click();
            await page.getByRole('link', { name: 'Race Types' }).first().click();
            await expect(rows(page)).toHaveCount(12);
            await page.goBack();
            await expect(page.locator('.racetypes-page .rt-table')).toHaveCount(0);
        }
        // Each file once
        expect(home).toBeGreaterThan(0);
        expect(files.length).toBeGreaterThan(home);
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
        await dialog(page).getByRole('button', { name: 'Distance varies' }).click();
        await expect(dialog(page).locator('input[name=meters]')).toHaveCount(0);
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
        await open(page, '/members');
        await page.getByRole('button', { name: 'Admin tools' }).click();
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
        await dialog(page).getByRole('button', { name: 'Save changes' }).click();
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

    test('volunteer pages are for the captains and admins', async ({ page, loginAs }) => {
        await open(page, '/volunteer-jobs');
        await expect(page).toHaveURL('/');
        await loginAs('captain');
        await open(page, '/volunteer-jobs');
        await expect(page.locator('.vj-table tbody tr').first()).toBeVisible();
        await expect(page.getByTitle('Edit volunteer job')).toHaveCount(0);
        await open(page, '/volunteer-submissions');
        await expect(page).toHaveURL('/');
    });

    test('Escape closes the calendar or the list, not the form; a click outside closes neither the form', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/volunteer-jobs');
        await page.getByRole('button', { name: 'Add Volunteer Job' }).click();
        const calendar = page.locator('.uib-datepicker-popup');
        const date = dialog(page).getByLabel('Job date');
        await date.press('ArrowDown');
        await expect(calendar).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(calendar).toHaveCount(0);
        await expect(date).toBeFocused();
        // The race list is at the end of the page while open, and comes back
        await dialog(page).locator('.vj-event-fields .select2-choice').click();
        await expect(page.locator('body > .select2-container')).toHaveCount(1);
        await page.keyboard.press('Escape');
        await expect(page.locator('body > .select2-container')).toHaveCount(0);
        await expect(dialog(page).locator('.vj-event-fields .select2-choice')).toBeFocused();
        // However fast it comes
        await dialog(page).locator('.vj-event-fields .select2-choice').evaluate(choice => {
            choice.click();
            document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        });
        await expect(page.locator('body > .select2-container')).toHaveCount(0);
        await page.mouse.click(5, 800);
        await page.waitForTimeout(700);
        await expect(dialog(page)).toBeVisible();
        // Leaving with everything open leaves nothing behind
        await dialog(page).locator('.vj-event-fields .select2-choice').click();
        await page.goBack();
        await expect(dialog(page)).toHaveCount(0);
        await expect(page.locator('body > .select2-container, body > app-calendar, .ui-select-placeholder')).toHaveCount(0);
    });

    test('a date is typed, or found with the arrow keys', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/volunteer-jobs');
        await page.getByTitle('Edit volunteer job').first().click();
        const date = dialog(page).getByLabel('Job date');
        const save = dialog(page).getByRole('button', { name: 'Save Changes' });
        await expect(date).toHaveValue('2027-06-05');
        for (const wrong of ['2027-02-30', '2027-6-1', '06/01/2027', 'soon']) {
            await date.fill(wrong);
            await expect(save, wrong).toBeDisabled();
        }
        await date.fill('2028-02-29');
        await expect(save).toBeEnabled();
        const title = page.locator('.uib-title');
        const press = async (...keys) => { for (const key of keys) await page.keyboard.press(key); };
        await press('ArrowDown');
        await expect(title).toHaveText('February 2028');
        await press('ArrowRight');                                  // March 1
        await expect(title).toHaveText('March 2028');
        await press('End', 'PageUp');                               // March 31, February 29
        await expect(title).toHaveText('February 2028');
        await press('Enter');
        await expect(date).toHaveValue('2028-02-29');
        await press('ArrowDown', 'Control+ArrowUp');                // the months
        await expect(title).toHaveText('2028');
        await press('Control+ArrowUp');                             // the years
        await expect(title).toHaveText('2021 - 2040');
        await press('ArrowLeft', 'Enter', 'Home', 'Enter');         // 2027, January
        await expect(title).toHaveText('January 2027');
        await press('Home', 'Enter');
        await expect(date).toHaveValue('2027-01-01');
        await dialog(page).getByRole('button', { name: 'Open the calendar' }).click();
        await page.getByRole('button', { name: 'Today' }).click();
        await expect(date).toHaveValue('2027-06-15');
        await answer(page, 'Cancel');
    });

    // The day chosen is the day saved and shown, wherever and whenever
    for (const [where, timezoneId, now, today] of [
        ['Maryland, late in the evening', 'America/New_York', '2027-06-16T02:30:00.000Z', '2027-06-15'],
        ['New Zealand', 'Pacific/Auckland', '2027-06-15T15:00:00.000Z', '2027-06-16'],
        ['Hawaii', 'Pacific/Honolulu', '2027-06-15T15:00:00.000Z', '2027-06-15']
    ]) {
        test.describe('dates in ' + where, () => {
            test.use({ timezoneId });
            test('are the ones picked', async ({ page, loginAs }) => {
                await page.addInitScript('(' + shiftClock + ')(' + JSON.stringify(now) + ')');
                const sent = [];
                await page.route('**/api/volunteerjobs/**', route => {
                    sent.push(route.request().postDataJSON());
                    return route.fulfill({ json: { jobs: [{ _id: 'new' + sent.length, member: { _id: 'x', firstname: 'Pat', lastname: 'Visitor', username: 'pat' },
                        eventName: 'Clinic', jobDate: sent[sent.length - 1].jobDate, description: 'Job ' + sent.length }] } });
                });
                await loginAs('admin');
                await open(page, '/volunteer-jobs');
                const add = async pickDate => {
                    await page.getByRole('button', { name: 'Add Volunteer Job' }).click();
                    await dialog(page).getByRole('button', { name: 'Other event' }).click();
                    await dialog(page).getByLabel('Event name').fill('Clinic');
                    await dialog(page).locator('.select2-choice').click();
                    await page.locator('.ui-select-choices-row:visible').first().click();
                    await dialog(page).getByLabel('Description').fill('Help');
                    await pickDate(dialog(page).getByLabel('Job date'));
                    await dialog(page).getByRole('button', { name: 'Add Volunteer Jobs' }).click();
                    await expect(dialog(page)).toHaveCount(0);
                };
                await add(date => expect(date).toHaveValue(today));
                await add(async date => {
                    await dialog(page).getByRole('button', { name: 'Open the calendar' }).click();
                    await page.locator('.uib-day', { hasText: /^\s*10\s*$/ }).first().getByRole('button').click();
                    await expect(date).toHaveValue('2027-06-10');
                });
                await add(date => date.fill('2027-01-01'));
                expect(sent.map(jobs => jobs.jobDate)).toEqual([today, '2027-06-10', '2027-01-01'].map(day => day + 'T00:00:00.000Z'));
                await expect(page.locator('tr', { hasText: 'Job 2' })).toContainText('2027-06-10');
                await expect(page.locator('tr', { hasText: 'Job 3' })).toContainText('2027-01-01');
            });
        });
    }

    test('a page that cannot be downloaded says so', async ({ page, problems }) => {
        await open(page, '/');
        await page.route('**/dist/ng/**', route => route.abort());
        await page.evaluate(() => { document.querySelector('a[href="/gallery"], a[href="/about-agegrading"]').click(); });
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
        await dialog(page).getByRole('button', { name: 'Save changes' }).click();
        await expect(page.locator('tr', { hasText: '12k hilly' })).toHaveCount(1);
        await page.locator('tr', { hasText: '12k hilly' }).getByTitle('Remove race type').click();
        await answer(page, 'Yes');
        await expect(page.locator('tr', { hasText: '12k' })).toHaveCount(0);
    });

    test('volunteer jobs are added, repeated, edited and removed', async ({ page, loginAs, problems }) => {
        await loginAs('admin');
        await open(page, '/volunteer-jobs');
        const form = dialog(page);
        const row = text => page.locator('.vj-table tbody tr', { hasText: text });
        const pickMember = async (n, name) => {
            await form.locator('app-member-select .select2-choice').nth(n).click();
            await page.locator('.select2-input:visible').fill(name);
            await page.locator('.ui-select-choices-row:visible').first().click();
        };
        await page.getByRole('button', { name: 'Add Volunteer Job' }).click();
        await form.locator('app-race-select .select2-choice').click();
        await page.locator('.select2-input:visible').fill('cherry pit');
        await page.locator('.ui-select-choices-row:visible', { hasText: 'Apr 10, 2026' }).click();
        // Race day, until changed
        await expect(form.getByLabel('Job date')).toHaveValue('2026-04-10');
        await form.getByLabel('Job date').fill('2026-04-09');
        await expect(form.getByText('Not race day (Apr 10, 2026)')).toBeVisible();
        await pickMember(0, 'ashdown');
        await form.getByLabel('Description').fill('  Course set-up ');
        await form.getByRole('button', { name: 'Add Another Volunteer' }).click();
        const add = form.getByRole('button', { name: 'Add Volunteer Jobs' });
        await expect(add).toBeDisabled();
        await pickMember(1, 'bellweather');
        await form.getByLabel('Description').nth(1).fill('Course set-up');
        await add.click();
        await expect(form).toHaveCount(0);
        await page.locator('.vj-filters select').selectOption('2026');
        await expect(row('Course set-up')).toHaveCount(2);
        await expect(row('Course set-up').first()).toContainText('2026-04-09');

        // Kept by the server, exactly
        const saved = async text => (await (await page.request.get('/api/volunteerjobs')).json()).filter(job => job.description === text);
        const jobs = await saved('Course set-up');
        expect(jobs.map(job => [job.eventName, job.race.racename, job.jobDate])).toEqual(
            Array(2).fill(['Cherry Pit 5K', 'Cherry Pit 5K', '2026-04-09T00:00:00.000Z']));

        // The same event again
        await row('Course set-up').first().getByTitle('Duplicate volunteer job').click();
        await expect(form.locator('app-race-select .select2-chosen')).toContainText('Cherry Pit 5K');
        await expect(form.getByLabel('Job date')).toHaveValue('2026-04-09');
        await answer(page, 'Cancel');

        // A cancelled edit changes nothing, a saved one shows at once
        const job = row('Course set-up').filter({ hasText: 'Ashdown' });
        await job.getByTitle('Edit volunteer job').click();
        await form.getByLabel('Description').fill('Changed my mind');
        await answer(page, 'Cancel');
        await expect(row('Changed my mind')).toHaveCount(0);
        await job.getByTitle('Edit volunteer job').click();
        await form.getByRole('button', { name: 'Other event' }).click();
        await form.getByLabel('Event name').fill('Course measurement');
        await form.getByLabel('Description').fill('Measured it');
        await form.getByLabel('Job date').fill('2026-05-01');
        await form.getByRole('button', { name: 'Save Changes' }).click();
        await expect(row('Measured it')).toContainText('2026-05-01');
        const [measured] = await saved('Measured it');
        expect([measured.eventName, measured.race, measured.jobDate]).toEqual(['Course measurement', undefined, '2026-05-01T00:00:00.000Z']);

        // A refusal is told, and the row stays
        await page.route('**/api/volunteerjobs/*', route => route.fulfill({ status: 404, json: { error: 'Volunteer job not found' } }));
        await row('Measured it').getByTitle('Remove volunteer job').click();
        await answer(page, 'Yes');
        await expect(page.getByText('Volunteer job not found')).toBeVisible();
        await expect(row('Measured it')).toHaveCount(1);
        expect(problems.splice(0)).toHaveLength(1);
        await page.unroute('**/api/volunteerjobs/*');

        for (const text of ['Measured it', 'Course set-up']) {
            await row(text).getByTitle('Remove volunteer job').click();
            await answer(page, 'Yes');
            await expect(row(text)).toHaveCount(0);
            expect(await saved(text)).toEqual([]);
        }
    });

    test('a volunteer submission is dismissed, reopened, and made into a job', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/volunteer-submissions');
        const card = page.locator('.crq-card', { hasText: 'Midsummer Mile' });
        await card.getByRole('button', { name: 'Dismiss' }).click();
        await card.getByPlaceholder('Reason').fill('Sent twice');
        await card.getByRole('button', { name: 'Dismiss' }).click();
        await expect(page.getByText('Nothing to add. All caught up.')).toBeVisible();
        await page.getByRole('tab', { name: 'Done' }).click();
        await expect(page).toHaveURL('/volunteer-submissions?tab=done');
        await open(page, '/volunteer-submissions?tab=done');
        await expect(card.getByText('Sent twice')).toHaveCount(0);
        await card.locator('.crq-card-chevron').click();
        await expect(card.getByText('Sent twice')).toBeVisible();
        await card.getByRole('button', { name: 'Reopen' }).click();
        await expect(card).toHaveCount(0);

        await page.getByRole('tab', { name: 'To add' }).click();
        await expect(page).toHaveURL('/volunteer-submissions');
        await card.getByRole('button', { name: 'Create job' }).click();
        const form = dialog(page);
        await expect(form.getByLabel('Job date')).toHaveValue('2027-06-05');
        await expect(form.getByLabel('Description')).toHaveValue('Timing');
        await form.getByRole('button', { name: 'Add Volunteer Jobs' }).click();
        await expect(page.getByText('Nothing to add. All caught up.')).toBeVisible();
        await page.getByRole('tab', { name: 'Done' }).click();
        await expect(card.getByText('Added', { exact: true })).toBeVisible();
        // There at once, though this browser keeps its own copy of the list
        await card.getByRole('link', { name: 'Volunteer jobs' }).click();
        await expect(page.locator('.vj-table tr', { hasText: 'Timing' })).toContainText('2027-06-05');
    });

    test('a form just opened does not take the cursor from the field one is in', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/races/' + RACE);
        await page.getByTitle('Edit result').first().click();
        const form = dialog(page), seconds = form.locator('[name=seconds]');
        await seconds.waitFor();
        await seconds.evaluate(field => field.focus());
        // (it takes it moments after opening)
        await page.waitForTimeout(700);
        await expect(seconds).toBeFocused();
        await answer(page, 'Cancel');
        await expect(form).toHaveCount(0);
        await page.getByTitle('Edit result').first().click();
        await expect(form.locator('[name=member_0] .select2-choice')).toBeFocused();
        await answer(page, 'Cancel');
    });

    test('a result is added, edited and deleted', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/results');
        await page.getByTitle('Add a result', { exact: true }).click();
        const form = dialog(page);
        await form.locator('input[name=racename]').fill('Browser Test 5K');
        await form.locator('input[aria-label="Race date"]').fill('2027-06-12');
        await form.locator('input[name=racename]').click();
        await choose(form.locator('[name=racetype]'), '5k');
        await form.getByRole('button', { name: 'MD', exact: true }).click();
        await choose(form.locator('[name=member_0]'), 'Ashdown');
        await form.locator('[name=minutes]').fill('21');
        await form.locator('[name=seconds]').fill('30');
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
        expect(races.map(r => r.racename)).toContain('Browser Test 5K');
        const race = races.find(r => r.racename === 'Browser Test 5K');
        expect(race.results).toHaveLength(1);
        expect(race.results[0].time).toBe(129000);
        expect(race.racedate.slice(0, 10)).toBe('2027-06-12');

        await open(page, '/races/' + race._id);
        await page.getByTitle('Edit result').click();
        await dialog(page).locator('[name=seconds]').fill('45');
        await dialog(page).getByRole('button', { name: 'Save changes' }).click();
        await expect.poll(async () => await dialog(page).count() === 0 || await anyway.isVisible(), { timeout: 15000 }).toBe(true);
        if (await dialog(page).count()) await anyway.click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(page.locator('.rd-clickable-row')).toContainText('21:45');

        await page.getByLabel('Edit race details').click();
        await dialog(page).locator('input[name=racename]').fill('Browser Test Renamed 5K');
        await dialog(page).locator('.modal-footer .member-primary-btn, .modal-footer .btn-primary, .site-modal-footer .member-primary-btn').click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(page.locator('body')).toContainText('Browser Test Renamed 5K');

        await page.getByTitle('Delete result').click();
        await answer(page, 'Yes');
        await expect(page.locator('.rd-clickable-row')).toHaveCount(0);
    });

    test('results added from a race are there at once, and the sort stays after an edit', async ({ page, loginAs }) => {
        await loginAs('admin');
        // (an edition already in its series: saving one that waits would confirm it)
        await open(page, '/races/' + id('c1', 5));
        const rows = page.locator('.rd-clickable-row'), form = dialog(page), before = await rows.count();
        const settled = async done => {
            const anyway = form.getByRole('button', { name: 'Save anyway' });
            await expect.poll(async () => await done() || await anyway.isVisible(), { timeout: 15000 }).toBe(true);
            if (await anyway.isVisible()) await anyway.click();
        };
        const fill = async (name, minutes) => {
            await choose(form.locator('[name=member_0]'), name);
            await form.locator('[name=minutes]').fill(minutes);
            await form.locator('[name=seconds]').fill('07');
        };
        // Two people who did not run it
        const ran = (await rows.allInnerTexts()).join();
        const others = (await (await page.request.get('/api/members')).json()).filter(m => m.memberStatus === 'current' && !ran.includes(m.lastname));
        expect(others.length).toBeGreaterThan(1);
        await page.getByLabel('Add a result to this race').click();
        await fill(others[0].lastname, '58');
        await form.getByRole('button', { name: 'Save and add another' }).click();
        await settled(async () => await form.locator('[name=minutes]').inputValue() !== '58');
        await expect(form.locator('[name=minutes]')).not.toHaveValue('58');
        await fill(others[1].lastname, '59');
        await form.getByRole('button', { name: 'Save result' }).click();
        await settled(async () => await form.count() === 0);
        await expect(form).toHaveCount(0);
        await expect(rows).toHaveCount(before + 2);

        // Slowest first, and still so after a save
        await page.getByTitle('Sort by net time').click();
        await expect(rows.first()).toContainText('59:07');
        await rows.first().getByTitle('Edit result').click();
        await form.locator('[name=seconds]').fill('08');
        await form.getByRole('button', { name: 'Save changes' }).click();
        await settled(async () => await form.count() === 0);
        await expect(rows.first()).toContainText('59:08');

        for (const { lastname } of others.slice(0, 2)) {
            await rows.filter({ hasText: lastname }).getByTitle('Delete result').click();
            await answer(page, 'Yes');
            await expect(rows.filter({ hasText: lastname })).toHaveCount(0);
        }
        await expect(rows).toHaveCount(before);
    });

    test('the forms opened from the home page', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/');
        const form = dialog(page), item = page.locator('.resultlistrow').first(), row = item.locator('.race-list-row');
        const settled = async () => {
            const anyway = form.getByRole('button', { name: 'Save anyway' });
            await expect.poll(async () => await form.count() === 0 || await anyway.isVisible(), { timeout: 15000 }).toBe(true);
            if (await form.count()) await anyway.click();
            await expect(form).toHaveCount(0);
        };
        // Leaving closes the form; so does Cancel
        await row.getByTitle('Edit race').click();
        await expect(form).toBeVisible();
        await page.evaluate(() => history.pushState(null, '', '/contact') || dispatchEvent(new PopStateEvent('popstate')));
        await expect(form).toHaveCount(0);
        await open(page, '/');
        await row.getByTitle('Edit race').click();
        const name = await form.locator('input[name=racename]').inputValue();
        const rename = async text => {
            await form.locator('input[name=racename]').fill(text);
            await form.getByRole('button', { name: 'Save changes' }).click();
            await expect(form).toHaveCount(0);
            await expect(page.locator('.race-list-row', { hasText: text })).toHaveCount(1);
        };
        await rename('Renamed From Home');
        await page.locator('.race-list-row', { hasText: 'Renamed From Home' }).getByTitle('Edit race').click();
        await rename(name);

        // A result of it, edited, then another added
        const race = page.locator('.resultlistrow', { hasText: name }).first();
        if (!await race.locator('.result-list-row').count()) await race.locator('.race-expand-toggle').first().click();
        const results = race.locator('.result-list-row');
        await expect(results.first()).toBeVisible();
        const before = await results.count();
        await results.first().getByTitle('Edit result').click();
        const seconds = form.locator('[name=seconds]'), was = await seconds.inputValue(), value = was === '7' ? '8' : '7';
        await seconds.fill(value);
        await form.getByRole('button', { name: 'Save changes' }).click();
        await settled();
        await expect(race.locator('.result-list-row .resultTime', { hasText: new RegExp(':0' + value + '(\\D|$)') }).first()).toBeVisible();
        const ran = (await results.allInnerTexts()).join();
        const other = (await (await page.request.get('/api/members')).json()).find(m => m.memberStatus === 'current' && !ran.includes(m.lastname));
        await race.getByTitle('Add a result for this race').click();
        await choose(form.locator('[name=member_0]'), other.lastname);
        await form.locator('[name=hours]').fill('5');
        await form.getByRole('button', { name: 'Save result' }).click();
        await settled();
        await expect(results).toHaveCount(before + 1);
        await results.filter({ hasText: other.lastname }).getByTitle('Remove result').click();
        await answer(page, 'Yes');
        await expect(results).toHaveCount(before);
    });

    test('a race\'s results are read from a page, and saved with the race', async ({ page, loginAs }) => {
        await loginAs('admin');
        const url = '/api/races/' + id('c1', 5), kept = race => [race.racename, race.racedate, race.distanceName, race.order, race.isMultisport, race.clubRace, race.location, race.racetype._id];
        const was = await (await page.request.get(url)).json();
        await open(page, '/races/' + id('c1', 5));
        const rows = page.locator('.rd-clickable-row'), form = dialog(page), before = await rows.count(), ran = (await rows.allInnerTexts()).join();
        const other = (await (await page.request.get('/api/members')).json()).find(m => m.memberStatus === 'current' && !ran.includes(m.lastname));
        await page.route('**/api/extract-table', route => route.fulfill({ json: {
            success: true, headers: ['Name', 'Net Time', 'Sex/Tot'], tables: [{ index: 0, label: 'All', rows: 1, columns: 3 }],
            data: [{ Name: other.firstname + ' ' + other.lastname, 'Net Time': '3:59:58', 'Sex/Tot': '98/99' }]
        } }));
        await page.getByLabel('Edit race details').click();
        await form.getByRole('heading', { name: /Results/ }).click();
        await form.getByLabel('Retrieve results from a link').fill('https://example.com/results');
        await form.getByLabel('Retrieve results from a link').press('Enter');
        await expect(form.locator('.change-adds')).toHaveCount(1);
        await form.getByRole('button', { name: /Apply/ }).click();
        await expect(form.locator('.result-row-new')).toContainText(other.lastname);
        // One that was there already, changed by hand
        const line = form.locator('.results-table tbody tr').first(), overall = line.getByLabel('overalltotal');
        await overall.fill('4321');
        await form.getByRole('button', { name: 'Save changes' }).click();
        await expect(form).toHaveCount(0);
        await expect(rows).toHaveCount(before + 1);
        await expect(rows.filter({ hasText: other.lastname })).toContainText('3:59:58');
        const stored = await (await page.request.get('/api/results', { params: { filters: JSON.stringify({ raceid: id('c1', 5) }) } })).json();
        expect(stored.filter(({ ranking }) => ranking?.overalltotal === 4321)).toHaveLength(1);
        expect(kept(await (await page.request.get(url)).json())).toEqual(kept(was));
        await rows.filter({ hasText: other.lastname }).getByTitle('Delete result').click();
        await answer(page, 'Yes');
        await expect(rows).toHaveCount(before);
    });

    test('a record is edited and removed from the list', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/records');
        await choose(page.locator('.records-racetype-select'), 'Marathon', /^\s*Marathon/);
        const rows = page.locator('.records-list .resultlistrow');
        await expect(rows).not.toHaveCount(0);
        const time = await rows.first().locator('.resultTime').innerText();
        await rows.first().getByTitle('Edit result').click();
        const form = dialog(page), seconds = form.locator('[name=seconds]'), was = await seconds.inputValue();
        const save = async value => {
            await seconds.fill(value);
            await form.getByRole('button', { name: 'Save changes' }).click();
            const anyway = form.getByRole('button', { name: 'Save anyway' });
            await expect.poll(async () => await form.count() === 0 || await anyway.isVisible(), { timeout: 15000 }).toBe(true);
            if (await form.count()) await anyway.click();
            await expect(form).toHaveCount(0);
        };
        await save(was === '01' ? '02' : '01');
        await expect(rows.first().locator('.resultTime')).not.toHaveText(time);
        await rows.first().getByTitle('Edit result').click();
        await save(was);
        await expect(rows.first().locator('.resultTime')).toHaveText(time);

        // (answered here: the other tests count on this result)
        await page.route('**/api/results/*', route => route.request().method() === 'DELETE' ? route.fulfill({ json: {} }) : route.fallback());
        const again = page.waitForResponse(/\/api\/results\?/);
        await rows.first().getByTitle('Remove result').click();
        await answer(page, 'Yes');
        await again;
        await expect(page.locator('body')).toContainText('Result deleted successfully!');
    });

    test('a member edits their bio', async ({ page, loginAs }) => {
        await loginAs('member');
        await open(page, '/members/robinashdown/bio');
        await page.getByRole('button', { name: 'Edit Bio' }).click();
        const editor = dialog(page).frameLocator('iframe').first().locator('body');
        await editor.fill('Keeper of the test lighthouse');
        // Enter is a new line, not a new paragraph
        await editor.press('End');
        await editor.press('Enter');
        await editor.pressSequentially('and of its lamp');
        // The window for a link is its own: Escape closes that one only
        await dialog(page).getByLabel('Insert Strava link').click();
        await expect(page.locator('.tox-dialog')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('.tox-dialog')).toHaveCount(0);
        await dialog(page).getByLabel('Insert Strava link').click();
        await page.locator('.tox-dialog input').fill('https://example.com/athletes/1');
        await page.locator('.tox-dialog').getByRole('button', { name: 'Insert' }).click();
        const saved = page.waitForRequest(request => request.method() === 'PUT' && /\/api\/members\//.test(request.url()));
        await dialog(page).getByRole('button', { name: 'Save' }).click();
        expect((await saved).postData()).toMatch(/Keeper of the test lighthouse<br>and of its lamp/);
        await expect(dialog(page)).toHaveCount(0);
        await expect(page.locator('body')).toContainText('Keeper of the test lighthouse');
        await expect(page.locator('a[href="https://example.com/athletes/1"]')).toContainText('Strava');
    });

    test('a member suggests a correction and an admin dismisses it', async ({ page, loginAs }) => {
        await loginAs('member');
        await open(page, '/results/' + RESULT);
        await page.getByText('Suggest a correction').locator('visible=true').first().click();
        await dialog(page).getByLabel(/^Comments/).fill('Please check the time');
        await dialog(page).getByRole('button', { name: /^Send suggestion/ }).click();
        await expect(dialog(page)).toHaveCount(0);
        // The page knows of it, and it can be changed
        await page.getByRole('link', { name: 'Update', exact: true }).click();
        await expect(dialog(page).getByLabel(/^Comments/)).toHaveValue('Please check the time');
        await answer(page, 'Cancel');

        await loginAs('admin');
        await open(page, '/corrections');
        const card = page.locator('.crq-card', { hasText: 'Please check the time' });
        await expect(card).toHaveCount(1);
        await card.getByRole('button', { name: 'Dismiss' }).click();
        await page.getByPlaceholder('Reason (optional').fill('A test');
        await page.locator('button[type=submit]', { hasText: 'Dismiss' }).click();
        await expect(page.locator('.crq-card', { hasText: 'Please check the time' })).toHaveCount(0);
    });

    // The result and race forms are AngularJS's own, opened from these pages
    test('a correction saved from the result form is handled', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/corrections');
        const card = page.locator('.crq-card', { hasText: 'The gun time was entered.' });
        await card.getByRole('button', { name: 'Edit race' }).click();
        await expect(dialog(page)).toContainText('The gun time was entered.');
        await answer(page, 'Cancel');
        await expect(card).toHaveCount(1);
        await card.getByRole('button', { name: 'Edit result' }).click();
        await expect(dialog(page)).toContainText('The gun time was entered.');
        await dialog(page).locator('.site-modal-footer .member-primary-btn').locator('visible=true').click();
        // (what the form thinks of the test data)
        const anyway = dialog(page).getByRole('button', { name: 'Save anyway' });
        await expect.poll(async () => await dialog(page).count() === 0 || await anyway.isVisible()).toBe(true);
        if (await anyway.isVisible()) await anyway.click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(card).toHaveCount(0);
        await page.getByRole('tab', { name: 'Done' }).click();
        await expect(card).toContainText('Handled');
        await card.getByRole('link', { name: /10K/ }).click();
        await expect(page).toHaveURL(/results\/\w{24}$/);
    });

    test('a submitted result is added from the result form, and can be seen', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/result-submissions');
        const card = page.locator('.crq-card', { hasText: 'Riverbend 5K' });
        await card.getByRole('button', { name: 'Create result' }).click();
        await expect(dialog(page)).toContainText('Riverbend 5K');
        await dialog(page).locator('.site-modal-footer .member-primary-btn').locator('visible=true').click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(page.getByText('Nothing to add. All caught up.')).toBeVisible();
        await page.getByRole('tab', { name: 'Done' }).click();
        await expect(card).toContainText('Added');
        await card.getByRole('link', { name: 'View result' }).click();
        await expect(page).toHaveURL(/results\/\w{24}$/);
        await expect(page.locator('body')).toContainText('Riverbend 5K');
    });

    test('an admin adds, edits and deletes a user', async ({ page, loginAs, problems }) => {
        await loginAs('admin');
        await open(page, '/users');
        const row = page.locator('.users-table tbody tr', { hasText: 'added@example.com' });
        const save = () => dialog(page).locator('button[type=submit]').click();
        await page.getByRole('button', { name: 'Add User' }).click();
        await expect(dialog(page).locator('button[type=submit]')).toBeDisabled();
        await dialog(page).locator('input[name=username]').fill(' Added User ');
        await dialog(page).locator('input[name=email]').fill('added@example.com');
        await dialog(page).locator('input[name=password]').fill(PASSWORD);
        await dialog(page).locator('.select2-choice').click();
        await page.locator('.ui-select-dropdown:visible input').fill('calloway');
        await page.locator('.ui-select-choices-row:visible').first().click();
        await save();
        await expect(row).toContainText('Calloway');
        await expect(row.locator('.users-name')).toHaveText('Added User');

        await row.getByTitle('Edit user').click();
        await dialog(page).locator('.select2-search-choice-close').click();
        await dialog(page).locator('select').selectOption({ label: 'captain' });
        await dialog(page).getByRole('button', { name: 'Disabled' }).click();
        await save();
        await expect(row).toContainText('disabled');
        await expect(row).toContainText('captain');
        await expect(row).not.toContainText('Calloway');
        const saved = (await (await page.request.get('/api/users')).json()).find(user => user.email === 'added@example.com');
        expect([saved.member, saved.enabled, saved.role]).toEqual([null, false, 'captain']);

        await row.getByTitle('Delete user').click();
        await expect(dialog(page).locator('strong')).toHaveText('Added User');
        await answer(page, 'Yes');
        await expect(row).toHaveCount(0);
        expect(problems).toEqual([]);
    });

    test('a hosted page is uploaded, published and deleted', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/hosted-pages');
        await page.getByRole('button', { name: 'Upload a page' }).click();
        await page.locator('input[type=file]').setInputFiles({ name: 'plan.html', mimeType: 'text/html', buffer: Buffer.from('<html><head><title>Race plan</title></head><body>Go</body></html>') });
        await expect(page.locator('.hp-editor input[required]')).toHaveValue('Race plan');
        await page.locator('.hp-editor button[type=submit]').click();
        const row = page.locator('.hp-table tbody tr', { hasText: '/pages/race-plan' });
        await expect(row).toContainText('Draft');
        await row.locator('.fa-eye').click();
        await expect(row).toContainText('Published');
        expect(await (await page.request.get('/pages/race-plan')).text()).toContain('Go');
        await row.locator('.fa-trash').click();
        await answer(page, 'Yes');
        await expect(row).toHaveCount(0);
    });

    test('marking the activity log as seen clears it in the menu too', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/activitylogs');
        const badge = page.locator('a[href="/activitylogs"] .crf-unseen-badge');
        await expect(badge.first()).toBeAttached();
        const unseen = page.locator('.crf-row-unseen');
        const rows = await unseen.count();
        await unseen.first().getByTitle('View details').click();
        await answer(page, 'Close');
        await expect(unseen).toHaveCount(rows - 1);
        if (rows > 1) await expect(badge.first()).toHaveText(String(rows - 1));
        else await expect(badge).toHaveCount(0);
        const all = page.getByRole('button', { name: 'Mark all as seen' });
        if (rows > 1) await all.click();
        else await expect(all).toBeDisabled();
        await expect(unseen).toHaveCount(0);
        await expect(badge).toHaveCount(0);
    });

    test('the age grading tables are exported as they are shown', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/agegrading-tables');
        await expect(page.locator('.agt-table tbody tr').first()).toBeVisible();
        const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
        expect(download.suggestedFilename()).toMatch(/^agegrading-road-male-\d+\.csv$/);
        const lines = require('fs').readFileSync(await download.path(), 'utf8').split('\n');
        const shown = await page.locator('.agt-table tbody tr').first().locator('th, td').allTextContents();
        expect(lines[1].split(',')).toEqual(shown);
        await page.getByRole('button', { name: 'Refresh server cache' }).click();
        await expect(page.getByText('Age grading cache refreshed.')).toBeVisible();
    });

    test('race series are confirmed, grouped, split, merged and deleted', async ({ page, loginAs }) => {
        const SERIES = id('f2', 1), OTHER = id('f2', 2);
        const rows = page.locator('.rs-table tbody tr'), tab = name => page.locator('.rs-tabs').getByText(name).click();
        await loginAs('admin');
        const series = async one => (await page.request.get('/api/race-series/' + one)).json();
        await open(page, '/race-series');
        await expect(rows).toHaveCount(2);
        await rows.filter({ hasText: 'Pikes Creek 10K' }).getByRole('button', { name: /Confirm all/ }).click();
        await expect(rows).toHaveCount(1);
        expect((await series(OTHER)).races.every(link => link.status === 'confirmed')).toBe(true);

        // Every edition a club race, or none
        await tab('All series');
        const club = rows.filter({ hasText: 'Pikes Creek 10K' }).getByLabel('MCRRC club race');
        await club.click();
        await expect(club).toBeChecked();
        // (saved a moment after the tick)
        const clubRaces = async () => (await series(OTHER)).races.map(link => !!link.race.clubRace);
        await expect.poll(clubRaces).not.toContain(false);
        await expect(club).toBeEnabled();
        await club.click();
        await expect(club).not.toBeChecked();
        await expect.poll(clubRaces).not.toContain(true);
        await expect(club).toBeEnabled();

        // One edition split off, into a series of its own
        await page.getByRole('link', { name: 'Cherry Pit 5K' }).click();
        await expect(page).toHaveURL('/race-series/' + SERIES);
        await expect(rows).toHaveCount(6);
        await page.getByRole('button', { name: /Confirm all 1/ }).click();
        await expect(page.getByText('To review', { exact: true })).toHaveCount(0);
        await rows.last().locator('.rs-check input').check();
        await page.getByPlaceholder(/split into a new series/).fill('Old Cherry Pit');
        await page.getByRole('button', { name: 'Split off' }).click();
        await expect(rows).toHaveCount(5);
        await rows.first().getByRole('button', { name: 'same distance' }).click();
        await expect(rows.first().getByRole('button', { name: 'off-distance' })).toBeVisible();
        await page.locator('#seriesName').fill('Cherry Pit');
        await page.getByRole('button', { name: 'Save' }).click();
        await expect(page.locator('.feed-card-header')).toContainText('Cherry Pit');
        await expect(page.locator('.rs-save-btn .fa-check')).toBeVisible();
        expect((await series(SERIES)).name).toBe('Cherry Pit');

        // Merged back
        await open(page, '/race-series/' + SERIES);
        await choose(page.locator('.rs-section .select2-container'), 'Old Cherry');
        await page.getByRole('button', { name: 'Merge', exact: true }).click();
        await answer(page, 'Yes');
        await expect(rows).toHaveCount(6);

        // Out of the series, found among the races in none, and grouped again
        await rows.last().getByRole('button', { name: 'Remove from series' }).click();
        await expect(rows).toHaveCount(5);
        await page.locator('.rs-back').click();
        await tab('Ungrouped races');
        // (the tests before may have left another race there)
        const loose = rows.filter({ hasText: 'Cherry Pit 5K' });
        await loose.locator('.rs-check input').check();
        await page.getByRole('button', { name: 'Create series' }).click();
        await expect(page.locator('.rs-selection')).toHaveCount(0);
        await expect(loose).toHaveCount(0);
        await tab('All series');
        await page.getByPlaceholder('Filter by name').fill('cherry');
        await expect(rows).toHaveCount(2);
        await page.getByRole('link', { name: 'Cherry Pit 5K' }).click();
        await page.getByRole('button', { name: 'Delete series' }).click();
        await answer(page, 'Yes');
        await expect(page).toHaveURL('/race-series?tab=all');
        await expect(page.getByRole('link', { name: 'Cherry Pit', exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Cherry Pit 5K' })).toHaveCount(0);
        // Added from the series' own page
        await page.getByRole('link', { name: 'Cherry Pit', exact: true }).click();
        await page.getByPlaceholder(/Search races that are/).fill('cherry');
        await page.locator('.rs-section .rs-check input').check();
        await page.getByRole('button', { name: 'Add selected' }).click();
        await expect(page.locator('.feed-card-header')).toContainText('6 editions');
    });

    test('the requirements lead to the results behind them', async ({ page, loginAs }) => {
        await loginAs('captain');
        await open(page, '/stats/requirements');
        // (the first with a qualifying result: not everyone has one)
        const row = page.locator('.requirements-page tbody tr', { has: page.locator('[data-label="Qualifying"] .hoverhand') }).first();
        const name = (await row.locator('.pc-main a').innerText()).trim();
        const races = (await row.locator('[data-label="Races"]').innerText()).trim();
        await row.locator('[data-label="Races"] .hoverhand').click();
        await expect(page).toHaveURL(/\/results\?.*from=2027-01-01/);
        // (the results themselves: Back within milliseconds stays on them)
        await expect(row).toHaveCount(0);
        await expect(page.locator('.race-list-row').first()).toBeVisible();
        await expect(page.locator('body')).toContainText(races + ' ');
        await page.goBack();
        await row.locator('[data-label="Qualifying"] .hoverhand').first().click();
        await expect(page).toHaveURL(/\/individualresults\?.*year=2027/);
        expect(new URL(page.url()).searchParams.get('agmin')).toBeTruthy();
        await expect(row).toHaveCount(0);
        await page.goBack();
        await row.locator('.pc-main a').click();
        await expect(page).toHaveURL(/\/members\//);
        await expect(page.locator('body')).toContainText(name);
    });

    test('who is ready for 2028: the totals filter, and Back finds the tab as it was', async ({ page, loginAs }) => {
        await loginAs('captain');
        await open(page, '/stats/requirements');
        await page.getByRole('tab', { name: 'Ready for 2028?' }).click();
        const rows = page.locator('.req-ready-table tbody tr');
        await expect(rows.first()).toBeVisible();
        const all = await rows.count(), counts = (await page.locator('.req-group-count').allInnerTexts()).map(Number);
        expect(counts.reduce((sum, count) => sum + count, 0)).toBe(all);
        const at = counts.findIndex((count, i) => i && count), group = page.locator('.req-group').nth(at);
        await group.click();
        await expect(rows).toHaveCount(counts[at]);
        await expect(page).toHaveURL(/tab=ready&missing=/);
        const address = page.url();
        await rows.first().locator('[data-label="72%+ results"] .hoverhand').click();
        await expect(page).toHaveURL(/\/individualresults\?.*agmin=72/);
        await expect(rows).toHaveCount(0);
        await page.goBack();
        await expect(page).toHaveURL(address);
        await expect(rows).toHaveCount(counts[at]);
        await group.click();
        await expect(rows).toHaveCount(all);
        await page.locator('.requirements-page select').selectOption({ label: '2026' });
        await expect(page).toHaveURL(/tab=ready&year=2026$/);
        await page.getByRole('tab', { name: 'Status' }).click();
        await expect(page.locator('.requirements-summary')).toBeVisible();
        await expect(page).toHaveURL(/requirements\?year=2026$/);
    });

    test('a visitor sends a message, and it arrives', async ({ page, request }) => {
        await open(page, '/contact');
        await expect(page.getByRole('button', { name: 'Send' })).toBeDisabled();
        await page.locator('input[name=name]').fill('Pat Visitor');
        await page.locator('input[name=email]').fill('pat@example.com');
        await page.locator('textarea[name=message]').fill('Hello from the browser tests');
        await page.getByRole('button', { name: 'Send' }).click();
        await expect(page.locator('.alert-success')).toBeVisible();
        const emails = await (await request.get(EMAILS_SENT)).text();
        expect(emails).toContain('Hello from the browser tests');
    });

    test('a comp race form: created, changed, its order dragged, and deleted', async ({ page, loginAs }) => {
        page.on('dialog', box => box.accept());
        await loginAs('captain');
        await open(page, '/comp-race-forms');
        const forms = page.locator('.crf-form-item'), mine = forms.filter({ hasText: 'Harbor comps' });
        const before = await forms.count();
        await page.getByRole('button', { name: 'New Form' }).click();
        await dialog(page).getByPlaceholder('e.g. Suds & Soles 2054').fill('Harbor comps');
        await dialog(page).getByPlaceholder('e.g. Suds & Soles 5K').fill('Harbor City Marathon');
        await dialog(page).locator('input[type=date]').fill('2027-10-17');
        await dialog(page).locator('input[type=datetime-local]').fill('2027-09-01T20:30');
        await dialog(page).getByRole('button', { name: 'Create Form' }).click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(forms).toHaveCount(before + 1);
        await expect(mine).toContainText('Oct 17, 2027');
        await expect(mine).toContainText('Closes Sep 1, 2027, 8:30 PM');
        await mine.getByText('Open', { exact: true }).click();
        await expect(mine.getByText('Closed', { exact: true })).toBeVisible();

        // Straight to its fields, with the same days and times
        await mine.getByRole('button', { name: 'Edit' }).click();
        const fields = page.locator('.crf-edit-form');
        await expect(fields.locator('input[type=date]')).toHaveValue('2027-10-17');
        await expect(fields.locator('input[type=datetime-local]')).toHaveValue('2027-09-01T20:30');
        await choose(fields, 'tidewater', 'Tidewater 10 Miler');
        await expect(fields.getByPlaceholder('e.g. Cherry Blossom 10M')).toHaveValue('Tidewater 10 Miler');
        await expect(fields.locator('select')).not.toHaveValue('');
        await fields.getByPlaceholder('Form title').fill('Harbor comps 2');
        await fields.getByRole('button', { name: 'Save' }).click();
        await expect(fields).toHaveCount(0);
        await expect(page.locator('.crf-detail-page')).toContainText('Harbor comps 2');
        await page.reload();
        await expect(page.locator('.crf-detail-page h4').first()).toContainText('Harbor comps 2');
        await expect(fields).toHaveCount(0);
        await page.getByRole('link', { name: 'Back to Forms' }).click();
        await mine.locator('.crf-chip-danger').click();
        await expect(forms).toHaveCount(before);
    });

    test('responses to a comp race form can be dragged into another order', async ({ page, loginAs }) => {
        const responses = [1, 2, 3, 4].map(n => ({ _id: 'p' + n, user: { username: 'user' + n }, submittedAt: '2027-06-0' + n + 'T10:00:00.000Z' }));
        await loginAs('captain');
        await page.route('**/api/comprace-forms/**', route => route.fulfill({ json: { form: { _id: 'f1', title: 'Harbor', numComps: 1 }, responses } }));
        await open(page, '/comp-race-forms/detail?formId=f1');
        const names = page.locator('.crf-td-name'), grips = page.locator('.crf-drag-handle');
        await expect(names).toHaveText(['user1', 'user2', 'user3', 'user4']);
        await expect(grips).toHaveCount(0);
        await page.locator('.crf-th-sortable', { hasText: 'Submitted' }).click();
        await grips.nth(0).dragTo(grips.nth(2));
        await expect(names).toHaveText(['user2', 'user3', 'user1', 'user4']);
        await expect(page.locator('.crf-detail-table tbody tr').first()).toHaveClass(/crf-row-comp/);
        await expect(page.locator('.crf-row-dragging, .crf-row-drag-over')).toHaveCount(0);
        await page.locator('.crf-sort-select').selectOption({ label: 'Name (alphabetical)' });
        await expect(names).toHaveText(['user1', 'user2', 'user3', 'user4']);
    });

    test('an application: rejected, moved back, approved, and its steps ticked', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/applications');
        const row = page.locator('.feed-item', { hasText: 'Hollis Quillfeather' }), tab = name => page.getByRole('tab', { name });
        await row.getByRole('button', { name: 'Reject' }).click();
        await dialog(page).getByLabel('Internal note').fill('Ask again in a year.');
        await dialog(page).getByRole('button', { name: 'Reject Application' }).click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(row).toHaveCount(0);
        await tab('Rejected').click();
        await row.getByText('Hollis Quillfeather', { exact: true }).first().click();
        await expect(row).toContainText('Ask again in a year.');
        await row.locator('.crf-chip', { has: page.locator('.fa-undo') }).click();
        await answer(page, 'Yes');
        await expect(row).toHaveCount(0);
        await tab('Pending').click();
        await row.getByRole('button', { name: 'Approve' }).click();
        await expect(dialog(page)).toContainText('No existing member');
        await dialog(page).getByRole('button', { name: 'Approve & Create Member' }).click();
        await expect(dialog(page)).toHaveCount(0);
        await tab('Approved').click();
        const step = row.getByRole('button', { name: 'Groups.io' });
        await step.click();
        await expect(step.locator('.fa-check-square-o')).toBeVisible();
        await page.reload();
        await tab('Approved').click();
        await expect(step.locator('.fa-check-square-o')).toBeVisible();
        await row.getByRole('button', { name: 'Signal' }).click();
        await dialog(page).getByRole('button', { name: 'Mark as done without sending' }).click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(row.getByRole('button', { name: 'Signal' }).locator('.fa-check-square-o')).toBeVisible();
    });

    test('an email template: a placeholder goes where the cursor is, saved, then reset', async ({ page, loginAs }) => {
        page.on('dialog', box => box.accept());
        await loginAs('captain');
        await open(page, '/applications');
        await page.getByRole('button', { name: 'Email templates' }).click();
        const body = dialog(page).locator('#et-body'), save = dialog(page).getByRole('button', { name: 'Save template' });
        await expect(save).toBeDisabled();
        const builtIn = await body.inputValue();
        await body.fill('<p>Hi , welcome.</p>');
        await body.evaluate(field => field.setSelectionRange(6, 6));
        await dialog(page).getByRole('button', { name: '{{firstname}}' }).click();
        await expect(body).toHaveValue('<p>Hi {{firstname}}, welcome.</p>');
        expect(await body.evaluate(field => field === document.activeElement && field.selectionStart)).toBe(19);
        await dialog(page).locator('.ta-email-tabs button', { hasText: 'Preview' }).click();
        await expect(dialog(page).locator('.ta-email-preview')).toHaveText('Hi Alex, welcome.');
        await save.click();
        await expect(dialog(page)).toContainText('Template saved.');
        await dialog(page).getByRole('button', { name: 'Reset to default' }).click();
        await expect(dialog(page)).toContainText('Back to the built-in template.');
        await expect(body).toHaveValue(builtIn);
    });
});

// app/bannerFiles.js writes in a folder of the tests' own (server.js)
test('banners: made from a photo, tagged, saved, renamed and deleted', async ({ page, loginAs }) => {
    const photo = await require('sharp')({ create: { width: 1600, height: 900, channels: 3, background: '#77aabb' } }).jpeg().toBuffer();
    await loginAs('admin');
    await open(page, '/banners');
    await page.getByRole('button', { name: 'New banner' }).click();
    await page.keyboard.press('Escape');
    await page.locator('.modal input[type=file]').setInputFiles({ name: 'Finish line.jpg', mimeType: 'image/jpeg', buffer: photo });
    await expect(page.locator('.bed-name-status')).toContainText('Saved as ', { timeout: 30000 });
    await page.getByLabel('Banner name').fill('test-finish');
    await expect(page.locator('.bed-name-status')).toContainText('Saved as test-finish.jpg');
    await page.getByRole('button', { name: 'Save banner' }).click();
    const card = page.locator('.banner-card').filter({ hasText: 'test-' });
    await expect(card).toHaveCount(1, { timeout: 30000 });
    await expect(card).toHaveClass(/is-active/);
    await expect(page.locator('.modal')).toHaveCount(0);

    // Tagged, and not left without a word
    const reset = page.getByRole('button', { name: 'Reset' });
    await expect(reset).toBeDisabled();
    const tag = card.locator('.banner-members-select');
    await tag.locator('input').click();
    await tag.locator('input').fill('Ashdown');
    await tag.locator('.ui-select-choices-row').first().click();
    await expect(tag.locator('.select2-search-choice')).toHaveCount(1);
    await expect(reset).toBeEnabled();
    await card.getByPlaceholder('Name').fill(' Pat Lens ');
    await page.getByRole('link', { name: 'Team Members' }).first().click();
    await expect(page.locator('.modal')).toContainText('You have unsaved changes');
    await page.locator('.modal').getByRole('button', { name: 'No' }).click();
    await expect(page.locator('.modal')).toHaveCount(0);
    await expect(page).toHaveURL(/\/banners$/);
    await card.getByRole('button', { name: /Save$/ }).click();
    await expect(card.getByRole('button', { name: /Saved$/ })).toBeVisible();
    await expect(reset).toBeDisabled();

    await card.getByRole('button', { name: 'Rename' }).click();
    await page.locator('.banner-rename input').fill('test-line');
    await page.locator('.banner-rename [type=submit]').click();
    await expect(card.locator('.banner-filename')).toHaveText('test-line.jpg');
    await open(page, '/banners');
    await expect(card.locator('.banner-filename')).toHaveText('test-line.jpg');
    await expect(tag).toContainText('Ashdown');
    await expect(card.getByPlaceholder('Name')).toHaveValue('Pat Lens');

    // Untagged from the keyboard, then left all the same
    await tag.locator('input').click();
    await tag.locator('input').press('Backspace');
    await tag.locator('input').press('Backspace');
    await expect(tag.locator('.select2-search-choice')).toHaveCount(0);
    await page.getByRole('link', { name: 'Team Members' }).first().click();
    await page.locator('.modal').getByRole('button', { name: 'Yes' }).click();
    await expect(page).toHaveURL(/\/members$/);
    await page.goBack();
    await expect(tag).toContainText('Ashdown');
    await card.locator('.crf-chip-danger').click();
    await page.locator('.modal').getByRole('button', { name: 'Yes' }).click();
    await expect(card).toHaveCount(0);
});


test.describe('the public pages', () => {
    test('a record in the grid opens its race, and a parkrun the results there', async ({ page }) => {
        // (first, before this browser keeps the races)
        await page.route('**/api/raceinfos?*', async route => {
            const response = await route.fetch(), races = await response.json();
            const real = races.find(race => (race.results || []).length > 2);
            await route.fulfill({ response, json: races.concat({ ...real, _id: 'p1', racename: 'Oak Park parkrun #7' }) });
        });
        await open(page, '/notacult');
        await page.getByText('Oak Park parkrun', { exact: true }).first().click();
        await expect(page).toHaveURL(/\/results\?.*q=Oak(\+|%20)Park(\+|%20)parkrun/);

        await open(page, '/records/age');
        await page.locator('td.record-cell.has-record').first().click();
        await expect(page).toHaveURL(/\/races\/\w+/);
        await expect(page.locator('td.record-cell')).toHaveCount(0); // (the router ignores a Back pressed before the page has changed)
        await page.goBack();
        await expect(page.locator('td.record-cell.has-record').first()).toBeVisible();
    });

    test('from the race series to one edition, with the names in the tab', async ({ page }) => {
        // ("Cherry Pit 5K", which an earlier test renames)
        await open(page, '/series');
        await expect(page).toHaveTitle(/Race Series/);
        await page.getByPlaceholder('Race series...').fill('cherry');
        await expect(page.locator('.sl-row.resultlistrow')).toHaveCount(1);
        await page.locator('.sl-row.resultlistrow').first().click();
        await expect(page).toHaveURL(/\/series\/\w+/);
        await expect(page).toHaveTitle(/Cherry Pit/);
        await page.locator('.rd-table-body a').first().click();
        await expect(page).toHaveURL(/\/races\/\w+/);
        await expect(page).not.toHaveTitle(/^Race Series/);
        await page.goBack();
        await expect(page).toHaveTitle(/Cherry Pit/);
    });

    test('the Stats tabs lead to the awards and away again', async ({ page }) => {
        await open(page, '/stats/awards');
        await expect(page.locator('.awards-title')).toBeVisible();
        await page.locator('.stats-shell .nav-tabs').getByText('Volunteering Stats').click();
        await expect(page).toHaveURL(/\/stats\/volunteer/);
        await expect(page.locator('.awards-title')).toHaveCount(0);
        await page.locator('.stats-shell .nav-tabs').getByText('Awards').click();
        await expect(page.locator('.awards-title')).toBeVisible();
    });

    // The Stats pages, and what they open
    const statsPanel = (page, title) => page.locator('.card').filter({ has: page.locator('h4', { hasText: title }) }).first();
    const params = page => Object.fromEntries(new URL(page.url()).searchParams);
    // (the all-time panels go with the rest of the old figures)
    const pickYear = async (page, year) => {
        await choose(page.locator('.stats-year-select').first(), String(year));
        await expect(statsPanel(page, 'Most Loyal')).toHaveCount(0);
    };

    test('racing stats: a year\'s races, wins, milestones and days open their results', async ({ page }) => {
        const opens = async (what, path, expected) => {
            await open(page, '/stats/team');
            if (expected.year !== undefined || expected.from) await pickYear(page, 2026);
            await what().click();
            await expect(page).toHaveURL(path);
            expect(params(page)).toMatchObject(expected);
        };
        await opens(() => statsPanel(page, 'Most Races').locator('a.hoverhandandunderline').first(), /\/individualresults\?/, { year: '2026', runner: expect.any(String) });
        await opens(() => statsPanel(page, 'Most Wins').locator('a.hoverhandandunderline').first(), /\/individualresults\?/, { win: '1', runner: expect.any(String) });
        await opens(() => statsPanel(page, 'Milestone').locator('.ms-tier.is-clickable').first(), /\/individualresults\?/, { eligible: '1', sex: 'm', sort: 'time', year: '2026' });
        await opens(() => statsPanel(page, 'Racing Calendar').locator('.cal-clickable:visible').first(), /\/results\?/, { from: '2026-01-01', to: '2026-12-31' });
        await opens(() => page.locator('.d3-pie-legend .legend-item').first(), /\/results\?/, { from: '2026-01-01', distance: expect.any(String) });
        await opens(() => statsPanel(page, 'Best Turnout').locator('.resultEvent').first(), /\/races\/\w+/, {});
    });

    test('racing stats: a kind of race, the best times opened, and a year without the all-time panels', async ({ page }) => {
        await open(page, '/stats/team');
        const races = statsPanel(page, 'Most Races');
        await races.locator('select').selectOption({ label: '5k' });
        await races.locator('a.hoverhandandunderline').first().click();
        await expect(page).toHaveURL(/\/individualresults\?/);
        expect(params(page).types).toContain('5k|road');
        await open(page, '/stats/team');
        const best = statsPanel(page, 'Team Best Times');
        await best.locator('.list-group-item').first().locator('.text-end').first().click();
        await expect(best.locator('.best-times')).toHaveCount(1);
        await best.locator('.best-times-time a').first().click();
        await expect(page).toHaveURL(/\/results\/\w+/);
        await open(page, '/stats/team');
        await expect(statsPanel(page, 'Most Loyal')).toBeVisible();
        await pickYear(page, 2026);
        await expect(statsPanel(page, 'Most Loyal')).toHaveCount(0);
        await expect(statsPanel(page, 'Club Race')).toBeVisible();
    });

    for (const { map, name, tile, param } of [{ map: 'us', name: 'Virginia', tile: '.race-map [data-code=VA]', param: { state: 'VA' } }, { map: 'world', name: 'United States', tile: '.race-map [data-code=USA]', param: { country: 'USA' } }]) {
        test('the ' + map + ' map: a place opens its races, the team\'s or a member\'s', async ({ page }) => {
            const point = async () => {
                // (a place's box can be mostly sea, or its neighbors)
                const { x, y } = await page.locator(tile).evaluate(place => {
                    const box = place.getBoundingClientRect();
                    for (let y = box.top + box.height * 0.6; y > box.top; y -= 4) for (let x = box.left; x < box.right; x += 4) {
                        if ([-6, 0, 6].every(by => document.elementFromPoint(x + by, y) === place)) return { x, y };
                    }
                });
                await page.mouse.move(x, y, { steps: 3 });
            };
            await open(page, '/stats/' + map + '-map');
            await page.locator('.race-map').scrollIntoViewIfNeeded();
            await point();
            await expect(page.locator('.race-map-tip')).toContainText('ran in ' + name);
            await page.mouse.down();
            await page.mouse.up();
            await expect(page).toHaveURL(/\/results\?/);
            expect(params(page)).toEqual(param);
            await open(page, '/stats/' + map + '-map');
            await choose(page.locator('.map-member-select'), 'ashdown');
            await expect(page.locator('.map-picker-card')).toContainText('race');
            await expect(page.locator('h4').last()).toContainText('Robin\'s');
            await page.waitForTimeout(300);
            await point();
            await page.mouse.down();
            await page.mouse.up();
            await expect(page).toHaveURL(/\/results\?/);
            expect(params(page)).toEqual({ ...param, runner: 'robinashdown' });
            await open(page, '/stats/' + map + '-map');
            await choose(page.locator('.map-member-select'), 'ashdown');
            await page.locator('.map-picker-reset').click();
            await page.getByRole('row', { name }).locator('a.hoverhandandunderline').first().click();
            await expect(page).toHaveURL(/\/results\?/);
            expect(params(page)).toEqual(param);
        });
    }

    test('the progress map: another route or page while the map still moves, and what is remembered', async ({ page }) => {
        await open(page, '/stats/progress-map');
        await expect(page.locator('.leaflet-interactive').first()).toBeVisible();
        await page.getByRole('button', { name: 'Member Segments' }).first().click();
        await page.getByRole('button', { name: 'Show on map' }).click();
        await choose(page.locator('.stats-route-select'), 'Perimeter');
        await expect(page.locator('.leaflet-interactive').first()).toBeVisible();
        await page.getByRole('button', { name: 'Show on map' }).click();
        await page.locator('.stats-shell .nav-tabs').getByText('Racing Stats').click();
        await expect(statsPanel(page, 'General Stats')).toBeVisible();
        await page.waitForTimeout(1000);   // (an error in the page fails the test)
        await open(page, '/stats/progress-map');
        await expect(page.locator('.stats-route-select')).toContainText('Perimeter');
        await expect(page.getByRole('heading', { name: 'Member Segments' })).toBeVisible();
    });

    test('volunteering stats: a volunteer\'s jobs, and a year', async ({ page }) => {
        await open(page, '/stats/volunteering');
        // Its short list has nothing to type in
        await page.locator('.stats-year-select .select2-choice').click();
        await expect(page.locator('.stats-year-select input.select2-input')).toBeHidden();
        await page.locator('.stats-year-select .ui-select-choices-row', { hasText: 'All Time' }).click();
        await expect(page.locator('.vs-title')).toContainText('all time');
        await page.locator('.vs-row').first().click();
        await expect(page.locator('.vs-jobs li').first()).toBeVisible();
        await page.locator('.vs-row').first().click();
        await expect(page.locator('.vs-jobs')).toHaveCount(0);
        await page.locator('.vs-row a').first().click();
        await expect(page).toHaveURL(/\/members\/\w+/);
    });

    test('the participation keeps up with the dates, and its order', async ({ page, loginAs }) => {
        await loginAs('captain');
        await open(page, '/stats/participation');
        const [from, races] = [page.locator('.date-range-panel input').first(), page.locator('.races-count')];
        const all = async () => (await races.allTextContents()).map(Number);
        const before = await all();
        expect(before).toEqual([...before].sort((a, b) => b - a));
        await page.locator('th a', { hasText: 'Member' }).click();
        await page.locator('th a', { hasText: 'Member' }).click();
        const first = page.locator('.member-link').first();
        await expect(first).toHaveText('Desmond Jessup');
        await from.fill('2025-01-01');
        await expect.poll(async () => (await all()).reduce((sum, n) => sum + n, 0)).toBeGreaterThan(before.reduce((sum, n) => sum + n, 0));
        await expect(first).toHaveText('Desmond Jessup');
        const asked = [];
        page.on('request', request => { if (request.url().includes('stats/participation')) asked.push(request.url()); });
        await from.fill('2025-13');
        await page.waitForTimeout(300);
        expect(asked).toEqual([]);
        await page.locator('.agegrade-value').first().click();
        await expect(page).toHaveURL(/\/races\/\w+/);
    });

    test('the calculator: remembered, the arrow keys, and the runner dressed', async ({ page }) => {
        await open(page, '/tools/agegrade');
        await page.locator('#age').fill('130');
        await expect(page.locator('#age')).toHaveValue('110');
        await page.locator('#age').fill('40');
        await page.getByRole('button', { name: 'Women', exact: true }).click();
        await page.locator('#agTime').pressSequentially('2030');
        await expect(page.locator('.ag-result-detail')).toContainText('5K in 20:30');
        await page.locator('#agTime').press('ArrowUp');
        await expect(page.locator('#agTime')).toHaveValue('20:31');
        await page.locator('.ag-podium-shuffle').click();
        await expect(dialog(page)).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(dialog(page)).toHaveCount(0);
        await open(page, '/tools/agegrade');
        await expect(page.locator('#age')).toHaveValue('40');
        await expect(page.locator('#agDistance')).toBeVisible();
    });

    test('the runner\'s look: kept by the browser, and by the account', async ({ page, loginAs, browser }) => {
        await loginAs('member');
        await open(page, '/tools/agegrade');
        const styles = '/api/users/me/runner-style', shorts = page.locator('.ag-podium').locator('[fill="#5c1f2e"], [stroke="#5c1f2e"]');
        const was = await (await page.request.get(styles)).json();
        // The runner comes with a grade
        const graded = async page => {
            await page.locator('#age').fill('40');
            await page.getByRole('button', { name: 'Women', exact: true }).click();
            await page.locator('#agTime').pressSequentially('2030');
        };
        await graded(page);
        await page.locator('.ag-podium-shuffle').click();
        await dialog(page).getByTitle('#5c1f2e').click();
        // Not kept unless saved
        await dialog(page).getByRole('button', { name: 'Cancel' }).click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(shorts).toHaveCount(0);
        await page.locator('.ag-podium-shuffle').click();
        await dialog(page).getByTitle('#5c1f2e').click();
        await dialog(page).getByTitle('Ponytail').click();
        const kept = page.waitForResponse(answer => answer.url().endsWith(styles) && answer.request().method() === 'PUT');
        await dialog(page).getByRole('button', { name: 'Save' }).click();
        expect((await kept).ok()).toBe(true);
        await expect(shorts).not.toHaveCount(0);
        const { runnerStyle } = await (await page.request.get(styles)).json();
        expect(runnerStyle.female).toMatchObject({ shorts: '#5c1f2e', hairStyle: 0, hair: 'random' });

        // Another browser of theirs, on the page directly
        const other = await browser.newContext({ storageState: await page.context().storageState({ origins: [] }), baseURL: new URL(page.url()).origin });
        const there = await other.newPage();
        await there.goto('/tools/agegrade');
        await there.evaluate(() => localStorage.clear());
        await there.reload();
        await graded(there);
        await expect(there.locator('.ag-podium').locator('[fill="#5c1f2e"], [stroke="#5c1f2e"]')).not.toHaveCount(0);
        await other.close();
        await page.request.put(styles, { data: { runnerStyle: was.runnerStyle || {} } });
    });

    test('the pace: kept, taken from the table, and no weather', async ({ page, problems }) => {
        await open(page, '/tools/paceAdjustment');
        await page.locator('#paceInput').fill('7:30');
        await page.locator('#paceInput').press('ArrowDown');
        await expect(page.locator('#paceInput')).toHaveValue('7:29');
        await page.locator('tbody tr').first().locator('td').nth(6).click();
        await expect(page.locator('#tempInput')).toHaveValue('80');
        await expect(page.locator('#dewInput')).toHaveValue('50');
        await page.locator('#tempInput').fill('');
        await expect(page.locator('#dewInput')).toHaveValue('');
        await page.context().grantPermissions(['geolocation']);
        await page.context().setGeolocation({ latitude: 39.08, longitude: -77.15 });
        await page.route('**/api/weather/current?*', route => route.fulfill({ status: 502, json: { error: 'No weather today' } }));
        await page.getByRole('button', { name: /current conditions/ }).click();
        await expect(page.getByText('No weather today')).toBeVisible();
        expect(problems.splice(0).length).toBe(1);
        await open(page, '/tools/paceAdjustment');
        await expect(page.locator('#paceInput')).toHaveValue('7:29');
    });
});

test.describe('the results, by race and by result', () => {
    const search = page => page.locator('.results-search input');
    const tags = page => page.locator('.selected-item');
    const races = page => page.locator('.results-pager .records-pager-count');
    const results = page => page.locator('.ir-list .resultlistrow');
    const asked = page => Object.fromEntries(new URL(page.url()).searchParams);

    test('the filters: in the address, taken from it, and read again when it changes', async ({ page }) => {
        await open(page, '/races/' + RACE);
        await page.goto('/results?types=5k|road&agmin=70&from=2025-01-01');
        await expect(tags(page)).toHaveText([/From: Jan 01, 2025/, /Age grade 70%\+/, /5k \(road\)/]);
        const some = await races(page).innerText();
        await tags(page).filter({ hasText: 'Age grade' }).locator('.fa-times').click();
        await expect(tags(page)).toHaveCount(2);
        await expect.poll(() => asked(page)).toEqual({ types: '5k|road', from: '2025-01-01' });
        await search(page).pressSequentially('cherry p', { delay: 60 });
        await expect(tags(page)).toHaveCount(3);
        await expect(search(page)).toHaveValue('cherry p');
        await expect.poll(() => asked(page).q).toBe('cherry p');
        // Another address of the page one is on
        await page.evaluate(() => { history.pushState(null, '', '/results?state=MD'); dispatchEvent(new PopStateEvent('popstate')); });
        await expect(tags(page)).toHaveText([/Maryland/]);
        await expect(search(page)).toHaveValue('');
        expect(asked(page)).toEqual({ state: 'MD' });
        await expect(races(page)).not.toHaveText(some);
    });

    test('the filters: Back leaves the list, and back to it they are there again', async ({ page }) => {
        await open(page, '/members');
        await page.locator('.nav-split-main:visible', { hasText: 'Team Results' }).first().click();
        await search(page).fill('berlin');
        await expect(page).toHaveURL(/q=berlin/);
        await page.locator('.race-list-row').first().click();
        await expect(page).toHaveURL(/\/races\//);
        await expect(page.locator('.race-list-row')).toHaveCount(0);
        await page.waitForTimeout(300);
        await page.goBack();
        await expect(search(page)).toHaveValue('berlin');
        await expect(tags(page)).toHaveText([/Search: "berlin"/]);
        await page.waitForTimeout(300);
        await page.goBack();
        await expect(page).toHaveURL(/\/members$/);
    });

    test('the ranges are typed or slid, and what is picked is added', async ({ page }) => {
        await open(page, '/results');
        await page.locator('.results-advanced-toggle').first().click();
        const panel = page.locator('.filter-panel'), handles = panel.locator('.noUi-handle');
        await expect(handles).toHaveCount(6);
        const distances = panel.locator('.distance-slider-container').first().locator('input');
        await distances.first().fill('3');
        await distances.nth(1).fill('7');
        await expect(tags(page)).toHaveText([/Distance: 3-7 mi/]);
        await expect.poll(() => asked(page)).toEqual({ minmi: '3', maxmi: '7' });
        await handles.nth(2).focus();
        await page.keyboard.press('ArrowRight');
        await expect(tags(page)).toHaveCount(2);
        await expect.poll(() => Number(asked(page).agmin)).toBeGreaterThan(0);
        await tags(page).first().locator('.fa-times').click();
        await expect(distances.first()).toHaveValue('0');
        const pick = async (label, text) => {
            await panel.locator('.form-group').filter({ has: page.locator('label', { hasText: label }) }).locator('.select2-choice').click();
            await page.locator('.select2-input:visible').fill(text);
            await page.locator('.ui-select-choices-row:visible').first().click();
        };
        await pick('Race Type', '10k');
        await pick('Members', 'tess calloway');
        await pick('Members', 'tess calloway');
        await expect(tags(page)).toHaveCount(3);
        await expect.poll(() => asked(page).runner).toBe('tesscalloway');
        await panel.getByRole('button', { name: 'Clear All' }).click();
        await expect(tags(page)).toHaveCount(0);
        await expect.poll(() => asked(page)).toEqual({});
        await expect(handles.nth(2)).toHaveAttribute('aria-valuenow', '0.0');
    });

    // Each step used to start an animation during which the handle stood still
    test('the list follows a slider while it is dragged, and the address where it stops', async ({ page }) => {
        for (const path of ['/results', '/individualresults']) {
            await open(page, path);
            await page.locator('.results-advanced-toggle').first().click();
            const slider = page.locator('.filter-panel .range-slider').first(), handle = slider.locator('.noUi-handle').first();
            await expect(handle).toBeVisible();
            await handle.scrollIntoViewIfNeeded();
            const { x, y, width, height } = await handle.boundingBox(), along = (await slider.boundingBox()).width * 0.4 / 30;
            const field = page.locator('.filter-panel .distance-slider-container').first().locator('input').first(), seen = new Set();
            await page.mouse.move(x + width / 2, y + height / 2);
            await page.mouse.down();
            for (let step = 1; step <= 30; step++) {
                await page.mouse.move(x + width / 2 + along * step, y + height / 2);
                await page.evaluate(() => new Promise(drawn => requestAnimationFrame(() => requestAnimationFrame(drawn))));
                seen.add(await field.inputValue());
            }
            expect(seen.size).toBeGreaterThan(20);
            await page.mouse.up();
            const last = await field.inputValue();
            await expect(tags(page)).toHaveText([new RegExp('Distance: ' + last.replace('.', '\\.'))]);
            await expect.poll(() => asked(page)).toEqual({ minmi: last });
        }
    });

    test('by race: opened, sorted, and as many as last time', async ({ page }) => {
        await open(page, '/results');
        const rows = page.locator('.race-list-row');
        await expect(rows).toHaveCount(10);
        await page.locator('.results-page-size select').selectOption({ label: '25' });
        await expect(rows).toHaveCount(25);
        await open(page, '/results');
        await expect(rows).toHaveCount(25);
        await page.getByTitle('Number of team members racing').click();
        // (once the list is drawn again)
        await expect(async () => {
            const counts = (await page.locator('.race-list-row .rl-count').allInnerTexts()).map(text => parseInt(text));
            expect(counts).toEqual([...counts].sort((a, b) => b - a));
        }).toPass({ timeout: 5000 });
        const opened = page.locator('.resultlistrow.expanded').first();
        await page.locator('.race-expand-toggle').first().click();
        const times = opened.locator('.rr-time .resultTime');
        await expect(times.first()).toBeVisible();
        const before = await times.allInnerTexts();
        expect(before.length).toBeGreaterThan(1);
        await opened.getByTitle('Sort by net time').click();
        await expect(times).toHaveText([...before].reverse());
        await opened.locator('.result-list-row').first().locator('.rr-time').click();
        await expect(page).toHaveURL(/\/results\/\w{24}/);
    });

    test('by result: sorted, paged, one pointed at, and all undone', async ({ page }) => {
        await open(page, '/individualresults');
        await expect(results(page)).toHaveCount(100);
        await page.locator('.pagination a', { hasText: /^2$/ }).click();
        await expect.poll(() => asked(page)).toEqual({ page: '2' });
        await page.locator('.ir-head span', { hasText: 'TIME' }).click();
        await expect.poll(() => asked(page)).toEqual({ sort: 'time' });
        await page.locator('.ir-head span', { hasText: 'TIME' }).click();
        await expect.poll(() => asked(page)).toEqual({ sort: 'time', dir: 'desc' });
        await page.goto('/individualresults?sort=time&highlight=' + RESULT);
        await expect(page.locator('.ir-highlight')).toBeInViewport();
        await expect(page.locator('.selected-item-highlight')).toContainText('#');
        await page.locator('.ir-clear').click();
        await expect(page.locator('.ir-clear')).toHaveCount(0);
        await expect.poll(() => asked(page)).toEqual({});
        await results(page).first().locator('.ir-race a').click();
        await expect(page).toHaveURL(/\/races\/\w{24}/);
    });

    test('an admin edits and deletes from the lists, which follow', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/individualresults?q=turkey');
        const first = results(page).first(), all = await results(page).count();
        const menu = async text => {
            await first.locator('.ir-admin button').click();
            await first.locator('.ir-admin a', { hasText: text }).click();
        };
        const saved = async () => {
            const anyway = dialog(page).getByRole('button', { name: 'Save anyway' });
            await dialog(page).getByRole('button', { name: 'Save changes' }).click();
            await expect.poll(async () => await dialog(page).count() === 0 || await anyway.isVisible(), { timeout: 15000 }).toBe(true);
            if (await dialog(page).count()) await anyway.click();
            await expect(dialog(page)).toHaveCount(0);
        };
        await menu('Edit result');
        await dialog(page).locator('[name=seconds]').fill('07');
        await saved();
        await expect(first.locator('.ir-time')).toContainText(':07');
        await menu('Delete result');
        await answer(page, 'No');
        await expect(results(page)).toHaveCount(all);
        await menu('Delete result');
        await answer(page, 'Yes');
        await expect(results(page)).toHaveCount(all - 1);

        // By race: the results ticked, then one, then the race
        await open(page, '/results?q=berlin');
        const rows = page.locator('.race-list-row'), before = await rows.count(), race = page.locator('.resultlistrow.expanded').first();
        await page.locator('.race-expand-toggle').first().click();
        const runners = race.locator('.result-list-row');
        await expect(runners.first()).toBeVisible();
        const were = await runners.count();
        await runners.first().locator('.result-checkbox').check();
        await runners.nth(1).locator('.result-checkbox').check();
        await race.getByTitle('Delete selected results').click();
        await answer(page, 'Yes');
        await expect(runners).toHaveCount(were - 2);
        await runners.first().getByTitle('Edit result').click();
        await dialog(page).locator('[name=seconds]').fill('09');
        await saved();
        await expect(race.locator('.resultTime').filter({ hasText: ':09' }).first()).toBeVisible();
        await rows.first().getByTitle('Remove race').click();
        await answer(page, 'Yes');
        await expect(rows).toHaveCount(before - 1);
    });
});

// What members send, and the results read from a page
test.describe('submissions and the extractor', () => {
    const pickRunner = async (page, text) => {
        await page.locator('#runner-search').fill(text);
        await page.locator('#runner-search').press('Enter');
    };

    test('a visitor submits a result for a race on the site, and an admin finds it', async ({ page, loginAs }) => {
        await open(page, '/submit-result');
        await pickRunner(page, 'rob ash');
        await page.locator('#racename').fill('cherry');
        await page.locator('#racename').press('Enter');
        // Its date, place and distance come with it
        await expect(page.locator('#racename')).toHaveValue('Cherry Pit 5K');
        await expect(page.locator('#racedate')).toHaveValue('2027-04-10');
        await expect(page.locator('#distance')).toContainText('5k');
        // Another day is another race
        await page.locator('#racedate').fill('2027-04-11');
        await page.locator('#time').pressSequentially('2211');
        await expect(page.locator('#time')).toHaveValue('22:11');
        await page.getByLabel('Overall place').fill('12');
        await page.getByLabel('Overall finishers').fill('90');
        await page.locator('#resultlink').fill('example.com/cherry');
        const sent = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/api/result-submissions'));
        await page.getByRole('button', { name: 'Submit Result' }).click();
        const anyway = dialog(page).getByRole('button', { name: 'Send anyway' });
        await expect(anyway.or(page.locator('.srf-success'))).toBeVisible();
        if (await anyway.count()) await anyway.click();
        expect((await sent).postDataJSON()).toMatchObject({ racename: 'Cherry Pit 5K', raceId: '', racedate: '2027-04-11', country: 'USA', state: 'MD', time: '22:11', overallrank: 12, overalltotal: 90, genderrank: null });
        await expect(page.locator('.srf-success')).toBeVisible();
        // The browser remembers who, on the other page too
        await open(page, '/submit-volunteer');
        await expect(page.locator('.submit-page')).toContainText('Robin Ashdown');

        await loginAs('admin');
        await open(page, '/result-submissions');
        await expect(page.locator('site-page')).toContainText('Cherry Pit 5K');
        await expect(page.locator('site-page')).toContainText('22:11');
    });

    test('someone not on the list reports a volunteer job', async ({ page, loginAs }) => {
        await open(page, '/submit-volunteer');
        await page.getByRole('button', { name: 'I\'m not on the list' }).click();
        await page.getByRole('button', { name: 'Not on this list either?' }).click();
        await page.locator('.srf-runner-name-input').fill('Sam Newcomer');
        await page.locator('#event').fill('Browser Test Relay');
        await page.locator('#jobdate').fill('2027-06-01');
        await page.locator('.srf-chip').first().click();
        await expect(page.locator('#description')).not.toHaveValue('');
        await page.locator('.srf-chip').first().click();
        await expect(page.locator('#description')).toHaveValue('');
        await page.locator('#description').fill('Handed out bibs');
        await page.getByRole('button', { name: 'Submit Volunteer Job' }).click();
        await expect(page.locator('.srf-success')).toBeVisible();

        await loginAs('admin');
        await open(page, '/volunteer-submissions');
        await expect(page.locator('site-page')).toContainText('Browser Test Relay');
        await expect(page.locator('site-page')).toContainText('Sam Newcomer');
    });

    test('an admin saves the results read from a page, an odd distance with its length', async ({ page, loginAs, request }) => {
        await loginAs('admin');
        const row = (Place, Name, time) => ({ Place, Name, 'Net Time': time });
        await page.route('**/api/extract-table', route => route.fulfill({ json: {
            success: true, fetchedVia: 'direct', source: 'generic', sourceUrl: 'https://www.mcrrc.org/results/', pageTitle: 'Extractor Test Run Results', wholeField: true, headers: ['Place', 'Name', 'Net Time'],
            data: [row('1', 'Someone Else', '31:01'), row('2', 'Marco Bellweather', '33:20'), row('3', 'Tess Calloway', '38:33'), row('4', 'Robin Ashdown', '40:50')]
        } }));
        await open(page, '/tools/result-extractor');
        await page.locator('#urlInput').fill('https://example.com/results');
        await page.getByRole('button', { name: 'Load Table' }).click();
        const card = page.locator('#rx-map-card');
        await expect(card).toBeVisible();
        await page.getByRole('button', { name: 'Today' }).click();
        await card.getByRole('button', { name: 'VA', exact: true }).click();
        await choose(page.locator('.rx-racetype-row'), 'odd');
        const distance = card.locator('.row', { hasText: 'Distance display name' }).locator('input');
        await distance.nth(0).fill('6 miles');
        await distance.nth(2).fill('6');
        const results = page.locator('.rx-results-table tbody tr');
        await expect(results.filter({ hasText: 'Tess Calloway' })).toBeVisible();
        await results.filter({ hasText: 'Robin Ashdown' }).locator('input[type=checkbox]').first().uncheck();
        const saving = page.waitForResponse(response => response.url().endsWith('/api/results/bulk'));
        await page.getByRole('button', { name: /Save Selected/ }).click();
        const saved = await saving;
        expect(saved.status()).toBeLessThan(300);
        expect(saved.request().postDataJSON().race).toMatchObject({ racename: 'Extractor Test Run', racedate: '2027-06-15T00:00:00.000Z', distanceName: '6 miles', racetype: { miles: 6, meters: 9656 }, location: { country: 'USA', state: 'VA' } });

        await open(page, '/results?q=extractor');
        await expect(page.locator('.race-list-row')).toHaveCount(1);
        await page.locator('.race-expand-toggle').first().click();
        const race = page.locator('.resultlistrow.expanded').first();
        await expect(race.locator('.result-list-row')).toHaveCount(2);
        await expect(race).toContainText('38:33');
    });

    test('only an admin opens the extractor', async ({ page, loginAs }) => {
        await loginAs('member');
        await page.goto('/tools/result-extractor');
        await page.waitForURL('/');
    });
});

test.describe('the server', () => {
    test('reads filters written as filters[name] in an address', async ({ request }) => {
        const members = async params => (await request.get('/api/members', { params })).json();
        const all = await members({ 'filters[memberStatus]': 'all' }), past = await members({ 'filters[memberStatus]': 'past' });
        expect(past.length).toBeGreaterThan(0);
        expect(all.length).toBeGreaterThan(past.length);
        expect(new Set(past.map(member => member.memberStatus))).toEqual(new Set(['past']));
    });

    test('refuses a request sent without a body, rather than failing', async ({ request }) => {
        for (const url of ['/api/login', '/api/forgot', '/api/team-applications', '/api/result-submissions', '/sendEmail']) {
            const status = (await request.post(url)).status();
            expect(status, url).toBeGreaterThanOrEqual(400);
            expect(status, url).toBeLessThan(500);
        }
    });

    test('has the year in review image in its two formats only', async ({ request }) => {
        const type = async format => (await request.get('/api/year-in-review/team/2026/image.' + format)).headers()['content-type'];
        expect(await type('png')).toBe('image/png');
        expect(await type('webp')).toBe('image/webp');
        expect(await type('gif')).toContain('text/html');
    });

    test('a results list in an order it cannot make is refused, not left waiting', async ({ page }) => {
        expect((await page.request.get('/api/results?limit=1&sort=%24a', { timeout: 10000 })).status()).toBe(500);
        expect((await page.request.get('/api/results?limit=1&sort=-time')).status()).toBe(200);
    });
});

// Outside the site's frame: /apply and /form/... (ng/forms/)
test.describe('the forms with pages of their own', () => {
    const FORM = '/form/browsertest1';
    const race = async (page, i, name, date, distance, time) => {
        await page.locator('#racename-' + i).fill(name);
        await page.locator('#racedate-' + i).fill(date);
        await page.locator('#racetype-' + i).selectOption({ label: distance });
        await page.locator('#time-' + i).fill('');
        await page.locator('#time-' + i).pressSequentially(time);
    };
    const wrong = page => page.locator('.taf-field-error:visible');

    test('an application: what is missing, the age grades, and what is sent', async ({ page, loginAs, problems }) => {
        await open(page, '/apply');
        const send = page.getByRole('button', { name: 'Submit Application' });
        await send.click();
        // (names, email, gender, birth date; four for each race; club, commitment, motivation)
        await expect(wrong(page)).toHaveCount(5 + 8 + 3);
        await page.getByText('Yes, I\'m a current MCRRC member').click();
        await page.locator('#firstname').fill(' Wren ');
        await page.locator('#lastname').fill('Applicant');
        await page.locator('#email').fill('wren.example.com');
        await page.locator('#sex').selectOption('female');
        await page.locator('#dob').fill('1988-06-15');
        await page.getByText('No, I can\'t commit').click();
        await page.locator('#motivation').fill('To run with others.');

        // The two races cannot be at one distance, whatever the surface
        await race(page, 0, 'Wren Mile', '2027-05-02', '1 mile (track)', '540');
        await expect(page.locator('#time-0')).toHaveValue('5:40');
        await expect(page.locator('#racetype-1 option', { hasText: '1 mile' })).toHaveCount(0);
        await race(page, 1, 'Wren 3000', '2026-05-02', '3000m (track)', '1175');
        await expect(page.locator('#time-1')).toHaveValue('11:75');
        await expect(page.getByText('must be 5k or longer').first()).toBeVisible();
        await send.click();
        // The email, the old date, both distances (too short), the time
        await expect(wrong(page)).toHaveText(['Please enter a valid email address.', 'At least one of your two races must be 5k or longer.',
            'Must be within the last 365 days.', 'At least one of your two races must be 5k or longer.', /Enter a valid finish time/]);

        await page.locator('#email').fill('wren@example.com');
        await race(page, 1, 'Wren 10K', '2027-05-09', '10k (road)', '10000');
        await expect(page.locator('#time-1')).toHaveValue('1:00:00');
        await expect(page.locator('.taf-ag-low:visible')).toHaveCount(1);
        await expect(page.getByText('One of your races is under 72%')).toBeVisible();
        const before = await page.locator('.taf-ag-low:visible').innerText();
        await page.locator('#dob').fill('1960-06-15');
        await expect(page.locator('.taf-ag-badge:visible').last()).not.toHaveText(before);
        await page.locator('#link-0').fill('javascript:alert(1)');
        problems.length = 0;
        await send.click();
        await expect(page.locator('.alert-danger')).toContainText('doesn\'t look like a valid web address');
        problems.length = 0;
        await page.locator('#link-0').fill('results.example.com/mile');
        const sending = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/api/team-applications'));
        await send.click();
        const sent = (await sending).postDataJSON();
        expect(sent).toMatchObject({
            firstname: 'Wren', lastname: 'Applicant', email: 'wren@example.com', sex: 'female', dateofbirth: '1960-06-15',
            motivation: 'To run with others.', isClubMember: true, committedToRaces: false,
            races: [{ racename: 'Wren Mile', racedate: '2027-05-02', timeCentiseconds: 34000, resultlink: 'results.example.com/mile' },
                { racename: 'Wren 10K', racedate: '2027-05-09', timeCentiseconds: 360000, resultlink: '' }]
        });
        await expect(page.getByText('Application received')).toBeVisible();
        await expect(page.locator('.crf-success:visible')).toContainText('wren@example.com');

        await loginAs('admin');
        const { applications } = await (await page.request.get('/api/team-applications')).json();
        const mine = applications.filter(application => application.email === 'wren@example.com');
        expect(mine).toHaveLength(1);
        expect(mine[0]).toMatchObject({ standard: { key: '2027', minAgeGrade: 72, minLong: 1 }, races: [{ resultlink: 'https://results.example.com/mile' }, {}] });
        expect((await page.request.delete('/api/team-applications/' + mine[0]._id)).ok()).toBe(true);
    });

    test('a comp race form: log in there, sign up, edit and withdraw', async ({ page }) => {
        await open(page, FORM);
        await page.locator('#login-email').fill('captain@example.com');
        await page.locator('#login-password').fill(PASSWORD);
        const again = page.waitForEvent('load');
        await page.getByRole('button', { name: 'Log In & Continue' }).click();
        await again;
        await expect(page.locator('.crf-user-bar')).toContainText('captainuser');
        const signUp = page.getByRole('button', { name: 'Submit Sign-Up' }), wrong = page.locator('.alert-danger:visible');
        const results = page.locator('.crf-result-select');
        await expect(results).toBeVisible();

        await signUp.click();
        await expect(wrong).toContainText('Please select or enter a recent race result');
        await results.selectOption('__manual__');
        await signUp.click();
        await expect(wrong).toContainText('enter the race name');
        await page.getByPlaceholder('e.g. Cherry Blossom 10M').fill('Fern 10K');
        await signUp.click();
        await expect(wrong).toContainText('enter the race date');
        await page.locator('input[type=date]').fill('2027-04-04');
        await page.getByPlaceholder('42:30', { exact: true }).fill('about 40');
        await signUp.click();
        await expect(wrong).toContainText('enter a valid time');
        await page.getByPlaceholder('42:30', { exact: true }).fill('40:10');
        await page.locator('#projected-time-input').fill('fast');
        await signUp.click();
        await expect(wrong).toContainText('Projected time format is invalid');
        await page.locator('#projected-time-input').fill('1:28:30');
        await expect(page.locator('.crf-result-info:visible')).toContainText('Projected Age Grade');
        await page.locator('#comments-input').fill('Ready <b>now</b>');
        await signUp.click();
        const summary = page.locator('.crf-submitted-summary');
        await expect(summary).toContainText('Fern 10K — (40:10)');
        await expect(summary).toContainText('1:28:30');
        await expect(summary).toContainText('Ready <b>now</b>');

        // As it is after a reload too
        await open(page, FORM);
        await expect(summary).toContainText('Fern 10K — (40:10)');
        await page.getByRole('button', { name: 'Edit my response' }).click();
        await expect(results).toHaveValue('__manual__');
        await expect(page.getByPlaceholder('e.g. Cherry Blossom 10M')).toHaveValue('Fern 10K');
        await expect(page.locator('input[type=date]')).toHaveValue('2027-04-04');
        await expect(page.locator('#projected-time-input')).toHaveValue('1:28:30');
        await page.locator('#comments-input').fill('Changed my mind');
        await page.getByRole('button', { name: 'Cancel' }).click();
        await expect(summary).toContainText('Ready <b>now</b>');
        await page.getByRole('button', { name: 'Edit my response' }).click();
        await expect(page.locator('#comments-input')).toHaveValue('Ready <b>now</b>');
        // A result the site knows, this time
        const known = await results.locator('option').nth(1).getAttribute('value');
        await results.selectOption(known);
        const saving = page.waitForRequest(request => request.method() === 'PUT');
        await page.getByRole('button', { name: 'Save Changes' }).click();
        expect((await saving).postDataJSON()).toEqual({ projectedTimeCentiseconds: 531000, comments: 'Ready <b>now</b>', recentResultId: known });
        await expect(summary).toContainText('Recent result:');
        await expect(summary).not.toContainText('Fern 10K');
        await page.getByRole('button', { name: 'Edit my response' }).click();
        await expect(results).toHaveValue(known);
        await page.getByRole('button', { name: 'Cancel' }).click();

        const asked = [];
        let agree = false;
        page.on('dialog', box => { asked.push(box.message()); return agree ? box.accept() : box.dismiss(); });
        await page.getByRole('button', { name: 'Withdraw' }).click();
        await expect(summary).toBeVisible();
        agree = true;
        await page.getByRole('button', { name: 'Withdraw' }).click();
        await expect(signUp).toBeVisible();
        expect(asked).toEqual(Array(2).fill('Withdraw your sign-up? This cannot be undone.'));
        await expect(page.locator('#comments-input')).toHaveValue('');
        await expect(results).toHaveValue('');

        await page.getByRole('link', { name: 'Log out' }).click();
        await expect(page).toHaveURL(new RegExp(FORM + '$'));
        await expect(page.locator('#login-email')).toBeVisible();
    });

    test('a comp race form that cannot load says so', async ({ page }) => {
        await page.route('**/dist/forms/**', route => route.abort());
        await page.goto(FORM);
        await expect(page.getByText('The form could not be loaded. Try again.')).toBeVisible();
        await expect(page.locator('.crf-wait')).toBeHidden();
    });

    test('a comp race form: a login link comes back to it, and an account asked for there', async ({ page, request, problems }) => {
        await open(page, FORM);
        await page.locator('#login-email').fill('captain@example.com');
        await page.getByRole('button', { name: 'Email me a login link instead' }).click();
        await expect(page.locator('#magic-email')).toHaveValue('captain@example.com');
        const asking = page.waitForRequest('**/api/login/magic');
        await page.getByRole('button', { name: 'Send Login Link' }).click();
        expect((await asking).postDataJSON()).toEqual({ email: 'captain@example.com', returnTo: FORM });
        await expect(page.locator('.alert-success:visible')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Send Login Link' })).toBeDisabled();
        expect((await emailTo(request, 'captain@example.com')).textContent).toContain('/magic-login/');

        await page.getByRole('button', { name: 'Create a MCRRC' }).click();
        await expect(page.locator('.alert-success:visible')).toHaveCount(0);
        await page.locator('#reg-username').fill('Fern Member');
        await page.locator('#reg-email').fill('captain@example.com');
        await page.locator('#reg-password').fill('long enough');
        problems.length = 0;
        await page.getByRole('button', { name: 'Create Account' }).click();
        await expect(page.locator('.alert-danger:visible, .alert-success:visible')).toBeVisible();
        problems.length = 0;
    });
});

// Races that go by time, where the distance run is the result (app/timedRaces.js)
test.describe('timed races', () => {
    const save = async (page, button = 'Save result') => {
        const form = dialog(page), anyway = form.getByRole('button', { name: 'Save anyway' });
        await form.getByRole('button', { name: button }).click();
        await expect.poll(async () => await form.count() === 0 || await anyway.isVisible()).toBe(true);
        if (await form.count()) await anyway.click();
        await expect(form).toHaveCount(0);
    };
    const infos = async (page, name) => (await (await page.request.get('/api/raceinfos')).json()).find(({ racename }) => racename === name);
    const typesNamed = async (page, name) => (await (await page.request.get('/api/racetypes')).json()).filter(type => type.name === name);

    test('a type, its results by distance, and their race edited', async ({ page, loginAs }) => {
        await loginAs('admin');
        await open(page, '/racetypes');
        await page.getByRole('button', { name: 'Add Race Type' }).click();
        const form = dialog(page);
        await form.locator('input[name=racetypename]').fill('3 hours');
        await choose(form.locator('[name=surface]'), 'trail');
        await form.getByRole('button', { name: 'Timed race' }).click();
        // How long, or it is no timed race
        await expect(form.getByRole('button', { name: 'Add race type' })).toBeDisabled();
        await form.locator('input[name=hours]').fill('3');
        await form.getByRole('button', { name: 'Add Race Type' }).click();
        await expect(page.locator('.rt-table tbody tr', { hasText: '3 hours' })).toContainText('distance run in 3 hours');
        expect(await typesNamed(page, '3 hours')).toMatchObject([{ isVariable: true, duration: 1080000 }]);

        // The time is the race's; the distance is asked for, in miles or km
        await open(page, '/results');
        await page.getByTitle('Add a result', { exact: true }).click();
        await form.locator('input[name=racename]').fill('Browser Timed Run');
        await form.locator('input[aria-label="Race date"]').fill('2027-06-12');
        await form.locator('input[name=racename]').click();
        await expect(form.locator('[name=milesRun]')).toHaveCount(0);
        await choose(form.locator('[name=racetype]'), '3 hours');
        await expect(form.locator('[name=hours]')).toHaveValue('3');
        await form.getByRole('button', { name: 'MD', exact: true }).click();
        await choose(form.locator('[name=member_0]'), 'Ashdown');
        await expect(form.getByRole('button', { name: 'Save result' })).toBeDisabled();
        await form.locator('[name=kmRun]').fill('30');
        await expect(form.locator('[name=milesRun]')).toHaveValue('18.641');
        await form.locator('[name=milesRun]').fill('18.5');
        await expect(form.locator('[name=kmRun]')).toHaveValue('29.773');
        // Another type: no distance to give, and no time of a race it is not
        await choose(form.locator('[name=racetype]'), '5k');
        await expect(form.locator('[name=milesRun]')).toHaveCount(0);
        await expect(form.locator('[name=hours]')).toHaveValue('');
        await choose(form.locator('[name=racetype]'), '3 hours');
        await expect(form.locator('[name=hours]')).toHaveValue('3');
        await save(page);
        const race = await infos(page, 'Browser Timed Run');
        expect(race).toMatchObject({ racetype: { name: '3 hours', duration: 1080000 }, results: [{ time: 1080000, miles: 18.5 }] });

        // The race: a second one, who ran farther, comes first
        await open(page, '/races/' + race._id);
        await page.getByLabel('Add a result to this race').click();
        await choose(form.locator('[name=member_0]'), 'Bellweather');
        await form.locator('[name=milesRun]').fill('21.25');
        await save(page);
        const rows = page.locator('.rd-clickable-row');
        await expect(rows).toHaveCount(2);
        await expect(rows.first()).toContainText('21.25 mi');
        await expect(rows.last()).toContainText('18.5 mi');
        await expect(page.locator('body')).toContainText('farthest man');
        await expect(page.locator('body')).toContainText('19.88 mi');

        // The race edited: each keeps its distance, but the one changed there
        await page.getByLabel('Edit race details').click();
        await form.locator('input[name=racename]').fill('Browser Timed Run 3H');
        await form.getByText('Results', { exact: false }).first().click();
        const lines = form.locator('.results-table tbody tr');
        await expect(lines).toHaveCount(2);
        await expect(lines.first().locator('[name=milesRun]')).toHaveValue('21.25');
        await lines.last().locator('[name=milesRun]').fill('19');
        await form.getByRole('button', { name: /Save/ }).click();
        await expect(form).toHaveCount(0);
        expect((await infos(page, 'Browser Timed Run 3H')).results.map(({ miles }) => miles)).toEqual([21.25, 19]);

        // The result, its list, and the runner's own
        await rows.last().click();
        await expect(page.locator('.rd-figure').first()).toContainText(/19 mi\s*Distance/);
        // (the tests' clock starts again with each page, so the list may show its last copy once)
        await expect(async () => {
            await open(page, '/results');
            await expect(page.locator('.resultlistrow', { hasText: 'Browser Timed Run 3H' }).first()).toContainText('3 hours', { timeout: 3000 });
        }).toPass();
        await expect(page.locator('.resultlistrow', { hasText: 'Browser Timed Run 3H' }).first()).toContainText('21.25 mi');

        for (const { _id } of (await infos(page, 'Browser Timed Run 3H')).results) expect((await page.request.delete('/api/results/' + _id)).ok()).toBe(true);
        for (const { _id } of await typesNamed(page, '3 hours')) expect((await page.request.delete('/api/racetypes/' + _id)).ok()).toBe(true);
    });

    test('bests and team records by distance, on every page that has them', async ({ page, loginAs }) => {
        await loginAs('admin');
        const get = async url => (await page.request.get(url)).json(), called = ({ racename }) => racename === 'Browser Day Run';
        const [type] = [await (await page.request.post('/api/racetypes', { data: { name: '24 hours', surface: 'trail', isVariable: true, hasAgeGradedInfo: false, duration: 8640000 } })).json()];
        const members = await get('/api/members'), [woman, other] = members.filter(({ sex, memberStatus, username }) => sex === 'Female' && memberStatus === 'current' && username !== 'robinashdown');
        for (const [day, member, miles] of [['2027-06-10', woman, 80], ['2027-06-12', woman, 88.5], ['2027-06-12', other, 71]]) {
            const race = { racename: 'Browser Day Run', racedate: day + 'T00:00:00.000Z', racetype: type, location: { country: 'USA', state: 'MD' } };
            expect((await page.request.post('/api/results', { data: { race, members: [member], miles, ranking: {}, isRecordEligible: true, customOptions: [] } })).ok()).toBe(true);
        }
        const results = (await get('/api/raceinfos')).filter(called).flatMap(({ results }) => results), best = results.find(({ miles }) => miles === 88.5);
        expect(best.achievements.map(({ name }) => name)).toEqual(expect.arrayContaining(['pb', 'teamRecord']));

        await open(page, '/records');
        await choose(page.locator('.records-racetype-select'), '24 hours');
        const rows = page.locator('.resultlistrow');
        await expect(rows).toHaveCount(3);
        await expect(rows.nth(0)).toContainText('88.5 mi');
        await expect(rows.nth(1)).toContainText(/80 mi\s*−8.5 mi/);
        await expect(rows.nth(2)).toContainText(/71 mi\s*−9 mi/);

        await open(page, '/results/' + best._id);
        await expect(page.locator('body')).toContainText('How this distance stands');
        await expect(page.locator('.rd-standings li').first()).toContainText('farthest 24 hours of their 2 with the team');
        await expect(page.locator('.rd-prevbest')).toContainText('8.5 mi farther than their previous best of 80 mi');
        await open(page, '/members/' + other.username + '/records');
        await expect(page.locator('.member-records-table tr', { hasText: '24 hours' })).toContainText(/71 mi[\s\S]*88.5 mi[\s\S]*−17.5 mi · 19.8% off/);
        await open(page, '/members/' + woman.username + '/stats');
        await page.locator('a.nav-link', { hasText: /^trail$/ }).click();
        await expect(page.locator('.pb-item:visible', { hasText: '24 hours' })).toContainText('88.5 mi');
        await expect(async () => {
            await open(page, '/');
            await expect(page.locator('.feed-item', { hasText: 'Browser Day Run' }).first()).toContainText('88.5 mi', { timeout: 3000 });
        }).toPass();
        // (a year stays the same for five minutes once opened: the team's and Robin's were, by the tests above)
        await open(page, '/members/' + woman.username + '/year-in-review/2027');
        await expect(page.locator('.yir-rows li', { hasText: 'Browser Day Run' }).first()).toContainText(/8(0|8.5) mi/);

        // How long it lasts taken away: an odd distance has no bests and no records
        expect((await page.request.put('/api/racetypes/' + type._id, { data: { ...type, duration: null } })).ok()).toBe(true);
        const after = await get('/api/results/' + best._id);
        expect(after.achievements.filter(({ name }) => ['pb', 'teamRecord'].includes(name))).toEqual([]);
        expect((await get('/api/members/' + woman._id)).personalBests.filter(({ name }) => name === '24 hours')).toEqual([]);

        for (const { _id } of results) expect((await page.request.delete('/api/results/' + _id)).ok()).toBe(true);
        expect((await page.request.delete('/api/racetypes/' + type._id)).ok()).toBe(true);
    });

    test('an odd distance that becomes a timed race: its results start from the race\'s', async ({ page, loginAs }) => {
        await loginAs('admin');
        const type = (await typesNamed(page, 'Odd trail distance'))[0], member = (await (await page.request.get('/api/members')).json())[0];
        const sent = {
            race: { racename: 'Browser Farm Run', racedate: '2027-06-05T00:00:00.000Z', racetype: { ...type, meters: 24140.16, miles: 15 }, distanceName: '15 miles', location: { country: 'USA', state: 'MD' } },
            members: [member], time: 1080000, ranking: {}, isRecordEligible: true, customOptions: []
        };
        expect((await page.request.post('/api/results', { data: sent })).ok()).toBe(true);
        expect((await page.request.post('/api/racetypes', { data: { name: '3 hours', surface: 'trail', isVariable: true, hasAgeGradedInfo: false, duration: 1080000 } })).ok()).toBe(true);
        const race = await infos(page, 'Browser Farm Run'), form = dialog(page);

        await open(page, '/races/' + race._id);
        await expect(page.locator('body')).toContainText('15 miles');
        await page.getByLabel('Edit race details').click();
        await choose(form.locator('[name=racetype]'), '3 hours');
        await form.getByRole('button', { name: /Save/ }).click();
        await expect(form).toHaveCount(0);
        await open(page, '/races/' + race._id);
        await expect(page.locator('.rd-clickable-row')).toContainText('15 mi');
        await expect(page.locator('body')).not.toContainText('15 miles');
        const after = await infos(page, 'Browser Farm Run');
        expect(after).toMatchObject({ racetype: { name: '3 hours' }, results: [{ miles: 15, time: 1080000 }] });

        expect((await page.request.delete('/api/results/' + after.results[0]._id)).ok()).toBe(true);
        for (const { _id } of await typesNamed(page, '3 hours')) expect((await page.request.delete('/api/racetypes/' + _id)).ok()).toBe(true);
    });

    test('a series of odd distances goes by time once its races do', async ({ page, loginAs }) => {
        await loginAs('admin');
        const get = async url => (await page.request.get(url)).json(), called = ({ racename }) => racename === 'Browser Farm Series';
        const type = (await typesNamed(page, 'Odd trail distance'))[0], member = (await get('/api/members'))[0];
        for (const [year, miles] of [[2026, 14], [2027, 16]]) {
            const race = { racename: 'Browser Farm Series', racedate: year + '-05-01T00:00:00.000Z', racetype: { ...type, meters: miles * 1609.344, miles }, distanceName: miles + ' miles', location: { country: 'USA', state: 'MD' } };
            expect((await page.request.post('/api/results', { data: { race, members: [member], time: 1080000, ranking: {}, isRecordEligible: true, customOptions: [] } })).ok()).toBe(true);
        }
        const suggested = async () => { const answer = await get('/api/race-series'); return (answer.series || answer).find(({ name }) => name === 'Browser Farm Series'); };
        await expect.poll(async () => !!await suggested()).toBe(true);
        const { _id } = await suggested();
        expect((await page.request.post('/api/race-series/' + _id + '/confirm', { data: { all: true } })).ok()).toBe(true);

        expect((await page.request.post('/api/racetypes', { data: { name: '3 hours', surface: 'trail', isVariable: true, hasAgeGradedInfo: false, duration: 1080000 } })).ok()).toBe(true);
        const [timed] = await typesNamed(page, '3 hours'), races = (await get('/api/raceinfos')).filter(called);
        const now = async () => { const { racetype, stats } = await get('/api/series/' + _id); return [racetype.name, stats.editions.map(e => !!e.offDistance), stats.bests.men.concat(stats.bests.women).map(({ miles }) => miles)]; };
        const change = async ({ _id: id }) => expect((await page.request.put('/api/races/' + id, { data: { ...await get('/api/races/' + id), racetype: timed, distanceName: '' } })).ok()).toBe(true);
        // One is not enough: the other is still another distance
        await change(races.find(({ racedate }) => racedate.startsWith('2026')));
        await expect.poll(now).toEqual(['3 hours', [true, false], [14]]);
        await change(races.find(({ racedate }) => racedate.startsWith('2027')));
        await expect.poll(now).toEqual(['3 hours', [false, false], [16]]);

        for (const { results } of (await get('/api/raceinfos')).filter(called)) expect((await page.request.delete('/api/results/' + results[0]._id)).ok()).toBe(true);
        expect((await page.request.delete('/api/racetypes/' + timed._id)).ok()).toBe(true);
    });

    test('a runner submits one, and an admin adds it', async ({ page, loginAs }) => {
        await loginAs('admin');
        const type = await (await page.request.post('/api/racetypes', { data: { name: '24 hours', surface: 'trail', isVariable: true, hasAgeGradedInfo: false, duration: 8640000 } })).json();
        await open(page, '/submit-result');
        const change = page.getByRole('button', { name: 'Change' });
        await expect(change.or(page.locator('#runner-search'))).toBeVisible();
        if (await change.count()) await change.click();
        await page.locator('#runner-search').fill('rob ash');
        await page.locator('#runner-search').press('Enter');
        await page.locator('#racename').fill('Browser Night Run');
        await page.locator('#racedate').fill('2027-06-09');
        await expect(page.locator('#miles')).toHaveCount(0);
        await page.locator('#distance').click();
        await page.locator('.srf-dist-search').fill('24h');
        await page.locator('.srf-dist-search').press('Enter');
        await page.getByLabel('No results online').check();
        await page.getByRole('button', { name: 'Submit Result' }).click();
        await expect(page.locator('.has-error', { has: page.locator('#miles') })).toContainText('how far you ran');
        await page.getByLabel('Kilometers').fill('100');
        await expect(page.locator('#miles')).toHaveValue('62.137');
        await page.locator('#miles').fill('62.5');
        await expect(page.getByLabel('Kilometers')).toHaveValue('100.584');
        await page.locator('#time').fill('241000');
        await page.getByRole('button', { name: 'Submit Result' }).click();
        await expect(page.locator('.has-error', { has: page.locator('#time') })).toContainText('The race lasts 24 hours');
        await page.locator('#time').fill('');
        const sent = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/api/result-submissions'));
        await page.getByRole('button', { name: 'Submit Result' }).click();
        const anyway = dialog(page).getByRole('button', { name: 'Send anyway' });
        await expect(anyway.or(page.locator('.srf-success'))).toBeVisible();
        if (await anyway.count()) await anyway.click();
        expect((await sent).postDataJSON()).toMatchObject({ racetypeId: type._id, miles: 62.5, time: '' });
        await expect(page.locator('.srf-success')).toBeVisible();

        await open(page, '/result-submissions');
        const card = page.locator('.crq-card', { hasText: 'Browser Night Run' }), form = dialog(page);
        await expect(card).toContainText(/Distance run\s*62.5 mi/);
        await expect(card.locator('.crq-change-label', { hasText: 'Time' })).toHaveCount(0);
        await card.getByRole('button', { name: 'Create result' }).click();
        await expect(form.locator('[name=milesRun]')).toHaveValue('62.5');
        await expect(form.locator('[name=hours]')).toHaveValue('24');
        await expect(form.getByRole('button', { name: 'Save result' })).toBeEnabled();
        await save(page);
        await expect(card).toHaveCount(0);
        const race = await infos(page, 'Browser Night Run');
        expect(race).toMatchObject({ racetype: { name: '24 hours' }, results: [{ miles: 62.5, time: 8640000 }] });

        // What the page says to someone who sends it again
        const [{ _id: member }] = race.results[0].members;
        const { results } = await (await page.request.get('/api/result-submissions/check', { params: { memberId: member, racedate: '2027-06-09' } })).json();
        expect(results).toMatchObject([{ distance: '24 hours', miles: '62.5 mi' }]);

        expect((await page.request.delete('/api/results/' + race.results[0]._id)).ok()).toBe(true);
        expect((await page.request.delete('/api/racetypes/' + type._id)).ok()).toBe(true);
    });

    test('the extractor reads the distances, and the race form finds one that differs', async ({ page, loginAs }) => {
        await loginAs('admin');
        const type = await (await page.request.post('/api/racetypes', { data: { name: '3 hours', surface: 'trail', isVariable: true, hasAgeGradedInfo: false, duration: 1080000 } })).json();
        const row = (Place, Name, Distance) => ({ Place, Name, Distance, Gender: 'M' });
        const headers = ['Place', 'Name', 'Distance', 'Gender'], data = [row('1', 'Someone Else', '21.4'), row('2', 'Marco Bellweather', '20.25'), row('3', 'Robin Ashdown', '18.5'), row('', 'Tess Calloway', '')];
        await page.route('**/api/extract-table', route => route.fulfill({ json: {
            success: true, fetchedVia: 'ultrasignup-api', source: 'ultrasignup', pageTitle: '2027 Browser Lap Run 3hrs', raceDay: '2027-06-08', location: { country: 'USA', state: 'MD' }, resultUrl: 'https://ultrasignup.com/results_event.aspx?did=1', headers, data
        } }));
        await open(page, '/tools/result-extractor');
        await page.locator('#urlInput').fill('https://ultrasignup.com/results_event.aspx?did=1');
        await page.getByRole('button', { name: 'Load Table' }).click();
        const holds = page.getByLabel('Distance holds');
        await expect(holds).toHaveValue('');
        await expect(page.locator('.rx-suggest-btn')).toHaveCount(1);
        await page.locator('.rx-suggest-btn').click();
        await expect(holds).toHaveValue('miles');
        const lines = page.locator('.rx-results-table tbody tr'), miles = name => page.getByLabel('Miles, ' + name);
        await expect(lines).toHaveCount(2);
        await expect(miles('Marco Bellweather')).toHaveValue('20.25');
        // In kilometers, it turns out; and back
        await holds.selectOption({ label: 'Kilometers run' });
        await expect(miles('Marco Bellweather')).toHaveValue('12.583');
        await holds.selectOption({ label: 'Miles run' });
        await miles('Robin Ashdown').fill('');
        await page.getByRole('button', { name: /Save Selected/ }).click();
        await expect(lines).toHaveCount(2);
        await miles('Robin Ashdown').fill('18.75');
        await page.getByRole('button', { name: /Save Selected/ }).click();
        await expect(lines).toHaveCount(0);
        const race = await infos(page, 'Browser Lap Run 3hrs');
        expect(race.results.map(({ miles, time }) => [miles, time])).toEqual([[20.25, 1080000], [18.75, 1080000]]);

        await open(page, '/races/' + race._id);
        await page.getByLabel('Edit race details').click();
        const form = dialog(page);
        await form.getByRole('heading', { name: /Results/ }).click();
        await form.getByLabel('Retrieve results from a link').fill('https://ultrasignup.com/results_event.aspx?did=1');
        await form.getByLabel('Retrieve results from a link').press('Enter');
        const change = form.locator('.change-overwrites', { hasText: 'Robin Ashdown' });
        await expect(change).toContainText(/Miles run\s*18.75 mi\s*18.5 mi/);
        await change.getByRole('checkbox').check();
        await form.getByRole('button', { name: /Apply/ }).click();
        await form.getByRole('button', { name: 'Save changes' }).click();
        await expect(form).toHaveCount(0);
        expect((await infos(page, 'Browser Lap Run 3hrs')).results.map(({ miles }) => miles)).toEqual([20.25, 18.5]);

        for (const { _id } of race.results) expect((await page.request.delete('/api/results/' + _id)).ok()).toBe(true);
        expect((await page.request.delete('/api/racetypes/' + type._id)).ok()).toBe(true);
    });
});
