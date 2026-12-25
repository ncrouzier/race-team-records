import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, effect, input, model, viewChild } from '@angular/core';

// The search field above a list, inside <label class="site-search">: follows
// the typing once it pauses, and has an "x" to empty it.
//   <span appSearchBox [(value)]="search" placeholder="Filter by member..."></span>
@Component({
    selector: 'span[appSearchBox]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <input #field type="text" class="form-control form-control-sm" [placeholder]="placeholder()" (input)="typed(field.value)">
        @if (value()) {<span class="fa fa-times-circle hoverhand" title="Clear the search" (click)="clear()"></span>}
    `
})
export class SearchBox implements OnDestroy {
    readonly value = model('');
    readonly placeholder = input('');
    readonly delay = input(150);

    private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
    private timer?: ReturnType<typeof setTimeout>;

    constructor() {
        // Not [value]: it would take away the space just typed between two words
        effect(() => {
            const field = this.field().nativeElement;
            if (field.value.trim() !== this.value()) field.value = this.value();
        });
    }

    ngOnDestroy(): void { clearTimeout(this.timer); }

    protected typed(text: string): void {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.value.set(text.trim()), this.delay());
    }

    protected clear(): void {
        clearTimeout(this.timer);
        this.value.set('');
    }
}
