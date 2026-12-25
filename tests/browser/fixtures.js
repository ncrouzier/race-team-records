// What every browser test starts from: the tests' clock, no chance, no other
// sites, and a page that fails its test when anything goes wrong in it.
const base = require('@playwright/test');
const { NOW, shiftClock } = require('./clock');
const { PASSWORD } = require('./seed');

const EMAILS = { admin: 'admin@example.com', captain: 'captain@example.com', member: 'member@example.com' };
// The libraries and fonts the pages load from elsewhere
const ALLOWED = /^(https?:\/\/127\.0\.0\.1:|https:\/\/(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)\/|data:|blob:)/;

// Google's fonts as one file per weight (what it gives old browsers) instead of
// one file for all weights: from that one, about one page load in twenty,
// Chrome draws some letters slightly differently, and the screenshots differ.
const OLD_BROWSER = 'Mozilla/5.0 (Windows NT 6.1; Trident/7.0; rv:11.0) like Gecko';
const fontStyles = new Map();
async function steadyFonts(route) {
    const url = route.request().url().replace(/(\d00)\.\.(\d00)/g, (range, from, to) => {
        const weights = [];
        for (let weight = Number(from); weight <= Number(to); weight += 100) weights.push(weight);
        return weights.join(';');
    });
    if (!fontStyles.has(url)) {
        const answer = await route.fetch({ url, headers: { 'user-agent': OLD_BROWSER } });
        fontStyles.set(url, await answer.text());
    }
    await route.fulfill({ contentType: 'text/css', headers: { 'access-control-allow-origin': '*' }, body: fontStyles.get(url) });
}

// Math.random, the same series on every page load: birthdays and the podium
// runners pick by chance
function noChance() {
    let state = 42;
    Math.random = () => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return state / 2147483648;
    };
}

// Charts drawn at once: a screenshot must not catch the bars growing
function noChartAnimation() {
    let chart;
    Object.defineProperty(window, 'Chart', {
        configurable: true,
        get: () => chart,
        set: value => {
            chart = value;
            if (!chart || !chart.register) return;
            chart.register({
                id: 'browserTests',
                beforeInit: c => { c.options.animation = false; c.options.animations = false; c.options.transitions = {}; }
            });
            chart.defaults.animation = false;
        }
    });
}

// How many requests are under way, for settled() (not the signs of life), and
// which scripts have come (those of the charts and maps come late)
function countRequests() {
    window.scriptsFollowed = true;
    for (const over of ['load', 'error']) document.addEventListener(over, ({ target }) => { if (target.tagName === 'SCRIPT') target.isOver = true; }, true);
    const send = window.fetch;
    window.requestsUnderWay = 0;
    window.fetch = async (...what) => {
        if (/heartbeat/.test(String(what[0]))) return send(...what);
        window.requestsUnderWay++;
        try {
            const answer = await send(...what);
            await answer.clone().arrayBuffer().catch(() => {});
            return answer;
        } finally {
            // (after the page has read the answer)
            setTimeout(() => { window.requestsUnderWay--; });
        }
    };
}

const test = base.test.extend({
    // Everything that went wrong in the page. Empty it in a test that means to
    // cause an error.
    problems: async ({}, use) => { await use([]); },

    page: async ({ page, context, problems }, use) => {
        await context.addInitScript('(' + shiftClock + ')(' + JSON.stringify(NOW) + '); (' + noChance + ')(); (' + noChartAnimation + ')(); (' + countRequests + ')();');
        await context.route(url => !ALLOWED.test(url.href), route => route.abort());
        await context.route('https://fonts.googleapis.com/**', steadyFonts);
        page.on('pageerror', err => problems.push('Error: ' + err.message));
        page.on('console', message => {
            // A blocked address (map tiles), an answer listed below anyway, or
            // Chrome's remark on the text editor's use of "unload"
            if (message.type() === 'error' && !/^Failed to load resource|unload is not allowed/.test(message.text())) problems.push('Console: ' + message.text());
        });
        page.on('response', response => {
            if (response.status() >= 400) problems.push(response.status() + ' ' + response.request().method() + ' ' + new URL(response.url()).pathname);
        });
        await use(page);
        base.expect(problems, 'errors in the page').toEqual([]);
    },

    // await loginAs('admin' | 'captain' | 'member'); 'visitor' stays logged out
    loginAs: async ({ context }, use) => {
        await use(async role => {
            if (role === 'visitor') return;
            const response = await context.request.post('/api/login', { data: { email: EMAILS[role], password: PASSWORD } });
            base.expect(response.status(), 'login as ' + role).toBe(200);
            // Kept for the browser session: its date is by the tests' clock
            const cookie = (await context.cookies()).find(c => c.name === 'connect.sid');
            await context.addCookies([{ name: cookie.name, value: cookie.value, domain: cookie.domain, path: '/', httpOnly: true }]);
        });
    }
});

// The page has its data and has drawn it: no request under way, no page still
// being fetched, for a moment
async function settled(page) {
    await page.waitForLoadState('load');
    await page.evaluate(async () => {
        if (document.fonts) await document.fonts.ready;
        const frame = document.querySelector('site-frame');
        let quiet = 0;
        for (let i = 0; i < 300 && quiet < 6; i++) {
            const busy = window.requestsUnderWay
                || (window.scriptsFollowed && [...document.head.querySelectorAll('script[src]')].some(script => !script.isOver))
                || (frame && !frame.querySelector('site-page')) || document.querySelector('#loading-bar, .site-page-loading');
            quiet = busy ? 0 : quiet + 1;
            await new Promise(resolve => setTimeout(resolve, 50));
        }
    });
}

async function open(page, url) {
    await page.goto(url);
    await settled(page);
}

// Before a screenshot: what is drawn only once scrolled to is drawn, d3's
// short transitions are over, and rows that scroll sideways (the tabs on a
// phone) are at their start rather than wherever the selected tab took them
async function still(page) {
    await page.evaluate(async () => {
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight) {
            window.scrollTo(0, y);
            await wait(30);
        }
        window.scrollTo(0, 0);
        await wait(900);
        document.querySelectorAll('body *').forEach(el => {
            if (el.scrollLeft > 0) el.scrollTo({ left: 0, behavior: 'instant' });
        });
        await wait(100);
    });
    await settled(page);
}

module.exports = { test, expect: base.expect, settled, open, still };
