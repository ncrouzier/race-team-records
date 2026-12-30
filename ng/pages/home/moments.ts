// What the team did on a date in earlier years (app/onThisDay.js)

const KINDS = ['record', 'win', 'first', 'turnout', 'agbest'] as const;
export type Kind = typeof KINDS[number];
const ICONS: Record<Kind, string> = { record: '🔥', win: '🏆', first: '🎉', turnout: '👟', agbest: '🎖️' };

interface Person { _id: string; firstname: string; lastname: string; username: string; sex?: string }
export interface Moment {
    type: Kind; year: number; yearsAgo: number;
    race: { _id: string; racename: string };
    // Neither for a turnout, which has teammates instead
    result?: { _id: string; time: number; miles?: number; agegrade?: number | null; ranking?: { overallrank?: number | null; overalltotal?: number | null; genderrank?: number | null; gendertotal?: number | null } };
    members?: Person[];
    teammates?: number;
    record?: { racetypeName: string; categories: string[]; sex: string; stillStands: boolean };
}
export type Moments = Partial<Record<Kind, Moment[]>>;

// In words, but for the names and the links
export interface Told extends Moment {
    icon: string; ago: string;
    // Whose photo: nobody's for several
    one: Person | null;
    // "women's half marathon", "masters men's 8k"
    recordName: string;
    // Won it all, or "was the first woman", with the size of that field if known
    won: boolean; first: string; field: number | null; among: string;
}
export interface RaceMoments { race: Moment['race']; year: number; ago: string; moments: Told[] }
export interface Day { headline: Told; others: number; races: RaceMoments[] }

const agoText = (years: number) => years === 1 ? 'A year ago' : years + ' years ago';
const more = (count?: number | null) => count && count > 1 ? count : null;

export function told(moment: Moment): Told {
    const { type, yearsAgo, members = [], record, result } = moment, one = members.length === 1 ? members[0] : null;
    const ranking = result?.ranking, won = ranking?.overallrank === 1, female = one?.sex === 'Female';
    const sex = record?.sex === 'Female' ? 'women\'s ' : record?.sex === 'Male' ? 'men\'s ' : '';
    return {
        ...moment, icon: ICONS[type], ago: agoText(yearsAgo), one,
        recordName: record ? (record.categories.length === 1 && record.categories[0] === 'Master' ? 'masters ' : '') + sex + record.racetypeName : '',
        won, first: one ? 'was the first ' + (female ? 'woman' : 'man') : 'were first',
        field: won ? more(ranking?.overalltotal) : one ? more(ranking?.gendertotal) : null, among: won ? 'runners' : female ? 'women' : 'men'
    };
}

// One of them by chance: a kind among those the day has, then any of that kind,
// so that a day with a single kind still changes from one visit to the next. The
// others by race. Null for a day with none.
export function dayOf(moments: Moments, random: () => number = Math.random): Day | null {
    const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
    const kinds = KINDS.filter(kind => moments[kind]?.length);
    if (!kinds.length) return null;
    const headline = pick(moments[pick(kinds)]!);
    const others = kinds.flatMap(kind => moments[kind]!).filter(moment => moment !== headline);
    const races = new Map<string, RaceMoments>();
    for (const moment of others) {
        const { race, year, yearsAgo } = moment;
        if (!races.has(race._id)) races.set(race._id, { race, year, ago: agoText(yearsAgo), moments: [] });
        races.get(race._id)!.moments.push(told(moment));
    }
    return { headline: told(headline), others: others.length, races: [...races.values()] };
}
