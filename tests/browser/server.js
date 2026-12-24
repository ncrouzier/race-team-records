// Starts the real site for the browser tests (playwright.config.js), on data
// of its own: a throwaway database it empties first, folders of its own for
// uploads, the tests' clock, and nothing sent to other sites, no email.
//
//   BROWSER_TESTS_REAL_DATA=1  a copy of the local development database
//                              instead of the invented team, to compare
//                              screenshots of more data. Keep those private.

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const { execFileSync } = require('child_process');
const { NOW, shiftClock } = require('./clock');

const ROOT = path.join(__dirname, '..', '..');
const PORT = process.env.PORT || '8099';
const DB = 'mcrrc_browser_tests' + (PORT === '8099' ? '' : '_' + PORT);
const MONGO = process.env.BROWSER_TESTS_MONGO || 'mongodb://127.0.0.1:27017';
const REAL_DATA = !!process.env.BROWSER_TESTS_REAL_DATA;

const uploads = fs.mkdtempSync(path.join(os.tmpdir(), 'mcrrc-browser-tests-'));
process.on('exit', () => fs.rmSync(uploads, { recursive: true, force: true }));
['SIGINT', 'SIGTERM'].forEach(signal => process.on(signal, () => process.exit(0)));

// The development database, only read (the copy is what gets written)
let source = null;
if (REAL_DATA) {
    source = require('dotenv').parse(fs.readFileSync(path.join(ROOT, '.env'))).MONGO_DEV_URL;
    if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(source || '')) throw new Error('MONGO_DEV_URL is not a local database');
    fs.cpSync(path.join(ROOT, 'uploads'), uploads, { recursive: true });
}

// Set before server.js reads .env, which does not replace what is there
Object.assign(process.env, {
    MONGODB_URI: MONGO + '/' + DB,
    PORT,
    NODE_ENV: process.env.NODE_ENV || 'development',
    SESSION_SECRET: 'browser-tests',
    PHOTO_DIR: path.join(uploads, 'photos'),
    BANNER_DIR: path.join(uploads, 'banners'),
    SITE_URL: 'http://127.0.0.1:' + PORT,
    MCRRC_FROM_EMAIL: 'team@example.com',
    CAPTAINS_EMAIL: 'captains@example.com',
    CAPTAINS_EMAIL_COPY: '',
    BREVO_API_KEY: 'none',
    SEND_EMAIL_FOR_FORM: 'false',
    GA_ENABLED: 'false',
    DEBUG_TRACE: 'off',
    TRUST_PROXY_HOPS: '0'
});

// Nothing leaves this machine. Email goes through fetch (config/mail.js):
// answered as sent and kept for the tests to read. The rest (weather, results
// pages) fails.
const emails = [];
globalThis.fetch = async (url, options) => {
    if (!String(url).startsWith('https://api.brevo.com/')) throw new Error('No requests to other sites in the browser tests: ' + url);
    emails.push(JSON.parse(options.body));
    return new Response('{"messageId":"browser-tests"}', { status: 201 });
};
[http, https].forEach(module => ['request', 'get'].forEach(method => {
    module[method] = () => { throw new Error('No requests to other sites in the browser tests'); };
}));

(async function () {
    const mongoose = require('mongoose');
    if (REAL_DATA) {
        const copy = execFileSync('mongodump', ['--uri=' + source, '--archive', '--excludeCollection=sessions', '--quiet'], { maxBuffer: 1 << 30 });
        const name = new URL(source).pathname.slice(1);
        execFileSync('mongorestore', ['--uri=' + MONGO, '--archive', '--drop', '--quiet', '--nsInclude=' + name + '.*',
            '--nsFrom=' + name + '.*', '--nsTo=' + DB + '.*'], { input: copy });
        // One banner, or each page load shows another
        const copied = await mongoose.createConnection(process.env.MONGODB_URI).asPromise();
        const banner = await copied.collection('banners').findOne({ disabled: { $ne: true } }, { sort: { _id: 1 } });
        if (banner) await copied.collection('banners').deleteMany({ _id: { $ne: banner._id } });
        await copied.close();
    }
    // The limits on logins and forms are per address, and all tests share one
    const limiter = require.resolve('express-rate-limit');
    require(limiter);
    require.cache[limiter].exports = Object.assign(() => (req, res, next) => next(), { rateLimit: () => (req, res, next) => next() });

    shiftClock(NOW);
    const seed = require('./seed');
    const db = (await mongoose.createConnection(process.env.MONGODB_URI).asPromise());
    if (!REAL_DATA) await db.dropDatabase();
    const data = seed.build();
    for (const [collection, rows] of Object.entries(data)) {
        if (REAL_DATA && collection !== 'users') continue;
        if (REAL_DATA) {
            // The test accounts, tied to members who are really there
            const members = await db.collection('members').find({ memberStatus: 'current' }).sort({ _id: 1 }).limit(rows.length).toArray();
            rows.forEach((user, i) => { if (user.member) user.member = members[i]._id; });
            await db.collection('users').deleteMany({ _id: { $in: rows.map(r => r._id) } });
        }
        // (left out, as Mongoose does, rather than null)
        await db.collection(collection).insertMany(rows, { ignoreUndefined: true });
    }
    await db.close();

    process.chdir(ROOT);
    // The site updates its stats as it starts. Waited for: two updates at once
    // give the achievements in another order each time.
    const service = require(path.join(ROOT, 'app/service'));
    const startUpUpdate = service.startUpUpdate;
    let started;
    service.startUpUpdate = function () { return started = startUpUpdate.call(service); };
    require(path.join(ROOT, 'server.js'));
    await started;

    if (!REAL_DATA) {
        // What saving these results through the site would have worked out
        await service.updateMemberStatsBulk(data.members.map(m => m._id));
        const places = new Map(data.races.map(r => [r.location.country + r.location.state, r.location]));
        for (const place of places.values()) await service.updateAllLocationAchievements(place.country, place.state);
        await service.updateAllTeamRecordAchievements();
    }
    // MongoDB deletes expired sessions by its own, real, clock
    const sessions = mongoose.connection.collection('sessions');
    for (let i = 0; i < 50; i++) {
        const dropped = await sessions.dropIndex('expires_1').then(() => true, () => false);
        if (dropped) break;
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    // Ready: what playwright.config.js waits for. And the emails, at /emails.
    http.createServer((req, res) => res.end(req.url === '/emails' ? JSON.stringify(emails) : 'ready')).listen(Number(process.env.PORT) + 1, '127.0.0.1');
    console.log('Browser tests: ready');
})().catch(err => {
    console.error(err);
    process.exit(1);
});
