import { Directive, ElementRef, OnDestroy, OnInit, inject, input, output } from '@angular/core';
import { SITE } from '../site/site';
import { library } from './lazy-load';

// What is used of TinyMCE 5
interface Editor {
    getContent(): string;
    insertContent(html: string): void;
    remove(): void;
    on(events: string, callback: () => void): void;
    dom: { encode(text: string): string };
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

    ngOnInit(): void {
        this.area.value = this.html();
        void this.start();
    }

    ngOnDestroy(): void {
        this.gone = true;
        this.editor?.remove();
    }

    private async start(): Promise<void> {
        try {
            await library('tinymce');
            if (this.gone) return;
            const [editor] = await (window as unknown as { tinymce: TinyMce }).tinymce.init({
                target: this.area, base_url: '/dist/libs/tinymce', suffix: '.min', plugins: 'link image',
                toolbar: 'bold italic underline | link image' + (this.logs() ? ' | strava garmin' : ''),
                forced_root_block: false, menubar: false, statusbar: false, branding: false, height: this.height(), content_style: 'body { margin: 0.5em; }',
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
        editor.on('change keyup', () => this.changed.emit(editor.getContent()));
        for (const { name, title, site, image, icon } of LOGS) {
            editor.ui.registry.addIcon(name, `<svg width="24" height="24" viewBox="0 0 24 24"><image href="${icon}" max-width="24" max-height="24"/></svg>`);
            editor.ui.registry.addButton(name, { tooltip: `Insert ${title} link`, icon: name, onAction: () => editor.windowManager.open({
                title: site + ' Profile Link',
                body: { type: 'panel', items: [{ type: 'input', name: 'url', label: site + ' profile URL' }] },
                buttons: [{ type: 'cancel', text: 'Cancel' }, { type: 'submit', text: 'Insert', primary: true }],
                onSubmit: (dialog: { getData(): { url: string }; close(): void }) => {
                    const { url } = dialog.getData();
                    if (url) editor.insertContent(`<a href="${editor.dom.encode(url)}" target="_blank"><img src="${image}" alt="${title}" style="height:14px; width:14px; vertical-align:middle;"> ${title}</a>`);
                    dialog.close();
                }
            }) });
        }
    }
}
