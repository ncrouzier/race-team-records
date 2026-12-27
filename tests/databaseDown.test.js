// With the database out of reach, every request still gets an answer, and one
// that says it failed: a page that waits for ever, or takes an error for its
// data, is worse. No database here at all: Mongoose gives up after a moment.
const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const mongoose = require('mongoose');
const service = require('../app/service');
const User = require('../app/models/user');
const { quiet, account, id } = require('./support/routes');

// Answered without the database
const WITHOUT = [
    'POST /api/heartbeat', 'GET /api/login', 'GET /api/signup', 'GET /api/profile', 'GET /api/users/me/runner-style', 'GET /logout', 'GET /about',
    'GET /api/admin/banner-fade.svg', 'POST /api/email-templates/:type/preview',
    // (its drafts are files)
    'DELETE /api/admin/banner-drafts/:id',
    // The page itself is shown, without its preview or its distances
    'GET *', 'GET /apply',
    // Says there is nothing to warn about, or no age grade: only a help
    'GET /api/result-submissions/check', 'GET /api/volunteer-submissions/check', 'POST /api/results/checks',
    'GET /api/team-applications/agegrade', 'GET /api/agegrade',
    // Says how many of the jobs were created: none
    'POST /api/volunteerjobs/batch',
    // Keeps the standards it had
    'POST /api/refresh-agegrading-cache'
];

const requests = [];
let server, base, uploads;

beforeAll(async () => {
    uploads = fs.mkdtempSync(path.join(os.tmpdir(), 'mcrrc-database-down-'));
    process.env.PHOTO_DIR = path.join(uploads, 'photos');
    process.env.BANNER_DIR = path.join(uploads, 'banners');
    mongoose.set('bufferTimeoutMS', 30);
    const app = express();
    require('../app/asyncErrors')(app);
    app.set('view engine', 'ejs');
    app.use(express.json());
    app.use((req, res, next) => {
        req.user = Object.assign(account('admin'), { member: { _id: id(), sex: 'Female', dateofbirth: new Date('1990-01-01') } });
        req.isAuthenticated = () => true;
        req.flash = () => [];
        req.session = { destroy: done => done() };
        next();
    });
    ['get', 'post', 'put', 'delete'].forEach(method => {
        const original = app[method];
        app[method] = function (route, ...handlers) {
            if (handlers.length) requests.push([method.toUpperCase(), route]);
            return original.call(this, route, ...handlers);
        };
    });
    quiet();
    // Waited for, it fails; what every request does on the side does not matter
    jest.spyOn(User, 'updateOne').mockImplementation(() => ({
        exec: () => {}, then: (done, failed) => Promise.reject(new Error('db down')).then(done, failed)
    }));
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(require('../app/models/systeminfo'), 'findOne').mockResolvedValue({});
    const passport = { authenticate: (name, done) => () => done(new Error('db down')) };
    const files = Array.from(fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8')
        .matchAll(/^require\('\.\/(app\/\w+outes)\.js'\)\(app/gm), match => match[1]);
    for (const file of files) await require('../' + file)(app, null, passport);
    // (the answers' headers come from its cache)
    jest.spyOn(service, 'getCachedSystemInfo').mockResolvedValue(null);
    server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
    base = 'http://127.0.0.1:' + server.address().port;
});
afterAll(async () => {
    jest.restoreAllMocks();
    mongoose.set('bufferTimeoutMS', undefined);
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(uploads, { recursive: true, force: true });
});

// Enough to get past the checks of most requests, to their first query
const some = String(id());
const race = { _id: some, racename: 'Test 5K', racedate: '2026-05-01', location: { country: 'USA', state: 'MD' }, racetype: { _id: some, name: '5k', surface: 'road' } };
const BODY = {
    username: 'ana', email: 'ana@example.com', password: 'Harvest moon 5k', currentPassword: 'x', newPassword: 'Harvest moon 5k', code: '042917',
    member: { _id: some }, members: [{ _id: some }], race, racename: 'Test 5K', racedate: '2026-05-01', location: race.location, racetype: race.racetype,
    results: [{ _id: some, members: [{ _id: some }], time: 1 }], jobs: [{ memberId: some, member: { _id: some } }], eventName: 'E', jobDate: '2026-05-01',
    runnerStyle: { male: { hair: 'random' } }, crop: { left: 0, top: 0, size: 1 }, title: 'T', slug: 'test', html: '<p>x</p>', access: 'public', uniqueId: 'test',
    type: 'approval', subject: 'S', body: '<p>B</p>', projectedTimeCentiseconds: 1, name: 'N', surface: 'road', time: 1, value: true
};
const address = route => route
    .replace(/:format\([^)]*\)/, 'png').replace(/:year/, '2025').replace(/:type/, 'approval').replace(/:flag/, 'addedToEmailList')
    .replace(/:slug/, 'test').replace(/:file/, 'x.jpg').replace(/:username|:uniqueId|:token|:name/, 'test').replace(/:\w+/g, some).replace('*', '/members/test') +
    '?sex=female&type=road&age=40&racetype_id=' + some + '&racedate=2026-05-01&timeCentiseconds=100000&dateofbirth=1990-01-01&date=2026-05-01&year=2025&startdate=1&enddate=2&name=test';

test('every request answers, and says it failed', async () => {
    const wrong = [];
    await Promise.all(requests.map(async ([method, route]) => {
        const name = method + ' ' + route;
        const answer = await fetch(base + address(route), {
            method, redirect: 'manual', headers: { 'content-type': 'application/json' },
            body: method === 'GET' ? undefined : JSON.stringify(BODY), signal: AbortSignal.timeout(8000)
        }).then(async res => { const text = await res.text(); return [res.status, text.slice(0, 80)]; }, err => ['no answer', err.name]);
        if (WITHOUT.includes(name) ? !(answer[0] < 500) : !(answer[0] >= 400)) wrong.push([name, ...answer]);
    }));
    expect(requests.length).toBeGreaterThan(150);
    expect(wrong).toEqual([]);
}, 30000);
