import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, model, signal } from '@angular/core';
import { OpenList } from './open-list';
import { Distance, OTHER, distanceRows, isOption } from './submit';

// The distance and surface of a race: a list with a search box, the most raced
// first. Its value is a race type's id, or OTHER.
//   <app-distance-picker [(chosen)]="racetypeId" [types]="types" [popular]="ids" />
@Component({
    selector: 'app-distance-picker',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="srf-dist">
            <button type="button" class="form-control srf-dist-toggle" id="distance" (click)="toggle()" (mousedown)="list.open() && $event.preventDefault()"
                aria-haspopup="listbox" [attr.aria-expanded]="list.open()">
                @if (chosen()) {
                    <span class="srf-dist-chosen">
                        {{ chosen() === OTHER ? 'Other' : type()?.name }}
                        @if (type()?.surface; as surface) {<span [class]="tag(surface)">{{ surface }}</span>}
                    </span>
                } @else {<span class="srf-placeholder">Select…</span>}
                <i class="fa fa-chevron-down srf-dist-caret"></i>
            </button>
            @if (list.open()) {
                <div class="srf-dist-panel">
                    <input #box type="text" class="form-control srf-dist-search" (input)="search.set(box.value); list.active.set(0)" (keydown)="press($event)" (blur)="list.closeSoon()"
                        placeholder="Search: half, 10k, mile…" autocomplete="off" spellcheck="false" aria-label="Search distances" aria-controls="distance-list">
                    <ul class="srf-picker-list srf-dist-list" id="distance-list" role="listbox">
                        @for (row of rows(); track row.key) {
                            @if (isOption(row)) {
                                <li [attr.data-n]="row.n" role="option" [attr.aria-selected]="row.id === chosen()" [class.is-active]="row.n === list.active()"
                                    [class.srf-dist-other]="row.id === OTHER" (mousedown)="$event.preventDefault(); pick(row.id)" (mouseenter)="list.active.set(row.n)">
                                    <span>{{ row.label }}</span>
                                    @if (row.surface) {<span [class]="tag(row.surface)">{{ row.surface }}</span>}
                                    @if (row.id === chosen()) {<i class="fa fa-check srf-dist-check"></i>}
                                </li>
                            } @else {
                                <li class="srf-dist-header" role="presentation" (mousedown)="$event.preventDefault()"><span>{{ row.label }}</span></li>
                            }
                        }
                    </ul>
                    @if (search().trim() && rows().length === 1) {
                        <div class="srf-picker-empty srf-dist-empty">No distance by that name: pick <strong>Other</strong> and describe it.</div>
                    }
                </div>
            }
        </div>
    `,
    styleUrl: './distance-picker.scss'
})
export class DistancePicker {
    readonly chosen = model.required<string>();
    readonly types = input.required<readonly Distance[]>();
    readonly popular = input.required<readonly string[]>();

    protected readonly OTHER = OTHER;
    protected readonly isOption = isOption;
    protected readonly search = signal('');
    protected readonly rows = computed(() => distanceRows(this.types(), this.popular(), this.search()));
    protected readonly type = computed(() => this.types().find(({ _id }) => _id === this.chosen()));
    protected readonly list = new OpenList(() => this.rows().filter(isOption).length, n => this.pick(this.rows().filter(isOption)[n].id), () => this.focus('#distance'));

    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly injector = inject(Injector);

    // 'open water' is srf-surface-open-water, for the tag's color
    protected tag(surface: string): string { return 'srf-surface srf-surface-' + surface.replace(/\s+/g, '-'); }

    protected toggle(): void {
        if (this.list.open()) return this.list.close();
        this.search.set('');
        this.list.show(this.rows().filter(isOption).find(({ id }) => id === this.chosen())?.n);
        this.focus('.srf-dist-search');
        this.reveal();
    }

    protected press(event: KeyboardEvent): void {
        this.list.press(event);
        this.reveal();
    }

    protected pick(id: string): void {
        this.list.close();
        this.chosen.set(id);
        // (the page has the field to describe another one)
        if (id !== OTHER) this.focus('#distance');
    }

    private focus(selector: string): void {
        afterNextRender(() => this.element.querySelector<HTMLElement>(selector)?.focus(), { injector: this.injector });
    }
    private reveal(): void {
        afterNextRender(() => this.element.querySelector('[data-n="' + this.list.active() + '"]')?.scrollIntoView({ block: 'nearest' }), { injector: this.injector });
    }
}
