// A photo is sent as it is: the server works from the original and compresses it
// once. Only one over the server's limits (20 MB, 100 megapixels) is shrunk
// first, to SHRINK_TO px at high quality.
const SHRINK_TO = 6000;
const SHRINK_ABOVE_BYTES = 19.5 * 1024 * 1024;
const SHRINK_ABOVE_PIXELS = 100 * 1000 * 1000;
export const MAX_BYTES = 20 * 1024 * 1024;

// Why a file cannot be used, or ''. hint: what to add where that can be helped
export function refused(file: Pick<File, 'type' | 'name'>, hint = ''): string {
    if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) return 'iPhone HEIC photos are not accepted. Export it as JPEG first' + hint + '.';
    return ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ? '' : 'Only JPEG, PNG or WebP photos are accepted.';
}

export async function shrinkIfNeeded(file: File): Promise<Blob> {
    let bitmap: ImageBitmap;
    try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
        return file; // (the server says what is wrong with it)
    }
    const { width, height } = bitmap;
    if (file.size <= SHRINK_ABOVE_BYTES && width * height <= SHRINK_ABOVE_PIXELS) {
        bitmap.close();
        return file;
    }
    const scale = Math.min(1, SHRINK_TO / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext('2d')!;
    context.imageSmoothingQuality = 'high';
    context.fillStyle = '#fff'; // (behind what is transparent, or it would be black)
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return new Promise(resolve => canvas.toBlob(blob => resolve(blob || file), 'image/jpeg', 0.95));
}

// A picture pasted, or null. A copied one or a screenshot has no name.
export function pastedPhoto(event: ClipboardEvent): File | null {
    for (const item of Array.from(event.clipboardData?.items || [])) {
        const file = item.kind === 'file' && item.type.startsWith('image/') ? item.getAsFile() : null;
        if (file) return file.name && file.name !== 'image.png' ? file : new File([file], 'pasted-photo.' + (file.type.split('/')[1] || 'png'), { type: file.type });
    }
    return null;
}
