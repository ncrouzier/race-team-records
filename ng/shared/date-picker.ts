import {
    ApplicationRef, ChangeDetectionStrategy, Component, ComponentRef, ElementRef, OnDestroy, createComponent, forwardRef, inject, input, signal, viewChild
} from '@angular/core';
import { ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';
import { Calendar } from './calendar';
import { Day, parseDay } from './days';
import { placeBelow } from './place';

// A date field: typed as 2027-06-15, or picked in the calendar its button
// opens. Its value is a Day (days.ts) or null, never a Date.
//   <p appDatePicker formControlName="jobDate" label="Job date"></p>
// Buttons inside it go before the calendar's.
@Component({
    selector: 'p[appDatePicker], div[appDatePicker]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DatePicker), multi: true },
        { provide: NG_VALIDATORS, useExisting: forwardRef(() => DatePicker), multi: true }
    ],
    host: { 'class': 'input-group' },
    template: `
        <input #field type="text" class="form-control" [id]="fieldId()" [class.redbg]="marked()" autocomplete="off" [placeholder]="placeholder()" [attr.aria-label]="label()" [disabled]="disabled()"
            (input)="typed(field.value)" (blur)="touched()" (keydown)="key($event)">
        <span class="input-group-btn">
            <ng-content />
            <button type="button" class="btn btn-default" aria-label="Open the calendar" [disabled]="disabled()" (click)="open()">
                <i [class]="icon()"></i>
            </button>
        </span>
    `,
    styleUrl: './date-picker.scss'
})
export class DatePicker implements ControlValueAccessor, Validator, OnDestroy {
    readonly label = input('Date');
    readonly placeholder = input('');
    // For a <label>
    readonly fieldId = input('');
    // Red: to look at again
    readonly marked = input(false);
    readonly icon = input('glyphicon glyphicon-calendar');

    protected readonly disabled = signal(false);
    protected touched: () => void = () => {};

    private readonly app = inject(ApplicationRef);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
    private value: Day | null = null;
    private notADay = false;
    private changed: (value: Day | null) => void = () => {};
    private calendar: ComponentRef<Calendar> | null = null;

    writeValue(value: Day | null): void {
        this.value = value ?? null;
        this.notADay = false;
        this.field().nativeElement.value = this.value ?? '';
        this.calendar?.setInput('value', this.value);
    }
    registerOnChange(changed: (value: Day | null) => void): void { this.changed = changed; }
    registerOnTouched(touched: () => void): void { this.touched = touched; }
    setDisabledState(disabled: boolean): void { this.disabled.set(disabled); }

    // An empty field is for the form to refuse (Validators.required)
    validate(): ValidationErrors | null {
        return this.notADay ? { date: true } : null;
    }

    ngOnDestroy(): void { this.close(false); }

    protected typed(text: string): void {
        this.value = parseDay(text);
        this.notADay = !this.value && !!text.trim();
        this.calendar?.setInput('value', this.value);
        this.changed(this.value);
    }

    protected key(event: KeyboardEvent): void {
        if (event.key === 'ArrowDown' && !this.calendar) {
            event.preventDefault();
            this.open();
        } else {
            this.escape(event);
        }
    }

    protected open(): void {
        if (this.calendar) return;
        const calendar = this.calendar = createComponent(Calendar, { environmentInjector: this.app.injector });
        calendar.setInput('value', this.value);
        calendar.instance.picked.subscribe(day => {
            this.writeValue(day);
            this.changed(day);
            this.close(true);
        });
        calendar.instance.closed.subscribe(() => this.close(true));
        calendar.instance.resized.subscribe(() => {
            calendar.changeDetectorRef.detectChanges();
            this.place();
        });
        this.app.attachView(calendar.hostView);
        // At the end of the page: inside a dialog it would be cut off
        calendar.location.nativeElement.style.color = getComputedStyle(this.host.nativeElement).color;
        document.body.append(calendar.location.nativeElement);
        calendar.changeDetectorRef.detectChanges();
        this.place();
        calendar.instance.focus();
        calendar.location.nativeElement.addEventListener('keydown', this.escape);
        document.addEventListener('click', this.clickedAnywhere, true);
        document.addEventListener('scroll', this.place, true);
        window.addEventListener('resize', this.place);
    }

    private close(focus: boolean): void {
        if (!this.calendar) return;
        document.removeEventListener('click', this.clickedAnywhere, true);
        document.removeEventListener('scroll', this.place, true);
        window.removeEventListener('resize', this.place);
        this.calendar.destroy();
        this.calendar.location.nativeElement.remove();
        this.calendar = null;
        if (focus) this.field().nativeElement.focus();
    }

    private readonly place = (): void => {
        const popup = this.calendar?.location.nativeElement.querySelector('.uib-datepicker-popup');
        if (popup) placeBelow(popup, this.field().nativeElement);
    };

    // Escape closes the calendar, not the dialog around the field
    private readonly escape = (event: KeyboardEvent): void => {
        if (event.key !== 'Escape' || !this.calendar) return;
        event.preventDefault();
        event.stopPropagation();
        this.close(true);
    };

    private readonly clickedAnywhere = (event: Event): void => {
        const target = event.target as Node;
        if (!this.calendar?.location.nativeElement.contains(target) && !this.host.nativeElement.contains(target)) this.close(false);
    };
}
