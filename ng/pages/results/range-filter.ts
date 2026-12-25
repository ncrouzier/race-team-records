import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, afterRenderEffect, inject, input, output, viewChild } from '@angular/core';
import { library } from '../../shared/lazy-load';
import { SITE } from '../../site/site';
import { Range, Span, limited } from './filters';

interface Slider {
    get(): number[];
    set(values: number[]): void;
    updateOptions(options: object): void;
    on(event: string, callback: (values: number[]) => void): void;
    destroy(): void;
}
const slidersOf = () => (window as unknown as { noUiSlider: { create(element: HTMLElement, options: object): Slider } }).noUiSlider;
const tenths = (value: number): number => Math.round(value * 10) / 10;

// Between two numbers, typed or slid. An end at that of the range is no limit.
@Component({
    selector: 'div[appRangeFilter]',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'distance-slider-container' },
    template: `
        <div class="distance-range-display">
            <div class="distance-input-group">
                <label class="distance-label" [attr.for]="id + '-min'">
                    <i class="fa fa-circle" style="color: #4fc3f7;"></i> Min:
                </label>
                <input #min type="number" class="distance-input" [id]="id + '-min'" min="0" [step]="step()" [placeholder]="range().min" (input)="type(min)" (blur)="leave()">
                <span class="distance-unit">{{ unit() }}</span>
            </div>
            <div class="distance-input-group">
                <label class="distance-label" [attr.for]="id + '-max'">
                    <i class="fa fa-circle" style="color: #006687;"></i> Max:
                </label>
                <input #max type="number" class="distance-input" [id]="id + '-max'" min="0" [step]="step()" [placeholder]="range().max" (input)="type(max)" (blur)="leave()">
                <span class="distance-unit">{{ unit() }}</span>
            </div>
        </div>
        <div class="nouislider-container">
            <div #slider class="range-slider"></div>
        </div>
    `,
    styleUrl: './range-filter.scss'
})
export class RangeFilter implements OnDestroy {
    readonly name = input.required<string>();
    readonly range = input.required<Range>();
    readonly span = input.required<Span>();
    readonly unit = input.required<string>();
    readonly step = input(0.1);
    readonly changed = output<Span>();
    // By typing, or once the handle is let go: as "5-10"
    readonly typed = output<string>();
    readonly slid = output<string>();

    protected readonly id = 'range-' + Math.random().toString(36).slice(2);
    private readonly site = inject(SITE);
    private readonly from = viewChild.required<ElementRef<HTMLInputElement>>('min');
    private readonly to = viewChild.required<ElementRef<HTMLInputElement>>('max');
    private readonly track = viewChild.required<ElementRef<HTMLElement>>('slider');
    private slider: Slider | null = null;
    private drawn: Range | null = null;
    private gone = false;
    // Being typed in: left as it is meanwhile
    private typing: HTMLInputElement | null = null;

    constructor() {
        afterRenderEffect(() => this.show(this.range(), this.span()));
        library('nouislider').then(() => this.draw(), error => this.site.reportError(error));
    }

    ngOnDestroy(): void {
        this.gone = true;
        this.slider?.destroy();
    }

    protected type(field: HTMLInputElement): void {
        this.typing = field;
        const value = field.valueAsNumber, { min, max } = this.span(), isMin = field === this.from().nativeElement;
        // (not a number yet, or the first digit of one)
        if (Number.isNaN(value) || !isMin && value < (min ?? this.range().min)) return;
        const span = limited(isMin ? { min: value, max } : { min, max: value }, this.range());
        this.changed.emit(span);
        this.typed.emit(this.text(span));
    }
    protected leave(): void {
        this.typing = null;
        this.show(this.range(), this.span());
    }

    private show(range: Range, span: Span): void {
        const values = this.values(range, span);
        [this.from(), this.to()].forEach(({ nativeElement: field }, i) => {
            if (field !== this.typing && field.value !== String(values[i])) field.value = String(values[i]);
        });
        if (!this.slider) return;
        if (range.min !== this.drawn?.min || range.max !== this.drawn.max) this.slider.updateOptions({ range });
        this.drawn = range;
        // Not told where it already is: each set() starts an animation, and the
        // handle doesn't follow the mouse until that ends, 0.3 seconds later
        const now = this.slider.get();
        if (values.some((value, i) => tenths(value) !== now[i])) this.slider.set(values);
    }

    private draw(): void {
        if (this.gone) return;
        const range = this.drawn = this.range();
        this.slider = slidersOf().create(this.track().nativeElement, {
            start: this.values(range, this.span()), connect: true, range, step: this.step(), format: { to: tenths, from: tenths },
            handleAttributes: [{ 'aria-label': this.name() + ', from' }, { 'aria-label': this.name() + ', to' }]
        });
        // (these two only when the visitor moves it, not after set())
        this.slider.on('slide', ([min, max]) => {
            this.typing = null;
            this.changed.emit(limited({ min, max }, this.range()));
        });
        this.slider.on('change', values => this.slid.emit(values.join('-')));
    }

    private values(range: Range, { min, max }: Span): number[] { return [min ?? range.min, max ?? range.max]; }
    private text(span: Span): string { return this.values(this.range(), span).join('-'); }
}
