import { Directive, ElementRef, OnDestroy, afterNextRender, inject } from '@angular/core';

const phone = window.matchMedia('(max-width: 767px)');

// A row of tabs that swipes sideways on a phone, with a ‹ or › at each end
// that has more of them
@Directive({ selector: 'ul[appTabRow]', host: { '(scroll)': 'update()', '(window:resize)': 'update()' } })
export class TabRow implements OnDestroy {
    private readonly row = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly turned = () => this.showCurrent();

    constructor() {
        afterNextRender(() => {
            this.row.prepend(this.arrow('left', 'Previous tabs'));
            this.row.append(this.arrow('right', 'More tabs'));
            phone.addEventListener('change', this.turned);
            this.showCurrent();
        });
    }

    ngOnDestroy(): void { phone.removeEventListener('change', this.turned); }

    protected update(): void {
        const { scrollLeft, scrollWidth, clientWidth, classList } = this.row;
        classList.toggle('nav-tabs-more-left', phone.matches && scrollLeft > 4);
        classList.toggle('nav-tabs-more-right', phone.matches && scrollLeft < scrollWidth - clientWidth - 4);
    }

    private showCurrent(): void {
        const tab = this.row.querySelector<HTMLElement>('li:has(> .active)');
        if (tab) this.center(tab, false);
        this.update();
    }

    // Scrolls to have this tab in the middle
    center(tab: HTMLElement, smooth: boolean): void {
        if (phone.matches) this.row.scrollTo({ left: tab.offsetLeft - (this.row.clientWidth - tab.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'instant' });
    }

    private arrow(side: 'left' | 'right', label: string): HTMLElement {
        const item = document.createElement('li'), button = document.createElement('button'), icon = document.createElement('i');
        item.className = 'nav-tabs-arrow nav-tabs-arrow-' + side;
        item.setAttribute('role', 'presentation');
        button.type = 'button';
        button.setAttribute('aria-label', label);
        icon.className = 'fa fa-chevron-' + side;
        button.addEventListener('click', () => this.row.scrollBy({ left: this.row.clientWidth * (side === 'left' ? -0.7 : 0.7), behavior: 'smooth' }));
        button.append(icon);
        item.append(button);
        return item;
    }
}
