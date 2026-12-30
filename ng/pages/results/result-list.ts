import { Ranking, paceText, placesHtml, timeText } from '../../shared/format';
import { nameOf } from '../../shared/members';
import { isTimed, lengthRun, orderTime, raceDistance, resultText } from '../../shared/timed';
import { Options, PanelFilters, Params, PickedMember, Read, Tag, ageGradeText, ageOfResult, ageText, atDistance, dayText, inPlaces, isLimited, isMissing, listOf, noFilters, panelParams, readPanel, typeKey, wholeOf, within, without } from './filters';
import { RaceWithResults } from './race';

// The results by result: a row each, filtered by the panel and by what links
// here ask for (one race, an age, under a time...), sorted, a page at a time

export interface RowRace {
    _id: string; name: string; date: string; year: string; month: string; day: string;
    type: string; surface: string; distance: string; place: string; miles: number; variable: boolean;
    location: { country: string; state: string | null }; club: boolean;
}
export interface Row {
    _id: string; race: RowRace; runners: PickedMember[]; names: string; sexes: (string | undefined)[];
    // miles: the race's, or their own at a timed race. order: what sorts it by time.
    age: number | null; time: number; timeText: string; miles: number; order: number; pace: number | null; paceText: string; agegrade: number | null;
    ranking: Ranking; place: number | null; placeOf: number | null; places: string;
    category: string; eligible: boolean; best: boolean; record: boolean; bestAgeGrade: boolean;
    // All one can search for, in small letters
    text: string;
}

function rowRace({ _id, racename, racedate, racetype, location, isMultisport, distanceName, clubRace }: RaceWithResults): RowRace {
    const date = racedate.slice(0, 10);
    return {
        _id, name: racename || '', date, year: date.slice(0, 4), month: String(Number(date.slice(5, 7))), day: String(Number(date.slice(8))),
        type: typeKey(racetype), surface: racetype.surface || '', distance: isMultisport ? 'Multisport' : isTimed(racetype) ? raceDistance({ racetype }) : distanceName || racetype.name || '',
        place: location.state || location.country || '', miles: racetype.miles, variable: !!racetype.isVariable, location, club: !!clubRace
    };
}

function rowsOfRace(race: RaceWithResults): Row[] {
    const about = rowRace(race);
    return race.results.filter(({ members }) => members?.length).map(result => {
        const { members, time, achievements } = result, ranking = result.ranking ?? {};
        const names = members.map(nameOf).join(', '), timed = isTimed(race.racetype), miles = timed ? lengthRun(result, race.racetype) : result.miles || race.racetype.miles;
        const paced = !race.isMultisport && time && miles;
        // A woman's place among women, when it is known
        const among = members.length === 1 && /^f/i.test(members[0].sex ?? '') && ranking.genderrank;
        const has = (name: string) => (achievements ?? []).some(one => one.name?.toLowerCase() === name);
        return {
            _id: result._id, race: about, names, sexes: members.map(({ sex }) => sex),
            runners: members.map(({ _id, firstname, lastname, username }) => ({ _id, firstname, lastname, username })),
            age: ageOfResult(result, race.racedate), time, timeText: time ? resultText(result, race.racetype) : '',
            miles: timed ? miles : race.racetype.miles, order: orderTime(result, race.racetype),
            pace: paced ? Math.ceil(time / 100) / miles : null, paceText: paced ? paceText(time, miles) : '',
            agegrade: result.agegrade || null, ranking, places: placesHtml(ranking),
            place: (among ? ranking.genderrank : ranking.overallrank) || null, placeOf: (among ? ranking.gendertotal : ranking.overalltotal) || null,
            category: result.category || '', eligible: result.isRecordEligible === true && members.length === 1 && time > 0,
            best: has('pb'), record: has('teamrecord'), bestAgeGrade: has('agegrade'),
            text: [names, about.name, about.place, about.distance, about.date].join(' ').toLowerCase()
        };
    });
}

// Worked out once for a list of races, however often the page is opened
const known = new WeakMap<readonly RaceWithResults[], Row[]>();
export function rowsOf(races: readonly RaceWithResults[]): Row[] {
    const rows = known.get(races) ?? races.flatMap(rowsOfRace);
    known.set(races, rows);
    return rows;
}

// ---- The columns ----

export type RowColumn = 'date' | 'time' | 'pace' | 'agegrade' | 'place' | 'age' | 'name' | 'race';
export interface RowSort { by: RowColumn; down: boolean }
// down: which way first: the newest, the fastest, the best age grade...
const COLUMNS: Record<RowColumn, { of: (row: Row) => string | number | null; down?: true }> = {
    date: { of: ({ race }) => race.date, down: true }, time: { of: ({ order }) => order || null }, pace: { of: ({ pace }) => pace },
    agegrade: { of: ({ agegrade }) => agegrade, down: true }, place: { of: ({ place }) => place }, age: { of: ({ age }) => age },
    name: { of: ({ names }) => names.toLowerCase() }, race: { of: ({ race }) => race.name.toLowerCase() }
};
const first = (by: RowColumn): RowSort => ({ by, down: !!COLUMNS[by].down });
export const NEWEST = first('date');
export const sortedOn = (sort: RowSort, by: RowColumn): RowSort => sort.by === by ? { by, down: !sort.down } : first(by);
export const isNewest = ({ by, down }: RowSort): boolean => by === NEWEST.by && down === NEWEST.down;

// The newest of equals first; what is not known last, either way
export function sortedRows(rows: readonly Row[], { by, down }: RowSort): Row[] {
    const { of } = COLUMNS[by];
    return [...rows].sort((a, b) => {
        const x = of(a), y = of(b);
        if (x === y) return a.race.date === b.race.date ? 0 : a.race.date > b.race.date ? -1 : 1;
        if (x === null || y === null) return x === null ? 1 : -1;
        return (x < y ? -1 : 1) * (down ? -1 : 1);
    });
}

// ---- The filters ----

export interface RowFilters extends PanelFilters {
    // From links only
    race: string | null;
    year: string | null; month: string | null; day: string | null;
    sex: 'Male' | 'Female' | null;
    division: 'Open' | 'Master' | null;
    exactAge: number | null;
    // Odd distances, triathlons and swims
    variable: boolean;
    // Hundredths of a second
    under: number | null; atLeast: number | null;
    // Counts for the standings; first overall or of their gender; of the club
    eligible: boolean; win: boolean; club: boolean;
}
export const noRowFilters = (): RowFilters => ({
    ...noFilters(), race: null, year: null, month: null, day: null, sex: null, division: null, exactAge: null,
    variable: false, under: null, atLeast: null, eligible: false, win: false, club: false
});

export function matchingRows(rows: readonly Row[], filters: RowFilters, search: string): Row[] {
    const f = filters, words = search.toLowerCase().split(/\s+/).filter(Boolean);
    const types = new Set(f.types.map(typeKey)), members = new Set(f.members.map(({ _id }) => _id));
    const graded = isLimited(f.ageGrade), aged = isLimited(f.age);
    return rows.filter(row => {
        const { race } = row;
        return (!f.from || race.date >= f.from) && (!f.to || race.date <= f.to) && atDistance(row.miles, f.distance) &&
            (!types.size || types.has(race.type)) && inPlaces(race.location, f) &&
            // (by any of them: by race, they must all have been there)
            (!members.size || row.runners.some(({ _id }) => members.has(_id))) &&
            (!f.missing || isMissing(row, f.missing)) && (!graded || within(row.agegrade, f.ageGrade)) && (!aged || within(row.age, f.age)) &&
            (!f.variable || race.variable) && (!f.year || race.year === f.year) && (!f.month || race.month === f.month) && (!f.day || race.day === f.day) &&
            (!f.sex || row.sexes.includes(f.sex)) && (!f.division || row.category === f.division) && (!f.race || race._id === f.race) &&
            (f.exactAge === null || row.age === f.exactAge) && (!f.eligible || row.eligible) && (!f.club || race.club) &&
            (!f.win || row.ranking.overallrank === 1 || row.ranking.genderrank === 1) &&
            (!f.under || row.time > 0 && row.time < f.under) && (!f.atLeast || row.time >= f.atLeast) &&
            words.every(word => row.text.includes(word));
    });
}

// ---- In the address ----

// All of what is on screen but the page
export interface RowView { filters: RowFilters; search: string; sort: RowSort; highlight: string | null }

export const ROW_PARAMS = ['q', 'types', 'from', 'to', 'minmi', 'maxmi', 'missing', 'distance', 'surface', 'year', 'month', 'day', 'state', 'country', 'sex', 'division', 'race', 'runner',
    'age', 'agemin', 'agemax', 'under', 'atleast', 'agmin', 'agmax', 'variable', 'eligible', 'win', 'club', 'sort', 'dir', 'page', 'highlight'];

const yes = (on: boolean): string | null => on ? '1' : null;
export const rowParams = ({ filters: f, search, sort, highlight }: RowView, page: number): Params => ({
    ...panelParams(f), q: search || null,
    race: f.race, year: f.year, month: f.month, day: f.day,
    sex: f.sex && (f.sex === 'Male' ? 'm' : 'f'), division: f.division && f.division.toLowerCase(), age: f.exactAge === null ? null : String(f.exactAge),
    variable: yes(f.variable), under: f.under ? timeText(f.under) : null, atleast: f.atLeast ? timeText(f.atLeast) : null,
    eligible: yes(f.eligible), win: yes(f.win), club: yes(f.club), highlight,
    sort: sort.by === NEWEST.by ? null : sort.by, dir: sort.down === first(sort.by).down ? null : sort.down ? 'desc' : 'asc',
    page: page > 1 ? String(page) : null,
    surface: null
});

// "16:00" or "1:30:00"
const hundredthsOf = (text: string | null): number | null => text && /^\d+(:\d{1,2}){1,2}$/.test(text) ?
    text.split(':').reduce((sum, part) => sum * 60 + Number(part), 0) * 100 : null;
const between = (value: number | null, from: number, to: number): string | null => value !== null && value >= from && value <= to ? String(value) : null;

export function readRows(read: Read, options: Options, rows: readonly Row[]): RowView {
    const small = (name: string) => (read(name) ?? '').toLowerCase(), on = (name: string) => ['1', 'true'].includes(small(name));
    const panel = readPanel(read, options), distances = listOf(small('distance')), surfaces = listOf(small('surface'));
    const by = Object.keys(COLUMNS).includes(read('sort') ?? '') ? read('sort') as RowColumn : NEWEST.by;
    return {
        filters: {
            ...panel,
            types: read('types') || !distances.length ? panel.types : options.types.filter(({ name, surface }) =>
                distances.includes(name.toLowerCase()) && (!surfaces.length || surfaces.includes(surface.toLowerCase()))),
            // (after a ":", what only counts by race)
            members: listOf(small('runner')).flatMap(name => {
                const [username] = name.split(':');
                return rows.flatMap(({ runners }) => runners).find(runner => runner.username?.toLowerCase() === username) ?? [];
            }),
            race: read('race'), year: read('year'), month: between(wholeOf(read('month')), 1, 12), day: between(wholeOf(read('day')), 1, 31),
            sex: /^(m|male|men|man)$/.test(small('sex')) ? 'Male' : /^(f|female|women|woman|w)$/.test(small('sex')) ? 'Female' : null,
            division: /^masters?$/.test(small('division')) ? 'Master' : small('division') === 'open' ? 'Open' : null,
            exactAge: wholeOf(read('age')), variable: on('variable'), under: hundredthsOf(read('under')), atLeast: hundredthsOf(read('atleast')),
            eligible: on('eligible'), win: on('win'), club: on('club')
        },
        search: read('q') ?? '', sort: { by, down: read('dir') ? read('dir') === 'desc' : first(by).down }, highlight: read('highlight')
    };
}

// ---- The filters above the list ----

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Whatever is given of it, as one date
function dateText({ year, month, day }: RowFilters): string {
    const name = month && MONTHS[Number(month) - 1];
    if (name && day) return year ? name + ' ' + day + ', ' + year : 'Every ' + name + ' ' + day;
    if (day) return 'Day ' + day + ' of the month' + (year ? ' in ' + year : '');
    if (name) return year ? name + ' ' + year : 'Every ' + name;
    return 'Year ' + year;
}

export function rowTags(filters: RowFilters, options: Options, rows: readonly Row[]): Tag<RowFilters>[] {
    const f = filters, none = noRowFilters();
    const tag = (type: string, on: unknown, label: () => string, off: Partial<RowFilters>): Tag<RowFilters>[] => on ? [{ key: type, type, label: label(), off: () => off }] : [];
    const raceText = () => {
        const race = rows.find(row => row.race._id === f.race)?.race;
        return 'Race: ' + (race ? race.name + ' (' + race.year + ')' : f.race);
    };
    return [
        ...tag('dateFrom', f.from, () => 'From ' + dayText(f.from!), { from: null }),
        ...tag('dateTo', f.to, () => 'To ' + dayText(f.to!), { to: null }),
        ...tag('distance', isLimited(f.distance), () => 'Distance: ' + (f.distance.min ?? 0) + '–' + (f.distance.max ?? options.distance.max) + ' mi', { distance: none.distance }),
        ...tag('age_grade', isLimited(f.ageGrade), () => ageGradeText(f.ageGrade), { ageGrade: none.ageGrade }),
        // (not "age": that is an exact one)
        ...tag('age', isLimited(f.age), () => ageText(f.age), { age: none.age }).map(one => ({ ...one, key: 'ageRange' })),
        ...f.types.map((type): Tag<RowFilters> => ({ key: 'type:' + type._id, type: 'race_type', label: type.name + ' (' + type.surface + ')', off: ({ types }) => ({ types: without(types, type) }) })),
        ...f.countries.map((place): Tag<RowFilters> => ({ key: 'country:' + place.code, type: 'country', label: place.name, off: ({ countries }) => ({ countries: without(countries, place) }) })),
        ...f.states.map((place): Tag<RowFilters> => ({ key: 'state:' + place.code, type: 'state', label: place.name, off: ({ states }) => ({ states: without(states, place) }) })),
        ...f.members.map((member): Tag<RowFilters> => ({ key: 'member:' + member._id, type: 'member', label: nameOf(member), off: ({ members }) => ({ members: without(members, member) }) })),
        ...tag('missing', f.missing, () => 'Missing: ' + f.missing!.label, { missing: null }),
        ...tag('race', f.race, raceText, { race: null }),
        ...tag('date', f.year || f.month || f.day, () => dateText(f), { year: null, month: null, day: null }),
        ...tag('sex', f.sex, () => f.sex === 'Female' ? 'Women' : 'Men', { sex: null }),
        ...tag('division', f.division, () => f.division === 'Master' ? 'Masters' : 'Open (under 40)', { division: null }),
        ...tag('age', f.exactAge !== null, () => 'Age ' + f.exactAge, { exactAge: null }),
        ...tag('variable', f.variable, () => 'Other distances (odd, multisport, swim)', { variable: false }),
        ...tag('atleast', f.atLeast, () => timeText(f.atLeast!) + ' or slower', { atLeast: null }),
        ...tag('under', f.under, () => 'Under ' + timeText(f.under!), { under: null }),
        ...tag('eligible', f.eligible, () => 'Counted for team standings', { eligible: false }),
        ...tag('win', f.win, () => 'Wins (1st overall or gender)', { win: false }),
        ...tag('club', f.club, () => 'MCRRC club races', { club: false })
    ];
}
