// Who may call each request the server answers. A request added, moved to
// another file or given another guard shows up here as a difference: change
// the list only when that is what you want.
//
// Only the guard on the route is checked. Some requests also check inside
// (a member may change their own bio, an application's emails by role...).
const express = require('express');
const fs = require('fs');
const path = require('path');
const service = require('../app/service');

const EXPECTED = {
    // Anyone
    open: [
        'GET /{*path}',
        'GET /about',
        'GET /api/agegrade',
        'GET /api/banners',
        'GET /api/bookmarklet/roster',
        'POST /api/forgot',
        'POST /api/heartbeat',
        'GET /api/locations',
        'GET /api/login',
        'POST /api/login',
        'POST /api/login/magic',
        'POST /api/login/magic-code',
        'POST /api/login/magic/:token',
        'GET /api/members',
        'GET /api/members/:member_id',
        'GET /api/members/:member_id/pbs',
        'GET /api/members/:member_id/thumbnail.jpg',
        'GET /api/members/:member_id/volunteerjobs',
        'GET /api/members/:username/records',
        'GET /api/on-this-day',
        'GET /api/raceinfos',
        'GET /api/races',
        'GET /api/races/:race_id',
        'GET /api/racetypes',
        'GET /api/racetypes/:racetype_id',
        'GET /api/reset/:token',
        'POST /api/reset/:token',
        'POST /api/result-submissions',
        'GET /api/result-submissions/check',
        'GET /api/result-submissions/form',
        'GET /api/results',
        'GET /api/results/:id/equivalents',
        'GET /api/results/:result_id',
        'GET /api/results/:result_id/detail',
        'GET /api/series',
        'GET /api/series/:id',
        'GET /api/series/by-race/:raceId',
        'GET /api/series/club-participation',
        'GET /api/series/index',
        'GET /api/series/stats',
        'GET /api/signup',
        'POST /api/signup',
        'GET /api/stats/volunteering',
        'GET /api/systeminfos/:name',
        'POST /api/team-applications',
        'GET /api/team-applications/agegrade',
        'POST /api/volunteer-submissions',
        'GET /api/volunteer-submissions/check',
        'GET /api/volunteer-submissions/form',
        'GET /api/volunteerjobs',
        'GET /api/weather/current',
        'GET /api/year-in-review/members/:username/:year',
        'GET /api/year-in-review/members/:username/:year/image.png',
        'GET /api/year-in-review/members/:username/:year/image.webp',
        'GET /api/year-in-review/team/:year',
        'GET /api/year-in-review/team/:year/image.png',
        'GET /api/year-in-review/team/:year/image.webp',
        'GET /apply',
        'GET /form/:uniqueId',
        'GET /logout',
        'GET /pages/:slug',
        'POST /sendEmail',
        'GET /uploads/banners/:file',
        'GET /uploads/photos/:file'
    ],
    // Logged in
    isLoggedIn: [
        'GET /api/agegrade/calculate',
        'GET /api/comprace-forms/:uniqueId/detail',
        'GET /api/comprace-forms/:uniqueId/my-response',
        'POST /api/comprace-forms/:uniqueId/responses',
        'DELETE /api/comprace-forms/:uniqueId/responses/mine',
        'PUT /api/comprace-forms/:uniqueId/responses/mine',
        'DELETE /api/corrections/:id',
        'PUT /api/members/:member_id/bio',
        'DELETE /api/members/:member_id/photo',
        'PUT /api/members/:member_id/photo',
        'GET /api/members/:member_id/thumbnail-crop',
        'PUT /api/members/:member_id/thumbnail-crop',
        'GET /api/members/me/results',
        'GET /api/profile',
        'PUT /api/profile',
        'POST /api/profile/change-password',
        'GET /api/results/:resultId/correction',
        'POST /api/results/:resultId/correction',
        'GET /api/users/me/runner-style',
        'PUT /api/users/me/runner-style'
    ],
    // Logged in, with a known role
    isUserLoggedIn: [
        'GET /api/stats/participation'
    ],
    // Captains and admins
    isCaptainOrAdminLoggedIn: [
        'GET /api/comprace-forms',
        'POST /api/comprace-forms',
        'DELETE /api/comprace-forms/:id',
        'PUT /api/comprace-forms/:id',
        'GET /api/comprace-forms/:id/responses',
        'DELETE /api/comprace-forms/:id/responses/:responseId',
        'GET /api/email-logs',
        'GET /api/email-logs/:id',
        'GET /api/email-templates',
        'DELETE /api/email-templates/:type',
        'PUT /api/email-templates/:type',
        'POST /api/email-templates/:type/preview',
        'GET /api/team-applications',
        'GET /api/team-applications/:id',
        'POST /api/team-applications/:id/approve',
        'GET /api/team-applications/:id/email-template',
        'PUT /api/team-applications/:id/flags/:flag',
        'GET /api/team-applications/:id/member-matches',
        'POST /api/team-applications/:id/reject',
        'POST /api/team-applications/:id/send-email',
        'GET /api/volunteerjobs/:job_id'
    ],
    // Admins
    isAdminLoggedIn: [
        'GET /api/activitylogs',
        'DELETE /api/activitylogs/:id',
        'POST /api/activitylogs/:id/seen',
        'GET /api/activitylogs/actions',
        'POST /api/activitylogs/mark-seen',
        'GET /api/activitylogs/unseen-count',
        'POST /api/admin/banner-drafts',
        'DELETE /api/admin/banner-drafts/:id',
        'GET /api/admin/banner-drafts/:id/photo.jpg',
        'POST /api/admin/banner-drafts/:id/preview',
        'POST /api/admin/banner-drafts/:id/save',
        'GET /api/admin/banner-fade.svg',
        'GET /api/admin/banners',
        'DELETE /api/admin/banners/:id',
        'PUT /api/admin/banners/:id',
        'GET /api/admin/banners/name-available',
        'GET /api/agegrading/meta',
        'GET /api/agegrading/table',
        'GET /api/corrections',
        'POST /api/corrections/:id/dismiss',
        'POST /api/corrections/:id/saved',
        'POST /api/extract-table',
        'GET /api/hosted-pages',
        'POST /api/hosted-pages',
        'DELETE /api/hosted-pages/:id',
        'PUT /api/hosted-pages/:id',
        'POST /api/members',
        'DELETE /api/members/:member_id',
        'PUT /api/members/:member_id',
        'GET /api/parkrun-check',
        'POST /api/parkrun-check/latest',
        'GET /api/race-series',
        'POST /api/race-series',
        'DELETE /api/race-series/:id',
        'GET /api/race-series/:id',
        'PUT /api/race-series/:id',
        'POST /api/race-series/:id/add',
        'POST /api/race-series/:id/club-race',
        'POST /api/race-series/:id/confirm',
        'POST /api/race-series/:id/distinct',
        'POST /api/race-series/:id/merge',
        'POST /api/race-series/:id/move',
        'PUT /api/race-series/:id/races/:raceId',
        'POST /api/race-series/:id/reject',
        'POST /api/race-series/candidates',
        'POST /api/race-series/confirm',
        'GET /api/race-series/possible-merges',
        'GET /api/race-series/ungrouped',
        'DELETE /api/raceinfos/:race_id',
        'PUT /api/races/:race_id',
        'POST /api/races/match',
        'POST /api/racetypes',
        'DELETE /api/racetypes/:racetype_id',
        'PUT /api/racetypes/:racetype_id',
        'POST /api/refresh-agegrading-cache',
        'GET /api/result-submissions',
        'POST /api/result-submissions/:id/added',
        'POST /api/result-submissions/:id/already',
        'POST /api/result-submissions/:id/dismiss',
        'POST /api/result-submissions/:id/reopen',
        'GET /api/result-submissions/highlights',
        'POST /api/results',
        'DELETE /api/results/:result_id',
        'PUT /api/results/:result_id',
        'POST /api/results/bulk',
        'PUT /api/results/bulk',
        'POST /api/results/checks',
        'DELETE /api/team-applications/:id',
        'POST /api/team-applications/:id/reopen',
        'GET /api/users',
        'POST /api/users',
        'DELETE /api/users/:user_id',
        'PUT /api/users/:user_id',
        'GET /api/volunteer-submissions',
        'POST /api/volunteer-submissions/:id/added',
        'POST /api/volunteer-submissions/:id/already',
        'POST /api/volunteer-submissions/:id/dismiss',
        'POST /api/volunteer-submissions/:id/reopen',
        'POST /api/volunteerjobs',
        'DELETE /api/volunteerjobs/:job_id',
        'PUT /api/volunteerjobs/:job_id',
        'POST /api/volunteerjobs/batch',
        'GET /updateAchievements',
        'GET /updateAgeGrade',
        'GET /updatePBsandAchivements',
        'GET /updateResultsUpdateDatesAndCreatedAt'
    ]
};

const GUARDS = Object.keys(EXPECTED).filter(name => name !== 'open');
const METHODS = ['get', 'post', 'put', 'delete', 'patch', 'all'];

test('every request has the guard listed here', async () => {
    jest.spyOn(require('../app/models/systeminfo'), 'findOne').mockResolvedValue({});
    const app = express();
    const found = { open: [] };
    GUARDS.forEach(name => { found[name] = []; });
    METHODS.forEach(method => {
        const original = app[method];
        app[method] = function (route, ...handlers) {
            // app.get('setting') reads a setting
            if (handlers.length) {
                const guard = GUARDS.find(name => handlers[0] === service[name]);
                found[guard || 'open'].push(method.toUpperCase() + ' ' + route);
            }
            return original.call(this, route, ...handlers);
        };
    });

    // The files server.js loads, in its order
    const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
    const files = Array.from(server.matchAll(/^require\('\.\/(app\/\w+outes)\.js'\)\(app/gm), match => match[1]);
    expect(files[files.length - 1]).toBe('app/routes');
    for (const file of files) await require('../' + file)(app, null, {});

    const byPath = (a, b) => a.split(' ')[1].localeCompare(b.split(' ')[1]) || a.localeCompare(b);
    const sorted = lists => Object.fromEntries(Object.keys(lists).map(name => [name, lists[name].slice().sort(byPath)]));
    expect(sorted(found)).toEqual(sorted(EXPECTED));
});
