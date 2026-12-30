// Reading results from other sites: the result extractor, the parkrun check
// and the results bookmark's list of members. Fetching a page: app/pageFetch.js;
// finding the results in it: app/resultTableParser.js.
const service = require('./service');
const runsignup = require('./runsignup');
const athlinks = require('./athlinks');
const ultrasignup = require('./ultrasignup');
const axios = require('axios');
const parkrunCheck = require('./parkrunCheck');
const { parkrunMetadata } = parkrunCheck;
const { createParkrunFetcher } = require('./parkrunFetch');
const mika = require('./mika');
const escapeRegex = require('./escapeRegex');
const bookmarkletRoster = require('./bookmarkletRoster');
const { parseResultsTableFromHtml, pagePaste } = require('./resultTableParser');
const { SCRAPE_USER_AGENT, isBotChallenge, fetchPageHtml } = require('./pageFetch');
const Member = require('./models/member');
const Result = require('./models/result');
const Race = require('./models/race');

module.exports = function (app) {

    // The team on a race day, for the results bookmark on another site
    // (app/bookmarkletRoster.js): open to any origin, no login, no cookies
    app.get('/api/bookmarklet/roster', async function (req, res) {
        res.set('Access-Control-Allow-Origin', '*');
        res.set('Cache-Control', 'no-store');
        const day = bookmarkletRoster.parseDay(req.query.date);
        if (!day) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
        try {
            const members = await Member.find({}).select('firstname lastname sex membershipDates alternateFullNames').lean();
            res.json({ date: req.query.date, team: bookmarkletRoster.rosterOn(members, day) });
        } catch (err) {
            console.error('Bookmark roster failed:', err.message);
            res.status(500).json({ error: 'Could not read the team' });
        }
    });

    // ---- The parkrun check (result extractor page; app/parkrunCheck.js) ----

    // The parkruns worth checking: run 5+ times, or in the last 3 months
    app.get('/api/parkrun-check', service.isAdminLoggedIn, async function (req, res) {
        try {
            const [races, results] = await Promise.all([
                Race.find({ racename: /parkrun/i }).select('racename racedate location').lean(),
                Result.find({ 'race.racename': /parkrun/i, resultlink: /parkrun\./i })
                    .select('resultlink race.racename race.racedate').lean()
            ]);
            const links = results.map(r => ({ racename: r.race.racename, racedate: r.race.racedate, resultlink: r.resultlink }));
            res.json({ parkruns: parkrunCheck.buildList(races, links), minRuns: parkrunCheck.MIN_RUNS, recentDays: parkrunCheck.RECENT_DAYS });
        } catch (err) {
            console.error('Parkrun check list failed:', err);
            res.status(500).json({ error: 'Could not list the parkruns' });
        }
    });

    // A parkrun results page: through the proxy, else directly
    // (app/parkrunFetch.js)
    const fetchParkrunPage = createParkrunFetcher({
        get: axios.get,
        proxyUrl: process.env.PARKRUN_PROXY_URL,
        proxyKey: process.env.PARKRUN_PROXY_KEY,
        headers: {
            'User-Agent': SCRAPE_USER_AGENT,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9'
        },
        isBlocked: isBotChallenge,
        parseTable: html => parseResultsTableFromHtml(html),
        warn: message => console.warn(message)
    });

    // One parkrun's results: its latest, or those of a date. The table as
    // /api/extract-table gives it, the event's own address, and whether that
    // event is already saved. body: { url, date? }: url a parkrun results
    // address (the list's latestUrl); date "2026-11-14" for that day's event
    // (parkrun's .../results/2026-11-14/: a 404, { noEvent }, when there was
    // none). Every answer says how many pages it took from parkrun (requests).
    app.post('/api/parkrun-check/latest', service.isAdminLoggedIn, async function (req, res) {
        const body = req.body || {};
        const base = parkrunCheck.eventBase(body.url);
        if (!base) return res.status(400).json({ success: false, error: 'Not a parkrun results address' });
        const date = body.date;
        if (date !== undefined && date !== null && isNaN(parkrunCheck.dayTime(date))) {
            return res.status(400).json({ success: false, error: 'date must be YYYY-MM-DD' });
        }
        let requests = 0;
        const fetchPage = url => { requests++; return fetchParkrunPage(url); };
        try {
            let page;
            if (!date) {
                page = await fetchPage(parkrunCheck.latestResultsUrl(base));
                if (page.missing) return res.status(502).json({ success: false, requests, error: 'The page is not a parkrun results page' });
            } else {
                page = await fetchPage(parkrunCheck.dateResultsUrl(base, date));
                // No event that day, or (should parkrun redirect) another day's
                if (page.missing || page.meta.raceDay !== date) {
                    return res.json({ success: true, noEvent: true, date: date, requests });
                }
            }
            const meta = page.meta;
            if (!page.parsed) {
                return res.status(502).json({ success: false, requests, error: 'No results table on ' + meta.pageTitle });
            }
            // Saved under the event's own number: latestresults moves on next week
            const resultUrl = parkrunCheck.eventResultsUrl(base, meta.eventNumber);
            const [linked, named] = await Promise.all([
                Result.exists({ resultlink: { $in: parkrunCheck.linkVariants(resultUrl) } }),
                Race.exists({ racename: new RegExp('^' + escapeRegex(meta.pageTitle) + '$', 'i') })
            ]);
            res.json({
                success: true,
                fetchedVia: page.via,
                source: 'parkrun',
                headers: page.parsed.headers,
                data: page.parsed.data,
                pageTitle: meta.pageTitle,
                raceDay: meta.raceDay,
                eventNumber: meta.eventNumber,
                resultUrl: resultUrl,
                alreadyAdded: !!(linked || named),
                requests
            });
        } catch (err) {
            console.error('Parkrun check failed for ' + base.origin + '/' + base.slug + ':', err.message);
            res.status(502).json({ success: false, requests, error: err.refused ? err.message : 'Could not fetch the results: ' + err.message });
        }
    });

    // Add this with other route definitions
    app.post('/api/extract-table', service.isAdminLoggedIn, async function (req, res) {
        // Steps in the server log when DEBUG_TRACE is on (app/requestTrace.js)
        const trace = req.trace || (() => {});
        try {
            const { url, htmlSource, tableIndex } = req.body;

            // Pasted page source. Two jobs: it is the way in for a host that
            // refuses server-side requests outright (the browser can load the
            // page even when we cannot), and it is how parkrun results get in,
            // since parkrun blocks scraping. Either way the table itself is
            // found generically; only the page metadata is site-specific.
            if (htmlSource) {
                // The bookmarklet's copy (public/bookmarklets/results.js) of
                // an Athlinks race: the runners, not a page
                const athlinksPaste = athlinks.fromPaste(htmlSource);
                if (athlinksPaste) {
                    trace('Athlinks copy: ' + athlinksPaste.results.length + ' runners');
                    return res.json(Object.assign({
                        success: true,
                        fetchedVia: 'athlinks-bookmarklet',
                        source: 'athlinks'
                    }, athlinks.toExtraction(athlinksPaste)));
                }
                // ...or its copy of a mika:timing race (Boston, Chicago,
                // Berlin, London): the team's possible runners and totals
                const mikaPaste = mika.fromPaste(htmlSource);
                if (mikaPaste) {
                    trace('mika:timing copy from ' + mikaPaste.host + ': ' + mikaPaste.runners.length + ' possible runners');
                    return res.json(Object.assign({
                        success: true,
                        fetchedVia: 'mika-bookmarklet',
                        source: 'mika'
                    }, mika.toExtraction(mikaPaste)));
                }
                // ...or its copy of a RunSignUp result set
                const runsignupPaste = runsignup.fromPaste(htmlSource);
                if (runsignupPaste) {
                    trace('RunSignUp copy: ' + runsignupPaste.results.length + ' runners; asking the race API');
                    const rsu = await runsignup.fromPastePayload(runsignupPaste, axios.get, { 'User-Agent': SCRAPE_USER_AGENT });
                    trace('table built: ' + rsu.data.length + ' rows' + (rsu.raceDay ? ', race day ' + rsu.raceDay : ', no race day'));
                    return res.json({
                        success: true,
                        fetchedVia: 'runsignup-bookmarklet',
                        source: 'runsignup',
                        headers: rsu.headers,
                        data: rsu.data,
                        pageTitle: rsu.pageTitle,
                        raceDay: rsu.raceDay,
                        distance: rsu.distance,
                        location: rsu.location,
                        resultSetName: rsu.resultSetName,
                        truncated: rsu.truncated,
                        total: rsu.total,
                        resultUrl: rsu.resultUrl
                    });
                }

                // A bookmark copy that no longer reads (cut short, or pasted
                // onto another): said plainly, not "no table in the HTML"
                if (/^\s*\{\s*"mcrrc/.test(htmlSource) && !pagePaste(htmlSource)) {
                    trace('damaged bookmark copy, starts ' + JSON.stringify(htmlSource.slice(0, 40)) + ', ends ' + JSON.stringify(htmlSource.slice(-40)));
                    return res.status(400).json({
                        success: false,
                        error: 'The pasted bookmark copy is incomplete or holds more than one copy. Clear the box, click the bookmark again on the results page, and paste once.'
                    });
                }

                // ...or its copy of a whole page (mcrrc.org, any other
                // site): the page's source, and the address it came from
                const pageCopy = pagePaste(htmlSource);
                const pageHtml = pageCopy ? pageCopy.html : htmlSource;
                const pageUrl = pageCopy ? pageCopy.url : null;

                trace((pageCopy ? 'page copy of ' + pageUrl : 'pasted HTML') + ': parsing the table');
                const parsed = parseResultsTableFromHtml(pageHtml, tableIndex);
                trace(parsed ? 'table parsed: ' + parsed.data.length + ' rows' : 'no table found');
                if (!parsed) {
                    return res.status(400).json({
                        success: false,
                        error: pageCopy
                            ? 'No results table found on the page the bookmark copied (' + (pageUrl || 'no address') + ').'
                            : 'No results table found in the pasted HTML. Make sure you copied the whole page source, including the results.'
                    });
                }

                const parkrun = parkrunMetadata(pageHtml);
                // A parkrun page is saved under its event's own number:
                // latestresults moves on next week
                const parkrunBase = parkrun && parkrun.eventNumber && parkrunCheck.eventBase(pageUrl);
                return res.json({
                    success: true,
                    // How the page was fetched, shown to the admin
                    fetchedVia: pageCopy ? 'page-bookmarklet' : 'pasted',
                    headers: parsed.headers,
                    data: parsed.data,
                    pageTitle: (parkrun && parkrun.pageTitle) || parsed.pageTitle,
                    raceDate: parkrun && parkrun.raceDate,
                    raceDay: parkrun && parkrun.raceDay,
                    // Lets the client pick parkrun's column names and its
                    // "3:21 PB" time quirk, instead of assuming every paste is
                    // a parkrun page the way it used to.
                    source: parkrun ? 'parkrun' : 'generic',
                    // The page's address, from the bookmark: the result link,
                    // and the site whose column names to expect (mcrrc.org's)
                    sourceUrl: pageUrl,
                    resultUrl: parkrunBase ? parkrunCheck.eventResultsUrl(parkrunBase, parkrun.eventNumber) : pageUrl,
                    tables: parsed.tables
                });
            }

            if (!url) {
                return res.status(400).json({ success: false, error: 'URL is required' });
            }

            if (runsignup.parseUrl(url)) {
                // RunSignUp's system, on runsignup.com or a race's own domain
                // (turkeychase.com/Race/Results/97804): the results feed, page
                // by page, and the race's date, distance and state from
                // RunSignUp's race API (app/runsignup.js)
                const rsu = await runsignup.fetchRunSignUp(url, axios.get, {
                    'User-Agent': SCRAPE_USER_AGENT,
                    'Accept-Language': 'en-US,en;q=0.9'
                });
                if (rsu.needsChoice) {
                    // No result set in the address and no single obvious one
                    return res.json({
                        success: false,
                        needsChoice: true,
                        pageTitle: rsu.pageTitle,
                        resultSets: rsu.resultSets,
                        error: rsu.resultSets.length
                            ? 'This race has several result sets: pick one.'
                            : 'No results posted on this RunSignUp race yet.'
                    });
                }
                res.json({
                    success: true,
                    // How the page was fetched, shown to the admin
                    fetchedVia: 'runsignup-api',
                    headers: rsu.headers,
                    data: rsu.data,
                    pageTitle: rsu.pageTitle,
                    raceDay: rsu.raceDay,
                    distance: rsu.distance,
                    location: rsu.location,
                    resultSetName: rsu.resultSetName,
                    truncated: rsu.truncated,
                    total: rsu.total
                });
            } else if (ultrasignup.parseUrl(url)) {
                // Its results feed, and the day and state from the page
                // (app/ultrasignup.js)
                const found = await ultrasignup.fetchUltraSignup(url, axios.get, { 'User-Agent': SCRAPE_USER_AGENT });
                res.json(Object.assign({
                    success: true,
                    // How the page was fetched, shown to the admin
                    fetchedVia: 'ultrasignup-api',
                    source: 'ultrasignup'
                }, found));
            } else if (url.includes('parkrun.')) {
                // Through the proxy, else directly (fetchParkrunPage), and read
                // the way the parkrun check reads it: parkrunMetadata for the
                // event and its date (either way parkrun writes it), the
                // generic parser for the table
                let page;
                try {
                    page = await fetchParkrunPage(url);
                } catch (err) {
                    console.error('parkrun fetch failed:', err.message);
                    return res.status(502).json({
                        success: false,
                        error: err.refused ? err.message : 'Failed to retrieve the parkrun page: ' + err.message
                    });
                }
                if (page.missing) {
                    return res.status(404).json({
                        success: false,
                        error: 'Not a parkrun results page, or that event has not been run yet'
                    });
                }
                if (!page.parsed) {
                    return res.status(400).json({ success: false, error: 'No results table on ' + page.meta.pageTitle });
                }
                res.json({
                    success: true,
                    // How the page was fetched, shown to the admin
                    fetchedVia: page.via,
                    source: 'parkrun',
                    headers: page.parsed.headers,
                    data: page.parsed.data,
                    pageTitle: page.meta.pageTitle,
                    raceDate: page.meta.raceDate,
                    raceDay: page.meta.raceDay,
                    tables: page.parsed.tables
                });
            } else if (url.includes('athlinks.com')) {
                // Athlinks' results feed, 100 runners a request
                // (app/athlinks.js). Athlinks now often refuses servers; the
                // error then points to the bookmarklet.
                const payload = await athlinks.fetchAthlinks(url, axios.get, { 'User-Agent': SCRAPE_USER_AGENT });
                const extraction = athlinks.toExtraction(payload);
                res.json(Object.assign({
                    success: true,
                    // How the page was fetched, shown to the admin
                    fetchedVia: 'athlinks-api',
                    source: 'athlinks'
                }, extraction));
            } else {
                // Original MCRRC parsing logic or any other compatible (unlikely).
                // Goes through fetchPageHtml so a Cloudflare 403 is retried via
                // the proxy instead of failing outright.
                const page = await fetchPageHtml(url);
                const parsed = parseResultsTableFromHtml(page.html, tableIndex);

                if (!parsed) {
                    return res.status(400).json({
                        success: false,
                        error: 'No results table found on the page'
                    });
                }

                res.json({
                    success: true,
                    // How the page was fetched, shown to the admin
                    fetchedVia: page.via,
                    headers: parsed.headers,
                    data: parsed.data,
                    pageTitle: parsed.pageTitle,
                    tables: parsed.tables
                });
            }
        } catch (error) {
            trace('failed: ' + error.message);
            console.error('Error extracting table:', error);
            // A site blocking us is not a server fault, and the admin can act on
            // it (paste the HTML instead), so say so rather than "500".
            if (error.scrapeBlocked) {
                return res.status(502).json({
                    success: false,
                    error: error.message
                });
            }
            res.status(error.status || 500).json({
                success: false,
                error: 'Failed to extract table data: ' + error.message
            });
        }
    });
};
