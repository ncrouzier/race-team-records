import { SiteBridge } from '../site/site';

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
// ones, each by last name
export async function membersToPick(site: SiteBridge): Promise<Member[]> {
    const members = await site.cached('members') as Member[];
    const past = (member: Member) => member.memberStatus === 'past' ? 1 : 0;
    return members.sort((a, b) => past(a) - past(b) ||
        (a.lastname || '').localeCompare(b.lastname || '') || (a.firstname || '').localeCompare(b.firstname || ''));
}

// (the site's ageFilter)
export function ageOf(member: Member): number | null {
    if (!member.dateofbirth) return null;
    return Math.abs(new Date(Date.now() - new Date(member.dateofbirth).getTime()).getUTCFullYear() - 1970);
}
