// Headers that tell browsers what not to allow, on every response.
//
// A route may replace any of them: photos and hosted pages have a stricter or
// different Content-Security-Policy of their own (app/routes.js).

const HSTS_SECONDS = 180 * 24 * 60 * 60;

// Which sites may show a page of ours in a frame: only this one, so nobody can
// lay a page over it and catch the clicks
const FRAMING = "frame-ancestors 'self'";

// No plugins, no moving the page's relative links to another site, no form
// sent elsewhere. Scripts are not limited: the inline scripts of the pages
// would need 'unsafe-inline' (and Alpine, on the two public forms,
// 'unsafe-eval'), which allow what a script policy is there to stop.
const PAGE_POLICY = [FRAMING, "object-src 'none'", "base-uri 'self'", "form-action 'self'"].join('; ');

function securityHeaders(req, res, next) {
    res.set({
        'X-Content-Type-Options': 'nosniff',
        // For browsers that do not know frame-ancestors
        'X-Frame-Options': 'SAMEORIGIN',
        'Content-Security-Policy': PAGE_POLICY,
        // Other sites learn which site a visitor came from, not which page:
        // password reset and login links are in the address
        'Referrer-Policy': 'strict-origin-when-cross-origin'
    });
    // Over HTTPS (in production, as the proxy says: "trust proxy" in
    // server.js), browsers are told to never use plain HTTP here again. Not
    // locally, where there is no HTTPS.
    if (req.secure) res.set('Strict-Transport-Security', 'max-age=' + HSTS_SECONDS);
    next();
}

module.exports = { securityHeaders, FRAMING, PAGE_POLICY };
