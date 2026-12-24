import { DestroyRef, Directive, ElementRef, afterNextRender, inject } from '@angular/core';

const TYPED_IN = 'input:not([type=checkbox]):not([type=radio]), textarea, select';
// Where focusFirst() last put the cursor, rather than someone
let placed: Element | null = null;

// Puts the cursor in a field of a form just drawn, unless someone is in another
// of its fields already: the rest of what they type goes there
export function focusFirst(field: HTMLElement | null): void {
    const active = document.activeElement;
    if (!field || (active !== placed && active?.matches(TYPED_IN) && field.closest('.modal-dialog, form')?.contains(active))) return;
    field.focus();
    // (a disabled field does not take it)
    if (document.activeElement === field) placed = field;
}

// The field to type in first, focused once the page is on screen
@Directive({ selector: '[autoFocus]' })
export class AutoFocus {
    constructor() {
        const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
        let timer: ReturnType<typeof setTimeout>;
        afterNextRender(() => { timer = setTimeout(() => focusFirst(element), 100); });
        inject(DestroyRef).onDestroy(() => clearTimeout(timer));
    }
}
