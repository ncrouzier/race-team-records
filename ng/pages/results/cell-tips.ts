import { Directive, ElementRef, OnDestroy, inject } from '@angular/core';
import { placeAbove } from '../../shared/place';
import { SITE } from '../../site/site';

const NO_HOVER = !!window.matchMedia?.('(hover: none)').matches;
const ROW = '.resultlistrow.ir-row';

// Tooltips for a long list, one for all of it rather than one per cell: over a
// cell that is cut off, its whole text; over what has a data-tip, that, or with
// data-tip-html, that markup, which must be ours. On a touch screen a tap on
// those opens it instead of the row; one anywhere else closes it.
@Directive({ selector: '[appCellTips]', host: { '(mouseover)': 'over($event)', '(mouseleave)': 'hide()' } })
export class CellTips implements OnDestroy {
    private readonly list = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly site = inject(SITE);
    private tip: { over: Element; element: HTMLElement } | null = null;

    private readonly tapped = (event: Event) => {
        const target = event.target as Element, over = this.list.contains(target) ? marked(target) : null;
        const open = this.tip?.over;
        this.hide();
        if (!over) return;
        event.stopPropagation();
        if (over === open) return;
        this.show(over, textOf(over));
        this.site.track('tooltip_open', { element: over.classList.contains('ir-place') ? 'place' : 'flag', list: 'individual_results' });
    };

    constructor() {
        // (on the way down: before the row, which opens the result)
        if (NO_HOVER) document.addEventListener('click', this.tapped, true);
    }

    ngOnDestroy(): void {
        document.removeEventListener('click', this.tapped, true);
        this.hide();
    }

    protected over(event: Event): void {
        if (NO_HOVER) return;
        const target = event.target as Element, tagged = marked(target), cell = tagged ?? target.closest(ROW + ' > span');
        if (cell && cell === this.tip?.over) return;
        this.hide();
        if (tagged) this.show(tagged, textOf(tagged));
        else if (cell && cell.scrollWidth > cell.clientWidth) this.show(cell, { text: wholeOf(cell as HTMLElement) });
    }

    protected hide(): void {
        this.tip?.element.remove();
        this.tip = null;
    }

    private show(over: Element, content: { text?: string; html?: string }): void {
        const element = document.createElement('div');
        element.className = 'tooltip top fade';
        element.setAttribute('role', 'tooltip');
        element.append(document.createElement('div'), document.createElement('div'));
        element.children[0].className = 'tooltip-arrow';
        element.children[1].className = 'tooltip-inner';
        if (content.html) element.children[1].innerHTML = content.html;
        else element.children[1].textContent = content.text ?? '';
        document.body.append(element);
        placeAbove(element, over as HTMLElement);
        element.classList.add('show');
        this.tip = { over, element };
    }
}

const marked = (target: Element): Element | null => {
    const over = target.closest(ROW + ' [data-tip], ' + ROW + ' [data-tip-html]');
    return over && (over.getAttribute('data-tip') || over.getAttribute('data-tip-html')) ? over : null;
};
const textOf = (over: Element) => ({ html: over.getAttribute('data-tip-html') ?? undefined, text: over.getAttribute('data-tip') ?? undefined });

// (icons are said in words)
function wholeOf(cell: HTMLElement): string {
    const tips = Array.from(cell.querySelectorAll('[data-tip]'), one => one.getAttribute('data-tip'));
    return tips.length && cell.classList.contains('ir-flags') ? tips.join(' · ') : cell.innerText.replace(/\s+/g, ' ').trim();
}
