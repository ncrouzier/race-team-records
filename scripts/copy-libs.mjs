// The files the browser asks for that come from npm packages, copied to
// public/dist: the icon fonts, and the libraries only some pages load
// (ng/shared/lazy-load.ts). Their versions are in package.json.
import { cpSync, rmSync } from 'fs';

const files = {
    'font-awesome/fonts/fontawesome-webfont.{eot,ttf,woff,woff2}': 'fonts',
    'bootstrap/dist/fonts/glyphicons-halflings-regular.{eot,ttf,woff,woff2}': 'fonts',
    'nouislider/dist/nouislider.min.{css,js}': 'libs/nouislider',
    'datamaps/dist/datamaps.all.hires.min.js': 'libs/datamaps',
    // The editor, and what rich-text.ts has it load: it finds the rest from its base_url
    'tinymce/{tinymce.min.js,license.md,notices.txt}': 'libs/tinymce',
    'tinymce/{icons,models,themes}': 'libs/tinymce',
    'tinymce/skins/ui/tinymce-5': 'libs/tinymce/skins/ui',
    'tinymce/skins/content/default': 'libs/tinymce/skins/content',
    'tinymce/plugins/{link,image}': 'libs/tinymce/plugins'
};

rmSync('public/dist/libs', { recursive: true, force: true });
let count = 0;
for (const [pattern, folder] of Object.entries(files)) {
    const [, before, choices, after] = pattern.match(/^([^{]*)\{?([^}]*)\}?(.*)$/);
    for (const choice of choices.split(',')) {
        const file = before + choice + after;
        // (a missing one stops the build)
        cpSync('node_modules/' + file, 'public/dist/' + folder + '/' + file.split('/').pop(), { recursive: true });
        count++;
    }
}
console.log(`Copied ${count} files and folders of libraries to public/dist/`);
