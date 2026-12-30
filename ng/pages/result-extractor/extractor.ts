import { Day, dayOf, midnight } from '../../shared/days';
import { Mapping, Parsed, Places, Row, RowOptions, Runner, doubts, memberNamed, nameIn, onTeam, parsed } from '../../shared/extraction';
import { RaceType, isOdd } from '../../shared/race-types';
import { isTimed } from '../../shared/timed';

// From a results page to the team's results in it: what the server read, the
// race the admin describes, and what is saved

interface Place { country?: string | null; state?: string | null }

// What POST /api/extract-table answers, and the parkrun check, which has the
// same shape (app/routes.js)
export interface Extracted {
    success: boolean; error?: string;
    // How the server got it, and which site it recognized
    fetchedVia?: string; source?: string;
    headers: string[]; data: Row[];
    pageTitle?: string; distance?: string; location?: Place;
    // The page the pasted source came from, and the table's own address
    sourceUrl?: string; resultUrl?: string;
    // The day as the page writes it, or a date
    raceDay?: string; raceDate?: string;
    // More runners than were fetched
    truncated?: boolean; total?: number;
    // false: some of the field only (the mika:timing bookmark's copy)
    wholeField?: boolean;
    notes?: string;
    // A RunSignUp race with several result sets, none in the address
    needsChoice?: boolean; resultSets?: ResultSet[];
}
export interface ResultSet { id: number; year: number | string; name: string }

const FETCHED: Record<string, string> = {
    'pasted': 'from the pasted page source',
    'direct': 'directly from the site',
    'proxy': 'through the proxy (the site blocked a direct request)',
    'jina': 'through r.jina.ai (the site blocked a direct request)',
    'runsignup-api': 'from the RunSignUp API',
    'parkrun-proxy': 'from parkrun through the proxy',
    'parkrun-direct': 'from parkrun directly (the proxy was unavailable)',
    'athlinks-api': 'from the Athlinks API',
    'ultrasignup-api': 'from UltraSignup',
    'athlinks-bookmarklet': 'from the bookmark\'s copy of the Athlinks race',
    'runsignup-bookmarklet': 'from the bookmark\'s copy of the RunSignUp results',
    'page-bookmarklet': 'from the bookmark\'s copy of the page',
    'mika-bookmarklet': 'from the bookmark\'s search of the results site'
};
export const loadedText = ({ data, fetchedVia }: Extracted): string => 'Loaded ' + data.length + ' rows ' + (FETCHED[fetchedVia ?? ''] || 'from the page') + '.';

export const dayOn = ({ raceDay, raceDate }: Extracted): Day | null => dayOf(raceDay || raceDate);
// "Sat Jun 12 2027"
export const dayText = (day: Day): string => new Date(day + 'T12:00:00').toDateString();

// "2027 Lakeside 10K Results" is Lakeside 10K
export const raceNameIn = (title = ''): string => title.replace(/results?/i, '').replace(/race/i, '').replace(/202[0-9]/g, '').trim();

// The first row may be the headings again
export function withoutHeadings(rows: readonly Row[]): Row[] {
    const isHeading = (row: Row) => Object.values(row).every(value => typeof value === 'string' && !/\d/.test(value));
    return rows.filter((row, i) => i > 0 || !isHeading(row));
}

// As the site whose columns are known is recognized (extraction.ts): pasted
// source has no address, but the server may have said which site it is
const SITES: Record<string, string> = { parkrun: 'parkrun.', athlinks: 'athlinks.com', runsignup: 'runsignup.com', mika: 'mikatiming' };
export function addressFor({ source, sourceUrl }: Extracted, url: string, pasted: boolean): { address: string; known: boolean } {
    const site = isParkrun({ source }, url, pasted) ? SITES['parkrun'] : pasted ? SITES[source ?? ''] : undefined;
    return { address: site || sourceUrl || url, known: !!site };
}
export const isParkrun = ({ source }: Pick<Extracted, 'source'>, url: string, pasted: boolean): boolean => pasted ? source === 'parkrun' : url.includes('parkrun.');

// A field is in one column: the first. Gives back those taken from another.
export function withoutRepeats(mapping: Mapping): { mapping: Mapping; repeated: string[] } {
    const repeated: string[] = [], seen = new Set<string>();
    const entries = Object.entries(mapping).map(([header, field]) => {
        if (!field) return [header, field];
        if (seen.has(field)) { repeated.push(field); return [header, null]; }
        seen.add(field);
        return [header, field];
    });
    return { mapping: Object.fromEntries(entries), repeated };
}

// ---- The race ----

export interface RaceForm {
    racename: string; racedate: Day | null; racetype: RaceType | null;
    distanceName: string; meters: string; miles: string;
    country: string | null; state: string | null;
    resultlink: string; noResultLink: boolean; isRecordEligible: boolean; clubRace: boolean;
}

export const LINK_NEEDED = 'Please enter the result web link, or tick "No result link online"';

// Before the team can be looked for in the table
export function missingFrom(race: RaceForm, mapping: Mapping): string[] {
    const mapped = new Set(Object.values(mapping));
    const named = mapped.has('name') || (mapped.has('firstname') && mapped.has('lastname'));
    const timed = isTimed(race.racetype), result = timed ? mapped.has('miles') || mapped.has('km') : mapped.has('time');
    return [
        named && result ? '' : timed ? 'Name and Miles (or Kilometers) run fields are required' : 'Name and Time fields are required',
        race.racetype ? '' : 'Please select a race type',
        race.racename.trim() ? '' : 'Please select a race Name',
        race.racedate ? '' : 'Please select a race Date',
        race.country ? '' : 'Please select a country',
        race.country === 'USA' && !race.state ? 'Please select a state for USA' : '',
        race.noResultLink || race.resultlink.trim() ? '' : LINK_NEEDED
    ].filter(Boolean);
}

export const milesFrom = (meters: string): string => (Number(meters) * 0.000621371).toFixed(2);
export const metersFrom = (miles: string): string => String(Math.round(Number(miles) * 1609.34));
export const isNumber = (text: string): boolean => !!text.trim() && !isNaN(Number(text));

export function raceSent({ racename, racedate, racetype, distanceName, meters, miles, country, state, clubRace }: RaceForm) {
    // An odd distance: the race's own
    const type = racetype && isOdd(racetype) && isNumber(meters) && isNumber(miles) ? { ...racetype, meters: parseInt(meters), miles: parseFloat(miles) } : racetype;
    return {
        racename: racename.trim(), racedate: racedate ? midnight(racedate) : undefined, racetype: type, location: { country, state }, isMultisport: false,
        distanceName: distanceName.trim() || undefined, clubRace
    };
}

// ---- The team in it ----

// miles: at a timed race
export interface Found<M extends Runner> { member: M; time: number; miles?: number; ranking: Places; suspicious: string[] }

// The name is matched first, and the rest of a row worked out only for members:
// a race of 17,000 runners has a few dozen
export function teamIn<M extends Runner>(rows: readonly Row[], mapping: Mapping, members: readonly M[], day: Day, options: RowOptions): Found<M>[] {
    const then = onTeam(members, midnight(day));
    return rows.flatMap(row => {
        const name = nameIn(row, mapping), member = name && memberNamed(name, then);
        const result: Parsed | null = member ? parsed(row, mapping, rows, options) : null;
        // A namesake? Shown, and the admin decides
        return member && result ? [{ member, time: Math.round(result.time), ...result.miles ? { miles: result.miles } : {}, ranking: result.ranking, suspicious: doubts(member, row, mapping, midnight(day)) }] : [];
    });
}

const PARKRUN: RowOptions = { stripPersonalBest: true, stripDigitsFromGender: true };
export const optionsFor = (parkrun: boolean, wholeField = true): RowOptions => ({ ...parkrun ? PARKRUN : {}, wholeField });

// ---- The bookmark that copies a results page ----

// Its script without comments and indentation: a bookmark's address has a
// length limit (Firefox's is near 65,000 characters), and encoding triples
// spaces. The script has no "/*" outside its comments.
export const compact = (script: string): string => script.replace(/\/\*(?!MCRRC_SITE\*\/)[\s\S]*?\*\//g, '').replace(/^\s+/gm, '').replace(/\n+/g, '\n');

// As a link, with this site's address written in: on a mika:timing site the
// bookmark asks it for the team on the race date. Null when it is not the
// script: a server without the file answers with the site's page.
export function bookmarkAddress(script: unknown, site: string): string | null {
    if (typeof script !== 'string' || !script.includes('MCRRC result extractor') || /^\s*</.test(script)) return null;
    return 'javascript:' + encodeURIComponent(compact(script).replace("/*MCRRC_SITE*/''", () => '/*MCRRC_SITE*/' + JSON.stringify(site)));
}
