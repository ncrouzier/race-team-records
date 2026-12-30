// UltraSignup results for the result extractor (POST /api/extract-table): most
// ultras, and most timed races.
//
// An event's results page (ultrasignup.com/results_event.aspx?did=99181) is
// filled in by JavaScript, so its source has no results. They come from the
// page's own feed, /service/events.svc/results/<did>/1/json, which needs no
// key; the race's name, day and state are in the page.
//
// At a timed race the feed has the distance where the time is otherwise
// ("15.39" for "3:23:26"), without saying in miles or kilometers: miles unless
// the admin says otherwise in the extractor's column list. Some also give the
// time of the last lap.
//
// fetchUltraSignup takes the HTTP getter (axios.get) so the rest can be tested
// without the network: tests/ultrasignup.test.js.
const cheerio = require('cheerio');
const { states } = require('../config/locations');

const STATE_CODES = new Set(states.map(s => s.code));

// The event's number, of its results page (or the one for phones)
function parseUrl(url) {
    const event = /^https?:\/\/(?:[^/]+\.)?ultrasignup\.com\/(?:m_)?results_event\.aspx\?(?:[^#]*&)?did=(\d+)/i.exec(url || '');
    return event && event[1];
}

const clock = text => /:/.test(text || '') ? text : '';

// The feed's runners -> { headers, data } as the extractor takes them
function buildTable(runners) {
    // Who did not finish or start has no place, and would count in the totals
    const finished = runners.filter(r => r.place > 0);
    const timed = finished.length > 0 && finished.every(r => /^\d+(\.\d+)?$/.test(r.formattime));
    const laps = timed && finished.some(r => clock(r.distance_time));
    const data = finished.map(r => ({
        Place: String(r.place),
        Name: ((r.firstname || '') + ' ' + (r.lastname || '')).trim(),
        ...(timed ? { Distance: r.formattime } : {}),
        ...(!timed || laps ? { Time: clock(timed ? r.distance_time : r.formattime) } : {}),
        Gender: r.gender || '',
        'Gender Place': r.gender_place > 0 ? String(r.gender_place) : '',
        // "F40-49": places are counted in it, and the feed's own mixes the sexes
        'Age Group': r.agegroup ? (r.gender || '') + r.agegroup : ''
    }));
    return { headers: data.length ? Object.keys(data[0]) : [], data };
}

// "2023 Farm Park Challenge 3hrs - Results", "Saturday, May 6, 2023 @ 7:00 AM"
// and "Derwood, MD • 10hrs, 6hrs, 3hrs"
function pageInfo(html) {
    const $ = cheerio.load(html || '');
    const text = selector => $(selector).first().text().replace(/\s+/g, ' ').trim();
    const info = { pageTitle: text('title').replace(/\s*-?\s*results\s*$/i, '') || 'UltraSignup race' };
    const day = new Date(text('.event-date').replace(/@.*$/, '').trim() + ' UTC');
    if (!isNaN(day.getTime())) info.raceDay = day.toISOString().slice(0, 10);
    // The state only: which country a race abroad is in is not said in our codes
    const state = /,\s*([A-Z]{2})\s*(?:•|$)/.exec(text('.subtitle'));
    if (state && STATE_CODES.has(state[1])) info.location = { country: 'USA', state: state[1] };
    return info;
}

async function fetchUltraSignup(url, get, headers) {
    const id = parseUrl(url), site = 'https://ultrasignup.com/';
    const [feed, page] = await Promise.all([
        get(site + 'service/events.svc/results/' + id + '/1/json', { headers: { ...headers, Accept: 'application/json' }, timeout: 60000 }),
        // The name, day and place: a bonus, never a reason to fail
        get(site + 'results_event.aspx?did=' + id, { headers, timeout: 15000 }).catch(() => ({}))
    ]);
    if (!Array.isArray(feed.data) || !feed.data.length) {
        const err = new Error('UltraSignup has no results for this event');
        err.status = 400;
        throw err;
    }
    return { ...buildTable(feed.data), ...pageInfo(typeof page.data === 'string' ? page.data : ''), resultUrl: site + 'results_event.aspx?did=' + id };
}

module.exports = { parseUrl, buildTable, pageInfo, fetchUltraSignup };
