// Browser tests: npm run test:browser (see README.md in this folder)
const path = require('path');
const { defineConfig } = require('@playwright/test');

// Another port is another run beside this one, with a database and files of its own
const PORT = Number(process.env.BROWSER_TESTS_PORT || 8099);
const own = PORT === 8099 ? '' : '-' + PORT;
// Shows different pages than the ones in this folder, kept elsewhere
const shots = process.env.BROWSER_TESTS_SCREENSHOTS || path.join(__dirname, 'screenshots');

module.exports = defineConfig({
    testDir: __dirname,
    outputDir: path.join(__dirname, 'output' + own),
    snapshotPathTemplate: shots + '/{projectName}/{arg}{ext}',
    timeout: 60000,
    fullyParallel: true,
    workers: 4,
    reporter: [['list'], ['html', { open: 'never', outputFolder: path.join(__dirname, 'report' + own) }]],
    expect: {
        timeout: 15000,
        toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixels: 20 }
    },
    use: {
        baseURL: 'http://127.0.0.1:' + PORT,
        channel: 'chrome',           // the installed Chrome: nothing to download
        // Drawn by software, text without colour fringes: the same every time
        launchOptions: { args: ['--disable-gpu', '--disable-lcd-text', '--font-render-hinting=none', '--disable-partial-raster', '--force-color-profile=srgb'] },
        serviceWorkers: 'block',
        timezoneId: 'America/New_York',
        locale: 'en-US',
        trace: 'retain-on-failure'
    },
    projects: [
        { name: 'desktop', testMatch: 'pages.spec.js', use: { viewport: { width: 1280, height: 900 } } },
        { name: 'phone', testMatch: 'pages.spec.js', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
        // These change data: after the screenshots, one at a time
        {
            name: 'behaviour', testMatch: 'behaviour.spec.js', fullyParallel: false, workers: 1,
            dependencies: process.env.BROWSER_TESTS_ONLY_BEHAVIOUR ? [] : ['desktop', 'phone'],
            use: { viewport: { width: 1280, height: 900 } }
        }
    ],
    webServer: {
        command: 'node ' + JSON.stringify(path.join(__dirname, 'server.js')),
        url: 'http://127.0.0.1:' + (PORT + 1),
        env: { PORT: String(PORT) },
        reuseExistingServer: false,
        timeout: 120000
    }
});
