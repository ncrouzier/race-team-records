// Where one result falls in its runner's history with the team: their Nth race,
// Nth on this surface, at this distance, this year, at this race series, and how
// long since the race before. Pure: the result detail route loads the data.
//
// `result` and every entry of `history` (all of the member's results, this one
// included) carry _id, time, agegrade and race { _id, racename, racedate,
// order, racetype, isMultisport }. `series` is { _id, name, raceIds: Set,
// offDistance: Set (optional) } when the race is a confirmed edition of a
// public series, else null.
//
// series.editions is the runner's results at that series, oldest first (the
// result page's "through the years"): each with its time and age grade,
// whether it is this result, and whether it is their best time there. An
// edition run at another distance (offDistance) is listed but never the best.
//
// Shared: the pages import it too (ng/site/data/result-detail.ts), to work from
// the race list kept in the browser with the same code as the server.
const { isTimed, comparable, milesRun, bestFirst } = require('./timedRaces');

module.exports = (function () {
    'use strict';

    const DAY = 24 * 60 * 60 * 1000;

    // Race date, then the order of races on the same day, then the result itself,
    // so the count is the same on every load
    function chronological(a, b) {
        return new Date(a.race.racedate) - new Date(b.race.racedate) ||
            (a.race.order || 0) - (b.race.order || 0) ||
            String(a._id).localeCompare(String(b._id));
    }

    function year(r) {
        return new Date(r.race.racedate).getUTCFullYear();
    }

    function seriesEditions(sorted, result, series) {
        const off = series.offDistance || new Set();
        const editions = sorted.filter(r => series.raceIds.has(String(r.race._id))).map(r => ({
            resultId: r._id,
            raceId: r.race._id,
            racename: r.race.racename,
            racedate: r.race.racedate,
            time: r.time,
            ...(milesRun(r, r.race.racetype) ? { miles: r.miles } : {}),
            agegrade: r.agegrade,
            offDistance: off.has(String(r.race._id)),
            current: String(r._id) === String(result._id)
        }));
        const own = sorted.find(r => String(r._id) === String(result._id)).race.racetype;
        const timed = editions.filter(e => !e.offDistance && (isTimed(own) ? e.miles > 0 : e.time > 0));
        if (timed.length) {
            const order = bestFirst(own), best = timed.slice().sort(order)[0];
            timed.forEach(e => { if (order(e, best) === 0) e.best = true; });
        }
        return editions;
    }

    function memberRaceCounts({ result, history, series }) {
        const sorted = history.slice().sort(chronological);
        const at = sorted.findIndex(r => String(r._id) === String(result._id));
        if (at === -1) return null;
        const upTo = sorted.slice(0, at + 1);
        // Nth of all so far that match, and how many there are in all
        const count = match => ({ n: upTo.filter(match).length, of: sorted.filter(match).length });

        const type = result.race.racetype || {};
        const surface = type.surface;
        const fixedDistance = comparable(type) && !result.race.isMultisport && type.name;
        const sameDistance = r => r.race.racetype && r.race.racetype.name === type.name && r.race.racetype.surface === surface;
        const thisYear = year(result);
        const previous = at > 0 ? sorted[at - 1] : null;

        return {
            overall: count(() => true),
            surface: surface ? Object.assign({ surface: surface }, count(r => r.race.racetype && r.race.racetype.surface === surface)) : null,
            distance: fixedDistance ? Object.assign({ name: type.name, surface: surface }, count(sameDistance)) : null,
            year: Object.assign({ year: thisYear }, count(r => year(r) === thisYear)),
            series: series ? Object.assign({ _id: series._id, name: series.name },
                count(r => series.raceIds.has(String(r.race._id))), { editions: seriesEditions(sorted, result, series) }) : null,
            previous: previous ? {
                days: Math.round((new Date(result.race.racedate) - new Date(previous.race.racedate)) / DAY),
                resultId: previous._id,
                racename: previous.race.racename,
                racedate: previous.race.racedate
            } : null
        };
    }

    return { memberRaceCounts };
}());
