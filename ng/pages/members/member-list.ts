import { Member, categoryOf } from '../../shared/members';

export interface ListedMember extends Member {
    pictureLink?: string;
    profileThumbUrl?: string;
    teamRequirementStats?: object;
}

export type View = 'sections' | 'cards' | 'az';
export type Status = 'current' | 'past' | 'all';
// "members.options" in this browser; the numbers of the groups are kept there
export interface Options { memberStatus: Status; group: number | 'all'; view: View; showTeamRequirementProgress?: boolean }

// short: beside a name in A–Z. compact: on the filter button, where the window
// is too narrow for the label (the filters never wrap)
export interface Group { index: number; label: string; short: string; compact: string; sex: string; category: string }
export const GROUPS: readonly Group[] = [
    { index: 1, label: 'Open Women', short: 'OW', compact: 'Open W', sex: 'female', category: 'Open' },
    { index: 0, label: 'Open Men', short: 'OM', compact: 'Open M', sex: 'male', category: 'Open' },
    { index: 3, label: 'Masters Women', short: 'MW', compact: 'Masters W', sex: 'female', category: 'Master' },
    { index: 2, label: 'Masters Men', short: 'MM', compact: 'Masters M', sex: 'male', category: 'Master' }
];
const groupOf = (member: Member) => GROUPS.find(({ sex, category }) => sex === (member.sex || '').toLowerCase() && category === categoryOf(member));

export interface Row { member: ListedMember; group: Group }
export interface Section { group: Group; rows: Row[]; everyone: ListedMember[] }
export interface Listing { sections: Section[]; all: Row[]; letters: { letter: string; rows: Row[] }[] }

// The last of their last names
function lastName({ firstname, lastname }: Member): string {
    const parts = (lastname || '').trim().split(/\s+/);
    return (parts[parts.length - 1] || firstname || '').toLowerCase();
}
const byLastName = (a: Row, b: Row) => lastName(a.member).localeCompare(lastName(b.member)) || (a.member.firstname || '').localeCompare(b.member.firstname || '');

// The members of a status and group; or, once something is searched for,
// whoever it finds among all, past ones too
export function listingOf(members: readonly ListedMember[], { memberStatus, group }: Pick<Options, 'memberStatus' | 'group'>, search: string): Listing {
    const wanted = search.trim().toLowerCase();
    // (someone of neither sex has no group to be in)
    const everyone = members.filter(member => wanted || memberStatus === 'all' || member.memberStatus === memberStatus)
        .flatMap(member => { const group = groupOf(member); return group ? [{ member, group }] : []; });
    const sections = GROUPS.filter(({ index }) => wanted || group === 'all' || group === index).map(group => {
        const inGroup = everyone.filter(row => row.group === group);
        return {
            group, everyone: inGroup.map(({ member }) => member),
            rows: inGroup.filter(({ member }) => ((member.firstname || '') + ' ' + (member.lastname || '')).toLowerCase().includes(wanted)).sort(byLastName)
        };
    });
    const all = sections.flatMap(({ rows }) => rows).sort(byLastName);
    const letters = new Map<string, Row[]>();
    for (const row of all) {
        const letter = (lastName(row.member).charAt(0) || '#').toUpperCase();
        letters.set(letter, [...letters.get(letter) ?? [], row]);
    }
    return { sections: sections.filter(({ rows }) => rows.length), all, letters: [...letters].map(([letter, rows]) => ({ letter, rows })) };
}
