import { User } from '../../site/site';

export type Role = User['role'];
export const ROLES: Role[] = ['admin', 'captain', 'user'];

// Someone's account on the site, as GET /api/users gives it
export interface Account {
    _id: string;
    username: string;
    email: string;
    role: Role;
    enabled: boolean;
    member?: { _id: string; firstname: string; lastname: string; username: string } | null;
    createdAt?: string;
    lastLogin?: string | null;
    lastActive?: string | null;
}

export type Column = 'username' | 'email' | 'role' | 'member' | 'enabled' | 'createdAt' | 'lastLogin' | 'lastActive';

export const memberName = ({ member }: Account): string => member ? (member.firstname || '') + ' ' + (member.lastname || '') : '';

// role: null for all. search: in the name, email, member and status
export function matches(account: Account, role: Role | null, search: string): boolean {
    if (role && account.role !== role) return false;
    const term = search.toLowerCase();
    return [account.username, account.email, memberName(account), account.enabled ? 'enabled' : 'disabled']
        .some(text => (text || '').toLowerCase().includes(term));
}

const valueOf = (account: Account, column: Column): string | boolean | null =>
    (column === 'member' ? account.member?.lastname?.toLowerCase() : column === 'createdAt' || column === 'enabled' ? account[column] : account[column]?.toLowerCase()) ?? null;

// Those who never logged in stay last both ways; other blanks (no member) are
// last, and first in reverse
export function sorted(accounts: readonly Account[], column: Column, reverse: boolean): Account[] {
    const blanksStayLast = column === 'lastLogin' || column === 'lastActive';
    const rows = [...accounts].sort((a, b) => {
        const x = valueOf(a, column), y = valueOf(b, column);
        if (x === y) return 0;
        if (x === null || y === null) return (x === null ? 1 : -1) * (blanksStayLast && reverse ? -1 : 1);
        return x < y ? -1 : 1;
    });
    return reverse ? rows.reverse() : rows;
}
