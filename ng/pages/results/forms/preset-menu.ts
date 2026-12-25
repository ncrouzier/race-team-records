import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal } from '@angular/core';

// The names the site knows for something an admin adds, before the field for
// its name
@Component({
    selector: 'div[appPresets]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { 'class': 'dropdown', '[class.show]': 'open()', '(document:click)': 'elsewhere($event)', '(keydown.escape)': 'escape($event)' },
    template: `
        <button type="button" class="btn btn-secondary dropdown-toggle" [class.btn-sm]="small()" aria-label="Known names" aria-haspopup="true" [attr.aria-expanded]="open()"
            (click)="open.set(!open())">
            <span class="caret"></span>
        </button>
        <ul class="dropdown-menu">
            @for (name of appPresets(); track name) {<li><a class="dropdown-item" (click)="pick(name)">{{ name }}</a></li>}
        </ul>
    `
})
export class PresetMenu {
    readonly appPresets = input.required<readonly string[]>();
    readonly small = input(false);
    readonly picked = output<string>();
    protected readonly open = signal(false);

    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    protected pick(name: string): void {
        this.open.set(false);
        this.picked.emit(name);
    }
    protected elsewhere(event: Event): void { if (!this.element.contains(event.target as Node)) this.open.set(false); }
    // Closes the menu, not the form around it
    protected escape(event: Event): void {
        if (!this.open()) return;
        event.preventDefault();
        this.open.set(false);
    }
}
