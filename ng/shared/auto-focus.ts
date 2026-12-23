import { DestroyRef, Directive, ElementRef, afterNextRender, inject } from '@angular/core';

// The field to type in first, focused once the page is on screen
@Directive({ selector: '[autoFocus]' })
export class AutoFocus {
    constructor() {
        const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
        let timer: ReturnType<typeof setTimeout>;
        afterNextRender(() => { timer = setTimeout(() => element.focus(), 100); });
        inject(DestroyRef).onDestroy(() => clearTimeout(timer));
    }
}
