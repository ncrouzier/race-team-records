import { Directive, ElementRef, effect, inject, model } from '@angular/core';
import { typedTime, secondsOf, clockText } from './clock-text';

// A field for a time where the colons appear as the digits are typed, for a
// phone's number keys; the arrow keys add or take off a second.
//   <input appStopwatch [(time)]="time">
@Directive({ selector: 'input[appStopwatch]', host: { '(input)': 'type(field.value)', '(keydown)': 'nudge($event)' } })
export class Stopwatch {
    readonly time = model('');
    protected readonly field = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;

    constructor() { effect(() => { if (this.field.value !== this.time()) this.field.value = this.time(); }); }

    protected type(text: string): void {
        const time = typedTime(text);
        if (time !== text) this.field.value = time;
        this.time.set(time);
    }

    protected nudge(event: KeyboardEvent): void {
        const seconds = secondsOf(this.field.value);
        if (seconds === null || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
        event.preventDefault();
        this.type(clockText(event.key === 'ArrowUp' ? seconds + 1 : Math.max(0, seconds - 1)));
    }
}
