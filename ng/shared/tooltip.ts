import { Directive, ElementRef, OnDestroy, SecurityContext, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { SITE } from '../site/site';
import { placeAbove, placeLeft, placeRight, placeUnder } from './place';

// Lines of a tooltip, each with a class of its own
export interface TipLine { name: string; text: string }
// Or one with markup in it, of which anything unsafe is dropped (uib-tooltip-html)
export interface TipHtml { html: string | null | undefined }

const NO_HOVER = !!window.matchMedia?.('(hover: none)').matches;
const TAPPABLE = 'a, button, label, input, select, textarea, [href], [role=link]';
const PLACES = { top: placeAbove, right: placeRight, left: placeLeft, bottom: placeUnder };

// A few words above what the pointer is on, like uib-tooltip:
//   <button appTooltip="Copy link">
// Always at the end of <body> (tooltip-append-to-body): never cut off, and
// never in the way of a table's or a button group's styles. None when empty.
//
// On a touch screen, one on something that is not tappable itself opens with a
// tap, until a tap elsewhere. Inside a clickable row, name it: the tap then
// stops there, and is counted under that name (the site's tap-tooltip):
//   <span [appTooltip]="places" tap="rank">
@Directive({
    selector: '[appTooltip]',
    host: { '(mouseenter)': 'hover()', '(mouseleave)': 'unhover()', '(click)': 'tapped($event)' }
})
export class Tooltip implements OnDestroy {
    readonly appTooltip = input.required<string | readonly TipLine[] | TipHtml | null | undefined>();
    // A class of its own on it (tooltip-class), and around its lines
    readonly tooltipClass = input('');
    readonly linesClass = input('');
    readonly tap = input('');
    readonly side = input<keyof typeof PLACES>('top');
    // Only after the pointer rested on it this long, where many are side by side
    readonly delay = input(0);

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly site = inject(SITE);
    private readonly sanitizer = inject(DomSanitizer);
    private tip: HTMLElement | null = null;
    private waiting = 0;
    private readonly elsewhere = (event: Event) => {
        if (!this.host.nativeElement.contains(event.target as Node)) this.hide();
    };

    ngOnDestroy(): void { this.hide(); }

    protected hover(): void {
        if (this.byTap()) return;
        if (!this.delay()) return this.show();
        clearTimeout(this.waiting);
        this.waiting = window.setTimeout(() => this.show(), this.delay());
    }
    protected unhover(): void { if (!this.byTap()) this.hide(); }

    protected tapped(event: Event): void {
        if (!this.byTap()) return;
        if (this.tap()) {
            event.stopPropagation();
            this.site.track('tooltip_open', { element: this.tap() });
        }
        if (this.tip) return this.hide();
        this.show();
        // (on the way down: a tap on another of these goes no further)
        if (this.tip) document.addEventListener('click', this.elsewhere, true);
    }

    private byTap(): boolean {
        return NO_HOVER && (!!this.tap() || !this.host.nativeElement.closest(TAPPABLE));
    }

    private show(): void {
        const content = this.appTooltip();
        if (!content || this.tip || !('html' in Object(content) ? (content as TipHtml).html : (content as string).length)) return;
        const tip = this.tip = document.createElement('div');
        tip.className = ('tooltip ' + this.side() + ' fade ' + this.tooltipClass()).trim();
        tip.setAttribute('role', 'tooltip');
        tip.append(document.createElement('div'), document.createElement('div'));
        tip.children[0].className = 'tooltip-arrow';
        tip.children[1].className = 'tooltip-inner';
        if (typeof content === 'string') tip.children[1].textContent = content;
        else if ('html' in content) tip.children[1].innerHTML = this.sanitizer.sanitize(SecurityContext.HTML, content.html!) ?? '';
        else tip.children[1].append(this.box(content));
        document.body.append(tip);
        PLACES[this.side()](tip, this.host.nativeElement);
        tip.classList.add('show');
    }

    private box(lines: readonly TipLine[]): HTMLElement {
        const box = document.createElement('div');
        box.className = this.linesClass();
        box.append(...lines.map(({ name, text }) => {
            const line = document.createElement('div');
            line.className = name;
            line.textContent = text;
            return line;
        }));
        return box;
    }

    private hide(): void {
        clearTimeout(this.waiting);
        document.removeEventListener('click', this.elsewhere, true);
        this.tip?.remove();
        this.tip = null;
    }
}
