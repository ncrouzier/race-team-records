import { Directive, ElementRef, Injector, OnDestroy, afterNextRender, effect, inject, input } from '@angular/core';

// Taller than its limit by no more than this, a block is left open: the button
// never hides only a line or two
const SLACK = 80;

// A tall block, cut at so many pixels with a "Show more" under it (show-more):
//   <div [innerHTML]="bio()" [appShowMore]="800" [phone]="360" [content]="bio()"></div>
// [phone]: the limit on a phone. A new [content] closes it again.
@Directive({ selector: '[appShowMore]', host: { class: 'show-more' } })
export class ShowMore implements OnDestroy {
    readonly appShowMore = input.required<number>();
    readonly phone = input<number>();
    readonly content = input.required<unknown>();

    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly injector = inject(Injector);
    private readonly button = document.createElement('button');
    private open = false;

    constructor() {
        this.button.type = 'button';
        this.button.className = 'btn btn-link show-more-toggle';
        this.button.addEventListener('click', () => {
            this.open = !this.open;
            this.update();
            if (!this.open) this.element.scrollIntoView({ block: 'nearest' });
        });
        effect(() => {
            this.content();
            this.open = false;
            this.element.style.maxHeight = '';
            afterNextRender(() => this.update(), { injector: this.injector });
        });
    }

    ngOnDestroy(): void { this.button.remove(); }

    private update(): void {
        const phone = this.phone();
        const limit = phone && window.matchMedia('(max-width: 767px)').matches ? phone : this.appShowMore();
        const tall = this.element.scrollHeight > limit + SLACK, cut = tall && !this.open;
        this.element.classList.toggle('show-more-collapsed', cut);
        this.element.style.maxHeight = cut ? limit + 'px' : '';
        this.button.innerHTML = this.open ? 'Show less <i class="fa fa-chevron-up"></i>' : 'Show more <i class="fa fa-chevron-down"></i>';
        // (only once: moving it would take the focus from it)
        if (!tall) this.button.remove();
        else if (!this.button.isConnected) this.element.after(this.button);
    }
}
