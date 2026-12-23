export interface Winner { _id: string; firstname: string; lastname: string; username: string; profileThumbUrl?: string }
export interface Achievement { name: string; text?: string; value?: { img?: string } }
export interface Award { type: 'ROY' | 'MUTROY'; category: string; img: string | null; member: Winner }
export interface AwardYear { year: string; awards: Award[] }

// The Runner of the Year awards, and those of mountains, ultras and trails,
// latest year first. The year and category are in an award's text: "Runner of
// the Year Open Male 2014".
export function awardsByYear(members: readonly (Winner & { achievements?: Achievement[] })[]): AwardYear[] {
    const years = new Map<string, Award[]>();
    for (const member of members) {
        for (const { name, text = '', value } of member.achievements ?? []) {
            if (name !== 'ROY' && name !== 'MUTROY') continue;
            const year = /\b(20\d{2})\b/.exec(text)?.[1] ?? 'Unknown';
            const category = text.replace(/Runner of the Year\s*/i, '').replace(/Mountain\/Ultra\/Trail Runner of the Year\s*/i, '')
                .replace(/\b20\d{2}\b/, '').trim();
            years.set(year, [...years.get(year) ?? [], { type: name, category, img: value?.img || null, member }]);
        }
    }
    return [...years]
        .map(([year, awards]) => ({ year, awards: awards.sort((a, b) => a.type === b.type ? a.category.localeCompare(b.category) : a.type === 'ROY' ? -1 : 1) }))
        .sort((a, b) => a.year === 'Unknown' ? 1 : b.year === 'Unknown' ? -1 : Number(b.year) - Number(a.year));
}
