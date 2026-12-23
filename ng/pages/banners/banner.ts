import { Member, nameOf } from '../../shared/members';

export type TitlePosition = 'left' | 'center' | 'right';

export interface Copyright {
    name?: string;
    url?: string;
    color?: string;
}

// As the server gives it (app/bannerRoutes.js, adminView)
export interface Banner {
    _id: string;
    filename: string;
    url: string;
    version?: string;
    fileMissing?: boolean;
    pinned?: boolean;
    disabled?: boolean;
    titlePosition?: TitlePosition;
    copyright?: Copyright | null;
    members?: Member[];
}

// The fields a card edits
export interface Edits {
    pinned: boolean;
    disabled: boolean;
    titlePosition: TitlePosition;
    copyright: Copyright;
    tagged: readonly Member[];
}

// A banner on the page: `saved` is as last loaded or saved. The filters and the
// search use it, so a card does not vanish from a filtered list mid-edit.
export interface Card extends Edits {
    _id: string;
    filename: string;
    url: string;
    fileMissing: boolean;
    saved: Edits;
}

// The cards tag the page's own members, found by id: the list has them all
export function cardOf(banner: Banner, everyone: readonly Member[]): Card {
    const edits: Edits = {
        pinned: !!banner.pinned,
        disabled: !!banner.disabled,
        titlePosition: banner.titlePosition || 'right',
        copyright: banner.copyright || {},
        tagged: (banner.members || []).map(member => everyone.find(one => one._id === member._id) || member)
    };
    return { _id: banner._id, filename: banner.filename, url: banner.url, fileMissing: !!banner.fileMissing, ...edits, saved: edits };
}

export const editsOf = ({ pinned, disabled, titlePosition, copyright, tagged }: Edits): Edits => ({ pinned, disabled, titlePosition, copyright, tagged });

export function sameEdits(a: Edits, b: Edits): boolean {
    const plain = (edits: Edits) => JSON.stringify([edits.pinned, edits.disabled, edits.titlePosition,
        edits.copyright.name || '', edits.copyright.url || '', edits.copyright.color || '', edits.tagged.map(member => member._id).sort()]);
    return plain(a) === plain(b);
}

export const changed = (card: Card): boolean => !sameEdits(card, card.saved);

// Tagged but not on the team any more: the banner probably needs retiring or
// retagging
export const formerMembers = (edits: Edits): Member[] => edits.tagged.filter(member => member.memberStatus && member.memberStatus !== 'current');

// No photographer named (a missing link is fine)
export const missingCredit = (edits: Edits): boolean => !(edits.copyright.name || '').trim();

export interface Filter {
    text: string;
    formerOnly: boolean;
    noCreditOnly: boolean;
}

// The text is looked for in the image's name and the tagged members' names
export function matches(card: Card, filter: Filter): boolean {
    if (filter.formerOnly && !formerMembers(card.saved).length) return false;
    if (filter.noCreditOnly && !missingCredit(card.saved)) return false;
    const text = filter.text.toLowerCase().trim();
    return !text || card.filename.toLowerCase().includes(text) || card.saved.tagged.some(member => nameOf(member).toLowerCase().includes(text));
}

export interface Untagged {
    member: Member;
    disabledOnly: boolean;
}

// Current members the homepage never shows: tagged in no banner, or only in
// disabled ones. From the cards as they stand: tagging someone takes them off.
export function membersWithoutBanner(cards: readonly Card[], everyone: readonly Member[]): Untagged[] {
    const ids = (some: Card[]) => new Set(some.flatMap(card => card.tagged.map(member => member._id)));
    const shown = ids(cards.filter(card => !card.disabled)), disabled = ids(cards.filter(card => card.disabled));
    return everyone.filter(member => member.memberStatus === 'current' && !shown.has(member._id))
        .map(member => ({ member, disabledOnly: disabled.has(member._id) }))
        .sort((a, b) => (a.member.lastname || '').localeCompare(b.member.lastname || '') ||
            (a.member.firstname || '').localeCompare(b.member.firstname || ''));
}
