import { Day, dayOf } from '../../shared/days';
import { isTimed, milesRun, milesText, lengthRun, resultText } from '../../shared/timed';
import { Ranking, ordinalSuffix, paceText, placesText, timeText } from '../../shared/format';

// The team's results between two dates, in three forms: a document for an LLM
// (a Claude skill writes the team highlights from it), a table for an email,
// and plain text.

const SITE_URL = 'https://raceteam.mcrrc.org';

interface Achievement {
    name: string;
    text: string;
    value?: { locationName?: string; racetypeName?: string; category?: string; sex?: string; raceCount?: number };
}

interface Runner { _id: string; firstname: string; lastname: string; username?: string; sex?: string; dateofbirth?: string }

export interface ReportResult {
    _id: string;
    members: Runner[];
    // Hundredths of a second
    time: number;
    miles?: number;
    ranking?: Ranking;
    agegrade?: number;
    category?: string;
    achievements?: Achievement[];
    legs?: unknown[];
    comments?: string;
    resultlink?: string;
}

export interface ReportRace {
    _id: string;
    racename: string;
    racedate: string;
    racetype: { name: string; surface?: string; miles?: number; duration?: number | null };
    distanceName?: string;
    location?: { country?: string; state?: string };
    isMultisport?: boolean;
    clubRace?: boolean;
    achievements?: Achievement[];
    photoLinks?: { label?: string; url: string }[];
    results: ReportResult[];
}

// A runner's own words for the Ins & Outs newsletter, from the submission form
export interface Note {
    note: string;
    // The result it was added as; or else whose it is, and which day
    resultId?: string;
    memberId?: string;
    runner?: string;
    racename?: string;
    racedate: Day;
}

const AG_LEVELS = [
    { min: 90, label: 'World class' },
    { min: 80, label: 'National class' },
    { min: 70, label: 'Regional class' },
    { min: 0, label: 'Local class' }
];

const ABOUT = 'Race results of the MCRRC Racing Team (Montgomery County Road Runners Club, Maryland, USA) for the period below, exported from the team records site to write a team highlights summary. Races are newest first. Use only what is here; do not invent times, placings or names.';

// Only in a report with one of these
const TIMED_RACES = 'A race such as "24 hours" goes by distance: distanceRun is the result, the farthest is the best, and time is how long they were running.';
const DEFINITIONS = {
    time: 'Finish time, h:mm:ss (hundredths when recorded). timeSeconds is the same in seconds.',
    placing: 'rank out of total finishers in the whole race (overall), the runner\'s gender, and their age group. Missing when the race did not publish it.',
    overallTopPercent: 'Overall rank as a percentile of the field: 5 means top 5%.',
    ageGradePercent: 'Performance against the world best for the runner\'s age and sex (WMA/Alan Jones tables). 100 = world-record level.',
    ageGradeLevel: 'World class >= 90%, National class >= 80%, Regional class >= 70%, Local class below 70%.',
    category: 'Open (under 40) or Master (40 and over) on race day.',
    achievementTypes: {
        pb: 'Personal best at that distance and surface, among the runner\'s team races.',
        teamRecord: 'New all-time team record for that distance, category and sex.',
        raceCount: 'Milestone count of races run with the team (e.g. 50th race).',
        agegrade: 'The runner\'s best age grade ever with the team.',
        birthday: 'Raced on their birthday.',
        newLocation: 'First team race ever in that state or country.'
    },
    insAndOutsNote: 'The runner\'s own Ins & Outs note, sent with the result on the team site\'s submission form. List all the Ins & Outs notes in the report (highlights.runnerNotes has every one).',
    isTeamOrRelayResult: 'One result shared by several runners (relay or team event). Its miles is the whole relay distance; milesPerRunner is an equal share of it.',
    totals: 'results = sum of races[].teamResultCount. runnerResults counts each runner of a shared result once (= sum of runnersInPeriod[].races). totalMilesRaced = sum of results[].miles, each result once: a relay or team result covers its distance once, however many runners shared it. runnersInPeriod[].miles credits each runner of a shared result an equal share (milesPerRunner), so it sums to totalMilesRaced give or take 0.01 of rounding. Miles are rounded to 2 decimals.',
    highlightLists: 'podiums has one entry per podium placing, so a result can appear up to three times (overall, gender, age group); resultsWithAPodium counts each result once. topAgeGrades is only the 10 best. Every other highlight list is complete.'
};

const fullName = ({ firstname, lastname }: Runner) => firstname + ' ' + lastname;
const runnersOf = ({ members }: ReportResult) => members.map(fullName).join(' & ');
const round2 = (n: number) => Math.round(n * 100) / 100;
const levelOf = (grade?: number) => grade ? AG_LEVELS.find(({ min }) => grade >= min)?.label : null;
const placeOf = (rank?: number | null, total?: number | null) => rank ? { rank, total: total || null } : null;
const wordsOf = (achievements?: Achievement[]) => (achievements ?? []).map(({ name, text }) => ({ type: name, text }));

function ageAt(born: string | undefined, on: string): number | null {
    const birth = dayOf(born), day = dayOf(on);
    if (!birth || !day) return null;
    return Number(day.slice(0, 4)) - Number(birth.slice(0, 4)) - (day.slice(5) < birth.slice(5) ? 1 : 0);
}

function milesOf({ racetype }: ReportRace, { miles }: ReportResult): number | null {
    const distance = miles || racetype?.miles;
    return distance ? round2(distance) : null;
}

// ---------- LLM document ----------

export function llmReport(races: ReportRace[], notes: Note[], period: { from: Day; to: Day }, now = new Date()) {
    const runners = new Map<string, { name: string; races: number; miles: number }>();
    const highlights = {
        podiums: [] as { resultUrl: string }[],
        personalBests: [] as object[],
        teamRecords: [] as object[],
        raceCountMilestones: [] as object[],
        birthdayRaces: [] as object[],
        firstTeamRaceInLocation: [] as object[],
        topAgeGrades: [] as object[],
        runnerNotes: [] as object[]
    };
    const graded: { ageGradePercent: number }[] = [];
    const locations = new Set<string>();
    const usedNotes = new Set<Note>();
    let totalMiles = 0;

    const raceEntries = races.map(race => {
        const date = dayOf(race.racedate), { racetype } = race;
        const location = [race.location?.state, race.location?.country].filter(Boolean).join(', ') || null;
        if (location) locations.add(location);
        for (const { name, value, text } of race.achievements ?? []) {
            if (name === 'newLocation') highlights.firstTeamRaceInLocation.push({ race: race.racename, date, location: value?.locationName || location, text });
        }

        const results = race.results.map(result => {
            const miles = milesOf(race, result);
            const shared = result.members.length > 1;
            const places = result.ranking ?? {};
            // A shared (relay) result covers its distance once, between its runners
            if (miles) totalMiles += miles;

            // The notes of the submission it was added from, or of one found
            // already entered: same runner, same day, and no result of its own
            const own = notes.filter(note => note.resultId ? note.resultId === result._id
                : note.memberId && result.members.some(({ _id }) => _id === note.memberId) && note.racedate === date);
            own.forEach(note => usedNotes.add(note));
            const insAndOutsNote = own.map(({ note }) => note).join(' / ');

            for (const member of result.members) {
                const runner = runners.get(member._id) ?? { name: fullName(member), races: 0, miles: 0 };
                runner.races++;
                if (miles) runner.miles += miles / result.members.length;
                runners.set(member._id, runner);
            }

            const time = timeText(result.time), resultUrl = SITE_URL + '/results/' + result._id;
            // (JSON leaves out what is undefined)
            const run = milesRun(result, racetype), distanceRun = run ? milesText(run) : undefined;
            const where = { runner: runnersOf(result), race: race.racename, date, time, distanceRun, resultUrl };
            for (const [placing, rank, of] of [['overall', places.overallrank, places.overalltotal], ['gender', places.genderrank, places.gendertotal],
                ['age group', places.agerank, places.agetotal]] as const) {
                if (rank && rank <= 3) highlights.podiums.push({ placing, rank, of: of || null, ...where } as { resultUrl: string });
            }
            for (const { name, text, value } of result.achievements ?? []) {
                if (name === 'pb') highlights.personalBests.push({ distance: racetype?.name, surface: racetype?.surface, text, ...where });
                else if (name === 'teamRecord') highlights.teamRecords.push({ distance: value?.racetypeName, category: value?.category, sex: value?.sex, text, ...where });
                else if (name === 'raceCount') highlights.raceCountMilestones.push({ teamRaceNumber: value?.raceCount, text, ...where });
                else if (name === 'birthday') highlights.birthdayRaces.push({ text, ...where });
            }
            if (insAndOutsNote) highlights.runnerNotes.push({ note: insAndOutsNote, ...where });
            if (result.agegrade) graded.push({ ageGradePercent: result.agegrade, level: levelOf(result.agegrade), distance: racetype?.name, ...where } as { ageGradePercent: number });

            return {
                runners: result.members.map(member => ({
                    name: fullName(member),
                    sex: member.sex || null,
                    ageOnRaceDay: ageAt(member.dateofbirth, race.racedate),
                    profileUrl: member.username ? SITE_URL + '/members/' + member.username : null
                })),
                isTeamOrRelayResult: shared,
                category: result.category || null,
                time,
                distanceRun,
                timeSeconds: Math.round(result.time) / 100,
                pacePerMile: miles && !race.isMultisport ? paceText(result.time, run ?? racetype.miles!) : null,
                miles,
                milesPerRunner: miles && shared ? round2(miles / result.members.length) : undefined,
                placing: {
                    overall: placeOf(places.overallrank, places.overalltotal),
                    gender: placeOf(places.genderrank, places.gendertotal),
                    ageGroup: placeOf(places.agerank, places.agetotal)
                },
                overallTopPercent: places.overallrank && places.overalltotal ? Math.max(1, Math.round(100 * places.overallrank / places.overalltotal)) : null,
                ageGradePercent: result.agegrade || null,
                ageGradeLevel: levelOf(result.agegrade),
                achievements: wordsOf(result.achievements),
                legs: result.legs?.length ? result.legs : undefined,
                comments: result.comments || undefined,
                officialResultsLink: result.resultlink || undefined,
                resultUrl,
                insAndOutsNote: insAndOutsNote || undefined
            };
        });

        return {
            name: race.racename,
            date,
            location,
            distance: !isTimed(racetype) && race.distanceName || racetype?.name || null,
            miles: racetype?.miles ? round2(racetype.miles) : null,
            surface: racetype?.surface,
            isMultisport: !!race.isMultisport,
            isClubRace: !!race.clubRace,
            teamResultCount: results.length,
            raceUrl: SITE_URL + '/races/' + race._id,
            photoLinks: (race.photoLinks ?? []).map(({ label, url }) => ({ label: label || null, url })),
            raceAchievements: wordsOf(race.achievements),
            results
        };
    });

    // Notes with no result here to go on (marked already entered, but no result
    // that day; a runner who typed their name): listed anyway, so a runner's own
    // words are never left out
    for (const { note, runner, racename, racedate } of notes.filter(note => !usedNotes.has(note))) {
        highlights.runnerNotes.push({ note, runner, race: racename, date: racedate, resultUrl: null, resultOnSite: false });
    }
    highlights.topAgeGrades = graded.sort((a, b) => b.ageGradePercent - a.ageGradePercent).slice(0, 10);
    // Every runner, so their races and miles add up to the totals
    const runnersInPeriod = [...runners.values()].map(runner => ({ ...runner, miles: round2(runner.miles) }))
        .sort((a, b) => b.races - a.races || b.miles - a.miles || a.name.localeCompare(b.name));

    return {
        about: ABOUT,
        team: 'MCRRC Racing Team',
        site: SITE_URL,
        period,
        generatedAt: now.toISOString(),
        totals: {
            races: races.length,
            results: races.reduce((sum, { results }) => sum + results.length, 0),
            runnerResults: runnersInPeriod.reduce((sum, { races }) => sum + races, 0),
            distinctRunners: runnersInPeriod.length,
            totalMilesRaced: round2(totalMiles),
            resultsWithAPodium: new Set(highlights.podiums.map(({ resultUrl }) => resultUrl)).size,
            personalBests: highlights.personalBests.length,
            runnerNotes: highlights.runnerNotes.length,
            teamRecords: highlights.teamRecords.length,
            locations: [...locations]
        },
        definitions: races.some(({ racetype }) => isTimed(racetype)) ? { ...DEFINITIONS, timedRaces: TIMED_RACES } : DEFINITIONS,
        highlights,
        runnersInPeriod,
        races: raceEntries
    };
}

// ---------- Plain text ----------

export function textReport(races: ReportRace[]): string {
    return races.map(race => race.racename + ' -- ' + dayOf(race.racedate) + '\n' + race.results.map(result => {
        const places = result.ranking && placesText(result.ranking);
        return runnersOf(result) + ' ' + resultText(result, race.racetype) + (places ? ' (' + places + ')' : '') + '\n';
    }).join('') + '\n').join('');
}

// ---------- Email table ----------

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function placeCell(rank?: number | null, total?: number | null): string {
    return rank ? '<td style="text-align: center;"><span style="cursor:pointer;" title="out of ' + total + '">' + rank +
        '<span style="font-style: italic;vertical-align: super;font-size: 0.6em;">' + ordinalSuffix(rank) + '</span></span></td>' : '<td></td>';
}

// With its styles in it: an email has no style sheet. `between` goes between
// two races.
export function htmlReport(races: ReportRace[], between = ''): string {
    return '<table style="width:400px;border:1px;border-collapse: collapse;color:#646464;">' + races.map(race =>
        '<thead><tr style="color: #FA4D19; font-size: 18px;border-bottom-width: 1px;border-bottom-style: dashed;"><th style="text-align:center;" colspan="5">' + escapeHtml(race.racename) + ' - ' + dayOf(race.racedate) +
        '</th></tr><tr style="color: #19c6fa; font-weight:bold"><th style="text-align:center;border-bottom: 1px solid #E6E6E6;font-size: 16px;" rowspan="2">Racer</th><th style="text-align:center;font-size: 14px;" colspan="3">Finish Place</th><th style="text-align:center;border-bottom: 1px solid #E6E6E6;font-size: 16px;" rowspan="2">' + (isTimed(race.racetype) ? 'Distance' : 'Time') + '</th></tr><tr style="border-bottom: 1px solid #E6E6E6;" ><th style="text-align:center;font-weight:normal;font-size:12px;">Age</th><th style="text-align:center;font-weight:normal;font-size:12px;">Gender</th><th style="text-align:center;font-weight:normal;font-size:12px;">Overall</th></tr></thead>' +
        race.results.map(result => {
            const { agerank, agetotal, genderrank, gendertotal, overallrank, overalltotal } = result.ranking ?? {};
            return '<tr><td style="font-weight:bold;">' + escapeHtml(runnersOf(result)) + '</td>' +
                placeCell(agerank, agetotal) + placeCell(genderrank, gendertotal) + placeCell(overallrank, overalltotal) +
                '<td style="text-align: center;"><span style="cursor:pointer;" title="pace: ' + paceText(result.time, lengthRun(result, race.racetype)) + '">' + resultText(result, race.racetype) + '</span></td></tr>';
        }).join('')
    ).join(between) + '</table><span style="color:#646464;font-size:12px;">See all results from the MCRRC racing team at <a href="http://raceteam.mcrrc.org" target="_blank">raceteam.mcrrc.org</a></span>';
}
