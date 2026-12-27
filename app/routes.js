// The server's requests, by area: this file loads theirs (app/<area>Routes.js),
// around what they all go through first and the page any other address gets.
// server.js loads a few more before this one: those do without the two
// app.use below. How to add a request: docs/ANGULAR_MIGRATION.md, "The
// server's requests".
const service = require('./service');
// Every email goes through siteEmail.sendEmail, which records it in the email log
const siteEmail = require('./email');
const axios = require('axios');
const siteStart = require('./siteStart');
const { socialMetaForPath, DEFAULT_OG_TITLE, DEFAULT_OG_DESCRIPTION, siteUrl } = require('./socialPreviews');
const SystemInfo = require('./models/systeminfo');
const User = require('./models/user');

module.exports = async function (app, qs, passport) {

    // Google Analytics, for every page that renders views/partials/ga.ejs:
    // on in production only, so local and test traffic stays out of the real
    // property. GA_ENABLED=true or false overrides either way.
    // GA_MEASUREMENT_ID: a test property instead of the real one
    app.locals.gaMeasurementId = process.env.GA_MEASUREMENT_ID || 'G-2HBYX9M5YQ';
    app.locals.gaEnabled = process.env.GA_ENABLED ?
        process.env.GA_ENABLED === 'true' : process.env.NODE_ENV === 'production';
    // Hits marked debug_mode show in GA4's DebugView, and its "Developer
    // traffic" data filter keeps them out of reports. On whenever GA runs
    // outside production (GA_ENABLED=true locally); GA_DEBUG overrides.
    app.locals.gaDebug = process.env.GA_DEBUG ?
        process.env.GA_DEBUG === 'true' : process.env.NODE_ENV !== 'production';

    // Add response modification middleware BEFORE routes
    app.use('/api', function (req, res, next) {
        // Store original method
        const originalSend = res.send;

        // Override send method (catches all responses including res.json() calls)
        res.send = function (data) {
            // The answer is on its way, though it goes out only after the
            // await below: an error the route throws after this must not get
            // a 500 written over it (app/asyncErrors.js)
            res.locals.responseStarted = true;
            // Get system info and set headers before sending
            service.getCachedSystemInfo().then(function (systemInfo) {
                if (systemInfo) {
                    this.set('X-Result-Update', systemInfo.resultUpdate ? systemInfo.resultUpdate.toISOString() : '');
                    this.set('X-Race-Update', systemInfo.raceUpdate ? systemInfo.raceUpdate.toISOString() : '');
                    this.set('X-Racetype-Update', systemInfo.racetypeUpdate ? systemInfo.racetypeUpdate.toISOString() : '');
                    this.set('X-Member-Update', systemInfo.memberUpdate ? systemInfo.memberUpdate.toISOString() : '');
                    this.set('X-Volunteer-Job-Update', systemInfo.volunteerJobUpdate ? systemInfo.volunteerJobUpdate.toISOString() : '');
                    // Not part of the overall update below: see SystemInfo.seriesUpdate
                    this.set('X-Series-Update', systemInfo.seriesUpdate ? systemInfo.seriesUpdate.toISOString() : '');
                    // Nor this: a bio / photo / thumbnail change (SystemInfo.memberProfileUpdate)
                    this.set('X-Member-Profile-Update', systemInfo.memberProfileUpdate ? systemInfo.memberProfileUpdate.toISOString() : '');
                    // Calculate overall update
                    const dates = [
                        systemInfo.resultUpdate,
                        systemInfo.raceUpdate,
                        systemInfo.racetypeUpdate,
                        systemInfo.memberUpdate,
                        systemInfo.volunteerJobUpdate
                    ].filter(date => date);

                    if (dates.length > 0) {
                        const latestDate = new Date(Math.max(...dates.map(date => new Date(date))));
                        this.set('X-Overall-Update', latestDate.toISOString());
                    }
                }
                // Send response after headers are set
                originalSend.call(this, data);
            }.bind(this)).catch(function (err) {
                console.error('Error getting system info:', err);
                // Send response even if there's an error
                originalSend.call(this, data);
            });
        };

        next();
    });

    // Track last active time
    // - Updates in-memory on every request (for live reads via req.user and admin list)
    // - Persists to database at most once per 5 minutes per user
    const lastActiveCache = {};
    const lastActiveDbWrite = {};
    app.use(function (req, res, next) {
        if (req.isAuthenticated && req.isAuthenticated() && req.user) {
            const now = new Date();
            req.user.lastActive = now;

            const userId = req.user._id.toString();
            lastActiveCache[userId] = now;
            const lastWrite = lastActiveDbWrite[userId] || 0;
            if (now.getTime() - lastWrite > 5 * 60 * 1000) {
                lastActiveDbWrite[userId] = now.getTime();
                User.updateOne({ _id: req.user._id }, { lastActive: now }).exec();
            }
        }
        next();
    });

    app.post('/api/heartbeat', function (req, res) { res.sendStatus(200); });

    //Init SytemInfo, should only happen once.
    try {
        SystemInfo.findOne({
            name: 'mcrrc'
        }).then(systemInfo => {
            if (!systemInfo) {
                SystemInfo.create({
                    name: "mcrrc"
                }).catch(function (err) {
                    console.log(err);
                });

            }
        });
    } catch (err) {
        console.log("error fetching systemInfo")
    }

    // get a system info
    app.get('/api/systeminfos/:name', async function (req, res) {
        // Use cached system info for better performance
        const systeminfo = await service.getCachedSystemInfo();
        if (systeminfo && systeminfo.name === req.params.name) {
            res.json(systeminfo);
        } else {
            res.status(404).json({ error: 'System info not found' });
        }
    });

    // Each area's requests. After the two app.use above, which they need too,
    // and before the page for any other address below
    require('./accountRoutes')(app, passport);
    require('./memberRoutes')(app);
    require('./volunteerJobRoutes')(app);
    require('./resultRoutes')(app);
    require('./raceRoutes')(app);
    require('./raceInfosRoutes')(app);
    require('./maintenanceRoutes')(app);
    require('./statsRoutes')(app);
    require('./ageGradingRoutes')(app);
    require('./raceTypeRoutes')(app);
    require('./extractRoutes')(app);
    require('./userRoutes')(app, lastActiveCache);
    require('./activityLogRoutes')(app);
    require('./compRaceFormRoutes')(app);
    require('./teamApplicationRoutes')(app);
    require('./hostedPageRoutes')(app);

    // The contact page's message to the webmaster. Sent from the site's own
    // address: Brevo only sends from verified senders, and a visitor's gmail
    // or yahoo address sent from Brevo's servers fails their DMARC checks.
    // The visitor goes in reply-to, so answering it reaches them.
    app.post('/sendEmail', function (req, res) {
        const data = req.body || {};
        const name = String(data.name || '').trim().slice(0, 200);
        const email = String(data.from || '').trim();
        const body = String(data.body || '').trim();
        if (!name || !body || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ error: 'Name, a valid email and a message are required' });
        }
        return siteEmail.sendEmail({
            kind: 'contact.message',
            from: { name: name + ' via MCRRC Racing Team', address: process.env.MCRRC_FROM_EMAIL },
            to: {
                name: "MCRRC RACE TEAM SITE ADMIN",
                address: process.env.MCRRC_FROM_EMAIL
            },
            replyTo: { name: name, address: email },
            subject: 'MCRRC race team contact from ' + name,
            text: 'From: ' + name + ' <' + email + '>\n\n' + body.slice(0, 20000),
            sentBy: req.user
        }).then(function (log) {
            if (log.status !== 'sent') {
                return res.status(502).json({ error: 'Could not send the message' });
            }
            res.json({ success: 'Email sent successfully', status: 200 });
        });
    });

    // Current conditions for a coordinate, used by the pace adjustment tool to
    // auto-fill temperature and dew point. Proxied rather than called from the
    // browser so the provider stays swappable in one place and users' IPs are
    // never handed to a third party. Open-Meteo is keyless, so there's no
    // secret here — the proxy is about control, not credentials.
    app.get('/api/weather/current', async function (req, res) {
        try {
            const lat = parseFloat(req.query.lat);
            const lon = parseFloat(req.query.lon);

            if (!isFinite(lat) || !isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
                return res.status(400).json({ error: 'Valid lat and lon are required.' });
            }

            const response = await axios.get('https://api.open-meteo.com/v1/forecast', {
                params: {
                    latitude: lat.toFixed(4),
                    longitude: lon.toFixed(4),
                    current: 'temperature_2m,dew_point_2m,relative_humidity_2m,weather_code',
                    temperature_unit: 'fahrenheit',
                    timezone: 'auto'
                },
                timeout: 8000
            });

            const data = response.data || {};
            const current = data.current || {};

            if (current.temperature_2m === undefined || current.dew_point_2m === undefined) {
                return res.status(502).json({ error: 'Weather service did not return temperature and dew point.' });
            }

            res.json({
                temperature: current.temperature_2m,
                dewPoint: current.dew_point_2m,
                humidity: current.relative_humidity_2m,
                weatherCode: current.weather_code,
                observedAt: current.time || null,
                timezone: data.timezone || null,
                // Open-Meteo snaps to its own grid cell, so these are the
                // coordinates the reading actually describes — not the ones
                // that were requested. Shown in the UI so it's clear how far
                // the reading is from the user.
                latitude: data.latitude,
                longitude: data.longitude,
                elevation: data.elevation
            });
        } catch (err) {
            console.error('Error fetching current weather:', err.message);
            res.status(502).json({ error: 'Could not reach the weather service. Please try again.' });
        }
    });

    // The page moved; a permanent redirect so shared links and search engines follow
    app.get('/about', function (req, res) {
        res.redirect(301, '/about-agegrading');
    });

    app.get('/{*path}', async function (req, res) {
        // Never let a bad id or a DB hiccup break the page itself — the site's
        // default title/description still render
        const social = await socialMetaForPath(req.path, req.query).catch(function () { return null; });
        res.render('index.ejs', {
            user: req.user,
            start: siteStart(req.user),
            ogTitle: (social && social.ogTitle) || DEFAULT_OG_TITLE,
            ogDescription: (social && social.ogDescription) || DEFAULT_OG_DESCRIPTION,
            ogUrl: siteUrl() + req.originalUrl,
            ogImage: (social && social.ogImage) || siteUrl() + '/images/ogimage.jpg'
        });
    });
};
