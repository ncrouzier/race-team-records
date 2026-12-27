// Fetching a results page from another site.
const axios = require('axios');

const SCRAPE_USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

// Statuses that mean "the site refused us", as opposed to "the page is missing".
// These are the ones worth retrying from a different IP.
const BLOCKED_STATUSES = [401, 403, 405, 429, 503];

// Secret headers that prove a request is ours, so a WAF can let it through.
//
// SCRAPE_BYPASS_HOSTS is the allowlist of hosts these may be sent to, as a
// comma-separated list ("mcrrc.org,www.mcrrc.org" — a bare domain also covers
// its subdomains). It is deliberately not optional: a shared secret must never
// be sprayed at every site the extractor is pointed at, and the extractor takes
// whatever URL an admin types.
//
// Either or both of these can be configured:
//   SCRAPE_BYPASS_HEADER + SCRAPE_BYPASS_TOKEN — a custom header pair, matched
//       by a Cloudflare WAF custom rule with a "Skip" action.
//   CF_ACCESS_CLIENT_ID + CF_ACCESS_CLIENT_SECRET — a Cloudflare Access service
//       token, for a host behind Zero Trust.
function scrapeBypassHeaders(url) {
    const allowlist = (process.env.SCRAPE_BYPASS_HOSTS || '')
        .split(',')
        .map(function (host) { return host.trim().toLowerCase(); })
        .filter(Boolean);
    if (allowlist.length === 0) return {};

    let hostname;
    try {
        hostname = new URL(url).hostname.toLowerCase();
    } catch (e) {
        return {};
    }

    const allowed = allowlist.some(function (host) {
        return hostname === host || hostname.endsWith('.' + host);
    });
    if (!allowed) return {};

    const headers = {};
    if (process.env.SCRAPE_BYPASS_HEADER && process.env.SCRAPE_BYPASS_TOKEN) {
        headers[process.env.SCRAPE_BYPASS_HEADER] = process.env.SCRAPE_BYPASS_TOKEN;
    }
    if (process.env.CF_ACCESS_CLIENT_ID && process.env.CF_ACCESS_CLIENT_SECRET) {
        headers['CF-Access-Client-Id'] = process.env.CF_ACCESS_CLIENT_ID;
        headers['CF-Access-Client-Secret'] = process.env.CF_ACCESS_CLIENT_SECRET;
    }
    return headers;
}

// Fetch a results page as HTML.
//
// Some hosts sit behind Cloudflare and answer a plain server-side request with
// 403 no matter what headers are sent — mcrrc.org does exactly this. Ways
// past it, tried in order:
//   1. A secret header the site's WAF is configured to wave through, for hosts
//      we control. See scrapeBypassHeaders above.
//   2. The proxy that the parkrun branch already uses, which requests from a
//      different address.
//   3. r.jina.ai, a public reader service (fetchViaJina below).
//
// Note the proxy keeps its own allowlist of domains; if it has not been told
// about the host being fetched it answers 403 too. When everything fails the
// caller gets an error naming what was tried rather than a bare 500.
async function fetchPageHtml(url) {
    const bypassHeaders = scrapeBypassHeaders(url);
    const directHeaders = Object.assign({
        'User-Agent': SCRAPE_USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1'
    }, bypassHeaders);

    let directStatus = null;
    try {
        const response = await axios.get(url, {
            headers: directHeaders,
            timeout: 20000,
            maxRedirects: 5,
            // A redirect off the allowlisted host must not carry the secret with
            // it — otherwise an open redirect on the source site would hand the
            // token to whoever it points at.
            beforeRedirect: function (options) {
                const stillAllowed = scrapeBypassHeaders(options.href || url);
                Object.keys(bypassHeaders).forEach(function (name) {
                    if (stillAllowed[name] === undefined) {
                        delete options.headers[name];
                    }
                });
            }
        });
        return { html: response.data, via: 'direct' };
    } catch (directError) {
        directStatus = directError.response ? directError.response.status : null;
        if (directStatus && BLOCKED_STATUSES.indexOf(directStatus) === -1) {
            throw directError;
        }
    }

    const usedBypass = Object.keys(bypassHeaders).length > 0;
    const tried = ['the site refused the request (HTTP ' + directStatus + ')' +
        (usedBypass ? ', even with the bypass token — check the WAF rule matches this header'
            : ', no bypass token is configured for this host')];

    if (process.env.PARKRUN_PROXY_URL) {
        const proxyUrl = `${process.env.PARKRUN_PROXY_URL}?url=${encodeURIComponent(url)}&key=${process.env.PARKRUN_PROXY_KEY}`;
        try {
            const proxyResponse = await axios.get(proxyUrl, {
                headers: {
                    'User-Agent': SCRAPE_USER_AGENT,
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'Accept-Language': 'en-US,en;q=0.9'
                },
                timeout: 30000,
                maxRedirects: 5,
                validateStatus: function (status) {
                    return status >= 200 && status < 500;
                }
            });
            const body = typeof proxyResponse.data === 'string' ? proxyResponse.data : '';
            if (proxyResponse.status < 400 && !isBotChallenge(body)) {
                return { html: body, via: 'proxy' };
            }
            tried.push('the proxy could not fetch it (HTTP ' + proxyResponse.status + ')');
        } catch (proxyError) {
            tried.push('the proxy failed (' + proxyError.message + ')');
        }
    } else {
        tried.push('no proxy is configured');
    }

    const jina = await fetchViaJina(url);
    if (jina.html) return { html: jina.html, via: 'jina' };
    tried.push(jina.note);

    const error = new Error('Could not fetch the page: ' + tried.join('; ') +
        '. Paste the page source instead.');
    error.scrapeBlocked = true;
    throw error;
}

// A bot-check page instead of the content: Cloudflare's "Just a moment...",
// parkrun's "Human Verification" and the like. They can come back with a 200.
function isBotChallenge(html) {
    if (!html) return true;
    const head = String(html).slice(0, 4000);
    return /<title>\s*(Just a moment|Attention Required|Human Verification|Access denied)/i.test(head) ||
        /cf-browser-verification|challenge-platform|cf_chl_/i.test(head);
}

// Last resort: r.jina.ai, a public reader service, fetches the page from its
// own servers and returns the HTML. It gets past some Cloudflare blocks
// (mcrrc.org, often) but not all, and not every time: the outcome changes from
// one try to the next, hence two tries. Only the URL is sent — never the
// bypass headers. JINA_API_KEY raises the rate limit (about 20 requests a
// minute without one); SCRAPE_JINA=off turns this off.
async function fetchViaJina(url) {
    if (/^(off|false|0|no)$/i.test(process.env.SCRAPE_JINA || '')) {
        return { note: 'r.jina.ai is turned off (SCRAPE_JINA)' };
    }
    const headers = {
        'Accept': 'application/json',
        'X-Return-Format': 'html',
        'X-No-Cache': 'true'
    };
    if (process.env.JINA_API_KEY) headers.Authorization = 'Bearer ' + process.env.JINA_API_KEY;

    let note = 'r.jina.ai could not fetch it either';
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const response = await axios.get('https://r.jina.ai/' + url, {
                headers: headers,
                timeout: 45000,
                validateStatus: function () { return true; }
            });
            const data = response.data && response.data.data;
            const html = data && typeof data.html === 'string' ? data.html : '';
            const status = data && data.httpStatus;
            if (response.status === 200 && html && (!status || status < 400) && !isBotChallenge(html)) {
                return { html: html };
            }
            if (response.status === 429) {
                return { note: 'r.jina.ai is rate limiting us (HTTP 429)' + (process.env.JINA_API_KEY ? '' : ' — a JINA_API_KEY raises the limit') };
            }
            const badStatus = response.status !== 200 ? response.status : (status >= 400 ? status : null);
            note = 'r.jina.ai got ' + (badStatus ? 'HTTP ' + badStatus : (html ? 'a bot check' : 'an empty page')) + ' instead of the page';
        } catch (jinaError) {
            note = 'r.jina.ai failed (' + jinaError.message + ')';
        }
    }
    return { note: note };
}

module.exports = {
    SCRAPE_USER_AGENT,
    fetchPageHtml,
    isBotChallenge
};
