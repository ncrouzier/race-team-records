// What the banner shows of a photo, in the photo's pixels (the height follows
// from the banner's shape)
export interface Crop {
    x: number;
    y: number;
    width: number;
}

// The server's description of an uploaded photo (app/bannerRoutes.js, describeDraft)
export interface Draft {
    draftId: string;
    suggestedName: string;
    width: number;
    height: number;
    crop: Crop;
    autoCrop: Crop;
    limits: { minWidth: number; maxWidth: number; reachShare: number };
    layout: { width: number; height: number; wideVisible: number };
    photoUrl: string;
    notice: string | null;
}

const between = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value));

// The server's own limits (clampCrop): what is framed here is what is saved
export function clampCrop(draft: Draft, crop: Crop): Crop {
    const { limits, layout } = draft;
    const width = between(limits.minWidth, crop.width, limits.maxWidth);
    return {
        x: Math.min(Math.max(0, draft.width - limits.reachShare * width), Math.max(0, crop.x)),
        y: Math.min(Math.max(0, draft.height - width * layout.height / layout.width), Math.max(0, crop.y)),
        width
    };
}

// Zooms keeping in place the point of the photo at `at`, in shares of the
// window's width from its top left corner
export function zoomTo(draft: Draft, crop: Crop, width: number, at: { x: number; y: number }): Crop {
    const wanted = between(draft.limits.minWidth, width, draft.limits.maxWidth);
    return clampCrop(draft, { x: crop.x + at.x * (crop.width - wanted), y: crop.y + at.y * (crop.width - wanted), width: wanted });
}

// The slider, 0 to 1000: finer when zoomed out
export function sliderOf(draft: Draft, crop: Crop): number {
    const { minWidth, maxWidth } = draft.limits;
    return Math.round(Math.sqrt(Math.max(0, (maxWidth - crop.width) / Math.max(1, maxWidth - minWidth))) * 1000);
}

export function widthAt(draft: Draft, slider: number): number {
    const { minWidth, maxWidth } = draft.limits;
    return maxWidth - (slider / 1000) ** 2 * (maxWidth - minWidth);
}

export const sameCrop = (a: Crop, b: Crop): boolean => (['x', 'y', 'width'] as const).every(key => Math.abs(a[key] - b[key]) <= 1);

export const roundedCrop = (crop: Crop): Crop => ({ x: Math.round(crop.x), y: Math.round(crop.y), width: Math.round(crop.width) });
