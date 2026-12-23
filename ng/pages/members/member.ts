import { DestroyRef, Signal, WritableSignal, inject, signal } from '@angular/core';
import { Member, ownMemberId } from '../../shared/members';
import { Api } from '../../site/api';
import { SITE, User } from '../../site/site';
import type { PersonalBest } from './member-stats';

export interface Award { name: string; text?: string; value?: { img?: string; icon?: string; color?: string } | null }

// One member, with everything their pages show
export interface FullMember extends Member {
    bio?: string;
    alternateFullNames?: string[];
    pictureLink?: string;
    membershipDates?: { start: string; end?: string | null }[];
    achievements?: Award[];
    personalBests?: PersonalBest[];
    // Only sent to who is logged in
    teamRequirementStats?: object;
}

export const isStaff = (user: User | null): boolean => user?.role === 'admin' || user?.role === 'captain';

// Their own page
export const isOwn = (user: User | null, member: Member): boolean => ownMemberId(user) === member._id;

// The member a page is about, from its address (/members/:member/...): null
// until known. Someone who is not there: to the list of members.
export function memberOfPage(loaded: (member: FullMember) => void = () => {}): { member: Signal<FullMember | null>; reload: () => Promise<void> } {
    const site = inject(SITE), api = inject(Api);
    const member: WritableSignal<FullMember | null> = signal(null);
    let gone = false;
    inject(DestroyRef).onDestroy(() => { gone = true; });
    const load = async (idOrName: string) => {
        const found = await api.get<FullMember>('members/' + encodeURIComponent(idOrName));
        if (!gone) member.set(found);
        return found;
    };
    load(site.param('member') ?? '').then(found => { if (!gone) loaded(found); }, () => { if (!gone) site.replaceWith('/members'); });
    // (by id: an edit may have changed the name in the address)
    return { member, reload: async () => { await load(member()!._id); } };
}
