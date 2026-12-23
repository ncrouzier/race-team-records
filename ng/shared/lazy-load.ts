// Libraries only a few pages need: the first that needs one loads it, once.
//   await library('leaflet');
// Files from a CDN keep their integrity hash: the browser refuses a copy that
// is not byte for byte this version. Update the hash with the version.
interface LibraryFile { script?: string; style?: string; integrity?: string }

const LIBRARIES = {
    // The editor of bios
    tinymce: { loaded: () => 'tinymce' in window, files: [{ script: '/libs/tinymce/tinymce.min.js' }] as LibraryFile[] }
};
export type Library = keyof typeof LIBRARIES;

const loading: Partial<Record<Library, Promise<void>>> = {};

// (one that failed is tried again the next time)
export function library(name: Library): Promise<void> {
    const { loaded, files } = LIBRARIES[name];
    if (loaded()) return Promise.resolve();
    return loading[name] ??= Promise.all(files.map(load)).then(() => {}, error => {
        delete loading[name];
        throw error;
    });
}

function load({ script, style, integrity }: LibraryFile): Promise<unknown> {
    return new Promise((resolve, reject) => {
        const element = document.createElement(script ? 'script' : 'link');
        if (element instanceof HTMLScriptElement) {
            element.src = script!;
            element.async = false; // (fetched side by side, run in this order)
        } else {
            element.rel = 'stylesheet';
            element.href = style!;
        }
        if (integrity) {
            element.integrity = integrity;
            element.crossOrigin = 'anonymous';
        }
        element.onload = resolve;
        element.onerror = () => reject(new Error('Could not load ' + (script ?? style)));
        document.head.append(element);
    });
}
