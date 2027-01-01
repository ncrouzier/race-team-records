import { Day } from '../../shared/days';
import { durationText } from '../../shared/timed';

// What the two pages members send from have in common (/submit-result and
// /submit-volunteer), and the rules of each. The server says the same things.

// ---- Who ----

export interface Listed { _id: string; name: string }
// From the roster, or a name typed by someone who is not on it
export interface Runner { memberId: string; notListed: boolean; runnerName: string }
export const NOBODY: Runner = { memberId: '', notListed: false, runnerName: '' };

const KEY = 'mcrrc.submit.runner';

// A signed-in member first; else whoever this browser sent last time, on either
// page
export function startingRunner(members: readonly Listed[], myMemberId?: string | null): Runner {
    if (myMemberId) return { ...NOBODY, memberId: myMemberId };
    let saved: Partial<Runner> | null = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* as if there were none */ }
    if (saved?.memberId && members.some(({ _id }) => _id === saved.memberId)) return { ...NOBODY, memberId: saved.memberId };
    return saved?.runnerName ? { ...NOBODY, notListed: true, runnerName: saved.runnerName } : NOBODY;
}

export function remember(runner: Runner): void {
    const { memberId, runnerName } = whoSent(runner);
    try { localStorage.setItem(KEY, JSON.stringify(runner.notListed ? { runnerName } : { memberId })); } catch { /* a convenience only */ }
}

// What the server takes
export const whoSent = ({ memberId, notListed, runnerName }: Runner) => ({ memberId: notListed ? '' : memberId, runnerName: notListed ? runnerName.trim() : '' });

export function runnerError({ memberId, notListed, runnerName }: Runner): string {
    if (notListed) return runnerName.trim() ? '' : 'Please type your name.';
    return memberId ? '' : 'Please pick your name from the list.';
}

export function firstNameOf({ memberId, notListed, runnerName }: Runner, members: readonly Listed[]): string {
    const name = notListed ? runnerName.trim() : members.find(({ _id }) => _id === memberId)?.name ?? '';
    return name.split(' ')[0];
}

const wordsOf = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean);
const SHOWN = 8;

// Every word typed starts a word of the name: "nic cro" finds Nicolas Crouzier
export function named(members: readonly Listed[], typed: string): Listed[] {
    const words = wordsOf(typed);
    if (!words.length) return [];
    return members.filter(({ name }) => {
        const parts = name.toLowerCase().split(/[\s-]+/);
        return words.every(word => parts.some(part => part.startsWith(word)));
    }).slice(0, SHOWN);
}

// Not on the team that day: the wrong name, or the wrong date?
export interface OffTeam { firstname: string; on: string; membership: string }

// ---- Where and when ----

export interface SiteRace {
    _id: string; racename: string; racedate: Day;
    location?: { country?: string; state?: string }; state?: string;
    racetypeId?: string; distance?: string;
    // Said where only the club's count: a volunteer job
    clubRace?: boolean;
}

// Nothing typed: the latest races run. Typing: those whose name has every word
// typed, anywhere ("henson" finds Matthew Henson 5K).
export function racesNamed(races: readonly SiteRace[], typed: string, today: Day): SiteRace[] {
    const words = wordsOf(typed);
    return races.filter(({ racename, racedate }) => words.length ? words.every(word => racename.toLowerCase().includes(word)) : racedate <= today).slice(0, SHOWN);
}

// "Sat, Nov 8, 2026"
export function dayLabel(day: Day | null): string {
    const date = day ? new Date(day + 'T00:00:00Z') : null;
    return date && !isNaN(date.getTime()) ? date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '';
}

// ---- A result's distance ----

// duration: of a timed race, where the result is the distance run
export interface Distance { _id: string; name: string; surface: string; duration?: number | null }
// A heading, or an option numbered (n) in order for the arrow keys
export type DistanceRow = { key: string; label: string; id?: undefined; n?: undefined } | { key: string; label: string; id: string; n: number; surface?: string };
// The runner describes it instead
export const OTHER = 'other';
export const isOption = (row: DistanceRow): row is DistanceRow & { id: string; n: number } => row.id !== undefined;

const SURFACES = ['road', 'track', 'trail', 'ultra'];

// Not searching: the most raced, "Other", then every distance by surface.
// Searching: the matches (spaces don't count: "50m" finds 50 miles), then
// "Other".
export function distanceRows(types: readonly Distance[], popularIds: readonly string[], search: string): DistanceRow[] {
    const rows: DistanceRow[] = [];
    let n = 0;
    const other = () => rows.push({ key: OTHER, id: OTHER, label: 'Other', n: n++ });
    const add = (group: string, list: readonly Distance[], heading = group) => {
        if (heading && list.length) rows.push({ key: 'h-' + heading, label: heading });
        for (const { _id, name, surface } of list) rows.push({ key: group + '-' + _id, id: _id, label: name, surface, n: n++ });
    };
    const words = wordsOf(search);
    if (words.length) {
        const whole = ({ name, surface }: Distance) => (name + surface).toLowerCase().replace(/\s+/g, '').includes(words.join(''));
        const byWords = ({ name, surface }: Distance) => words.every(word => (name + ' ' + surface).toLowerCase().includes(word));
        // Whole matches first, then the most raced, then by distance
        const rank = (type: Distance) => {
            const at = popularIds.indexOf(type._id);
            return (whole(type) ? 0 : 1000) + (at === -1 ? popularIds.length : at);
        };
        add('match', types.filter(type => whole(type) || byWords(type)).sort((a, b) => rank(a) - rank(b)), '');
        other();
        return rows;
    }
    add('Most raced', popularIds.flatMap(id => types.find(({ _id }) => _id === id) ?? []));
    other();
    for (const surface of SURFACES) add(surface[0].toUpperCase() + surface.slice(1), types.filter(type => type.surface === surface));
    add('More', types.filter(type => !SURFACES.includes(type.surface)));
    return rows;
}

// ---- What is wrong with it, beside each field ----

function dayError(day: Day, today: Day, earliest: Day, words: { none: string; future: string; tooOld: string }): string {
    if (!day) return words.none;
    return day > today ? words.future : day < earliest ? words.tooOld : '';
}

export interface ResultRules {
    PLACES: { rank: string; total: string; label: string }[];
    // In hundredths; null for one that is not a time
    parseTime(text: string): number | null;
    // The colons appear as the digits are typed: 3554 reads 35:54
    formatTimeDigits(text: string): string;
    normalizeLink(text: string): { ok: boolean; url?: string };
}

export interface ResultValues {
    racename: string; racedate: Day; country: string; state: string;
    racetypeId: string; distanceText: string; splits: string; time: string;
    resultlink: string; noResultLink: boolean; photoLink: string; comments: string; highlight: string;
    ranking: Record<string, number | null>;
}

// At a timed race: how long it lasts, and how far they ran
export interface TimedRun { duration: number; ran: { miles: number; meters: number } | null }

function timeError(typed: string, timed: TimedRun | null, rules: ResultRules): string {
    const time = rules.parseTime(typed);
    if (!timed) return time ? '' : 'Please enter your finish time, e.g. 35:54 or 1:25:00 (minutes and seconds under 60).';
    if (!typed.trim()) return '';
    if (!time) return 'Please enter a time like 2:45:00, or leave it empty if you ran to the end.';
    return time > timed.duration ? 'The race lasts ' + durationText(timed.duration) + ': your time can\'t be longer.' : '';
}

const isPlace = (value: number | null) => value === null || (Number.isInteger(value) && value >= 1);

export function resultErrors(runner: Runner, values: ResultValues, rules: ResultRules, today: Day, earliest: Day, timed: TimedRun | null = null): Record<string, string> {
    const { racetypeId, ranking } = values, link = rules.normalizeLink(values.resultlink);
    const places = rules.PLACES.map(({ rank, total }) => [rank,
        !isPlace(ranking[rank]) || !isPlace(ranking[total]) ? 'Whole numbers only.' :
            ranking[rank] && ranking[total] && ranking[rank] > ranking[total] ? 'Your place can\'t be more than the number of finishers.' : '']);
    return {
        runner: runnerError(runner),
        racename: values.racename.trim() ? '' : 'Please enter the race name.',
        racedate: dayError(values.racedate, today, earliest, { none: 'Please enter the race date.', future: 'The race date can\'t be in the future.', tooOld: 'Results go back to 2013 on this site.' }),
        country: '',
        state: values.country === 'USA' && !values.state ? 'Please pick the state the race was in.' : '',
        distance: !racetypeId ? 'Please pick the distance.' : racetypeId === OTHER && !values.distanceText.trim() ? 'Please describe the distance.' : '',
        miles: timed && !timed.ran ? 'Please enter how far you ran, in miles or kilometers.' : '',
        time: timeError(values.time, timed, rules),
        ...Object.fromEntries(places),
        resultlink: values.noResultLink ? '' : !link.ok ? 'That doesn\'t look like a web address.' : link.url ? '' : 'Please paste the link to the official results, or tick "No results online".',
        photoLink: rules.normalizeLink(values.photoLink).ok ? '' : 'That doesn\'t look like a web address.'
    };
}

// What the server takes. raceId: the race picked from the list, or ''
export function resultSent(runner: Runner, values: ResultValues, raceId: string, timed: TimedRun | null = null): object {
    const { ranking, country, state, racetypeId, noResultLink, time, racedate } = values, other = racetypeId === OTHER;
    return {
        ...whoSent(runner), racename: values.racename.trim(), raceId, racedate, country, state: country === 'USA' ? state : '',
        racetypeId, distanceText: other ? values.distanceText.trim() : '', splits: other ? values.splits.trim() : '', time,
        resultlink: noResultLink ? '' : values.resultlink.trim(), noResultLink, photoLink: values.photoLink.trim(),
        comments: values.comments.trim(), highlight: values.highlight.trim(), ...timed?.ran, ...ranking
    };
}

export interface JobValues { eventName: string; jobDate: Day; description: string }

export const jobErrors = (runner: Runner, { eventName, jobDate, description }: JobValues, today: Day, earliest: Day): Record<string, string> => ({
    runner: runnerError(runner),
    event: eventName.trim() ? '' : 'Please enter the race or event.',
    jobDate: dayError(jobDate, today, earliest, { none: 'Please enter the date.', future: 'The date can\'t be in the future.', tooOld: 'Volunteer jobs go back to 2013 on this site.' }),
    description: description.trim() ? '' : 'Please say what you did.'
});

export const anyOf = (errors: Record<string, string>): boolean => Object.values(errors).some(Boolean);

// ---- The common jobs, as one-tap choices ----

const jobsIn = (description: string) => description.split(',').map(job => job.trim()).filter(Boolean);
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const hasJob = (description: string, job: string): boolean => jobsIn(description).some(one => same(one, job));
// A tap adds the job to the description, a second tap takes it out
export function toggled(description: string, job: string): string {
    const jobs = jobsIn(description), at = jobs.findIndex(one => same(one, job));
    return (at === -1 ? [...jobs, job] : jobs.filter((_, i) => i !== at)).join(', ');
}
