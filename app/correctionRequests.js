// Correction requests: a member suggests fixes to a result (any result: a
// teammate may spot the wrong time before the runner does),
// and an admin applies them through the usual edit modals. Every rule lives
// here: who may send one, which fields are on offer, what changed (old → new),
// and how saving an edit closes the request.
//
// Shared: the server requires it (app/correctionRoutes.js) and the member's form
// imports it (ng/pages/corrections), so it highlights exactly the changes the
// server will record.
const { isTimed } = require('./timedRaces');

module.exports = (function () {
    'use strict';

    // The longest text a member may send in any field, the note included
    const MAX_TEXT = 500;

    // The race type surfaces (RacetypeCtrl)
    const SURFACES = ['road', 'track', 'trail', 'ultra', 'other', 'multiple', 'pool', 'open water'];

    // Every field a member may suggest a value for, in the form's order.
    // number: compared as numbers (times in centiseconds, places)
    const FIELDS = [
        // Not the category: the site works it out from the runner's age
        { key: 'time', label: 'Time', number: true },
        // The distance run: only the results of timed races have one
        { key: 'miles', label: 'Miles run', number: true, digits: 2, optional: true },
        { key: 'resultlink', label: 'Result link' },
        { key: 'comments', label: 'Comments' },
        { key: 'overallrank', label: 'Overall place', number: true },
        { key: 'overalltotal', label: 'Overall out of', number: true },
        { key: 'genderrank', label: 'Gender place', number: true },
        { key: 'gendertotal', label: 'Gender out of', number: true },
        { key: 'agerank', label: 'Age group place', number: true },
        { key: 'agetotal', label: 'Age group out of', number: true },
        // The race: shared by everyone who ran it
        { key: 'racename', label: 'Race name', raceWide: true },
        { key: 'racedate', label: 'Date', raceWide: true },
        { key: 'country', label: 'Country', raceWide: true },
        { key: 'state', label: 'State', raceWide: true },
        { key: 'distance', label: 'Distance', raceWide: true },
        { key: 'surface', label: 'Surface', raceWide: true }
    ];

    function orNull(value) {
        return value === undefined ? null : value;
    }

    // What two values are compared as: text trimmed, empty as nothing,
    // numbers as numbers
    function normal(value, isNumber, digits) {
        if (value === undefined || value === null) return null;
        if (typeof value === 'string') {
            value = value.trim();
            if (value === '') return null;
        }
        if (isNumber) {
            // Places and centiseconds are whole numbers; a stored time with a
            // rounding artefact (720399.9999) is the 720400 the form shows.
            // Miles go to the hundredth.
            const n = Number(value);
            return isNaN(n) ? value : Number(n.toFixed(digits || 0));
        }
        return typeof value === 'string' ? value : String(value);
    }

    // A race date as the day it is stored for (UTC midnight)
    function day(date) {
        if (!date) return null;
        const d = new Date(date);
        return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
    }

    function formValues(result) {
        const race = result.race || {};
        const racetype = race.racetype || {};
        const ranking = result.ranking || {};
        const location = race.location || {};
        const timed = isTimed(racetype);
        return Object.assign({
            time: orNull(result.time),
            resultlink: orNull(result.resultlink),
            comments: orNull(result.comments),
            overallrank: orNull(ranking.overallrank),
            overalltotal: orNull(ranking.overalltotal),
            genderrank: orNull(ranking.genderrank),
            gendertotal: orNull(ranking.gendertotal),
            agerank: orNull(ranking.agerank),
            agetotal: orNull(ranking.agetotal),
            racename: orNull(race.racename),
            racedate: day(race.racedate),
            country: orNull(location.country),
            state: orNull(location.state),
            distance: orNull(racetype.isVariable && race.distanceName && !timed ? race.distanceName : racetype.name),
            surface: orNull(racetype.surface),
            legs: (result.legs || []).slice().sort(function (a, b) { return a.order - b.order; }).map(function (leg) {
                return {
                    order: leg.order,
                    legName: orNull(leg.legName),
                    legType: orNull(leg.legType),
                    isTransition: !!leg.isTransition,
                    distance: leg.isTransition ? null : orNull(leg.distanceName),
                    time: orNull(leg.time)
                };
            })
        }, timed ? { miles: orNull(result.miles) } : {});
    }

    function changesBetween(current, suggested) {
        const changes = [];
        FIELDS.forEach(function (field) {
            if (field.optional && !(field.key in current)) return;
            const from = normal(current[field.key], field.number, field.digits);
            const to = normal(suggested[field.key], field.number, field.digits);
            if (from !== to) {
                changes.push({ field: field.key, label: field.label, from: from, to: to, raceWide: !!field.raceWide });
            }
        });
        // Legs: the same legs, matched by order; only their distance and time
        (current.legs || []).forEach(function (leg) {
            const other = (suggested.legs || []).filter(function (l) { return l.order === leg.order; })[0];
            if (!other) return;
            const parts = [{ key: 'time', number: true, label: 'time' }];
            if (!leg.isTransition) parts.push({ key: 'distance', label: 'distance' });
            parts.forEach(function (part) {
                const from = normal(leg[part.key], part.number);
                const to = normal(other[part.key], part.number);
                if (from !== to) {
                    changes.push({
                        field: 'leg.' + part.key, label: leg.legName + ' ' + part.label,
                        from: from, to: to, raceWide: false, legOrder: leg.order
                    });
                }
            });
        });
        return changes;
    }

    // A change's key, for the form's highlights: 'time', or 'leg:0:time' for
    // a leg (legs are numbered from 0 when the result form saves them)
    function changeKey(change) {
        return change.legOrder !== undefined && change.legOrder !== null ?
            'leg:' + change.legOrder + ':' + change.field.replace('leg.', '') : change.field;
    }

    // Values with a request's suggestions put back on them (reopening a
    // pending request)
    function applyChanges(values, changes) {
        const result = JSON.parse(JSON.stringify(values));
        (changes || []).forEach(function (change) {
            if (change.legOrder !== undefined && change.legOrder !== null) {
                const leg = result.legs.filter(function (l) { return l.order === change.legOrder; })[0];
                if (leg) leg[change.field.replace('leg.', '')] = change.to;
            } else {
                result[change.field] = change.to;
            }
        });
        return result;
    }

    function capped(value) {
        return typeof value === 'string' ? value.slice(0, MAX_TEXT) : value;
    }

    // What the member sent (only what they changed) onto the result as stored:
    // a field they did not send keeps its stored value, even if an admin edited
    // it after their form opened. Unknown keys are ignored; legs merge by order,
    // distance and time only.
    function mergeSuggestion(current, partial) {
        const merged = JSON.parse(JSON.stringify(current));
        partial = partial || {};
        FIELDS.forEach(function (field) {
            if (Object.prototype.hasOwnProperty.call(partial, field.key)) merged[field.key] = capped(partial[field.key]);
        });
        if (Array.isArray(partial.legs)) {
            partial.legs.forEach(function (sent) {
                const leg = sent && merged.legs.filter(function (l) { return l.order === sent.order; })[0];
                if (!leg) return;
                if (Object.prototype.hasOwnProperty.call(sent, 'time')) leg.time = sent.time;
                if (!leg.isTransition && Object.prototype.hasOwnProperty.call(sent, 'distance')) leg.distance = capped(sent.distance);
            });
        }
        return merged;
    }

    // The part of the member's values to send: only the changes
    function changedValues(changes) {
        const values = {};
        (changes || []).forEach(function (change) {
            if (change.legOrder !== undefined && change.legOrder !== null) {
                values.legs = values.legs || [];
                let leg = values.legs.filter(function (l) { return l.order === change.legOrder; })[0];
                if (!leg) values.legs.push(leg = { order: change.legOrder });
                leg[change.field.replace('leg.', '')] = change.to;
            } else {
                values[change.field] = change.to;
            }
        });
        return values;
    }

    function pad(n) {
        return n < 10 ? '0' + n : String(n);
    }

    // Centiseconds as H:MM:SS or M:SS, with .cc only when there are any
    function formatTime(cs) {
        const h = Math.floor(cs / 360000);
        const m = Math.floor((cs % 360000) / 6000);
        const s = Math.floor((cs % 6000) / 100);
        const c = Math.round(cs % 100);
        const text = h ? h + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s);
        return c ? text + '.' + pad(c) : text;
    }

    function shown(change, value) {
        if (value === null || value === undefined || value === '') return '—';
        if ((change.field === 'time' || change.field === 'leg.time') && typeof value === 'number') return formatTime(value);
        return String(value);
    }

    // One side of a change ('from' or 'to'), as describeChange shows it
    function changeValue(change, side) {
        return shown(change, change[side]);
    }

    function describeChange(change) {
        return change.label + ': ' + shown(change, change.from) + ' → ' + shown(change, change.to);
    }

    function idOf(x) {
        return x && x._id !== undefined ? String(x._id) : (x ? String(x) : null);
    }

    // Who this user is to this result. openRequest: the result's open
    // request, if there is one.
    function requestRole(user, result, openRequest) {
        if (!user) return 'none';
        if (user.role === 'admin') return 'admin';
        const me = idOf(user.member);
        if (!me) return 'none';
        if (openRequest) {
            const sender = openRequest.sender && openRequest.sender.member;
            return idOf(sender) === me ? 'own-pending' : 'other-pending';
        }
        return 'can-send';
    }

    // Which edit modals a request needs: the result's, the race's, or both
    function editKinds(changes) {
        return {
            result: (changes || []).some(function (c) { return !c.raceWide; }),
            race: (changes || []).some(function (c) { return c.raceWide; })
        };
    }

    // Whether "keep this request open" starts ticked when the admin opens
    // the `kind` edit ('result' or 'race'): yes while the other edit the
    // request needs has not been saved yet, so the first save does not close it
    function keepOpenDefault(request, kind) {
        const kinds = editKinds(request.changes);
        const other = kind === 'race' ? 'result' : 'race';
        return kinds.result && kinds.race && (request.savedKinds || []).indexOf(other) === -1;
    }

    // What an admin saving an edit from this request does to it; null when it
    // was closed meanwhile (another admin, or the member withdrew)
    function afterSave(request, kind, keepOpen, adminUser, now) {
        if (request.status !== 'open') return null;
        const savedKinds = (request.savedKinds || []).slice();
        if (savedKinds.indexOf(kind) === -1) savedKinds.push(kind);
        if (keepOpen) return { savedKinds: savedKinds };
        return {
            savedKinds: savedKinds,
            status: 'handled',
            closedAt: now,
            closedBy: { _id: adminUser._id, username: adminUser.username }
        };
    }

    return {
        SURFACES: SURFACES,
        MAX_TEXT: MAX_TEXT,
        FIELDS: FIELDS,
        formValues: formValues,
        changesBetween: changesBetween,
        describeChange: describeChange,
        changeValue: changeValue,
        changeKey: changeKey,
        applyChanges: applyChanges,
        mergeSuggestion: mergeSuggestion,
        changedValues: changedValues,
        formatTime: formatTime,
        requestRole: requestRole,
        editKinds: editKinds,
        keepOpenDefault: keepOpenDefault,
        afterSave: afterSave
    };
}());
