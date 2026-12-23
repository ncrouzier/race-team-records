import { Directive, ElementRef, effect, inject, input } from '@angular/core';

const STYLES = 'body{margin:0;padding:12px 14px;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#333;word-wrap:break-word}' +
    'a{color:#008cba}img{max-width:100%}';

// An email's HTML, shown as the recipient's mail app would, in a sandbox: no
// scripts run, and links open in a new tab. As tall as its content.
//   <iframe [appEmailFrame]="html" title="The email"></iframe>
@Directive({ selector: 'iframe[appEmailFrame]' })
export class EmailFrame {
    readonly appEmailFrame = input.required<string>();

    constructor() {
        const frame = inject<ElementRef<HTMLIFrameElement>>(ElementRef).nativeElement;
        // Scripts stay off; same origin only so the height can be read
        frame.setAttribute('sandbox', 'allow-same-origin allow-popups allow-popups-to-escape-sandbox');
        frame.addEventListener('load', () => {
            const page = frame.contentDocument;
            if (page?.body) frame.style.height = page.documentElement.scrollHeight + 4 + 'px';
        });
        effect(() => {
            frame.srcdoc = '<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>' + STYLES + '</style></head><body>' +
                this.appEmailFrame() + '</body></html>';
        });
    }
}
