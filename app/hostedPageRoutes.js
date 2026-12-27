// Hosted pages: HTML an admin uploaded, served at /pages/<slug>.
const { FRAMING } = require('./securityHeaders');
const path = require('path');
const service = require('./service');
const { escapeHtmlText } = require('./text');
const { siteUrl } = require('./socialPreviews');
const HostedPage = require('./models/hostedpage');

module.exports = function (app) {

    // ---- Hosted pages: admin-uploaded HTML, served at /pages/<slug> --------
    // Managed from the admin "Hosted Pages" screen. Each page has an access
    // level (public, members, captains, admin), a draft/published state and,
    // unless marked trusted, is served sandboxed: the browser gives it its own
    // anonymous origin, so its scripts cannot use the visitor's session or
    // the site's API. Registered before the catch-all below.
    const HOSTED_PAGE_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
    const HOSTED_PAGE_MAX_BYTES = 10 * 1024 * 1024;
    const HOSTED_PAGE_SANDBOX = 'sandbox allow-scripts allow-forms allow-popups ' +
        'allow-popups-to-escape-sandbox allow-modals allow-downloads allow-top-navigation-by-user-activation';

    function sendHostedPageMessage(res, status, heading, text) {
        res.status(status).type('html').send('<!doctype html><html><head><meta charset="utf-8">' +
            '<meta name="viewport" content="width=device-width, initial-scale=1">' +
            '<title>' + escapeHtmlText(heading) + ' | MCRRC Racing Team</title></head>' +
            '<body style="font-family: sans-serif; max-width: 40em; margin: 4em auto; padding: 0 1em;">' +
            '<h1>' + escapeHtmlText(heading) + '</h1><p>' + escapeHtmlText(text) + '</p>' +
            '<p><a href="/">MCRRC Racing Team</a></p></body></html>');
    }

    function canSeeHostedPage(access, user) {
        const role = user ? user.role : null;
        if (access === 'public') return true;
        if (access === 'members') return !!user;
        if (access === 'captains') return role === 'captain' || role === 'admin';
        return role === 'admin';
    }

    // The bar at the very top of a hosted page, back to the site. Styled
    // inline with all:initial first, so the page's own CSS cannot restyle it;
    // in the flow of the page (not fixed), so it never covers the content.
    const HOSTED_PAGE_BAR = (function () {
        // Every declaration !important: an inline !important rule beats the
        // page's own !important rules too
        function css(rules) {
            return rules.map(function (rule) { return rule + ' !important'; }).join(';');
        }
        const font = "600 14px/1.4 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
        const bar = css(['all:initial', 'display:block', 'box-sizing:border-box', 'width:100%', 'margin:0',
            'padding:6px 16px', 'background:#008cba', 'position:relative', 'z-index:2147483647', 'font:' + font]);
        const link = css(['all:initial', 'display:inline-flex', 'align-items:center', 'gap:8px',
            'color:#fff', 'cursor:pointer', 'font:' + font]);
        // The club logo, committed at this size (the application form uses it too)
        // all:initial also resets the cursor, so the logo and the text each
        // need the link's hand cursor again
        const logo = css(['all:initial', 'display:block', 'width:26px', 'height:26px', 'flex:none', 'cursor:pointer']);
        return '<div id="mcrrc-site-bar" style="' + bar + '">' +
            '<a href="/" style="' + link + '">' +
            '<img src="/images/mcrrc_logo_256.png" alt="" width="26" height="26" style="' + logo + '">' +
            '<span style="' + css(['all:initial', 'color:#fff', 'cursor:pointer', 'font:' + font]) + '">&larr; Back to MCRRC Racing Team</span>' +
            '</a></div>';
    })();

    function withSiteBar(page, html) {
        if (page.showBanner === false) return html;
        // Right after <body ...>, or first thing if the file has no <body>
        return /<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, function (tag) { return tag + HOSTED_PAGE_BAR; }) :
            HOSTED_PAGE_BAR + html;
    }

    // The page's own <head> gets social preview tags from its title and
    // description, unless it already has its own
    function withSocialTags(page, html) {
        if (!/<\/head>/i.test(html) || /property=["']og:title["']/i.test(html)) return html;
        let tags = '<meta property="og:title" content="' + escapeHtmlText(page.title) + '">' +
            '<meta property="og:type" content="website">';
        if (page.description) {
            tags += '<meta property="og:description" content="' + escapeHtmlText(page.description) + '">' +
                '<meta name="description" content="' + escapeHtmlText(page.description) + '">';
        }
        return html.replace(/<\/head>/i, tags + '</head>');
    }

    // ---- Google Analytics on hosted pages ----------------------------------
    // A trusted page gets the site's own tag (views/partials/ga.ejs). A
    // sandboxed one cannot run it: without allow-same-origin its scripts may
    // not touch cookies, and gtag.js then sends nothing at all. Its page view
    // is sent from here instead, through GA4's Measurement Protocol (needs
    // GA_API_SECRET: Admin > Data streams > the stream > Measurement Protocol
    // API secrets). The visitor's own _ga cookies come with the request, so
    // the view joins their visit to the rest of the site.
    async function withGaTag(html, user) {
        if (!app.locals.gaEnabled || /googletagmanager\.com\/gtag\/js/i.test(html)) return html;
        const tag = await require('ejs').renderFile(path.join(__dirname, '..', 'views', 'partials', 'ga.ejs'), {
            gaEnabled: true,
            gaDebug: app.locals.gaDebug,
            gaMeasurementId: app.locals.gaMeasurementId,
            gaConfig: { page_template: 'hosted_page' },
            gaUserRole: user && user.role ? user.role : 'anonymous'
        });
        return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, function (head) { return head + tag; }) : tag + html;
    }

    function cookieValue(req, name) {
        const pair = (req.headers.cookie || '').split(/;\s*/).find(function (c) { return c.indexOf(name + '=') === 0; });
        return pair ? decodeURIComponent(pair.slice(name.length + 1)) : null;
    }

    function sendHostedPageView(req, page, user) {
        const secret = process.env.GA_API_SECRET;
        if (!app.locals.gaEnabled || !secret) return;
        const id = app.locals.gaMeasurementId;
        // _ga is "GA1.1.<random>.<first visit>"; the client id is the last two
        const ga = (cookieValue(req, '_ga') || '').split('.');
        const clientId = ga.length >= 4 ? ga.slice(-2).join('.') :
            Math.floor(Math.random() * 2147483647) + '.' + Math.floor(Date.now() / 1000);
        // _ga_<id> holds the session: "GS1.1.<session id>.…" or "GS2.1.s<session id>$…"
        const session = cookieValue(req, '_ga_' + id.replace(/^G-/, '')) || '';
        const sessionMatch = session.match(/^GS1\.\d+\.(\d+)/) || session.match(/^GS2\.\d+\.s(\d+)/);
        const params = {
            page_location: siteUrl() + req.originalUrl,
            page_title: page.title,
            page_template: 'hosted_page',
            engagement_time_msec: 1
        };
        if (sessionMatch) params.session_id = sessionMatch[1];
        if (req.get('referer')) params.page_referrer = req.get('referer');
        if (app.locals.gaDebug) params.debug_mode = true;
        fetch('https://www.google-analytics.com/mp/collect?measurement_id=' + encodeURIComponent(id) +
            '&api_secret=' + encodeURIComponent(secret), {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
                client_id: clientId,
                user_properties: { user_role: { value: user && user.role ? user.role : 'anonymous' } },
                events: [{ name: 'page_view', params: params }]
            }),
            signal: AbortSignal.timeout(5000)
        }).catch(function (err) {
            console.error('Could not send a hosted page view to Google Analytics:', err.message);
        });
    }

    app.get('/pages/:slug', async function (req, res) {
        const slug = String(req.params.slug || '').toLowerCase();
        const user = req.isAuthenticated() ? req.user : null;
        const isAdmin = !!user && user.role === 'admin';
        try {
            const page = HOSTED_PAGE_SLUG.test(slug) ?
                await HostedPage.findOne({ slug: slug }).select('+html').lean() : null;
            // Drafts and unknown addresses look the same to everyone but admins
            if (!page || (!page.published && !isAdmin)) {
                return sendHostedPageMessage(res, 404, 'Page not found', 'There is no page at this address.');
            }
            if (!canSeeHostedPage(page.access, user)) {
                if (!user) {
                    // Log in, then come straight back here
                    return res.redirect('/login?returnTo=' + encodeURIComponent(req.originalUrl));
                }
                return sendHostedPageMessage(res, 403, 'Not allowed',
                    'This page is only available to ' + (page.access === 'admin' ? 'admins' : 'captains and admins') + '.');
            }
            res.set('Content-Type', 'text/html; charset=utf-8');
            res.set('X-Content-Type-Options', 'nosniff');
            // Anything behind a login must not be cached by a shared cache
            res.set('Cache-Control', page.access === 'public' && page.published ? 'no-cache' : 'private, no-store');
            // In place of the site's own policy (app/securityHeaders.js): a hosted
            // page may send its form elsewhere, or use an embedded viewer
            res.set('Content-Security-Policy', page.trusted ? FRAMING : HOSTED_PAGE_SANDBOX + '; ' + FRAMING);
            let html = withSiteBar(page, withSocialTags(page, page.html));
            // Visits to drafts are an admin checking their work
            if (page.published) {
                if (page.trusted) html = await withGaTag(html, user);
                else sendHostedPageView(req, page, user);
            }
            res.send(html);
        } catch (err) {
            console.error('Error serving hosted page:', err);
            sendHostedPageMessage(res, 500, 'Something went wrong', 'This page could not be loaded.');
        }
    });

    // Admin API: list, create, update, delete. The list never carries the HTML.
    function hostedPageFields(body, isCreate) {
        const fields = {};
        if (isCreate || body.title !== undefined) {
            fields.title = String(body.title || '').trim();
            if (!fields.title) return { error: 'A title is required.' };
        }
        if (isCreate || body.slug !== undefined) {
            fields.slug = String(body.slug || '').trim().toLowerCase();
            if (!HOSTED_PAGE_SLUG.test(fields.slug)) {
                return { error: 'The address may use lowercase letters, numbers and dashes (not at the start or end), up to 80 characters.' };
            }
        }
        if (body.description !== undefined) fields.description = String(body.description || '').trim().slice(0, 300);
        if (body.access !== undefined || isCreate) {
            fields.access = body.access || 'public';
            if (HostedPage.ACCESS_LEVELS.indexOf(fields.access) === -1) return { error: 'Unknown access level.' };
        }
        if (body.published !== undefined) fields.published = !!body.published;
        if (body.trusted !== undefined) fields.trusted = !!body.trusted;
        if (body.showBanner !== undefined) fields.showBanner = !!body.showBanner;
        if (isCreate || body.html !== undefined) {
            if (typeof body.html !== 'string' || !body.html.trim()) return { error: 'Choose an HTML file to upload.' };
            fields.size = Buffer.byteLength(body.html, 'utf8');
            if (fields.size > HOSTED_PAGE_MAX_BYTES) return { error: 'The file is larger than 10 MB.' };
            fields.html = body.html;
            fields.filename = String(body.filename || '').slice(0, 200);
        }
        return { fields: fields };
    }

    function logHostedPage(req, action, page, description) {
        service.logActivity({
            userId: req.user._id,
            username: req.user.username,
            action: action,
            description: description,
            targetType: 'hostedpage',
            targetId: String(page._id),
            targetName: page.title,
            metadata: { slug: page.slug, access: page.access, published: page.published, trusted: page.trusted, showBanner: page.showBanner !== false },
            ipAddress: req.ip
        });
    }

    app.get('/api/hosted-pages', service.isAdminLoggedIn, async function (req, res) {
        try {
            res.json(await HostedPage.find({}).sort({ updatedAt: -1 }).lean());
        } catch (err) {
            res.status(500).json({ error: 'Error loading pages' });
        }
    });

    app.post('/api/hosted-pages', service.isAdminLoggedIn, async function (req, res) {
        const input = hostedPageFields(req.body || {}, true);
        if (input.error) return res.status(400).json({ error: input.error });
        try {
            const who = { _id: req.user._id, username: req.user.username };
            const page = await HostedPage.create(Object.assign(input.fields, { createdBy: who, updatedBy: who }));
            logHostedPage(req, 'hosted_page_created', page, 'Uploaded hosted page "' + page.title + '" (/pages/' + page.slug + ')');
            const out = page.toObject();
            delete out.html;
            res.status(201).json(out);
        } catch (err) {
            if (err && err.code === 11000) return res.status(409).json({ error: 'Another page already uses this address.' });
            console.error('Error creating hosted page:', err);
            res.status(500).json({ error: 'Error saving the page' });
        }
    });

    app.put('/api/hosted-pages/:id', service.isAdminLoggedIn, async function (req, res) {
        const input = hostedPageFields(req.body || {}, false);
        if (input.error) return res.status(400).json({ error: input.error });
        try {
            input.fields.updatedBy = { _id: req.user._id, username: req.user.username };
            const page = await HostedPage.findByIdAndUpdate(req.params.id, { $set: input.fields },
                { returnDocument: 'after', runValidators: true }).lean();
            if (!page) return res.status(404).json({ error: 'Page not found' });
            logHostedPage(req, 'hosted_page_updated', page, 'Updated hosted page "' + page.title + '" (/pages/' + page.slug + ')' +
                (input.fields.html !== undefined ? ', new file' : ''));
            res.json(page);
        } catch (err) {
            if (err && err.code === 11000) return res.status(409).json({ error: 'Another page already uses this address.' });
            if (err && err.name === 'CastError') return res.status(404).json({ error: 'Page not found' });
            console.error('Error updating hosted page:', err);
            res.status(500).json({ error: 'Error saving the page' });
        }
    });

    app.delete('/api/hosted-pages/:id', service.isAdminLoggedIn, async function (req, res) {
        try {
            const page = await HostedPage.findByIdAndDelete(req.params.id).lean();
            if (!page) return res.status(404).json({ error: 'Page not found' });
            logHostedPage(req, 'hosted_page_deleted', page, 'Deleted hosted page "' + page.title + '" (/pages/' + page.slug + ')');
            res.json({ success: true });
        } catch (err) {
            if (err && err.name === 'CastError') return res.status(404).json({ error: 'Page not found' });
            res.status(500).json({ error: 'Error deleting the page' });
        }
    });
};
