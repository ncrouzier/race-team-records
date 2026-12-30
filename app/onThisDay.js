// "On this day" on the home page: what the team did on today's date in
// earlier years, as five kinds of moments (ng/pages/home/on-this-day.html):
//
//   record   a team record set that day (the result's teamRecord achievement,
//            app/achievementUpdates.js), and whether it still stands
//   win      first overall, or first among the women or among the men;
//            overall wins first, then the bigger the race, the better
//   first    a member's first race with the team
//   turnout  a race with at least TURNOUT_MIN teammates; the more, the better
//   agbest   a member's best age grade of all time, when it is at least
//            AGBEST_MIN and they had at least AGBEST_PRIOR age-graded results
//            before it
//
// parkruns are left out: a weekly run, not a race the team remembers.
//
// The page picks one moment at random; the others are "Also on this day",
// grouped by race. Each kind is sorted best first and cut at PER_KIND.
//
// buildIndex(results) does the work that needs every result (first races, age
// grade bests, which records still stand) once; momentsOn(index, date) is then
// quick for any date.

const { parkrunName } = require('./raceSeriesMatcher');
const { milesRun } = require('./timedRaces');

const TURNOUT_MIN = 10;
const AGBEST_MIN = 80;
const AGBEST_PRIOR = 10;
const PER_KIND = 5;
const KINDS = ['record', 'win', 'first', 'turnout', 'agbest'];

// The result fields the index needs, for Result.find().select()
const RESULT_FIELDS = 'time miles ranking agegrade achievements members._id members.firstname members.lastname members.username ' +
    'members.sex race._id race.racename race.racedate race.order race.distanceName race.racetype.duration';

function dayKey(date) {
    return new Date(date).toISOString().slice(0, 10);
}

function monthDay(date) {
    return dayKey(date).slice(5);
}

function memberIds(result) {
    return (result.members || []).map(m => String(m._id));
}

// Earliest first: by date, then by the race's order that day
function chronological(a, b) {
    return (new Date(a.race.racedate) - new Date(b.race.racedate)) || ((a.race.order || 0) - (b.race.order || 0));
}

function recordKey(value, category) {
    return String(value.racetypeId) + '|' + category + '|' + value.sex;
}

function recordCategories(value) {
    return value.categories && value.categories.length ? value.categories : [value.category];
}

function buildIndex(results) {
    const usable = results.filter(r => r && r.race && r.race.racedate && r.members && r.members.length);
    const sorted = usable.slice().sort(chronological);

    // Each member's results, earliest first
    const byMember = new Map();
    for (const r of sorted) {
        for (const id of memberIds(r)) {
            if (!byMember.has(id)) byMember.set(id, []);
            byMember.get(id).push(r);
        }
    }

    // Each member's first race with the team
    const firstResultIds = new Set();
    for (const list of byMember.values()) firstResultIds.add(String(list[0]._id));

    // Each member's best age grade of all time (the earliest, on a tie), when
    // it is high enough and came after enough age-graded results. Their own
    // results only: a relay's age grade is not a runner's.
    const agBestResultIds = new Set();
    for (const list of byMember.values()) {
        const graded = list.filter(r => r.members.length === 1 && r.agegrade > 0);
        if (!graded.length) continue;
        let best = graded[0];
        for (const r of graded) if (r.agegrade > best.agegrade) best = r;
        if (best.agegrade < AGBEST_MIN) continue;
        const bestDay = dayKey(best.race.racedate);
        const before = graded.filter(r => dayKey(r.race.racedate) < bestDay).length;
        if (before >= AGBEST_PRIOR) agBestResultIds.add(String(best._id));
    }

    // The latest record in each (race type, category, sex): the one standing
    const latestRecord = new Map();
    for (const r of sorted) {
        for (const a of r.achievements || []) {
            if (a.name !== 'teamRecord' || !a.value) continue;
            for (const category of recordCategories(a.value)) latestRecord.set(recordKey(a.value, category), String(r._id));
        }
    }

    // The results of each calendar day
    const byMonthDay = new Map();
    for (const r of usable) {
        const key = monthDay(r.race.racedate);
        if (!byMonthDay.has(key)) byMonthDay.set(key, []);
        byMonthDay.get(key).push(r);
    }

    return { byMonthDay, firstResultIds, agBestResultIds, latestRecord };
}

function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function memberOut(m) {
    return { _id: m._id, firstname: m.firstname, lastname: m.lastname, username: m.username, sex: m.sex };
}

function moment(type, r, year, extra) {
    return Object.assign({
        type,
        year: new Date(r.race.racedate).getUTCFullYear(),
        yearsAgo: year - new Date(r.race.racedate).getUTCFullYear(),
        race: { _id: r.race._id, racename: r.race.racename, racedate: r.race.racedate, distanceName: r.race.distanceName },
        result: Object.assign({ _id: r._id, time: r.time, agegrade: r.agegrade, ranking: r.ranking },
            milesRun(r, r.race.racetype) ? { miles: r.miles } : {}),
        members: r.members.map(memberOut)
    }, extra);
}

// The moments of a date ('YYYY-MM-DD') in the years before it:
// { record: [...], win: [...], first: [...], turnout: [...], agbest: [...] }
function momentsOn(index, date) {
    const year = Number(date.slice(0, 4));
    const md = date.slice(5);
    let results = (index.byMonthDay.get(md) || []).slice();
    // February 29th's moments go on the 28th in the other years
    if (md === '02-28' && !isLeapYear(year)) results = results.concat(index.byMonthDay.get('02-29') || []);
    results = results.filter(r => new Date(r.race.racedate).getUTCFullYear() < year && !parkrunName(r.race.racename));

    const out = { record: [], win: [], first: [], turnout: [], agbest: [] };

    for (const r of results) {
        const records = (r.achievements || []).filter(a => a.name === 'teamRecord' && a.value);
        for (const a of records) {
            const categories = recordCategories(a.value);
            const stillStands = categories.some(c => index.latestRecord.get(recordKey(a.value, c)) === String(r._id));
            out.record.push(moment('record', r, year, {
                record: { racetypeName: a.value.racetypeName, categories, sex: a.value.sex, stillStands }
            }));
        }

        const ranking = r.ranking || {};
        if (ranking.overallrank === 1 || ranking.genderrank === 1) out.win.push(moment('win', r, year));

        if (index.firstResultIds.has(String(r._id))) out.first.push(moment('first', r, year));
        if (index.agBestResultIds.has(String(r._id))) out.agbest.push(moment('agbest', r, year));
    }

    // Teammates at each race: members, so a relay team counts each runner
    const races = new Map();
    for (const r of results) {
        const id = String(r.race._id);
        if (!races.has(id)) races.set(id, { result: r, members: new Set() });
        memberIds(r).forEach(m => races.get(id).members.add(m));
    }
    for (const { result, members } of races.values()) {
        if (members.size < TURNOUT_MIN) continue;
        const m = moment('turnout', result, year, { teammates: members.size });
        delete m.result;
        delete m.members;
        out.turnout.push(m);
    }

    // Best first. Records: the ones still standing, then the most recent.
    out.record.sort((a, b) => (b.record.stillStands - a.record.stillStands) || (a.yearsAgo - b.yearsAgo));
    // Wins: overall wins first, then the biggest field
    const overall = m => (m.result.ranking.overallrank === 1 ? 1 : 0);
    const field = m => (overall(m) ? m.result.ranking.overalltotal : m.result.ranking.gendertotal) || 0;
    out.win.sort((a, b) => (overall(b) - overall(a)) || (field(b) - field(a)));
    out.first.sort((a, b) => a.yearsAgo - b.yearsAgo);
    out.turnout.sort((a, b) => b.teammates - a.teammates);
    out.agbest.sort((a, b) => b.result.agegrade - a.result.agegrade);

    KINDS.forEach(kind => { out[kind] = out[kind].slice(0, PER_KIND); });
    return out;
}

module.exports = { KINDS, RESULT_FIELDS, TURNOUT_MIN, AGBEST_MIN, AGBEST_PRIOR, PER_KIND, buildIndex, momentsOn };
