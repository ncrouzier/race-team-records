// What a shared link to the site shows: its title, description and picture.
const Member = require('./models/member');
const Result = require('./models/result');
const Race = require('./models/race');
const { milesRun, milesText } = require('./timedRaces');

// ---- Social sharing: og:/twitter: meta tags per page -------------------
// The SPA is a single static index.ejs for every URL; Angular fills the
// page in afterwards. A link-preview crawler (iMessage, Slack, Facebook,
// Discord...) never runs that JavaScript — it reads whatever <meta> tags
// are already in the HTML this route sends. So unlike the browser tab
// title (PageTitleService, client-side), the title/description a shared
// link shows has to be decided here, before res.render.
//
// Mirrors PageTitleService's per-page titles. Pages about one thing (a
// race, a result, a series, a member) look it up: one lightweight,
// indexed lookup per request, and a lookup failure (bad id, member
// deleted, DB hiccup) never breaks the page render. The public lists,
// stats and tools have a fixed preview (PAGE_PREVIEWS); every other URL
// (log in, admin pages...) keeps the site's default description below.
const DEFAULT_OG_TITLE = 'MCRRC Racing Team';
const DEFAULT_OG_DESCRIPTION = 'MCRRC Racing Team Site: Members bios, race results and records.';

// Fixed previews by path. No description: the default one.
const PAGE_PREVIEWS = {
    '/': ['MCRRC Racing Team', 'Montgomery County Road Runners Club Racing Team: member bios, race results, team records and stats.'],
    '/members': ['Team Members', 'Meet the MCRRC Racing Team — current and past members, their bios and race results.'],
    '/results': ['Race Results', 'Every race MCRRC Racing Team members have run, searchable by distance, date and location.'],
    '/individualresults': ['Individual Results', 'Every individual result from the MCRRC Racing Team — filter by runner, distance, age group and more.'],
    '/series': ['Race Series', 'The races MCRRC Racing Team members come back to year after year — every edition, team turnout and fastest times.'],
    '/records': ['Team Records', 'MCRRC Racing Team records: the fastest times by team members at every distance.'],
    '/records/age': ['Records by Age', 'MCRRC Racing Team records by age, for men and women at every distance.'],
    '/records/year': ['Records by Year', 'The MCRRC Racing Team\'s best performances, year by year.'],
    '/stats': ['Racing Stats', 'MCRRC Racing Team by the numbers: races, distances, surfaces, age grades and series.'],
    '/stats/team': ['Racing Stats', 'MCRRC Racing Team by the numbers: races, distances, surfaces, age grades and series.'],
    '/stats/volunteering': ['Volunteering Stats', 'How the MCRRC Racing Team gives back: volunteer hours and jobs by member.'],
    '/stats/members': ['Member Stats', 'MCRRC Racing Team members by the numbers.'],
    '/stats/participation': ['Participation', 'MCRRC Racing Team members\' participation and performance over time.'],
    '/stats/awards': ['Awards', 'The MCRRC Racing Team\'s ROY and MUTROY award winners, year by year.'],
    '/stats/us-map': ['US Map', 'Where the MCRRC Racing Team has raced: every state on the map.'],
    '/stats/world-map': ['World Map', 'Where the MCRRC Racing Team has raced: every country on the map.'],
    '/stats/progress-map': ['Progress Map', 'How far the MCRRC Racing Team\'s combined race miles would take us along a route.'],
    '/tools/agegrade': ['Age Grade Calculator', 'Calculate your age-graded score and equivalent times for any race distance.'],
    '/tools/paceAdjustment': ['Pace Adjustment Calculator', 'Adjust your running pace for temperature and dew point.'],
    '/about-agegrading': ['About Age Grading', 'Where the MCRRC Racing Team\'s age grading standards come from, and which tables are in use.'],
    '/gallery': ['Gallery', 'Photos of MCRRC Racing Team members racing and volunteering.'],
    '/contact': ['Contact', 'Contact the webmaster of the MCRRC Racing Team site with comments, questions or requests.'],
    '/submit-result': ['Submit a Result', 'MCRRC Racing Team members: report your race results.'],
    '/submit-volunteer': ['Report a Volunteer Job', 'MCRRC Racing Team members: report the volunteer jobs you did for the club.']
};

function siteUrl() {
    return (process.env.SITE_URL || '').replace(/\/$/, '') || 'https://raceteam.mcrrc.org';
}

// Link-preview tags for the standalone pages (views/partials/social.ejs)
function socialFor(req, title, description, image) {
    return {
        title: title,
        description: truncate(description, 200),
        url: siteUrl() + req.originalUrl,
        image: image ? (/^https?:\/\//.test(image) ? image : siteUrl() + '/' + image.replace(/^\//, '')) :
            siteUrl() + '/images/ogimage.jpg'
    };
}

function plural(n, word) {
    return n + ' ' + word + (n === 1 ? '' : 's');
}

function truncate(text, max) {
    text = (text || '').trim();
    return text.length > max ? text.slice(0, max - 1).trim() + '…' : text;
}

// Race/result times are stored in centiseconds; H:MM:SS or M:SS, dropping
// the centiseconds — plenty of precision for a social preview
function formatRaceTime(centiseconds) {
    if (!centiseconds && centiseconds !== 0) return null;
    const totalSeconds = Math.round(centiseconds / 100);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = function (n) { return n < 10 ? '0' + n : String(n); };
    return hours > 0 ? (hours + ':' + pad(minutes) + ':' + pad(seconds)) : (minutes + ':' + pad(seconds));
}

function memberFullName(member) {
    return (member.firstname || '') + ' ' + (member.lastname || '');
}

// "Nicolas Crouzier" or "Nicolas Crouzier, Lisa Levin" — same join as the
// client's membersNamesFilter
function membersNames(members) {
    return (members || []).map(memberFullName).join(', ');
}

async function socialMetaForPath(path, query) {
    let m;

    if ((m = path.match(/^\/races\/([0-9a-fA-F]{24})/))) {
        const race = await Race.findById(m[1]).select('racename racedate location').lean().catch(function () { return null; });
        if (!race) return null;
        const year = race.racedate ? new Date(race.racedate).getUTCFullYear() : '';
        const place = race.location && (race.location.state || race.location.country);
        return {
            ogTitle: race.racename + (year ? ' (' + year + ')' : ''),
            ogDescription: truncate(
                race.racename + (place ? ' — ' + place : '') +
                '. See the MCRRC Racing Team\'s results and achievements from this race.', 200)
        };
    }

    if ((m = path.match(/^\/results\/([0-9a-fA-F]{24})/))) {
        const result = await Result.findById(m[1])
            .select('members race.racename race.racedate race.racetype time miles agegrade').lean().catch(function () { return null; });
        if (!result || !result.race) return null;
        const year = result.race.racedate ? new Date(result.race.racedate).getUTCFullYear() : '';
        const names = membersNames(result.members);
        const miles = milesRun(result, result.race.racetype);
        const time = miles ? milesText(miles) : formatRaceTime(result.time);
        let description = names ? names + "'s result at " + result.race.racename : result.race.racename;
        if (time) description += ': ' + time;
        description += '. See more MCRRC Racing Team results.';
        return {
            ogTitle: (names || 'Result') + ' – ' + result.race.racename + (year ? ' (' + year + ')' : ''),
            ogDescription: truncate(description, 200)
        };
    }

    if ((m = path.match(/^\/series\/([0-9a-fA-F]{24})/))) {
        const preview = await require('./raceSeriesRoutes').seriesPreview(m[1]);
        if (!preview) return null;
        const sum = preview.summary;
        let text = preview.name + ' — ' + plural(sum.editions, 'edition') +
            (sum.firstYear === sum.lastYear ? ' in ' + sum.firstYear : ' since ' + sum.firstYear) + ', ' +
            plural(sum.runners, 'team member') + ', ' + plural(sum.results, 'result') + '.';
        const best = function (list) { return list && list[0] && (list[0].miles ? milesText(list[0].miles) : formatRaceTime(list[0].time)); };
        if (sum.teamSeries) {
            if (best(preview.bests.teams)) text += (sum.timed ? ' Farthest team: ' : ' Fastest team: ') + best(preview.bests.teams) + '.';
        } else {
            const bests = [];
            if (best(preview.bests.men)) bests.push(best(preview.bests.men) + ' (men)');
            if (best(preview.bests.women)) bests.push(best(preview.bests.women) + ' (women)');
            if (bests.length) text += ' Team bests: ' + bests.join(', ') + '.';
        }
        if (preview.clubRace) text += ' MCRRC club race.';
        return { ogTitle: preview.name, ogDescription: truncate(text, 200) };
    }

    // A year in review: its share image is the preview's picture
    if ((m = path.match(/^\/stats\/year-in-review\/(\d{4})\/?$/)) ||
        (m = path.match(/^\/members\/([^\/]+)\/year-in-review\/(\d{4})\/?$/))) {
        const yir = require('./yearInReviewRoutes');
        const team = m.length === 2;
        const year = Number(team ? m[1] : m[2]);
        if (!require('./yearInReview').validYear(year)) return null;
        const data = team ? await yir.getTeamYear(year) : await yir.getMemberYear(m[1], year);
        if (!data) return null;
        const t = data.totals;
        if (team) {
            return {
                ogTitle: 'MCRRC Racing Team – ' + year + ' in review',
                ogDescription: truncate(plural(t.results, 'result') + ' by ' + plural(t.runners, 'member') + ', ' +
                    Math.round(t.miles).toLocaleString('en-US') + ' miles, ' + plural(t.pbs, 'personal best') + ' and ' +
                    plural(data.teamRecords.length, 'team record') + (data.partial ? ' so far.' : '.'), 200),
                ogImage: siteUrl() + '/api/year-in-review/team/' + year + '/image.png'
            };
        }
        const name = (data.member.firstname + ' ' + data.member.lastname).trim();
        return {
            ogTitle: name + ' – ' + year + ' in review',
            ogDescription: truncate(name + '\'s ' + year + ' with the MCRRC Racing Team: ' + plural(t.races, 'race') + ', ' +
                Math.round(t.miles).toLocaleString('en-US') + ' miles' +
                (data.pbs.length ? ', ' + plural(data.pbs.length, 'personal best') : '') +
                (data.bestAgeGrade ? ', best age grade ' + data.bestAgeGrade.agegrade.toFixed(1) + '%' : '') +
                (data.partial ? ' so far.' : '.'), 200),
            // With the picks the page's address carries (best race, food)
            ogImage: siteUrl() + '/api/year-in-review/members/' + encodeURIComponent(data.member.username) + '/' + year + '/image.png' +
                (function () {
                    const picks = yir.picksFrom(query || {});
                    const parts = Object.keys(picks).filter(k => picks[k]).map(k => k + '=' + encodeURIComponent(picks[k]));
                    return parts.length ? '?' + parts.join('&') : '';
                })()
        };
    }

    const findMember = function (username) {
        return Member.findOne({ username: username }).select('firstname lastname bio').lean().catch(function () { return null; });
    };

    // Two runners compared: /members/head-to-head/:a/:b and
    // /members/:a/head-to-head/:b. A race counts when they each have a
    // result of their own in it, as on the page (not on one relay team).
    if ((m = path.match(/^\/members\/head-to-head\/([^\/]+)\/([^\/]+)/)) ||
        (m = path.match(/^\/members\/([^\/]+)\/head-to-head\/([^\/]+)/))) {
        const [a, b] = await Promise.all([findMember(m[1]), findMember(m[2])]);
        if (!a || !b) return null;
        const [ra, rb] = await Promise.all([a, b].map(function (x) {
            return Result.find({ 'members._id': x._id }).select('race._id').lean();
        }));
        const together = new Set(ra.map(function (r) { return String(r._id); }).filter(function (id) {
            return rb.some(function (r) { return String(r._id) === id; });
        }));
        const racesB = new Set(rb.filter(function (r) { return !together.has(String(r._id)); }).map(function (r) { return String(r.race._id); }));
        const shared = new Set(ra.filter(function (r) { return !together.has(String(r._id)) && racesB.has(String(r.race._id)); })
            .map(function (r) { return String(r.race._id); })).size;
        const nameA = memberFullName(a).trim(), nameB = memberFullName(b).trim();
        return {
            ogTitle: nameA + ' vs ' + nameB,
            ogDescription: 'Head-to-head: ' + nameA + ' and ' + nameB + ' have raced each other ' +
                (shared === 1 ? 'once' : shared + ' times') + '.'
        };
    }

    // A single member's own pages
    if ((m = path.match(/^\/members\/([^\/]+)(?:\/([^\/]+))?/)) && m[1] !== 'head-to-head') {
        const member = await findMember(m[1]);
        if (!member) return null;
        const name = memberFullName(member).trim();
        if (m[2] === 'stats') {
            const races = await Result.countDocuments({ 'members._id': member._id });
            return {
                ogTitle: name + ' – Stats',
                ogDescription: name + '\'s racing stats: ' + plural(races, 'race') + ', with distances, surfaces and personal bests.'
            };
        }
        if (m[2] === 'head-to-head') {
            return {
                ogTitle: name + ' – Head to Head',
                ogDescription: 'Compare ' + name + '\'s races with any other MCRRC Racing Team member.'
            };
        }
        if (m[2] === 'volunteer-jobs') {
            return {
                ogTitle: name + ' – Volunteer Jobs',
                ogDescription: name + '\'s volunteer jobs for the MCRRC Racing Team.'
            };
        }
        const bioText = truncate((member.bio || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '), 160);
        return {
            ogTitle: name,
            ogDescription: truncate(name + ' — MCRRC Racing Team. ' +
                (bioText || 'See race results, stats and achievements.'), 200)
        };
    }

    const fixed = PAGE_PREVIEWS[path.length > 1 ? path.replace(/\/+$/, '') : path];
    if (fixed) return { ogTitle: fixed[0], ogDescription: fixed[1] };

    return null;
}

module.exports = {
    DEFAULT_OG_TITLE,
    DEFAULT_OG_DESCRIPTION,
    siteUrl,
    socialFor,
    socialMetaForPath
};
