// A member's Records tab (ng/pages/members/member-records-page.html): the records they
// hold, and how close their best time at each distance is to the team's
// records; and equivalents(), what a result's age grade is worth at other
// distances (the result page). Pure: app/memberRecordsRoutes.js loads the
// data and the age-grading tables.
//
// The same rules as the Records pages:
//   team records  record-eligible solo results with a time and a category, at
//                 a fixed distance (not a variable one, not multisport). Open
//                 is everyone; Masters only the results run as a master. Per
//                 race type and sex, as app/achievementUpdates.js tags them.
//                 A timed race ("24 hours") has them too, the farthest being
//                 the best (app/timedRaces.js).
//   relays        results with more than one runner at a fixed distance, per
//                 race type, category and the sex of the first runner listed
//                 (as achievementUpdates.js files them: a mixed team goes
//                 under its first runner's sex). On the goals table, after
//                 the surfaces.
//   age records   the fastest time at each single age on race day, per
//                 surface, sex and distance name (ng/pages/records/record-grid.ts, the
//                 Records by Age page). None for timed races.
//
// buildIndex(results) does the team-wide part once (the route keeps it until
// the results change); memberRecords(index, member, options) is then quick.

const { isTimed, milesRun, bestFirst, comparable, hasMark } = require('./timedRaces');

const SURFACES = ['road', 'track', 'ultra', 'trail'];
const MASTERS_AGE = 40;
// The main distances: always on the goals table, raced or not, so a member
// with few results still has records to aim for
const MAIN_DISTANCES = [
    ['road', '1 mile'], ['road', '5k'], ['road', '8k'], ['road', '10k'], ['road', '10 miles'],
    ['road', 'half marathon'], ['road', 'marathon'],
    ['track', '1 mile'], ['track', '2 miles'], ['track', '5000m']
];

function ageAt(birthday, date) {
    const bd = new Date(birthday);
    const d = new Date(date);
    let age = d.getUTCFullYear() - bd.getUTCFullYear();
    if (d.getUTCMonth() < bd.getUTCMonth() ||
        (d.getUTCMonth() === bd.getUTCMonth() && d.getUTCDate() < bd.getUTCDate())) {
        age--;
    }
    return Math.max(0, age);
}

// A fixed distance (or time) on one of the record surfaces, one runner, a
// time (or distance)
function countable(r) {
    const type = r.race && r.race.racetype;
    return !!(type && type._id && comparable(type) && !r.race.isMultisport && SURFACES.indexOf(type.surface) !== -1 &&
        r.members && r.members.length === 1 && hasMark(r, type));
}

// A relay: a fixed distance, more than one runner, a time
function relay(r) {
    const type = r.race && r.race.racetype;
    return !!(type && type._id && !type.isVariable && !r.race.isMultisport &&
        r.members && r.members.length > 1 && r.time > 0);
}

// Earliest first, so on a tie the first to run the time keeps the record
function chronological(a, b) {
    return (new Date(a.race.racedate) - new Date(b.race.racedate)) || ((a.race.order || 0) - (b.race.order || 0));
}

function teamKey(racetypeId, category, sex) {
    return String(racetypeId) + '|' + category + '|' + sex;
}

function ageKey(surface, sex, age, name) {
    return surface + '|' + sex + '|' + age + '|' + name;
}

function keepBetter(map, key, r) {
    const held = map.get(key);
    if (!held || bestFirst(r.race.racetype)(r, held) < 0) map.set(key, r);
}

function buildIndex(results) {
    const sorted = results.filter(r => r && r.race && r.race.racedate).sort(chronological);
    const teamBest = new Map();
    const ageBest = new Map();
    // The latest record set in each (race type, category, sex): the one standing
    const latestRecord = new Map();
    // Every record set in each, in order: who beat a record, and when
    const recordHistory = new Map();
    // The race type most raced under each "surface|name" (for the main distances)
    const typeCounts = new Map();

    for (const r of sorted) {
        for (const a of r.achievements || []) {
            if (a.name !== 'teamRecord' || !a.value) continue;
            const categories = a.value.categories && a.value.categories.length ? a.value.categories : [a.value.category];
            for (const c of categories) {
                const key = teamKey(a.value.racetypeId, c, a.value.sex);
                latestRecord.set(key, String(r._id));
                if (!recordHistory.has(key)) recordHistory.set(key, []);
                recordHistory.get(key).push(r);
            }
        }
        // Relays: the team records only, filed under the first runner's sex
        if (relay(r) && r.isRecordEligible === true && r.category && r.members[0].sex) {
            const id = r.race.racetype._id;
            keepBetter(teamBest, teamKey(id, 'Open', r.members[0].sex), r);
            if (r.category === 'Master') keepBetter(teamBest, teamKey(id, 'Master', r.members[0].sex), r);
        }
        if (!countable(r)) continue;
        const m = r.members[0];
        const type = r.race.racetype;
        const typeKey = type.surface + '|' + String(type.name).toLowerCase();
        const counted = typeCounts.get(typeKey) || new Map();
        const entry = counted.get(String(type._id)) || { type, n: 0 };
        entry.n++;
        counted.set(String(type._id), entry);
        typeCounts.set(typeKey, counted);
        if (r.isRecordEligible === true && r.category && m.sex) {
            keepBetter(teamBest, teamKey(type._id, 'Open', m.sex), r);
            if (r.category === 'Master') keepBetter(teamBest, teamKey(type._id, 'Master', m.sex), r);
        }
        if (r.isRecordEligible !== false && m.dateofbirth && m.sex && !isTimed(type)) {
            keepBetter(ageBest, ageKey(type.surface, m.sex, ageAt(m.dateofbirth, r.race.racedate), type.name), r);
        }
    }
    const mainTypes = MAIN_DISTANCES.map(([surface, name]) => {
        const counted = typeCounts.get(surface + '|' + name);
        if (!counted) return null;
        return Array.from(counted.values()).sort((a, b) => b.n - a.n)[0].type;
    }).filter(Boolean);
    return { teamBest, ageBest, latestRecord, recordHistory, mainTypes };
}

function person(m) {
    return { _id: m._id, firstname: m.firstname, lastname: m.lastname, username: m.username };
}

function resultOut(r) {
    const out = {
        _id: r._id, time: r.time, agegrade: r.agegrade,
        race: { _id: r.race._id, racename: r.race.racename, racedate: r.race.racedate },
        member: person(r.members[0])
    };
    const miles = milesRun(r, r.race.racetype);
    if (miles) out.miles = miles;
    // A relay: the whole team
    if (r.members.length > 1) out.team = r.members.map(person);
    return out;
}

function runs(r, memberId) {
    return (r.members || []).some(m => String(m._id) === String(memberId));
}

function typeOut(type) {
    const out = { _id: type._id, name: type.name, surface: type.surface, meters: type.meters };
    if (isTimed(type)) out.duration = type.duration;
    return out;
}

// How a time compares with a record: the gap (centiseconds), the gap as a
// share of the record, and the record over the time (100 when it is held).
// At a timed race the same of the distances, the gap in miles.
function against(record, mine, memberId) {
    if (!record) return null;
    if (isTimed(record.race.racetype)) {
        const short = Math.max(0, record.miles - mine.miles);
        return {
            record: resultOut(record),
            held: runs(record, memberId),
            gap: short,
            percent: Math.round(short / record.miles * 1000) / 10,
            closeness: Math.min(100, Math.round(mine.miles / record.miles * 1000) / 10)
        };
    }
    const gap = mine.time - record.time;
    return {
        record: resultOut(record),
        held: runs(record, memberId),
        gap: Math.max(0, gap),
        percent: Math.max(0, Math.round(gap / record.time * 1000) / 10),
        closeness: Math.min(100, Math.round(record.time / mine.time * 1000) / 10)
    };
}

// The masters comparison: against their best as a master, or the record
// alone (notYet) when they haven't run the distance as one
function mastersAgainst(record, mine, memberId) {
    if (!record) return null;
    if (!mine) return { record: resultOut(record), held: false, notYet: true };
    return against(record, mine, memberId);
}

// { Open: { _id, time, race, member } }: the next record after r in each category
function beatenBy(index, value, categories, r) {
    const out = {};
    for (const c of categories) {
        const history = (index.recordHistory && index.recordHistory.get(teamKey(value.racetypeId, c, value.sex))) || [];
        const at = history.findIndex(h => String(h._id) === String(r._id));
        const next = at === -1 ? null : history.slice(at + 1).find(h => String(h._id) !== String(r._id));
        if (next && next.race && next.members && next.members.length) out[c] = resultOut(next);
    }
    return out;
}

// member: { _id, sex, dateofbirth }; results: the member's results.
// options.now: today; options.withAge: whether the age today may be shown
// (the member themselves, admins and captains), for the age records.
function memberRecords(index, member, results, options) {
    options = options || {};
    const now = options.now || new Date();
    const age = member.dateofbirth ? ageAt(member.dateofbirth, now) : null;
    const mine = results.filter(countable).filter(r => r.isRecordEligible === true).sort(chronological);

    // Their best at each race type, and at each race type at their age today
    const best = new Map();
    const bestAsMaster = new Map();
    const bestAtAge = new Map();
    for (const r of mine) {
        const id = String(r.race.racetype._id);
        keepBetter(best, id, r);
        if (r.category === 'Master') keepBetter(bestAsMaster, id, r);
        if (age !== null && member.dateofbirth && ageAt(member.dateofbirth, r.race.racedate) === age) keepBetter(bestAtAge, id, r);
    }

    const distances = [];
    for (const [id, pr] of best) {
        const type = pr.race.racetype;
        const row = {
            racetype: typeOut(type),
            best: resultOut(pr),
            team: against(index.teamBest.get(teamKey(id, 'Open', member.sex)), pr, member._id),
            // Masters: for a master today (open/masters is shown on every member
            // page), against their best run as a master: a faster time from
            // before 40 doesn't count for it
            masters: age !== null && age >= MASTERS_AGE ? mastersAgainst(index.teamBest.get(teamKey(id, 'Master', member.sex)), bestAsMaster.get(id), member._id) : null
        };
        if (options.withAge && age !== null) {
            const record = index.ageBest.get(ageKey(type.surface, member.sex, age, type.name));
            const atAge = bestAtAge.get(id);
            row.age = record ? {
                age,
                record: resultOut(record),
                best: atAge ? resultOut(atAge) : null,
                comparison: atAge ? against(record, atAge, member._id) : null
            } : null;
        }
        distances.push(row);
    }
    // The main distances they haven't raced: the records, as goals
    for (const type of index.mainTypes || []) {
        const id = String(type._id);
        if (best.has(id)) continue;
        const record = index.teamBest.get(teamKey(id, 'Open', member.sex));
        if (!record) continue;
        const row = {
            racetype: typeOut(type),
            best: null,
            notRaced: true,
            team: { record: resultOut(record), held: false, notYet: true },
            masters: age !== null && age >= MASTERS_AGE ? mastersAgainst(index.teamBest.get(teamKey(id, 'Master', member.sex)), null, member._id) : null
        };
        if (options.withAge && age !== null) {
            const ageRecord = index.ageBest.get(ageKey(type.surface, member.sex, age, type.name));
            row.age = ageRecord ? { age, record: resultOut(ageRecord), best: null, comparison: null } : null;
        }
        distances.push(row);
    }

    // Relays: their best in each (race type, sex it is filed under), against
    // that record; "mixed" when filed under the other sex. Masters only when
    // they ran one as a masters team
    const relayBest = new Map();
    const relayBestMaster = new Map();
    for (const r of results.filter(relay).filter(r => r.isRecordEligible === true && r.members[0].sex).sort(chronological)) {
        const key = String(r.race.racetype._id) + '|' + r.members[0].sex;
        keepBetter(relayBest, key, r);
        if (r.category === 'Master') keepBetter(relayBestMaster, key, r);
    }
    const relays = [];
    for (const [key, pr] of relayBest) {
        const type = pr.race.racetype;
        const sex = key.split('|')[1];
        const asMaster = relayBestMaster.get(key);
        const row = {
            racetype: typeOut(type),
            relay: true,
            mixed: sex !== member.sex,
            best: resultOut(pr),
            team: against(index.teamBest.get(teamKey(type._id, 'Open', sex)), pr, member._id),
            masters: asMaster ? against(index.teamBest.get(teamKey(type._id, 'Master', sex)), asMaster, member._id) : null
        };
        // No age records for relays
        if (options.withAge && age !== null) row.age = null;
        relays.push(row);
    }

    // Shortest distance first; at the same distance, road, track, ultra, trail
    // (to the meter: race types of the same distance differ in the decimals).
    // Then the timed races, shortest first
    const meters = d => Math.round(d.racetype.meters || 0);
    const duration = d => d.racetype.duration || 0;
    distances.sort((a, b) => duration(a) - duration(b) || meters(a) - meters(b) ||
        SURFACES.indexOf(a.racetype.surface) - SURFACES.indexOf(b.racetype.surface));
    relays.sort((a, b) => meters(a) - meters(b) || (a.mixed - b.mixed));
    distances.push(...relays);

    // Team records they set, standing or since beaten (relays too)
    const teamRecords = [];
    for (const r of results) {
        for (const a of r.achievements || []) {
            if (a.name !== 'teamRecord' || !a.value) continue;
            const categories = a.value.categories && a.value.categories.length ? a.value.categories : [a.value.category];
            // The categories it still stands in (an open and masters record can lose the open one only)
            const standingIn = categories.filter(c => index.latestRecord.get(teamKey(a.value.racetypeId, c, a.value.sex)) === String(r._id));
            const type = r.race && r.race.racetype;
            teamRecords.push({
                racetypeId: a.value.racetypeId, racetypeName: a.value.racetypeName, surface: a.value.surface, sex: a.value.sex,
                relay: !!(r.members && r.members.length > 1),
                meters: type && type.meters, categories, standingIn,
                standing: standingIn.length > 0,
                // In each category it no longer stands in, the record that beat it
                beatenBy: beatenBy(index, a.value, categories.filter(c => standingIn.indexOf(c) === -1), r),
                result: { _id: r._id, time: r.time, ...(milesRun(r, type) ? { miles: r.miles } : {}), race: { _id: r.race._id, racename: r.race.racename, racedate: r.race.racedate } }
            });
        }
    }
    teamRecords.sort((a, b) => (b.standing - a.standing) || (new Date(b.result.race.racedate) - new Date(a.result.race.racedate)));

    // Age records they hold today, by distance: "5k (road): ages 41, 42"
    const byDistance = new Map();
    for (const [key, r] of index.ageBest) {
        if (String(r.members[0]._id) !== String(member._id)) continue;
        const parts = key.split('|');
        const distanceKey = parts[0] + '|' + parts[3];
        if (!byDistance.has(distanceKey)) {
            byDistance.set(distanceKey, { surface: parts[0], name: parts[3], meters: r.race.racetype.meters, ages: [] });
        }
        byDistance.get(distanceKey).ages.push({ age: Number(parts[2]), resultId: r._id, time: r.time });
    }
    const ageRecords = Array.from(byDistance.values())
        .map(d => Object.assign(d, { ages: d.ages.sort((a, b) => a.age - b.age) }))
        .sort((a, b) => SURFACES.indexOf(a.surface) - SURFACES.indexOf(b.surface) || (a.meters || 0) - (b.meters || 0));

    return { age: options.withAge ? age : null, masters: age !== null && age >= MASTERS_AGE, distances, teamRecords, ageRecords };
}

// The road distances an age grade is turned into
const EQUIVALENT_DISTANCES = ['1 mile', '5k', '8k', '10k', '10 miles', 'half marathon', 'marathon'];

// The time an age grade is worth at each distance, for the age-grading
// standards of the member's age today (seconds, from the tables): the
// standard over the age grade. Each with their best time there, if any.
function equivalents(basis, standards, distances) {
    if (!basis || !standards) return null;
    const byName = new Map();
    (distances || []).filter(d => d.racetype.surface === 'road' && d.best)
        .forEach(d => byName.set(String(d.racetype.name).toLowerCase(), d.best));
    return {
        basis: {
            _id: basis._id, agegrade: basis.agegrade, time: basis.time,
            race: { _id: basis.race._id, racename: basis.race.racename, racedate: basis.race.racedate },
            distance: basis.race.racetype ? basis.race.racetype.name : null
        },
        rows: EQUIVALENT_DISTANCES.filter(name => standards[name] > 0).map(name => ({
            distance: name,
            // centiseconds, like every other time, to the second
            time: Math.round(standards[name] / (basis.agegrade / 100)) * 100,
            best: byName.get(name) || null
        }))
    };
}

module.exports = { MASTERS_AGE, MAIN_DISTANCES, EQUIVALENT_DISTANCES, ageAt, buildIndex, memberRecords, equivalents };
