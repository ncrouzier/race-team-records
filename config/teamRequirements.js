// The racing team's yearly requirements, shared by the server (require) and the
// pages (import, in ng/pages/members/team-requirements.ts). Every place that decides whether someone meets them goes
// through evaluate() / checkStats() here, so a rule change is made once.
//
// Two age grade standards:
//  - legacy (up to 2026): one result at 70% or better, any distance.
//  - 2027 (from Jan 1 2027): two results at 72% or better, each a mile or
//    longer, at least one of them 5k or longer. They may be the same distance.
// Members whose current membership started before 2027 stay on the legacy
// standard for 2027; everyone is on the 2027 standard from 2028.
// Every year also asks for minRaceCount races (volunteer jobs are tracked, but
// do not count towards them).
const teamRequirements = {
    minRaceCount: 8,

    standards: {
        legacy: {
            key: 'legacy',
            minAgeGrade: 70,        // percent
            minQualifying: 1,       // results at minAgeGrade or better
            minQualifyingMeters: 0, // any distance
            minLong: 0,             // of which this many at longMeters or longer
            longMeters: 5000
        },
        '2027': {
            key: '2027',
            minAgeGrade: 72,
            minQualifying: 2,
            // A mile: stored as 1609.34 m, and nothing sits between 1500 m and it
            minQualifyingMeters: 1609,
            minLong: 1,
            longMeters: 5000
        }
    },

    // The first year of the 2027 standard, for new members and applicants
    newStandardFirstYear: 2027,
    // The last year members who joined before newStandardFirstYear are still
    // judged on the legacy standard
    legacyLastYearForExisting: 2027
};

// When the 2027 standard starts, as a UTC timestamp. For membership dates,
// which are stored as calendar days (midnight UTC).
teamRequirements.newStandardStart = function () {
    return Date.UTC(teamRequirements.newStandardFirstYear, 0, 1);
};

// When applications switch to the 2027 standard: midnight Eastern on Jan 1.
// January is always standard time (UTC-5), so that is 5:00 UTC.
teamRequirements.applicationCutoff = function () {
    return Date.UTC(teamRequirements.newStandardFirstYear, 0, 1, 5);
};

function trTime(value) {
    if (value === undefined || value === null || value === '') return null;
    const t = new Date(value).getTime();
    return isNaN(t) ? null : t;
}

// The start of the member's membership in a year: of the periods that overlap
// the year, the one that started last. Someone who left and rejoined during the
// year is judged on the rejoining. null when no period overlaps the year.
teamRequirements.membershipStartForYear = function (member, year) {
    const periods = (member && member.membershipDates) || [];
    const yearStart = Date.UTC(year, 0, 1);
    const yearEnd = Date.UTC(year + 1, 0, 1);
    let start = null;
    for (let i = 0; i < periods.length; i++) {
        const s = trTime(periods[i].start);
        if (s === null) continue;
        const e = trTime(periods[i].end);
        if (s < yearEnd && (e === null || e >= yearStart) && (start === null || s > start)) start = s;
    }
    return start;
};

// Was this member on the team before the 2027 standard started, for that year?
teamRequirements.isExistingMember = function (member, year) {
    const start = teamRequirements.membershipStartForYear(member, year);
    return start !== null && start < teamRequirements.newStandardStart();
};

// The standard a member is judged on for a year
teamRequirements.standardFor = function (year, member) {
    const s = teamRequirements.standards;
    if (year < teamRequirements.newStandardFirstYear) return s.legacy;
    if (year <= teamRequirements.legacyLastYearForExisting && teamRequirements.isExistingMember(member, year)) {
        return s.legacy;
    }
    return s['2027'];
};

// The standard an application submitted on this date is judged on
teamRequirements.standardForApplication = function (date) {
    let t = trTime(date);
    if (t === null) t = Date.now();
    return t >= teamRequirements.applicationCutoff()
        ? teamRequirements.standards['2027']
        : teamRequirements.standards.legacy;
};

// The standard everyone is judged on next, when it differs from the one this
// member is on this year (an existing member in 2027), else null
teamRequirements.nextStandardFor = function (year, member) {
    const standard = teamRequirements.standardFor(year, member);
    const everyone = teamRequirements.standardFor(year, null);
    return standard.key !== everyone.key ? everyone : null;
};

// Does a result count towards a standard? A result is { agegrade, meters }.
teamRequirements.qualifies = function (result, standard) {
    const ag = result && Number(result.agegrade);
    if (!ag || !(ag >= standard.minAgeGrade)) return false;
    if (standard.minQualifyingMeters > 0 && !(Number(result.meters) >= standard.minQualifyingMeters)) return false;
    return true;
};

teamRequirements.isLong = function (result, standard) {
    return Number(result.meters) >= standard.longMeters;
};

// How a list of results ({ agegrade, meters }) does against one standard
teamRequirements.countFor = function (results, standard) {
    let qualifying = 0, long = 0;
    (results || []).forEach(function (r) {
        if (!teamRequirements.qualifies(r, standard)) return;
        qualifying++;
        if (teamRequirements.isLong(r, standard)) long++;
    });
    return { qualifyingCount: qualifying, longQualifyingCount: long };
};

// Do these counts meet the standard?
teamRequirements.meetsStandard = function (counts, standard) {
    return (counts.qualifyingCount || 0) >= standard.minQualifying &&
        (counts.longQualifyingCount || 0) >= standard.minLong;
};

// A member's year: results is every result of theirs that year, each
// { agegrade, meters }.
teamRequirements.evaluate = function (results, member, year) {
    results = results || [];
    const standard = teamRequirements.standardFor(year, member);
    const counts = teamRequirements.countFor(results, standard);
    let maxAgeGrade = 0;
    results.forEach(function (r) {
        const ag = Number(r.agegrade);
        if (ag > maxAgeGrade) maxAgeGrade = ag;
    });
    const out = {
        year: year,
        standard: standard.key,
        raceCount: results.length,
        maxAgeGrade: maxAgeGrade,
        qualifyingCount: counts.qualifyingCount,
        longQualifyingCount: counts.longQualifyingCount,
        next: null
    };
    const next = teamRequirements.nextStandardFor(year, member);
    if (next) {
        const nextCounts = teamRequirements.countFor(results, next);
        out.next = {
            standard: next.key,
            qualifyingCount: nextCounts.qualifyingCount,
            longQualifyingCount: nextCounts.longQualifyingCount
        };
    }
    return teamRequirements.check(out);
};

// The checks for evaluate()'s result, or for a member's stored
// teamRequirementStats (which hold the same fields). Stats stored before the
// 2027 standard existed have no `standard`: those are legacy and have only the
// best age grade, which is all the legacy standard needs.
teamRequirements.check = function (stats) {
    const standards = teamRequirements.standards;
    const standard = (stats && standards[stats.standard]) || standards.legacy;
    const raceCount = (stats && stats.raceCount) || 0;
    const counts = { qualifyingCount: stats && stats.qualifyingCount, longQualifyingCount: stats && stats.longQualifyingCount };
    if (stats && counts.qualifyingCount === undefined && standard.key === 'legacy') {
        counts.qualifyingCount = Number(stats.maxAgeGrade) >= standard.minAgeGrade ? 1 : 0;
        counts.longQualifyingCount = 0;
    }
    const out = {};
    for (const k in stats) out[k] = stats[k];
    out.standard = standard.key;
    out.standardRules = standard;
    out.qualifyingCount = counts.qualifyingCount || 0;
    out.longQualifyingCount = counts.longQualifyingCount || 0;
    out.minRaceCount = teamRequirements.minRaceCount;
    out.meetsRaces = raceCount >= teamRequirements.minRaceCount;
    out.meetsAgeGrade = teamRequirements.meetsStandard(counts, standard);
    out.meetsLong = (counts.longQualifyingCount || 0) >= standard.minLong;
    out.meetsAll = out.meetsRaces && out.meetsAgeGrade;
    out.inTransition = !!(stats && stats.next);
    if (out.inTransition) {
        const nextRules = standards[stats.next.standard];
        out.next = {
            standard: nextRules.key,
            standardRules: nextRules,
            firstYear: (stats.year || teamRequirements.legacyLastYearForExisting) + 1,
            qualifyingCount: stats.next.qualifyingCount || 0,
            longQualifyingCount: stats.next.longQualifyingCount || 0,
            meetsAgeGrade: teamRequirements.meetsStandard(stats.next, nextRules),
            meetsLong: (stats.next.longQualifyingCount || 0) >= nextRules.minLong
        };
    }
    return out;
};

// A short description of a standard, e.g. "2 results at 72%+ (1 mile or
// longer, one 5k or longer)"
teamRequirements.describe = function (standard) {
    const n = standard.minQualifying;
    const txt = (n === 1 ? '1 result' : n + ' results') + ' at ' + standard.minAgeGrade + '%+';
    const bits = [];
    if (standard.minQualifyingMeters > 0) bits.push('1 mile or longer');
    if (standard.minLong > 0) bits.push((standard.minLong === 1 ? 'one' : standard.minLong) + ' 5k or longer');
    return bits.length ? txt + ' (' + bits.join(', ') + ')' : txt;
};

// The results-page filters (agmin, minmi) that list a standard's qualifying
// results
teamRequirements.qualifyingFilter = function (standard) {
    return {
        agmin: String(standard.minAgeGrade),
        minmi: standard.minQualifyingMeters > 0 ? '1' : null
    };
};

// The standards in force in a year, with who they apply to: one entry, or in a
// transition year two (members from before the new standard, and the rest)
teamRequirements.standardsInYear = function (year) {
    const veteran = { membershipDates: [{ start: new Date(Date.UTC(1990, 0, 1)) }] };
    const forExisting = teamRequirements.standardFor(year, veteran);
    const forNew = teamRequirements.standardFor(year, null);
    if (forExisting.key === forNew.key) return [{ who: null, standard: forNew }];
    return [
        { who: 'Joined before ' + teamRequirements.newStandardFirstYear, standard: forExisting },
        { who: 'Joined in ' + year, standard: forNew }
    ];
};

// The result shape evaluate() takes, from a stored Result (race.racetype.meters)
teamRequirements.resultFacts = function (result, race) {
    race = race || (result && result.race);
    return {
        agegrade: result && result.agegrade,
        meters: race && race.racetype ? race.racetype.meters : undefined
    };
};

module.exports = teamRequirements;
