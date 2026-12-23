import {
    ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, model, signal, viewChild
} from '@angular/core';

let ids = 0;

// A searchable list to pick several from, each shown as a tag with an "x": the
// markup and classes of ui-select's "select2" theme, like search-select.ts.
//   <app-multi-select [(chosen)]="members" [options]="everyone()" [text]="nameOf" [key]="idOf" placeholder="Tag members..." />
@Component({
    selector: 'app-multi-select',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        'class': 'ui-select-container ui-select-multiple select2 select2-container select2-container-multi',
        'theme': 'select2',
        '[class.select2-container-active]': 'open()',
        '[class.select2-dropdown-open]': 'open()',
        '[class.open]': 'open()',
        '[class.direction-up]': 'open() && upwards()',
        '(document:click)': 'clickedAnywhere($event)'
    },
    template: `
        <ul #choices class="select2-choices"><span class="ui-select-match">@for (one of chosen(); track key()(one); let i = $index) {<li class="ui-select-match-item select2-search-choice"
                [class.select2-search-choice-focus]="marked() === i"><span>{{ text()(one) }}</span> <a href="" role="button" class="ui-select-match-close select2-search-choice-close"
                tabindex="-1" [attr.aria-label]="'Remove ' + text()(one)" (click)="$event.preventDefault(); $event.stopPropagation(); remove(i)"></a></li>}</span>
            <li class="select2-search-field">
                <input #search type="text" class="select2-input ui-select-search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                    role="combobox" aria-autocomplete="list" [attr.aria-expanded]="open()" [attr.aria-controls]="id" [attr.aria-label]="label() || placeholder()"
                    [attr.aria-activedescendant]="open() && shown().length ? id + '-' + active() : null"
                    [placeholder]="chosen().length ? '' : placeholder()" (click)="show()" (input)="type(search.value)" (keydown)="pressed($event)">
            </li>
        </ul>
        <div #drop class="ui-select-dropdown select2-drop select2-with-searchbox select2-drop-active" [class.select2-display-none]="!open()"
            [style.position]="open() && upwards() ? 'absolute' : null" [style.top.px]="open() && upwards() ? -upwards() : null">
            <ul class="ui-select-choices ui-select-choices-content select2-results">
                <li class="ui-select-choices-group">
                    <ul role="listbox" class="select2-result-single" [id]="id">
                        @if (open()) {
                            @for (option of shown(); track key()(option); let i = $index) {
                                <li role="option" class="ui-select-choices-row" [id]="id + '-' + i" [class.select2-highlighted]="i === active()"
                                    aria-selected="false" (mouseenter)="active.set(i)" (click)="pick(option)">
                                    <div class="select2-result-label ui-select-choices-row-inner">{{ text()(option) }}</div>
                                </li>
                            }
                        }
                    </ul>
                </li>
            </ul>
        </div>
    `
})
export class MultiSelect<T> {
    readonly chosen = model.required<readonly T[]>();
    readonly options = input.required<readonly T[]>();
    readonly text = input<(option: T) => string>(String);
    // What makes two options the same one: an id, for things from the server
    readonly key = input<(option: T) => unknown>(option => option);
    readonly placeholder = input('');
    readonly label = input('');

    protected readonly id = 'multi-select-' + ids++;
    protected readonly open = signal(false);
    protected readonly term = signal('');
    protected readonly active = signal(0);
    // The tag the arrow keys are on: Backspace and Delete remove it
    protected readonly marked = signal(-1);
    // The height of the list when it opens above, for want of room below
    protected readonly upwards = signal(0);
    protected readonly shown = computed(() => {
        const term = this.term().toLowerCase(), taken = new Set(this.chosen().map(this.key()));
        return this.options().filter(option => !taken.has(this.key()(option)) && this.text()(option).toLowerCase().includes(term));
    });

    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly injector = inject(Injector);
    private readonly choices = viewChild.required<ElementRef<HTMLElement>>('choices');
    private readonly search = viewChild.required<ElementRef<HTMLInputElement>>('search');
    private readonly drop = viewChild.required<ElementRef<HTMLElement>>('drop');

    constructor() {
        effect(() => {
            this.chosen();
            afterNextRender(() => this.fitSearch(), { injector: this.injector });
        });
    }

    protected show(): void {
        this.marked.set(-1);
        if (this.open()) return;
        this.active.set(0);
        this.upwards.set(0);
        this.open.set(true);
        this.afterDrawing(() => this.chooseSide());
    }

    protected type(text: string): void {
        this.show();
        this.term.set(text.trim());
        this.active.set(0);
        this.afterDrawing(() => this.chooseSide());
    }

    protected pick(option: T): void {
        this.chosen.update(chosen => [...chosen, option]);
        this.shut();
        this.search().nativeElement.focus();
    }

    protected remove(index: number): void {
        this.chosen.update(chosen => chosen.filter((_, i) => i !== index));
        this.marked.set(-1);
        if (this.open()) this.afterDrawing(() => this.chooseSide());
    }

    protected pressed(event: KeyboardEvent): void {
        if (['ArrowLeft', 'ArrowRight', 'Backspace', 'Delete'].includes(event.key)) return this.alongTags(event);
        const option = this.shown()[this.active()];
        if (!this.open()) {
            if (!['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) return;
            this.show();
        } else {
            switch (event.key) {
                case 'ArrowDown': this.active.update(i => Math.min(i + 1, this.shown().length - 1)); break;
                case 'ArrowUp': this.active.update(i => Math.max(i - 1, 0)); break;
                case 'Enter': if (option) this.pick(option); break;
                case 'Escape': this.shut(); break;
                case 'Tab': this.shut(); return; // (and on to the next field)
                default: return;
            }
        }
        // Escape closes the list, not a dialog around it
        event.preventDefault();
        event.stopPropagation();
        this.afterDrawing(() => this.scrollToActive());
    }

    // With nothing typed: from tag to tag, and Backspace on one removes it
    private alongTags(event: KeyboardEvent): void {
        const last = this.chosen().length - 1, at = this.marked();
        if (this.search().nativeElement.value || last < 0) return;
        event.preventDefault();
        this.shut();
        switch (event.key) {
            case 'ArrowLeft': this.marked.set(at < 0 ? last : Math.max(0, at - 1)); break;
            case 'ArrowRight': if (at < 0 || at === last) this.show(); else this.marked.set(at + 1); break;
            default:
                if (at >= 0) {
                    this.remove(at);
                    this.marked.set(Math.min(last - 1, event.key === 'Delete' ? at : Math.max(0, at - 1)));
                } else if (event.key === 'Backspace') this.marked.set(last);
        }
    }

    protected clickedAnywhere(event: Event): void {
        if (this.element.nativeElement.contains(event.target as Node)) return;
        this.marked.set(-1);
        if (this.open()) this.shut();
    }

    private shut(): void {
        this.search().nativeElement.value = '';
        this.term.set('');
        this.open.set(false);
    }

    private afterDrawing(action: () => void): void {
        afterNextRender(action, { injector: this.injector });
    }

    // Below, or above for want of room
    private chooseSide(): void {
        if (!this.open()) return;
        const { bottom } = this.element.nativeElement.getBoundingClientRect();
        const { height } = this.drop().nativeElement.getBoundingClientRect();
        this.upwards.set(bottom + height > document.documentElement.clientHeight ? height : 0);
    }

    private scrollToActive(): void {
        const row = this.element.nativeElement.querySelector<HTMLElement>('.select2-highlighted');
        const list = this.element.nativeElement.querySelector<HTMLElement>('.select2-results');
        if (!row || !list) return;
        const above = list.getBoundingClientRect().top - row.getBoundingClientRect().top;
        const below = row.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom;
        if (above > 0) list.scrollTop -= above;
        else if (below > 0) list.scrollTop += below;
    }

    // The field takes what the tags leave of the line, or a line of its own
    private fitSearch(): void {
        const field = this.search().nativeElement, room = this.choices().nativeElement.clientWidth;
        field.style.width = '10px';
        const left = room - field.offsetLeft - 10;
        field.style.width = (left < 50 ? room : left) + 'px';
    }
}
