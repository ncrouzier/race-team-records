import { Directive, ElementRef, forwardRef, inject, input } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

// A field that takes digits only: its value is a number, or null when empty.
// One above [max] becomes the max: 75 minutes is 59.
//   <input type="number" appDigits [max]="59" formControlName="minutes">
@Directive({
    selector: 'input[appDigits]',
    providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Digits), multi: true }],
    host: { '(keydown)': 'press($event)', '(input)': 'type()', '(blur)': 'touched()' }
})
export class Digits implements ControlValueAccessor {
    readonly max = input(Infinity);
    private readonly field = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
    private changed: (value: number | null) => void = () => {};
    protected touched: () => void = () => {};

    writeValue(value: number | null): void { this.field.value = value === null || value === undefined ? '' : String(value); }
    registerOnChange(changed: (value: number | null) => void): void { this.changed = changed; }
    registerOnTouched(touched: () => void): void { this.touched = touched; }
    setDisabledState(disabled: boolean): void { this.field.disabled = disabled; }

    // Before it is there: a number field with an "e" in it has no text to correct
    protected press(event: KeyboardEvent): void {
        if (event.key.length === 1 && !/\d/.test(event.key) && !event.ctrlKey && !event.metaKey) event.preventDefault();
    }

    protected type(): void {
        const digits = this.field.value.replace(/\D/g, ''), value = digits ? Math.min(Number(digits), this.max()) : null;
        const text = value === Number(digits) && digits ? digits : String(value ?? '');
        if (text !== this.field.value) this.field.value = text;
        this.changed(value);
    }
}
