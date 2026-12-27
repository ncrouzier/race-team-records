// A cache that holds only so many entries: past `max`, the one unused the
// longest goes. For answers kept per URL (the race list, app/raceInfosRoutes.js), where
// anyone can make up new URLs. A key in `keep` is never dropped and does not
// count: the entry everyone uses must survive a run of odd requests.

function createRecentCache(options) {
    const max = options.max;
    const keep = new Set(options.keep || []);
    const kept = new Map();
    const recent = new Map();   // oldest use first

    return {
        get: function (key) {
            if (keep.has(key)) return kept.get(key);
            const value = recent.get(key);
            if (value !== undefined) {
                recent.delete(key);
                recent.set(key, value);
            }
            return value;
        },
        // Whether value is what the cache holds for key; not a use of it
        holds: function (key, value) {
            return (keep.has(key) ? kept : recent).get(key) === value;
        },
        set: function (key, value) {
            if (keep.has(key)) {
                kept.set(key, value);
                return;
            }
            recent.delete(key);
            recent.set(key, value);
            if (recent.size > max) recent.delete(recent.keys().next().value);
        },
        size: function () { return kept.size + recent.size; }
    };
}

module.exports = { createRecentCache };
