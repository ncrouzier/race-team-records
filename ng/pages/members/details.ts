import { Day, dayOf, midnight, today } from '../../shared/days';
import { Award, FullMember } from './member';

// A member's details as their form changes them, and as the server takes them

export interface Stay { start: Day | null; end: Day | null }
// (its icon as the JSON that it is kept as)
export interface AwardDraft { name: string; text: string; icon: string }
export interface Details {
    firstname: string; lastname: string; username: string; alternateFullNames: string[];
    dateofbirth: Day | null; sex: string; bio: string; stays: Stay[]; awards: AwardDraft[];
}

export const PRESETS: readonly AwardDraft[] = [
    { name: 'ROY', text: 'Runner of the Year', icon: '{"img":"/images/roy.svg"}' },
    { name: 'MUTROY', text: 'Mountain/Ultra/Trail Runner of the Year', icon: '{"img":"/images/mutroy.svg"}' }
];

export function detailsOf(member: FullMember | null, now = today()): Details {
    const { firstname = '', lastname = '', username = '', alternateFullNames = [], sex = '', bio = '', achievements = [], membershipDates } = member ?? {} as Partial<FullMember>;
    return {
        firstname, lastname, username, alternateFullNames, sex, bio,
        dateofbirth: member ? dayOf(member.dateofbirth) : now,
        stays: member ? (membershipDates ?? []).map(({ start, end }) => ({ start: dayOf(start), end: dayOf(end) })) : [{ start: now, end: null }],
        awards: achievements.map(({ name = '', text = '', value }) => ({ name, text, icon: value ? JSON.stringify(value) : '' }))
    };
}

function iconOf(text: string): unknown {
    if (!text.trim()) return null;
    try { return JSON.parse(text); } catch { return text; }
}

// (without an end, a membership goes on: the server wants none rather than null)
export function toSend(details: Details, member: FullMember | null): object {
    const { firstname, lastname, username, alternateFullNames, dateofbirth, sex, bio, stays, awards } = details;
    return {
        firstname: firstname.trim(), lastname: lastname.trim(), username: username.trim(), alternateFullNames, sex, bio,
        dateofbirth: midnight(dateofbirth!), memberStatus: member?.memberStatus ?? 'current',
        membershipDates: stays.map(({ start, end }) => ({ start: midnight(start!), ...end && { end: midnight(end) } })),
        achievements: awards.filter(({ name, text }) => name || text).map(({ name, text, icon }): Omit<Award, 'value'> & { value: unknown } => ({ name, text, value: iconOf(icon) }))
    };
}
