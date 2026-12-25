import { NgTemplateOutlet } from '@angular/common';
import {
    ChangeDetectionStrategy, Component, ElementRef, Injector, OnDestroy, TemplateRef, afterNextRender, booleanAttribute, computed, contentChild,
    forwardRef, inject, input, output, signal, viewChild
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Highlight } from './highlight';

const SEARCH_DELAY_MS = 250;
let ids = 0;

// The site's searchable list: the markup and classes of ui-select's "select2"
// theme, so its styles apply as they are. A list of plain text:
//   <app-search-select formControlName="surface" [options]="surfaces" placeholder="Select a surface" />
// or of anything, given its text to search in and, when that is not all there
// is to show, how to draw a row and the chosen one (member-select.ts):
//   <app-search-select [formControl]="member" [options]="members()" [text]="nameOf" [key]="idOf">
//       <ng-template #row let-member let-term="term">...</ng-template>
//       <ng-template #chosen let-member>...</ng-template>
//   </app-search-select>
// A list the server searches (race-select.ts) has keepAll, and gives its
// [options] in answer to (searched).
@Component({
    selector: 'app-search-select',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Highlight, NgTemplateOutlet],
    providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SearchSelect), multi: true }],
    host: {
        'class': 'ui-select-container select2 select2-container',
        'theme': 'select2',
        '[class.select2-container-active]': 'open()',
        '[class.select2-dropdown-open]': 'open()',
        '[class.open]': 'open()',
        '[class.direction-up]': 'open() && upwards()',
        '[class.select2-container-disabled]': 'disabled()',
        '[class.select2-allowclear]': 'clearable() && value() !== null',
        '(document:click)': 'clickedAnywhere($event)',
        '(keydown)': 'pressed($event)'
    },
    template: `
        <a class="select2-choice ui-select-match" href="" role="button" aria-haspopup="listbox" [attr.aria-expanded]="open()"
            [class.select2-default]="value() === null" [attr.aria-label]="(label() || placeholder()) + ': ' + (chosenText() || 'none')"
            [style.outline]="byMouse() ? 'none' : null" (mousedown)="byMouse.set(true)" (blur)="byMouse.set(false)" (click)="toggle($event)">
            <span class="select2-chosen">
                @if (value() === null) {{{ placeholder() }}}
                @else if (chosen(); as template) {<ng-container [ngTemplateOutlet]="template" [ngTemplateOutletContext]="{ $implicit: value() }" />}
                @else {{{ chosenText() }}}
            </span>
            @if (clearable() && value() !== null) {<abbr class="select2-search-choice-close" title="Clear" (click)="clear($event)"></abbr>}
            <span class="select2-arrow ui-select-toggle"><b></b></span>
        </a>
        <div #drop class="ui-select-dropdown select2-drop select2-with-searchbox select2-drop-active" [class.select2-display-none]="!open()"
            [style.position]="open() && upwards() ? 'absolute' : null" [style.top.px]="open() && upwards() ? -upwards() : null">
            <div class="select2-search" [style.display]="searchable() ? null : 'none'">
                <input #search type="text" class="ui-select-search select2-input" autocomplete="off" autocapitalize="off" spellcheck="false"
                    role="combobox" aria-autocomplete="list" [attr.aria-expanded]="open()" [attr.aria-controls]="id" [attr.aria-label]="label() || placeholder()"
                    [attr.aria-activedescendant]="open() && shown().length ? id + '-' + active() : null"
                    (input)="type(search.value)">
            </div>
            <ul class="ui-select-choices ui-select-choices-content select2-results">
                <li class="ui-select-choices-group">
                    <ul role="listbox" class="select2-result-single" [id]="id">
                        @if (open()) {
                            @for (option of shown(); track key()(option); let i = $index) {
                                <li role="option" class="ui-select-choices-row" [id]="id + '-' + i" [class.select2-highlighted]="i === active()"
                                    [attr.aria-selected]="isChosen(option)" (mouseenter)="active.set(i)" (click)="pick(option)">
                                    <div class="select2-result-label ui-select-choices-row-inner">
                                        @if (row(); as template) {<ng-container [ngTemplateOutlet]="template" [ngTemplateOutletContext]="{ $implicit: option, term: term() }" />}
                                        @else {<div><app-highlight [text]="text()(option)" [term]="term()" /></div>}
                                    </div>
                                </li>
                            }
                        }
                    </ul>
                </li>
            </ul>
        </div>
    `,
    styleUrl: './search-select.scss'
})
export class SearchSelect<T> implements ControlValueAccessor, OnDestroy {
    readonly options = input.required<readonly T[]>();
    readonly text = input<(option: T) => string>(String);
    // What a search finds, where that is not the text shown
    readonly matches = input<(option: T, term: string) => boolean>((option, term) => this.text()(option).toLowerCase().includes(term));
    // What makes two options the same one: an id, for things from the server
    readonly key = input<(option: T) => unknown>(option => option);
    readonly placeholder = input('');
    readonly label = input('');
    // Typing marks the matches but keeps the whole list, as some of the
    // AngularJS lists do (those with no "| filter")
    readonly keepAll = input(false, { transform: booleanAttribute });
    // Nothing to type in, for a short list (search-enabled="false")
    readonly searchable = input(true);
    // At most this many, of a long list: typing finds the others (limitTo)
    readonly limit = input(Infinity);
    // At the end of the page while open: a dialog cuts off what sticks out of it
    readonly appendToBody = input(false, { transform: booleanAttribute });
    // An "x" to choose nothing (allow-clear)
    readonly clearable = input(false, { transform: booleanAttribute });
    // What is searched for: "" when the list opens, then once typing pauses
    readonly searched = output<string>();
    // Chosen by the visitor (not set by the form)
    readonly picked = output<T>();

    protected readonly row = contentChild<TemplateRef<unknown>>('row');
    protected readonly chosen = contentChild<TemplateRef<unknown>>('chosen');

    protected readonly id = 'search-select-' + ids++;
    protected readonly value = signal<T | null>(null);
    protected readonly chosenText = computed(() => {
        const value = this.value();
        return value === null ? '' : this.text()(value);
    });
    protected readonly disabled = signal(false);
    protected readonly open = signal(false);
    // Focused by a click: not outlined, as it is from the keyboard
    protected readonly byMouse = signal(false);
    protected readonly term = signal('');
    protected readonly active = signal(0);
    // The height of the list when it opens above, for want of room below
    protected readonly upwards = signal(0);
    protected readonly shown = computed(() => {
        const term = this.term().toLowerCase();
        const found = this.keepAll() || !term ? this.options() : this.options().filter(option => this.matches()(option, term));
        return found.length > this.limit() ? found.slice(0, this.limit()) : found;
    });

    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly injector = inject(Injector);
    private readonly search = viewChild.required<ElementRef<HTMLInputElement>>('search');
    private readonly drop = viewChild.required<ElementRef<HTMLElement>>('drop');
    private searching?: ReturnType<typeof setTimeout>;
    // Keeps the place of a list that is at the end of the page
    private standIn: { element: HTMLElement; width: string } | null = null;
    private changed: (value: T | null) => void = () => {};
    private touched: () => void = () => {};

    writeValue(value: T | null): void { this.value.set(value ?? null); }
    registerOnChange(changed: (value: T | null) => void): void { this.changed = changed; }
    registerOnTouched(touched: () => void): void { this.touched = touched; }
    setDisabledState(disabled: boolean): void { this.disabled.set(disabled); }

    ngOnDestroy(): void {
        clearTimeout(this.searching);
        this.moveBack();
    }

    protected isChosen(option: T): boolean {
        const value = this.value();
        return value !== null && this.key()(option) === this.key()(value);
    }

    protected toggle(event: Event): void {
        event.preventDefault();
        if (this.disabled()) return;
        if (this.open()) return this.shut(true);
        this.search().nativeElement.value = '';
        this.term.set('');
        this.searched.emit('');
        this.active.set(Math.max(0, this.shown().findIndex(option => this.isChosen(option))));
        this.upwards.set(0);
        this.open.set(true);
        if (this.appendToBody()) this.moveToBody();
        // Once it is on screen: a hidden field takes no focus
        afterNextRender(() => {
            this.scrollToActive();
            this.chooseSide();
            if (this.searchable()) this.search().nativeElement.focus();
        }, { injector: this.injector });
    }

    protected type(text: string): void {
        this.term.set(text.trim());
        this.active.set(0);
        // A shorter list may fit below, or must stay next to the field
        afterNextRender(() => this.chooseSide(), { injector: this.injector });
        clearTimeout(this.searching);
        this.searching = setTimeout(() => this.searched.emit(this.term()), SEARCH_DELAY_MS);
    }

    protected pick(option: T, keyboard = false): void {
        this.value.set(option);
        this.changed(option);
        this.picked.emit(option);
        this.byMouse.set(!keyboard);
        this.shut(true);
    }

    protected clear(event: Event): void {
        event.preventDefault();
        event.stopPropagation(); // (the list stays shut)
        this.value.set(null);
        this.changed(null);
        if (this.open()) this.shut(true);
    }

    protected pressed(event: KeyboardEvent): void {
        if (!this.open()) {
            if (this.clearable() && this.value() !== null && (event.key === 'Delete' || event.key === 'Backspace')) this.clear(event);
            return;
        }
        const last = this.shown().length - 1;
        switch (event.key) {
            case 'ArrowDown': this.active.update(i => Math.min(i + 1, last)); break;
            case 'ArrowUp': this.active.update(i => Math.max(i - 1, 0)); break;
            case 'Enter': if (this.active() <= last) this.pick(this.shown()[this.active()], true); break;
            case 'Escape': this.shut(true); break;
            case 'Tab': this.shut(true); return; // (and on to the next field)
            default: return;
        }
        // Escape closes the list, not the dialog around it
        event.preventDefault();
        event.stopPropagation();
        if (this.open()) afterNextRender(() => this.scrollToActive(), { injector: this.injector });
    }

    protected clickedAnywhere(event: Event): void {
        if (this.open() && !this.element.nativeElement.contains(event.target as Node)) this.shut(false);
    }

    // Below, or above for want of room
    private chooseSide(): void {
        if (!this.open()) return;
        const { bottom } = this.element.nativeElement.getBoundingClientRect();
        const { height } = this.drop().nativeElement.getBoundingClientRect();
        this.upwards.set(bottom + height > document.documentElement.clientHeight ? height : 0);
    }

    // Inside the list only: scrollIntoView() would move the page too
    private scrollToActive(): void {
        const row = this.element.nativeElement.querySelector<HTMLElement>('.select2-highlighted');
        const list = this.element.nativeElement.querySelector<HTMLElement>('.select2-results');
        if (!row || !list) return;
        const above = list.getBoundingClientRect().top - row.getBoundingClientRect().top;
        const below = row.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom;
        if (above > 0) list.scrollTop -= above;
        else if (below > 0) list.scrollTop += below;
    }

    private moveToBody(): void {
        const element = this.element.nativeElement;
        const at = element.getBoundingClientRect();
        const placeholder = document.createElement('div');
        placeholder.className = 'ui-select-placeholder';
        placeholder.style.cssText = 'width: ' + at.width + 'px; height: ' + at.height + 'px';
        this.standIn = { element: placeholder, width: element.style.width };
        element.after(placeholder);
        document.body.append(element);
        Object.assign(element.style, {
            position: 'absolute', left: at.left + window.scrollX + 'px', top: at.top + window.scrollY + 'px', width: at.width + 'px'
        });
        // Moving it lost the focus: an Escape before the search field has it
        // would close the dialog around the list
        element.querySelector<HTMLElement>('.select2-choice')?.focus({ preventScroll: true });
    }

    private moveBack(): void {
        if (!this.standIn) return;
        const { element: placeholder, width } = this.standIn;
        this.standIn = null;
        const element = this.element.nativeElement;
        Object.assign(element.style, { position: '', left: '', top: '', width });
        placeholder.replaceWith(element);
    }

    private shut(focus: boolean): void {
        clearTimeout(this.searching);
        this.open.set(false);
        this.moveBack();
        this.touched();
        if (focus) this.element.nativeElement.querySelector<HTMLElement>('.select2-choice')?.focus();
    }
}
