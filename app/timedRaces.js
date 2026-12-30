// Timed races: 3 hours, 24 hours, 6 days. The race type has a duration instead
// of a length, and each result its own distance: the farthest is the best.
//
//   race type   duration, in hundredths of a second like every other time.
//               isVariable too: it has no length, so whatever needs one (age
//               grades, the records by age, the apply form) leaves it out
//   result      miles and meters, the distance run; time is the race's
//               duration, or less for who stopped before the end
//
// Shared: the server requires it and the pages import it (ng/shared/timed.ts).
module.exports = (function () {
    'use strict';

    const METERS_PER_MILE = 1609.344;

    function isTimed(racetype) {
        return !!racetype && racetype.duration > 0;
    }

    // The distance run at a timed race; null anywhere else, and when it is not
    // on file
    function milesRun(result, racetype) {
        return isTimed(racetype) && result.miles > 0 ? result.miles : null;
    }

    // Best first: the fastest, or the farthest at a timed race, where the same
    // distance in less time comes first. What has no time or distance is last.
    // For the results of one race, or of races of one type.
    function bestFirst(racetype) {
        const timed = isTimed(racetype);
        const last = r => !((timed ? r.miles : r.time) > 0);
        return (a, b) => last(a) - last(b) || (timed ? (b.miles || 0) - (a.miles || 0) : 0) || (a.time || 0) - (b.time || 0);
    }

    // "43.4 mi", to a hundredth
    function milesText(miles) {
        return Number(Number(miles).toFixed(2)) + ' mi';
    }

    // Whether the results of a race type can be ranked against each other: they
    // ran the same distance, or for the same time
    function comparable(racetype) {
        return !!racetype && (!racetype.isVariable || isTimed(racetype));
    }

    // What a result is ranked by is on file: its time, or its distance
    function hasMark(result, racetype) {
        return (isTimed(racetype) ? result.miles : result.time) > 0;
    }

    function positive(value) {
        const n = Number(value);
        return n > 0 && isFinite(n) ? n : null;
    }

    // What to save of a result's own distance, given in miles or in meters; null
    // when it has none
    function distanceFrom(data) {
        const miles = positive(data && data.miles), meters = positive(data && data.meters);
        if (!miles && !meters) return null;
        return { miles: miles || meters / METERS_PER_MILE, meters: meters || miles * METERS_PER_MILE };
    }

    return { isTimed, milesRun, bestFirst, comparable, hasMark, milesText, distanceFrom };
}());
