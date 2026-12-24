import { Directive, ElementRef, HostListener, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

// A menu that opens under what one clicks, until the next click anywhere,
// Escape or another page:
//   <li appDropdown><a href="" appDropdownToggle>Tools</a><ul class="dropdown-menu">
@Directive({ selector: '[appDropdown]', host: { 'class': 'dropdown', '[class.open]': 'open()' } })
export class Dropdown {
    readonly open = signal(false);
    toggle: HTMLElement | null = null;

    constructor() {
        inject(Router).events.pipe(takeUntilDestroyed()).subscribe(event => { if (event instanceof NavigationEnd) this.open.set(false); });
    }

    @HostListener('document:click', ['$event'])
    protected clickedAnywhere(event: Event): void {
        if (!this.toggle?.contains(event.target as Node)) this.open.set(false);
    }
    @HostListener('document:keydown.escape')
    protected escape(): void {
        if (!this.open()) return;
        this.open.set(false);
        this.toggle?.focus();
    }
}

@Directive({
    selector: '[appDropdownToggle]',
    host: { 'class': 'dropdown-toggle', 'role': 'button', 'aria-haspopup': 'true', '[attr.aria-expanded]': 'menu.open()', '(click)': 'clicked($event)' }
})
export class DropdownToggle {
    protected readonly menu = inject(Dropdown);
    constructor() { this.menu.toggle = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement; }

    protected clicked(event: Event): void {
        event.preventDefault();
        this.menu.open.update(open => !open);
    }
}
