import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, effect, input, output, viewChild } from '@angular/core';

// The search field above the results: follows the typing once it pauses
//   <div appResultsSearch [text]="search()" [placeholder]="'Race...'" (searched)="find($event)"></div>
@Component({
    selector: 'div[appResultsSearch]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'results-search' },
    template: `
        <i class="fa fa-search"></i>
        <input #field type="text" class="form-control form-control-sm" (input)="typed(field.value)" [placeholder]="placeholder()" [attr.aria-label]="placeholder()" autofocus>
        <span class="searchclear fa fa-times-circle" [class.is-hidden]="!text()" title="Clear the search" (click)="now('')"></span>
    `
})
export class ResultsSearch implements OnDestroy {
    readonly text = input.required<string>();
    readonly placeholder = input.required<string>();
    readonly delay = input(100);
    readonly searched = output<string>();

    private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
    private timer?: ReturnType<typeof setTimeout>;

    constructor() {
        // Not [value]: it would take away the space just typed between two words
        effect(() => {
            const text = this.text(), field = this.field().nativeElement;
            if (field.value.trim() !== text) field.value = text;
        });
    }

    ngOnDestroy(): void { clearTimeout(this.timer); }

    protected typed(text: string): void {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.now(text.trim()), this.delay());
    }
    protected now(text: string): void {
        clearTimeout(this.timer);
        if (text !== this.text()) this.searched.emit(text);
    }
}
