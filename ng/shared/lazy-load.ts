// Libraries only a few pages need: the first that needs one loads it, once.
//   await library('leaflet');
// Those in /dist/libs come from npm (scripts/copy-libs.mjs).
// Files from a CDN keep their integrity hash: the browser refuses a copy that
// is not byte for byte this version. Update the hash with the version.
interface LibraryFile { script?: string; style?: string; integrity?: string }

const LIBRARIES = {
    // The editor of bios
    tinymce: { loaded: () => 'tinymce' in window, files: [{ script: '/dist/libs/tinymce/tinymce.min.js' }] as LibraryFile[] },
    // The sliders of the Advanced Filters
    nouislider: { loaded: () => 'noUiSlider' in window, files: [{ script: '/dist/libs/nouislider/nouislider.min.js' }] as LibraryFile[] },
    // The progress map, and the pace tool's weather map
    leaflet: { loaded: () => !!(window as { L?: { map?: unknown } }).L?.map, files: [
        // Waited for too: a map laid out before its styles draws its tiles out of place
        { style: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=' },
        { script: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=' }
    ] as LibraryFile[] }
};
export type Library = keyof typeof LIBRARIES;

const loading: Partial<Record<Library, Promise<void>>> = {};

export const isLoaded = (name: Library) => LIBRARIES[name].loaded();

// (one that failed is tried again the next time)
export function library(name: Library): Promise<void> {
    const { files } = LIBRARIES[name];
    if (isLoaded(name)) return Promise.resolve();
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
