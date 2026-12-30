// Every race with its results: what the results pages, Home and the stats load.
// Large, so its answers are kept compressed and rebuilt when data changes.
const mongoose = require('mongoose');
const zlib = require('zlib');
const raceInfosEncoding = require('./raceInfosEncoding');
const { createRecentCache } = require('./recentCache');
const service = require('./service');
const { isTimed, bestFirst } = require('./timedRaces');
const Race = require('./models/race');

module.exports = function (app) {

    // get raceinfo list
    // Holds the compressed response bytes rather than the result objects. This
    // endpoint returns several MB of JSON, and caching the objects still meant
    // re-running JSON.stringify and compression on every hit — which was
    // essentially its entire response time. Now a cache hit is a buffer write.
    // Brotli for browsers (about half gzip's size), gzip for the rest: see
    // app/raceInfosEncoding.js, which also builds the smallest Brotli copy in
    // the background.
    // The full list, as the site asks for it (ResultsService)
    const FULL_LIST = { sort: '-racedate -order racename' };
    const FULL_LIST_KEY = raceInfosKey(FULL_LIST.sort, NaN, undefined, undefined);
    // An entry can be 1.5 MB, and there is one per URL: only so many are kept
    const raceInfosCache = createRecentCache({ max: 20, keep: [FULL_LIST_KEY] });
    const raceInfosBrotli = raceInfosEncoding.createUpgrader({ minBytes: 256 * 1024 });

    // Caches an entry for a key and, for the full list, starts its smallest
    // Brotli copy, kept only while the entry is still the one served. Only
    // there: it takes seconds of CPU, which any made-up URL could ask for.
    function cacheRaceInfos(key, entry) {
        const json = entry.json;
        delete entry.json;
        raceInfosCache.set(key, entry);
        if (key !== FULL_LIST_KEY) return;
        raceInfosBrotli.start(key, entry, json, function () {
            return raceInfosCache.holds(key, entry);
        });
    }

    // The compression middleware skips any response that already carries a
    // Content-Encoding ("already encoded"), so writing pre-compressed bytes
    // here does not get compressed twice.
    function sendRaceInfos(req, res, entry) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        // Several representations share this URL, so caches must key on the header.
        res.setHeader('Vary', 'Accept-Encoding');

        const acceptEncoding = req.headers['accept-encoding'];
        if (raceInfosEncoding.accepts(acceptEncoding, 'br')) {
            res.setHeader('Content-Encoding', 'br');
            return res.send(entry.br);
        }
        if (raceInfosEncoding.accepts(acceptEncoding, 'gzip')) {
            res.setHeader('Content-Encoding', 'gzip');
            return res.send(entry.gzip);
        }

        // Effectively never taken by a real browser. Inflating on demand beats
        // keeping a second, several-MB copy of the JSON resident for it.
        zlib.gunzip(entry.gzip, function (err, raw) {
            if (err) return res.status(500).send(err);
            res.send(raw);
        });
    }

    // The race list for one set of parameters, as the route sends it:
    // { gzip, br, json, timestamp }, or { results } when compressing failed
    // (json is the text, for cacheRaceInfos; it is not kept). timestamp
    // is when the build started, so a change landing during the build makes
    // the entry stale rather than looking fresh.
    function buildRaceInfos(params) {
        const sort = params.sort;
        const limit = params.limit;
        const raceId = params.raceId;
        const filters = params.filters;
        const startedAt = Date.now();
        let query = Race.aggregate([

            {
                $lookup: {
                    from: 'results',
                    localField: '_id',
                    foreignField: 'race._id',
                    as: 'results'
                }
            },
            {
                $set: {
                    results: {
                        $map: {
                            input: "$results",
                            as: "result",
                            in: {
                                _id: "$$result._id",
                                time: "$$result.time",
                                ranking: "$$result.ranking",
                                members: "$$result.members",
                                race: { _id: "$$result.race._id" },
                                // Its own at a timed race (app/timedRaces.js), else the race's
                                miles: { $ifNull: [{ $cond: [{ $gt: ["$racetype.duration", 0] }, "$$result.miles", "$$result.race.racetype.miles"] }, 0] },
                                agegrade: "$$result.agegrade",
                                // Open/Master, for the "By result" division filter
                                category: "$$result.category",
                                isRecordEligible: "$$result.isRecordEligible",
                                achievements: "$$result.achievements",
                                customOptions: "$$result.customOptions",
                                comments: "$$result.comments",
                                resultlink: "$$result.resultlink",
                                legs: "$$result.legs"
                            }
                        }
                    }
                }
            },
            {
                $addFields: {
                    count: { "$size": "$results" }
                }
            }
        ]);

        if (raceId) {
            query = query.match({ '_id': new mongoose.Types.ObjectId(raceId) });
        }

        if (filters) {
            if (filters.dateFrom) {
                query = query.match({ 'racedate': { $gte: new Date(filters.dateFrom) } });
            }
            if (filters.dateTo) {
                query = query.match({ 'racedate': { $lte: new Date(filters.dateTo) } });
            }
        }

        if (sort) {
            query = query.sort(sort);
        }

        if (limit) {
            query = query.limit(limit); //no idea why I need to parse
        }

        return query.exec().then(results => {
            results.forEach(function (resu) {
                if (isTimed(resu.racetype)) {
                    resu.results = resu.results.slice().sort(bestFirst(resu.racetype));
                    return;
                }
                // By time, results without one last (as underscore's sortBy did)
                resu.results = resu.results.slice().sort(function (a, b) {
                    if (a.time === undefined || b.time === undefined) return (a.time === undefined) - (b.time === undefined);
                    return a.time - b.time;
                });
            });
            // Async rather than gzipSync: this is several MB, and blocking
            // the event loop for it would stall every other request on what
            // is a single-core box.
            const json = JSON.stringify(results);
            return raceInfosEncoding.encode(json).then(function (encoded) {
                return { gzip: encoded.gzip, br: encoded.br, json: json, timestamp: startedAt };
            }, function () {
                // The response is still serveable uncompressed
                return { results: results };
            });
        });
    }

    // The key a set of parameters is cached under (the route's own)
    function raceInfosKey(sort, limit, raceId, filters) {
        return JSON.stringify({ sort: sort, limit: limit, raceId: raceId, filters: filters });
    }

    // The full list is rebuilt in the background a moment after data changes:
    // the next page to load it (an editor's, after a run of saves) gets it
    // from the cache instead of waiting for the rebuild. Once per run of
    // changes, not once per save.
    let warmTimer = null;
    service.onDataChange(function () {
        // Smallest Brotli copies still being made are of the old data
        raceInfosBrotli.cancelAll();
        clearTimeout(warmTimer);
        warmTimer = setTimeout(function () {
            buildRaceInfos({ sort: FULL_LIST.sort, limit: NaN }).then(function (entry) {
                const held = raceInfosCache.get(FULL_LIST_KEY);
                if (entry.gzip && (!held || held.timestamp < entry.timestamp)) {
                    cacheRaceInfos(FULL_LIST_KEY, entry);
                }
            }).catch(function (err) {
                console.error('Could not rebuild the race list in the background:', err.message);
            });
        }, 2000);
        if (warmTimer.unref) warmTimer.unref();
    });

    app.get('/api/raceinfos', async function (req, res) {
        const sort = req.query.sort;
        const limit = parseInt(req.query.limit);
        const raceId = req.query.raceId;

        // A public URL: anything can arrive here. filters must be a JSON
        // object and raceId a race id; anything else is the caller's mistake.
        let filters = null;
        if (req.query.filters !== undefined) {
            try {
                filters = typeof req.query.filters === 'string' ? JSON.parse(req.query.filters) : null;
            } catch (e) {
                filters = null;
            }
            if (!filters || typeof filters !== 'object' || Array.isArray(filters)) {
                return res.status(400).json({ error: 'filters must be a JSON object' });
            }
        }
        if (raceId !== undefined && !mongoose.isValidObjectId(raceId)) {
            return res.status(400).json({ error: 'raceId must be a race id' });
        }

        // Build a cache key from the query params
        const cacheKey = raceInfosKey(sort, limit, raceId, req.query.filters);

        // Check cache freshness against systemInfo.resultUpdate
        try {
            const systemInfo = await service.getCachedSystemInfo();
            if (systemInfo) {
                const latestUpdate = Math.max(
                    systemInfo.resultUpdate ? new Date(systemInfo.resultUpdate).getTime() : 0,
                    systemInfo.raceUpdate ? new Date(systemInfo.raceUpdate).getTime() : 0
                );
                const cached = raceInfosCache.get(cacheKey);
                if (cached && cached.timestamp >= latestUpdate) {
                    return sendRaceInfos(req, res, cached);
                }
            }
        } catch (err) {
            // If systemInfo check fails, proceed without cache
        }

        const entry = await buildRaceInfos({ sort: sort, limit: limit, raceId: raceId, filters: filters });
        if (!entry.gzip) return res.json(entry.results);
        cacheRaceInfos(cacheKey, entry);
        sendRaceInfos(req, res, entry);

    });
};
