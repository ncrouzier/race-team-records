import { Directive, ElementRef, OnDestroy, inject, input } from '@angular/core';
import { placeAbove } from './place';

// A few words above what the pointer is on, like uib-tooltip:
//   <button appTooltip="Copy link">
// Always at the end of <body> (tooltip-append-to-body): never cut off, and
// never in the way of a table's or a button group's styles. None when empty.
@Directive({ selector: '[appTooltip]', host: { '(mouseenter)': 'show()', '(mouseleave)': 'hide()' } })
export class Tooltip implements OnDestroy {
    readonly appTooltip = input.required<string | null | undefined>();
    // A class of its own on it (tooltip-class)
    readonly tooltipClass = input('');

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private tip: HTMLElement | null = null;

    ngOnDestroy(): void { this.hide(); }

    protected show(): void {
        const text = this.appTooltip();
        if (!text || this.tip) return;
        const tip = this.tip = document.createElement('div');
        tip.className = ('tooltip top fade ' + this.tooltipClass()).trim();
        tip.setAttribute('role', 'tooltip');
        tip.append(document.createElement('div'), document.createElement('div'));
        tip.children[0].className = 'tooltip-arrow';
        tip.children[1].className = 'tooltip-inner';
        tip.children[1].textContent = text;
        document.body.append(tip);
        placeAbove(tip, this.host.nativeElement);
        tip.classList.add('in');
    }

    protected hide(): void {
        this.tip?.remove();
        this.tip = null;
    }
}
