import { nameOf, Member } from '../../shared/members';
import { Achievement, Race, RaceType, Result } from '../../shared/result';
import { bestFirst, isTimed } from '../../shared/timed';

// What a race's page works out from the results of its runners

export type Entry = Omit<Result, 'race'>;
export interface RaceWithResults extends Race { results: Entry[] }

// A relay goes by its first runner
export const sexOf = ({ members }: Pick<Entry, 'members'>): string => members?.[0]?.sex || 'Unknown';

// ---- The figures ----

// What a race is run for: its time, or its miles at a timed race. Null without one.
const markOf = (type?: RaceType) => ({ time, miles }: Entry): number | null => (isTimed(type) ? miles : time) || null;

// average: a time, or miles at a timed race
export interface Figures { man: Entry | null; woman: Entry | null; graded: Entry | null; average: number | null }

export function figuresOf(results: readonly Entry[], type?: RaceType): Figures {
    const mark = markOf(type), run = results.filter(mark), better = bestFirst(type);
    // (the first of equals)
    const best = (sex: string) => run.filter(result => sexOf(result) === sex)
        .reduce<Entry | null>((best, result) => !best || better(result, best) < 0 ? result : best, null);
    const average = run.reduce((sum, result) => sum + mark(result)!, 0) / run.length;
    return {
        man: best('Male'), woman: best('Female'),
        graded: results.reduce<Entry | null>((best, result) => (result.agegrade || 0) > (best?.agegrade || 0) ? result : best, null),
        // To the second: hundredths of an average say nothing
        average: !run.length ? null : isTimed(type) ? average : Math.round(average / 100) * 100
    };
}

export interface Highlight { count: number; icon: string | null; emoji?: string; kind?: string; text: string; aside?: string }

export function highlightsOf(results: readonly Entry[]): Highlight[] {
    const podiums = (place: 'overallrank' | 'genderrank' | 'agerank') => results.filter(({ ranking }) => {
        const rank = ranking?.[place] ?? 0;
        return rank >= 1 && rank <= 3;
    }).length;
    const achieved = (name: string) => results.reduce((sum, { achievements }) => sum + (achievements ?? []).filter(one => one.name?.toLowerCase() === name).length, 0);
    // (of the whole field, not only the team)
    const ranked = results.filter(({ ranking }) => (ranking?.overallrank ?? 0) > 0 && (ranking.overalltotal ?? 0) > 0);
    const top = ranked.filter(({ ranking }) => ranking.overallrank! / ranking.overalltotal! <= 0.1).length;
    const some = (count: number, what: string) => count + ' ' + what + (count === 1 ? '' : 's');
    const [overall, gender, age, bests, records] = [podiums('overallrank'), podiums('genderrank'), podiums('agerank'), achieved('pb'), achieved('teamrecord')];
    return [
        { count: overall, icon: 'fa-trophy', kind: 'gold', text: some(overall, 'overall podium') },
        { count: gender, icon: 'fa-trophy', kind: 'gold', text: some(gender, 'gender podium') },
        { count: age, icon: 'fa-star', text: some(age, 'age-group podium') },
        { count: top, icon: 'fa-bolt', text: top + ' in the top 10% of the field', aside: 'of ' + ranked.length + ' ranked' },
        { count: bests, icon: null, emoji: '🧨', kind: 'pb', text: some(bests, 'personal best') },
        { count: records, icon: null, emoji: '🔥', kind: 'record', text: some(records, 'team record') }
    ].filter(({ count }) => count);
}

// ---- The list ----

export type Column = 'time' | 'pace' | 'agegrade';
export interface Sort { by: Column; up: boolean }

// Fastest first for times, best first for age grades; the other way on a second
// click. The list comes fastest first, before any click.
export const sortOn = (sort: Sort | null, by: Column): Sort => {
    const now = sort ?? { by: 'time', up: true };
    return { by, up: now.by === by ? !now.up : by !== 'agegrade' };
};

export function shownOf(results: readonly Entry[], sex: string | null, sort: Sort | null, type?: RaceType): Entry[] {
    const shown = results.filter(({ members }) => !sex || members?.some(member => member.sex === sex));
    if (!sort) return shown;
    // (over one distance, by pace is by time; and in one time, by distance)
    const { up } = sort, farthest = isTimed(type) ? -1 : 1;
    const of = (result: Entry) => sort.by === 'agegrade' ? result.agegrade : type && isTimed(type) ? markOf(type)(result) : result.time;
    const ways = (up ? 1 : -1) * (sort.by === 'agegrade' ? 1 : farthest);
    // Without one, last whichever way
    return shown.sort((a, b) => Number(of(a) == null) - Number(of(b) == null) || (of(a) == null ? 0 : (of(a)! - of(b)!) * ways));
}

// ---- What the team earned ----

const BADGES: Record<string, { icon: string; name: string; label: string }> = {
    pb: { icon: '🧨', name: 'feed-icon-pb', label: 'Personal Best' },
    agegrade: { icon: '🎖️', name: 'feed-icon-agegrade', label: 'Age Grade' },
    teamrecord: { icon: '🔥', name: 'feed-icon-teamrecord', label: 'Team Record' },
    birthday: { icon: '🎂', name: 'feed-icon-birthday', label: 'Raced on their birthday' },
    newlocation: { icon: '📍', name: 'feed-icon-newlocation', label: 'New location for the team' },
    racecount: { icon: '', name: 'feed-icon-racecount raceCountBox', label: 'Race Count' }
};
const OTHER = { icon: '🌟', name: 'feed-icon-multi', label: 'Achievement' };

export interface Earned { icon: string; name: string; label: string; text: string; member: Member | null }

// Each once: some races have the same one hundreds of times over
function once<T extends Achievement>(achievements: readonly T[], idOf: (one: T) => string = () => ''): T[] {
    const seen = new Set<string>();
    return achievements.filter(one => {
        const key = [one.name, one.text, idOf(one)].join('|');
        return !seen.has(key) && !!seen.add(key);
    });
}

function badgeOf({ name, value }: Achievement) {
    const kind = (name || '').toLowerCase(), badge = BADGES[kind] ?? OTHER;
    // A race count shows the number itself
    const count = kind === 'racecount' ? value?.raceCount : null;
    return { ...badge, kind, count: count ? String(count) : null };
}

// The race's own first ("First team race in CAN!"), then each runner's
export function earnedAt({ achievements, results }: Pick<RaceWithResults, 'achievements' | 'results'>): Earned[] {
    const all: (Achievement & { member?: Member })[] = [
        ...achievements ?? [], ...results.flatMap(result => (result.achievements ?? []).map(one => ({ ...one, member: result.members[0] })))
    ];
    return once(all, ({ member }) => member?._id ?? '').map(one => {
        const { icon, name, label, kind, count } = badgeOf(one);
        return {
            icon: count ?? icon, label, text: one.text,
            name: name + ((count?.length ?? 0) > 2 ? ' feed-icon-racecount-long' : ''),
            // (the text of the others says who)
            member: kind === 'teamrecord' ? one.member ?? null : null
        };
    });
}

// On the page of one result, whose runner is its title
export function earnedBy(achievements: readonly Achievement[] | null | undefined): { icon: string; name: string; label: string; text: string }[] {
    return once(achievements ?? []).map(one => {
        const { icon, label, count } = badgeOf(one);
        return { icon: count ?? icon, name: count ? 'rd-achievement-count' : '', label: label.charAt(0) + label.slice(1).toLowerCase(), text: one.text };
    });
}

// ---- The finish times, or distances, on one line ----

export interface Dot { x: number; y: number; result: Entry }

// Those that would overlap go one above the other
export function dotsOf(results: readonly Entry[], type?: RaceType): Dot[] {
    const mark = markOf(type);
    const run = results.flatMap(result => { const x = mark(result); return x && x > 0 ? { x, result } : []; }).sort((a, b) => a.x - b.x);
    if (run.length < 2) return [];
    const span = run[run.length - 1].x - run[0].x;
    const room = span > 0 ? span / 30 : Infinity;
    const last: number[] = [];
    return run.map(({ x, result }) => {
        let level = last.findIndex(before => x - before >= room);
        if (level === -1) level = last.length;
        last[level] = x;
        return { x, y: level, result };
    });
}

export const topOf = (dots: readonly Dot[]): number => Math.max(0, ...dots.map(({ y }) => y));
// Room for the legend and the axis, and for each level
export const heightOf = (dots: readonly Dot[]): number => Math.min(340, 95 + (topOf(dots) + 1) * 26);

export const namesOf = (members: readonly Pick<Member, 'firstname' | 'lastname'>[]): string => members.map(nameOf).join(', ');
