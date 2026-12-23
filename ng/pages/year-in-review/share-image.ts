// The share image, ready before anyone taps Share or Copy: a phone opens its
// share sheet (and Safari copies) only straight from the tap, not after a
// download. A PNG, which every clipboard and app takes, made from the WebP that
// the page shows anyway (a tenth of its size); the server's PNG if that fails.
export class ShareImage {
    static readonly canShare = !!navigator.share;
    static readonly canCopy = !!(window.ClipboardItem && navigator.clipboard?.write);

    private png: Promise<Blob> | null = null;
    private file: File | null = null;

    constructor(private readonly fileName: string) {}

    prepare(webpUrl: string, pngUrl: string): void {
        this.file = null;
        if (!ShareImage.canShare && !ShareImage.canCopy) return;
        const png = this.png = download(webpUrl).then(toPng).catch(() => download(pngUrl)).then(blob =>
            blob.type === 'image/png' ? blob : new Blob([blob], { type: 'image/png' }));
        png.then(blob => {
            // (unless something else was picked meanwhile)
            if (this.png !== png || !ShareImage.canShare) return;
            const file = new File([blob], this.fileName, { type: 'image/png' });
            if (navigator.canShare?.({ files: [file] })) this.file = file;
        }).catch(() => {});
    }

    // (the clipboard waits for the image itself)
    async copy(): Promise<boolean> {
        if (!this.png) return false;
        try {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': this.png })]);
            return true;
        } catch {
            return false;
        }
    }

    // With the image where the browser takes files, or else the link
    share(title: string, url: string): void {
        const shared = this.file ? { files: [this.file], title, text: title + ' ' + url } : { title, url };
        // (it fails when it is closed without sharing)
        navigator.share(shared).catch(() => {});
    }
}

async function download(url: string): Promise<Blob> {
    const response = await fetch(url);
    if (!response.ok) throw new Error('No image');
    return response.blob();
}

async function toPng(blob: Blob): Promise<Blob> {
    const url = URL.createObjectURL(blob);
    try {
        const image = new Image();
        await new Promise((resolve, reject) => {
            image.onload = resolve;
            image.onerror = () => reject(new Error('Could not read the image'));
            image.src = url;
        });
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        canvas.getContext('2d')!.drawImage(image, 0, 0);
        return await new Promise((resolve, reject) =>
            canvas.toBlob(png => png ? resolve(png) : reject(new Error('Could not make the PNG')), 'image/png'));
    } finally {
        URL.revokeObjectURL(url);
    }
}
