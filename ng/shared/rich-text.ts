import { Directive, ElementRef, OnDestroy, OnInit, inject, input, output } from '@angular/core';
import { SITE } from '../site/site';
import { ADDED, fromEditor, pasted, toEditor } from './editor-html';
import { library } from './lazy-load';

// What is used of TinyMCE 8
interface Editor {
    getContent(): string;
    insertContent(html: string): void;
    remove(): void;
    on(events: string, callback: () => void, first?: boolean): void;
    dom: { encode(text: string): string; getParent(node: Node, selector: string): Element | null };
    selection: { getNode(): Element };
    options: { set(name: string, value: string): void };
    ui: { registry: { addButton(name: string, button: object): void; addIcon(name: string, svg: string): void } };
    windowManager: { open(dialog: object): void };
}
interface TinyMce { init(options: object): Promise<Editor[]> }

// The links to a running log, each with its logo
const LOGS = [
    { name: 'strava', title: 'Strava', site: 'Strava', image: '/images/strava.jpg', icon: '/images/strava_icon.jpeg' },
    { name: 'garmin', title: 'Garmin', site: 'Garmin Connect', image: '/images/garmin.png', icon: '/images/garmin_icon.jpeg' }
];

// A textarea with bold, links and pictures (TinyMCE), for HTML:
//   <textarea [appRichText]="bio" [height]="120" (changed)="bio = $event"></textarea>
// It stays hidden while the editor loads, or its raw HTML would flash; it
// comes back without one, so that the text can still be changed.
@Directive({
    selector: 'textarea[appRichText]',
    host: { '[style.visibility]': '"hidden"', '(input)': 'changed.emit(area.value)' }
})
export class RichText implements OnInit, OnDestroy {
    readonly html = input.required<string>({ alias: 'appRichText' });
    readonly height = input(80);
    // Buttons for the links to Strava and Garmin too
    readonly logs = input(false);
    readonly changed = output<string>();

    protected readonly area = inject<ElementRef<HTMLTextAreaElement>>(ElementRef).nativeElement;
    private readonly site = inject(SITE);
    private editor: Editor | null = null;
    private gone = false;
    // Escape closes the editor's own window (for a link, a picture), not the
    // dialog around the editor, which leaves alone a key that is taken
    private readonly onKey = (event: KeyboardEvent) => {
        if (event.key === 'Escape' && document.querySelector('.tox-dialog')) event.preventDefault();
    };

    ngOnInit(): void {
        this.area.value = toEditor(this.html());
        document.addEventListener('keydown', this.onKey, true);
        void this.start();
    }

    ngOnDestroy(): void {
        this.gone = true;
        document.removeEventListener('keydown', this.onKey, true);
        this.editor?.remove();
    }

    private async start(): Promise<void> {
        try {
            await library('tinymce');
            if (this.gone) return;
            const [editor] = await (window as unknown as { tinymce: TinyMce }).tinymce.init({
                target: this.area, base_url: '/dist/libs/tinymce', suffix: '.min', license_key: 'gpl', plugins: 'link image',
                skin: 'tinymce-5', highlight_on_focus: false, promotion: false,
                toolbar: 'bold italic underline | link image' + (this.logs() ? ' | strava garmin' : ''),
                menubar: false, statusbar: false, branding: false, height: this.height(), min_height: this.height(),
                forced_root_block: 'p', forced_root_block_attrs: ADDED, content_style: 'body { margin: 0.5em; } p[data-bare] { margin: 0; }',
                paste_preprocess: (_: Editor, paste: { content: string }) => { paste.content = pasted(paste.content); },
                setup: (made: Editor) => this.setUp(made)
            });
            if (!editor) throw new Error('The editor did not start');
            this.editor = editor;
            if (this.gone) editor.remove();
        } catch (error) {
            this.area.style.visibility = '';
            this.site.reportError(error);
        }
    }

    private setUp(editor: Editor): void {
        editor.on('change keyup', () => this.changed.emit(fromEditor(editor.getContent())));
        // Enter goes to the next line, or to the next item of a list
        editor.on('keydown', () => editor.options.set('newline_behavior',
            editor.dom.getParent(editor.selection.getNode(), 'li') ? 'default' : 'linebreak'), true);
        for (const { name, title, site, image, icon } of LOGS) {
            editor.ui.registry.addIcon(name, `<svg width="24" height="24" viewBox="0 0 24 24"><image href="${icon}" max-width="24" max-height="24"/></svg>`);
            editor.ui.registry.addButton(name, { tooltip: `Insert ${title} link`, icon: name, onAction: () => editor.windowManager.open({
                title: site + ' Profile Link',
                body: { type: 'panel', items: [{ type: 'input', name: 'url', label: site + ' profile URL' }] },
                buttons: [{ type: 'cancel', text: 'Cancel' }, { type: 'submit', text: 'Insert', buttonType: 'primary' }],
                onSubmit: (dialog: { getData(): { url: string }; close(): void }) => {
                    const { url } = dialog.getData();
                    if (url) editor.insertContent(`<a href="${editor.dom.encode(url)}" target="_blank"><img src="${image}" alt="${title}" style="height:14px; width:14px; vertical-align:middle;"> ${title}</a>`);
                    dialog.close();
                }
            }) });
        }
    }
}
