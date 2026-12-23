import { ChangeDetectionStrategy, Component, ElementRef, booleanAttribute, computed, forwardRef, inject, input, signal, viewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

let ids = 0;

// The site's searchable list: the markup and classes of ui-select's "select2"
// theme, so its styles apply as they are. For lists of plain text, so far.
//   <app-search-select formControlName="surface" [options]="surfaces" placeholder="Select a surface" />
@Component({
    selector: 'app-search-select',
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SearchSelect), multi: true }],
    host: {
        'class': 'ui-select-container select2 select2-container',
        '[class.select2-container-active]': 'open()',
        '[class.select2-dropdown-open]': 'open()',
        '[class.open]': 'open()',
        '[class.select2-container-disabled]': 'disabled()',
        '(document:click)': 'clickedAnywhere($event)',
        '(keydown)': 'key($event)'
    },
    template: `
        <a class="select2-choice ui-select-match" href="" role="button" aria-haspopup="listbox" [attr.aria-expanded]="open()"
            [class.select2-default]="!value()" [attr.aria-label]="(label() || placeholder()) + ': ' + (value() || 'none')"
            (click)="toggle($event)">
            <span class="select2-chosen">{{ value() || placeholder() }}</span>
            <span class="select2-arrow ui-select-toggle"><b></b></span>
        </a>
        <div class="ui-select-dropdown select2-drop select2-with-searchbox select2-drop-active" [class.select2-display-none]="!open()">
            <div class="select2-search">
                <input #search type="text" class="ui-select-search select2-input" autocomplete="off" autocapitalize="off" spellcheck="false"
                    role="combobox" aria-autocomplete="list" [attr.aria-expanded]="open()" [attr.aria-controls]="id" [attr.aria-label]="label() || placeholder()"
                    [attr.aria-activedescendant]="open() && shown().length ? id + '-' + active() : null"
                    [value]="term()" (input)="type(search.value)">
            </div>
            <ul class="ui-select-choices ui-select-choices-content select2-results">
                <li class="ui-select-choices-group">
                    <ul role="listbox" class="select2-result-single" [id]="id">
                        @if (open()) {
                            @for (option of shown(); track option; let i = $index) {
                                <li role="option" class="ui-select-choices-row" [id]="id + '-' + i" [class.select2-highlighted]="i === active()"
                                    [attr.aria-selected]="option === value()" (mouseenter)="active.set(i)" (click)="pick(option)">
                                    <div class="select2-result-label ui-select-choices-row-inner">
                                        <div>@for (part of parts(option); track $index) {@if (part.match) {<span class="ui-select-highlight">{{ part.text }}</span>} @else {{{ part.text }}}}</div>
                                    </div>
                                </li>
                            }
                        }
                    </ul>
                </li>
            </ul>
        </div>
    `
})
export class SearchSelect implements ControlValueAccessor {
    readonly options = input.required<readonly string[]>();
    readonly placeholder = input('');
    readonly label = input('');
    // Typing marks the matches but keeps the whole list, as some of the
    // AngularJS lists do (those with no "| filter")
    readonly keepAll = input(false, { transform: booleanAttribute });

    protected readonly id = 'search-select-' + ids++;
    protected readonly value = signal<string | null>(null);
    protected readonly disabled = signal(false);
    protected readonly open = signal(false);
    protected readonly term = signal('');
    protected readonly active = signal(0);
    protected readonly shown = computed(() => {
        const term = this.term().toLowerCase();
        return this.keepAll() || !term ? this.options() : this.options().filter(option => option.toLowerCase().includes(term));
    });

    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly search = viewChild.required<ElementRef<HTMLInputElement>>('search');
    private changed: (value: string | null) => void = () => {};
    private touched: () => void = () => {};

    writeValue(value: string | null): void { this.value.set(value ?? null); }
    registerOnChange(changed: (value: string | null) => void): void { this.changed = changed; }
    registerOnTouched(touched: () => void): void { this.touched = touched; }
    setDisabledState(disabled: boolean): void { this.disabled.set(disabled); }

    protected toggle(event: Event): void {
        event.preventDefault();
        if (this.disabled()) return;
        if (this.open()) return this.shut(true);
        this.term.set('');
        this.active.set(Math.max(0, this.shown().indexOf(this.value() ?? '')));
        this.open.set(true);
        // Once it is on screen: a hidden field takes no focus
        requestAnimationFrame(() => this.search().nativeElement.focus());
    }

    protected type(term: string): void {
        this.term.set(term);
        this.active.set(0);
    }

    protected pick(option: string): void {
        this.value.set(option);
        this.changed(option);
        this.shut(true);
    }

    protected key(event: KeyboardEvent): void {
        if (!this.open()) return;
        const last = this.shown().length - 1;
        switch (event.key) {
            case 'ArrowDown': this.active.update(i => Math.min(i + 1, last)); break;
            case 'ArrowUp': this.active.update(i => Math.max(i - 1, 0)); break;
            case 'Enter': if (last >= 0) this.pick(this.shown()[this.active()]); break;
            case 'Escape': this.shut(true); break;
            case 'Tab': this.shut(false); return; // (and on to the next field)
            default: return;
        }
        // Escape closes the list, not the dialog around it
        event.preventDefault();
        event.stopPropagation();
        if (this.open()) requestAnimationFrame(() => {
            this.element.nativeElement.querySelector('.select2-highlighted')?.scrollIntoView({ block: 'nearest' });
        });
    }

    protected clickedAnywhere(event: Event): void {
        if (this.open() && !this.element.nativeElement.contains(event.target as Node)) this.shut(false);
    }

    // "road" searched for "oa": r, OA, d
    protected parts(option: string): { text: string; match: boolean }[] {
        const term = this.term().toLowerCase();
        const parts: { text: string; match: boolean }[] = [];
        let from = 0;
        for (let at; term && (at = option.toLowerCase().indexOf(term, from)) !== -1; from = at + term.length) {
            if (at > from) parts.push({ text: option.slice(from, at), match: false });
            parts.push({ text: option.slice(at, at + term.length), match: true });
        }
        if (from < option.length) parts.push({ text: option.slice(from), match: false });
        return parts;
    }

    private shut(focus: boolean): void {
        this.open.set(false);
        this.touched();
        if (focus) this.element.nativeElement.querySelector<HTMLElement>('.select2-choice')?.focus();
    }
}
