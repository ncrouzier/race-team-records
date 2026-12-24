import { nameOf, Member } from '../../shared/members';
import { Achievement, Race, Result } from '../../shared/result';

// What a race's page works out from the results of its runners

export type Entry = Omit<Result, 'race'>;
export interface RaceWithResults extends Race { results: Entry[] }

// A relay goes by its first runner
export const sexOf = ({ members }: Pick<Entry, 'members'>): string => members?.[0]?.sex || 'Unknown';

// ---- The figures ----

export interface Figures { man: Entry | null; woman: Entry | null; graded: Entry | null; average: number | null }

export function figuresOf(results: readonly Entry[]): Figures {
    const timed = results.filter(({ time }) => time);
    // (the first of equals)
    const fastest = (sex: string) => timed.filter(result => sexOf(result) === sex)
        .reduce<Entry | null>((best, result) => !best || result.time < best.time ? result : best, null);
    return {
        man: fastest('Male'), woman: fastest('Female'),
        graded: results.reduce<Entry | null>((best, result) => (result.agegrade || 0) > (best?.agegrade || 0) ? result : best, null),
        // To the second: hundredths of an average say nothing
        average: timed.length ? Math.round(timed.reduce((sum, { time }) => sum + time, 0) / timed.length / 100) * 100 : null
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

export function shownOf(results: readonly Entry[], sex: string | null, sort: Sort | null): Entry[] {
    const shown = results.filter(({ members }) => !sex || members?.some(member => member.sex === sex));
    if (!sort) return shown;
    // (over one distance, by pace is by time)
    const { up } = sort, by = sort.by === 'agegrade' ? 'agegrade' : 'time';
    // Without one, last whichever way
    return shown.sort((a, b) => Number(a[by] == null) - Number(b[by] == null) ||
        (a[by] == null ? 0 : (a[by]! - b[by]!) * (up ? 1 : -1)));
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

// ---- The finish times on one line ----

export interface Dot { x: number; y: number; result: Entry }

// Those that would overlap go one above the other
export function dotsOf(results: readonly Entry[]): Dot[] {
    const timed = results.filter(({ time }) => time > 0).sort((a, b) => a.time - b.time);
    if (timed.length < 2) return [];
    const span = timed[timed.length - 1].time - timed[0].time;
    const room = span > 0 ? span / 30 : Infinity;
    const last: number[] = [];
    return timed.map(result => {
        let level = last.findIndex(time => result.time - time >= room);
        if (level === -1) level = last.length;
        last[level] = result.time;
        return { x: result.time, y: level, result };
    });
}

export const topOf = (dots: readonly Dot[]): number => Math.max(0, ...dots.map(({ y }) => y));
// Room for the legend and the axis, and for each level
export const heightOf = (dots: readonly Dot[]): number => Math.min(340, 95 + (topOf(dots) + 1) * 26);

export const namesOf = (members: readonly Pick<Member, 'firstname' | 'lastname'>[]): string => members.map(nameOf).join(', ');
