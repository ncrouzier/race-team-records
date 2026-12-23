// The square of a member's photo that makes their round picture, as fractions
// of the upright photo: left and top of its width and height, size of its
// shorter side (app/profileThumbnails.js crops with the same)
export interface Square { left: number; top: number; size: number }
export interface Size { width: number; height: number }

export const MIN_SIZE = 0.1;

// The square's side, of the photo's width and of its height
export function sidesOf({ size }: Square, { width, height }: Size): Size {
    const side = size * Math.min(width, height);
    return { width: side / width, height: side / height };
}

// Whole, and inside the photo
export function inside(square: Square, photo: Size): Square {
    const size = Math.max(MIN_SIZE, Math.min(1, square.size || MIN_SIZE));
    const { width, height } = sidesOf({ ...square, size }, photo);
    const between = (value: number, most: number) => Math.max(0, Math.min(most, value || 0));
    return { left: between(square.left, 1 - width), top: between(square.top, 1 - height), size };
}

// Without one yet: large and centred, and near the top of a portrait, where
// the face usually is
export function firstSquare(photo: Size): Square {
    const { width, height } = sidesOf({ left: 0, top: 0, size: 0.8 }, photo);
    return { left: (1 - width) / 2, top: photo.height > photo.width ? 0.08 : (1 - height) / 2, size: 0.8 };
}

export const sameSquare = (a: Square, b: Square): boolean =>
    [a.left - b.left, a.top - b.top, a.size - b.size].every(difference => Math.abs(difference) < 0.002);
