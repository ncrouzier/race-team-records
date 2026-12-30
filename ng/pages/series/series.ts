// The public race series: what the server or the browser's own race list gives
// (ng/site/data/series.ts, app/raceSeriesStats.js)

export interface Person { _id: string; firstname: string; lastname: string; username: string }

export interface SeriesRow {
    _id: string; name: string; clubRace: boolean; racetype: string; editions: number; results: number; firstYear: number; lastYear: number;
}

// Everywhere here, miles: at a timed race, where the farthest is the best
export interface Solo { member: Person; time: number; miles?: number; agegrade: number; date: string; resultId: string }
export interface Team { members: Person[]; time: number; miles?: number; date: string; resultId: string }
interface Fastest { time: number; miles?: number; member: Person }
export interface Edition {
    race: { _id: string; racename: string; racedate: string; distanceName?: string; clubRace: boolean; racetype: { name: string; isVariable?: boolean; duration?: number } | null };
    offDistance: boolean; results: number;
    fastestMan: Fastest | null; fastestWoman: Fastest | null; fastest: { time: number; miles?: number; team: boolean; members: Person[] } | null;
}
export interface Place {
    overallrank?: number; overalltotal?: number; genderrank?: number; gendertotal?: number; agerank?: number; agetotal?: number;
}
export interface Run {
    date: string; racename: string; resultId: string; team: boolean; teammates: Person[]; runs?: number; otherTimes?: number[];
    offDistance: boolean; distance: string; time: number; miles?: number; bestTime: boolean; behindBest: number; milesBehind?: number; pace: number | null;
    agegrade?: number; bestAgeGrade: boolean; place: Place | null;
}
export interface SeriesMember {
    member: Person; count: number; firstYear: number; lastYear: number; best: { time: number; miles?: number; team: boolean } | null; bestAgeGrade: number | null; history: Run[];
}
interface Difference { diff: number; results: number; members: number }
export interface Series {
    _id: string; name: string; clubRace: boolean; location?: string | null; racetype: { name: string; surface?: string } | null;
    stats: {
        summary: {
            editions: number; results: number; runners: number; genderPodiums: number; teamSeries: boolean; hasAgeGrades: boolean; timed?: boolean;
            firstYear: number; lastYear: number;
        };
        bests: { men: Solo[]; women: Solo[]; teams: Team[]; ageGrade: Solo[] };
        course: { sameDistance: Difference | null; sameSurface: Difference | null } | null;
        editions: Edition[];
        members: SeriesMember[];
    };
}

export const yearsText = ({ firstYear, lastYear }: { firstYear: number; lastYear: number }): string =>
    firstYear === lastYear ? String(firstYear) : firstYear + '–' + lastYear;

export const namesOf = (members: readonly Person[]): string => members.map(({ firstname, lastname }) => firstname + ' ' + lastname).join(', ');

export const signed = (n: number): string => (n > 0 ? '+' : '') + n.toFixed(1);

// ---- Sorting ----

export interface Sort<K> { by: K; desc: boolean }
// value: null goes last, whichever the direction
interface Order<T> { desc: boolean; value(row: T): string | number | null }

export type ListColumn = 'name' | 'distance' | 'years' | 'editions' | 'results';
export const LIST_ORDERS: Record<ListColumn, Order<SeriesRow>> = {
    name: { desc: false, value: row => row.name.toLowerCase() },
    distance: { desc: false, value: row => (row.racetype || '').toLowerCase() },
    years: { desc: true, value: row => row.lastYear * 10000 + (row.lastYear - row.firstYear) },
    editions: { desc: true, value: row => row.editions },
    results: { desc: true, value: row => row.results }
};

export type MemberColumn = 'name' | 'count' | 'years' | 'best' | 'ageGrade';
const lastFirst = ({ member }: SeriesMember) => ((member.lastname || '') + ' ' + (member.firstname || '')).toLowerCase();
export const MEMBER_ORDERS: Record<MemberColumn, Order<SeriesMember>> = {
    name: { desc: false, value: lastFirst },
    count: { desc: true, value: row => row.count },
    years: { desc: true, value: row => row.lastYear * 10000 + row.firstYear },
    best: { desc: false, value: row => !row.best ? null : row.best.miles ? -row.best.miles : row.best.time },
    ageGrade: { desc: true, value: row => row.bestAgeGrade || null }
};

// The same column again turns it around; another starts its own way
export const sortedOn = <K extends string>(orders: Record<K, { desc: boolean }>, { by, desc }: Sort<K>, column: K): Sort<K> =>
    ({ by: column, desc: by === column ? !desc : orders[column].desc });

function inOrder<T>(rows: T[], { value }: Order<T>, desc: boolean, ties: (a: T, b: T) => number): T[] {
    return rows.sort((a, b) => {
        const one = value(a), other = value(b);
        if (one === other) return ties(a, b);
        if (one === null) return 1;
        if (other === null) return -1;
        return (one < other ? -1 : 1) * (desc ? -1 : 1);
    });
}

export function listOf(series: readonly SeriesRow[], text: string, clubOnly: boolean, { by, desc }: Sort<ListColumn>): SeriesRow[] {
    const wanted = text.trim().toLowerCase();
    return inOrder(series.filter(row => (!clubOnly || row.clubRace) && row.name.toLowerCase().includes(wanted)),
        LIST_ORDERS[by], desc, (a, b) => b.results - a.results || a.name.localeCompare(b.name));
}

export function membersOf(members: readonly SeriesMember[], text: string, { by, desc }: Sort<MemberColumn>): SeriesMember[] {
    const wanted = text.trim().toLowerCase();
    return inOrder(members.filter(({ member }) => (member.firstname + ' ' + member.lastname).toLowerCase().includes(wanted)),
        MEMBER_ORDERS[by], desc, (a, b) => b.count - a.count || lastFirst(a).localeCompare(lastFirst(b)));
}

// ---- In words ----

// What the course figure compares, and on how much
export function courseText({ stats: { course }, racetype }: Series): string {
    if (!course) return '';
    const figures = ({ diff, results, members }: Difference) => signed(diff) + ' (' + results + ' results by ' + members + ' members).';
    return ["Members' age grade here against their usual age grade elsewhere.",
        ...(course.sameDistance ? ['At ' + racetype?.name + ' on ' + racetype?.surface + ': ' + figures(course.sameDistance)] : []),
        ...(course.sameSurface ? ['Any ' + racetype?.surface + ' race: ' + figures(course.sameSurface)] : []),
        'Above zero: members run better here than usual.'].join(' ');
}

export function placeText(place: Place): string {
    const places: [string, number | undefined, number | undefined][] = [
        ['Overall', place.overallrank, place.overalltotal], ['Gender', place.genderrank, place.gendertotal], ['Age group', place.agerank, place.agetotal]
    ];
    return places.filter(([, rank]) => rank).map(([what, rank, total]) => what + ' ' + rank + (total ? ' of ' + total : '')).join(' · ');
}

// Minutes per mile as 7:32
export function perMile(minutes: number | null): string {
    if (!minutes) return '';
    const seconds = Math.round(minutes * 60);
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export interface BestList { title: string; solo: Solo[]; teams: Team[] | null; ageGrade: boolean }

// A relay series has a list of teams, and none of runners on their own; a
// distance with no age grading, no list of age grades
export function bestListsOf({ bests, summary }: Series['stats']): BestList[] {
    const lists: BestList[] = [], best = summary.timed ? 'Farthest' : 'Fastest';
    if (bests.men.length || bests.women.length || !bests.teams.length) {
        lists.push({ title: best + ' men', solo: bests.men, teams: null, ageGrade: false }, { title: best + ' women', solo: bests.women, teams: null, ageGrade: false });
    }
    if (bests.teams.length) lists.push({ title: best + ' teams', solo: [], teams: bests.teams, ageGrade: false });
    if (summary.hasAgeGrades) lists.push({ title: 'Best age grades', solo: bests.ageGrade, teams: null, ageGrade: true });
    return lists;
}
