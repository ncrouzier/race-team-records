import { Member } from '../../shared/members';
import { Achievement, Result } from '../../shared/result';
import type { Entry, RaceWithResults } from '../results/race';

export const LATEST_RACES = 5;
// Achievements come from this many
const RACES_LOOKED_AT = 25;
export const PER_PAGE = 10;
const RECENT_DAYS = 60;

// November 1 to January 15: the year ending, or just ended. Otherwise null.
export function reviewYear(now: Date): number | null {
    if (now.getMonth() >= 10) return now.getFullYear();
    return now.getMonth() === 0 && now.getDate() <= 15 ? now.getFullYear() - 1 : null;
}

// ---- Achievements ----

// miles: the distance run, at a timed race only
interface Value { time?: number; miles?: number; raceCount?: number; agegrade?: number; category?: string; categories?: string[]; sex?: string }
export interface Feat { kind: 'pb' | 'racecount' | 'agegrade' | 'teamrecord'; value: Value; category: string }
export interface Achieved { race: RaceWithResults; result: Entry; member: Member; feats: Feat[]; badge: { icon: string; name: string; label: string } }

const BADGES: Record<Feat['kind'], Achieved['badge']> = {
    pb: { icon: '🧨', name: 'feed-icon-pb', label: 'Personal Best' },
    racecount: { icon: '', name: 'feed-icon-racecount raceCountBox', label: 'Race Count' },
    agegrade: { icon: '🎖️', name: 'feed-icon-agegrade', label: 'Age Grade' },
    teamrecord: { icon: '🔥', name: 'feed-icon-teamrecord', label: 'Team Record' }
};
const SEVERAL = { icon: '🌟', name: 'feed-icon-multi', label: 'Multiple Achievements' };

function featOf({ name, value }: Achievement): Feat[] {
    const kind = (name || '').toLowerCase() as Feat['kind'];
    if (!BADGES[kind]) return [];
    const given = (value ?? {}) as Value;
    // "Open and Master" when one run set both records
    return [{ kind, value: given, category: given.categories?.length ? given.categories.join(' and ') : given.category ?? '' }];
}

// What each runner achieved at a race, latest first. Not at relays, whose
// achievements are nobody's own.
export function achievedAt(races: readonly RaceWithResults[]): Achieved[] {
    return races.slice(0, RACES_LOOKED_AT).flatMap(race => (race.results ?? []).flatMap((result): Achieved[] => {
        const earned = result.achievements ?? [], feats = earned.flatMap(featOf);
        // (a birthday alone is none)
        if (result.members.length !== 1 || !feats.length) return [];
        const [{ kind, value }] = feats, count = String(value.raceCount);
        const badge = earned.length > 1 ? SEVERAL : kind !== 'racecount' ? BADGES[kind]
            : { ...BADGES.racecount, icon: count, name: BADGES.racecount.name + (count.length > 2 ? ' feed-icon-racecount-long' : '') };
        return [{ race, result, member: result.members[0], feats, badge }];
    }));
}

// ---- Who joined and who left ----

export type TeamMember = Member & { profileThumbUrl?: string; membershipDates?: { start?: string | null; end?: string | null }[] };
export interface Change { member: TeamMember; date: Date; kind: 'joined' | 'rejoined' | 'left' }

// In the last days, latest first
export function changesAmong(members: readonly TeamMember[], now: Date): Change[] {
    const since = now.getTime() - RECENT_DAYS * 864e5;
    const recent = (date?: string | null) => date && new Date(date).getTime() >= since ? new Date(date) : null;
    const lastStart = ({ membershipDates }: TeamMember) => Math.max(0, ...(membershipDates ?? []).map(({ start }) => start ? new Date(start).getTime() : 0));
    // The same day: whoever joined last first
    return [...members].sort((a, b) => lastStart(b) - lastStart(a)).flatMap(member => (member.membershipDates ?? []).flatMap((period): Change[] => {
        const start = recent(period.start), end = recent(period.end);
        // (their periods are not always in order)
        const before = !!start && member.membershipDates!.some(other => other !== period && other.start && new Date(other.start) < start);
        return [...start ? [{ member, date: start, kind: before ? 'rejoined' as const : 'joined' as const }] : [], ...end ? [{ member, date: end, kind: 'left' as const }] : []];
    })).sort((a, b) => b.date.getTime() - a.date.getTime());
}

// ---- A member's own latest result ----

export interface Latest { race: RaceWithResults; result: Pick<Result, '_id' | 'time' | 'agegrade'> }

// races: newest first
export function latestOf(memberId: string, races: readonly RaceWithResults[]): Latest | null {
    for (const race of races) {
        const result = race.results?.find(({ members }) => members?.some(({ _id }) => _id === memberId));
        if (result) return { race, result };
    }
    return null;
}
