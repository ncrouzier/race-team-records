import { SiteServices, User } from '../site/site';

export interface Member {
    _id: string;
    firstname: string;
    lastname: string;
    username: string;
    sex?: string;
    dateofbirth?: string;
    memberStatus?: string;
}

export const nameOf = (member: Pick<Member, 'firstname' | 'lastname'>): string => member.firstname + ' ' + member.lastname;

// Every member, for the lists to pick one from: current ones first, then past
// ones, each by last name (in the results' filters, by first name)
export async function membersToPick(site: SiteServices, by: 'lastname' | 'firstname' = 'lastname'): Promise<Member[]> {
    const members = await site.cached('members') as Member[];
    const past = (member: Member) => member.memberStatus === 'past' ? 1 : 0;
    return members.sort((a, b) => past(a) - past(b) ||
        (by === 'lastname' ? (a.lastname || '').localeCompare(b.lastname || '') : 0) || (a.firstname || '').localeCompare(b.firstname || ''));
}

// (the site's ageFilter)
export function ageOf(member: Member): number | null {
    if (!member.dateofbirth) return null;
    return Math.abs(new Date(Date.now() - new Date(member.dateofbirth).getTime()).getUTCFullYear() - 1970);
}

// Open or Master, today (categoryFilter)
export const categoryOf = (member: Member): 'Open' | 'Master' => (ageOf(member) ?? 0) >= 40 ? 'Master' : 'Open';

// Beside the category: their sex, or their pronouns for who told us theirs
// (memberGenderFilter; the place to change once a member has a field for it)
const PRONOUNS: Record<string, string> = { 'Adrian Spencer': 'He/Him' };
export const genderOf = (member: Member): string => PRONOUNS[nameOf(member)] || member.sex || '';

// On a day, both as the database keeps them (memberAgeFilter)
export function ageAt(birthday: string, date: string | Date): number {
    const born = new Date(birthday), then = new Date(date);
    const early = then.getUTCMonth() < born.getUTCMonth() ||
        (then.getUTCMonth() === born.getUTCMonth() && then.getUTCDate() < born.getUTCDate());
    return Math.max(0, then.getUTCFullYear() - born.getUTCFullYear() - (early ? 1 : 0));
}

// Whose member page is the user's own
export function ownMemberId(user: User | null): string | null {
    const member = user?.member;
    return (typeof member === 'string' ? member : member?._id) ?? null;
}
