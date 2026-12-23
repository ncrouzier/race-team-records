// The banners' search and filters, and the framing of a photo, without a browser
const load = require('./support/ng');

describe('the cards', () => {
    const { cardOf, changed, matches, membersWithoutBanner, formerMembers } = load('pages/banners/banner.ts');
    const robin = { _id: 'r', firstname: 'Robin', lastname: 'Ashdown', memberStatus: 'current' };
    const casey = { _id: 'c', firstname: 'Casey', lastname: 'Brook', memberStatus: 'current' };
    const greta = { _id: 'g', firstname: 'Greta', lastname: 'Gone', memberStatus: 'past' };
    const everyone = [casey, robin, greta];
    const all = { text: '', formerOnly: false, noCreditOnly: false };
    const banner = { _id: 'b', filename: 'Finish.jpg', url: '/x', members: [{ _id: 'r' }], copyright: { name: 'Pat' } };

    test('unsaved changes: the same tags in another order, or an empty credit, are none', () => {
        const card = cardOf({ ...banner, members: [robin, casey] }, everyone);
        expect(changed(card)).toBe(false);
        expect(changed({ ...card, tagged: [casey, robin] })).toBe(false);
        expect(changed({ ...card, copyright: { name: 'Pat', url: '' } })).toBe(false);
        expect(changed({ ...card, tagged: [casey] })).toBe(true);
        expect(changed({ ...card, titlePosition: 'left' })).toBe(true);
    });
    test('search and filters go by what is saved', () => {
        const card = cardOf(banner, everyone);
        expect(matches(card, { ...all, text: ' ashd ' })).toBe(true);
        expect(matches({ ...card, tagged: [] }, { ...all, text: 'robin a' })).toBe(true);
        expect(matches(card, { ...all, text: 'finish' })).toBe(true);
        expect(matches(card, { ...all, text: 'casey' })).toBe(false);
        expect(matches(card, { ...all, noCreditOnly: true })).toBe(false);
        expect(matches({ ...cardOf({ ...banner, copyright: null }, everyone), copyright: { name: 'New' } }, { ...all, noCreditOnly: true })).toBe(true);
        expect(matches(cardOf({ ...banner, members: [greta] }, everyone), { ...all, formerOnly: true })).toBe(true);
        expect(formerMembers(card)).toEqual([]);
    });
    test('current members without a banner', () => {
        const shown = cardOf(banner, everyone), hidden = cardOf({ ...banner, disabled: true, members: [casey] }, everyone);
        expect(membersWithoutBanner([shown, hidden], everyone)).toEqual([{ member: casey, disabledOnly: true }]);
        expect(membersWithoutBanner([], everyone).map(row => row.member)).toEqual([robin, casey]);
    });
});

describe('framing', () => {
    const { clampCrop, zoomTo, sliderOf, widthAt } = load('pages/banners/framing.ts');
    const draft = { width: 1200, height: 900, limits: { minWidth: 400, maxWidth: 1200, reachShare: 0.6 }, layout: { width: 2000, height: 500 } };

    test('stays on the photo', () => {
        expect(clampCrop(draft, { x: -5, y: 5000, width: 1000 })).toEqual({ x: 0, y: 650, width: 1000 });
        expect(clampCrop(draft, { x: 5000, y: -1, width: 100 })).toEqual({ x: 960, y: 0, width: 400 });
    });
    test('zooming keeps the point under the pointer', () => {
        const before = { x: 100, y: 200, width: 1000 }, at = { x: 0.3, y: 0.1 };
        const after = zoomTo(draft, before, 500, at);
        expect(after.width).toBe(500);
        expect(after.x + at.x * 500).toBeCloseTo(before.x + at.x * 1000);
        expect(after.y + at.y * 500).toBeCloseTo(before.y + at.y * 1000);
    });
    test('the slider, there and back', () => {
        for (const value of [0, 300, 600, 1000]) expect(sliderOf(draft, { x: 0, y: 0, width: widthAt(draft, value) })).toBe(value);
    });
});
