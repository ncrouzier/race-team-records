import { ChangeDetectionStrategy, Component, ElementRef, computed, input, model, signal, viewChild } from '@angular/core';
import { MIN_SIZE, Size, Square, firstSquare, inside, sidesOf } from './thumbnail';

const percent = (fraction: number) => fraction * 100 + '%';

// The photo with a square to drag, and the round pictures it makes.
//   <app-thumbnail-cropper [src]="photo" [(square)]="square" />
@Component({
    selector: 'app-thumbnail-cropper',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="tcrop">
            <div class="tcrop-stage">
                <!-- Sized by the photo itself, so that the square's place is always the picture's -->
                <div class="tcrop-frame">
                    <img #image class="tcrop-img" [src]="src()" alt="" draggable="false" (load)="loaded(image)" (error)="failed.set(true)">
                    @for (shade of shades(); track $index) {
                        <span class="tcrop-shade" [style.left]="shade.left" [style.top]="shade.top" [style.right]="shade.right" [style.bottom]="shade.bottom"
                            [style.width]="shade.width" [style.height]="shade.height"></span>
                    }
                    @if (box(); as box) {
                        <div class="tcrop-box" title="Drag to move" [style.left]="box.left" [style.top]="box.top" [style.width]="box.width" [style.height]="box.height"
                            (pointerdown)="grab($event)" (pointermove)="drag($event)" (pointerup)="grabbed = null" (pointercancel)="grabbed = null">
                            <span #handle class="tcrop-handle" title="Drag to resize"></span>
                        </div>
                    }
                </div>
                @if (failed()) {<div class="tcrop-message tcrop-error"><i class="fa fa-exclamation-triangle"></i> The photo could not be loaded.</div>}
                @else if (!photo()) {<div class="tcrop-message"><i class="fa fa-spinner fa-spin"></i> Loading the photo…</div>}
            </div>
            @if (photo()) {
                <div class="tcrop-side">
                    <div class="tcrop-label">Preview</div>
                    <div class="tcrop-previews">
                        @for (preview of previews(); track preview.px) {
                            <span class="tcrop-preview" [style.width.px]="preview.px" [style.height.px]="preview.px" [style.background-image]="preview.image"
                                [style.background-size]="preview.size" [style.background-position]="preview.position"></span>
                        }
                    </div>
                    <label class="tcrop-label" for="tcropSize">Size</label>
                    <input #size id="tcropSize" type="range" [min]="min" max="1" step="0.01" [value]="square()?.size" (input)="move({ size: size.valueAsNumber })">
                    <p class="tcrop-hint">Drag the square to move it, and its corner (or the slider) to resize it.
                        Keep the face in the middle with a little room around it.</p>
                </div>
            }
        </div>
    `,
    styleUrl: './thumbnail-cropper.scss'
})
export class ThumbnailCropper {
    readonly src = input.required<string>();
    // Null until the photo is there, when nobody has one yet
    readonly square = model<Square | null>(null);

    protected readonly photo = signal<Size | null>(null);
    protected readonly failed = signal(false);
    protected readonly min = MIN_SIZE;
    protected grabbed: { x: number; y: number; from: Square; resize: boolean } | null = null;
    private readonly image = viewChild.required<ElementRef<HTMLImageElement>>('image');
    private readonly handle = viewChild<ElementRef<HTMLElement>>('handle');

    // As fractions of the photo as it is shown, whatever its size there
    private readonly place = computed(() => {
        const photo = this.photo(), square = this.square();
        return photo && square ? { ...square, ...sidesOf(square, photo) } : null;
    });
    protected readonly box = computed(() => {
        const place = this.place();
        return place && { left: percent(place.left), top: percent(place.top), width: percent(place.width), height: percent(place.height) };
    });
    // What is outside the square, dimmed: above, under, and on each side
    protected readonly shades = computed<Partial<Record<'left' | 'top' | 'right' | 'bottom' | 'width' | 'height', string>>[]>(() => {
        const place = this.place(), box = this.box();
        if (!place || !box) return [];
        const bottom = percent(place.top + place.height), right = percent(place.left + place.width);
        return [
            { left: '0', top: '0', width: '100%', height: box.top }, { left: '0', top: bottom, width: '100%', bottom: '0' },
            { left: '0', top: box.top, width: box.left, height: box.height }, { left: right, top: box.top, right: '0', height: box.height }
        ];
    });
    // The photo behind a round hole, scaled and shifted until the square fills it
    protected readonly previews = computed(() => {
        const place = this.place();
        return place ? [112, 52, 30].map(px => {
            const width = px / place.width, height = px / place.height;
            return {
                px, image: 'url("' + this.src().replace(/"/g, '%22') + '")', size: width + 'px ' + height + 'px',
                position: -place.left * width + 'px ' + -place.top * height + 'px'
            };
        }) : [];
    });

    protected loaded({ naturalWidth: width, naturalHeight: height }: HTMLImageElement): void {
        this.photo.set({ width, height });
        this.square.set(inside(this.square() ?? firstSquare({ width, height }), { width, height }));
    }

    protected move(change: Partial<Square>): void { this.square.set(inside({ ...this.square()!, ...change }, this.photo()!)); }

    protected grab(event: PointerEvent): void {
        event.preventDefault();
        this.grabbed = { x: event.clientX, y: event.clientY, from: this.square()!, resize: event.target === this.handle()?.nativeElement };
        try {
            (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
        } catch { /* (a pointer that is already up) */ }
    }

    protected drag({ clientX, clientY }: PointerEvent): void {
        if (!this.grabbed) return;
        const { x, y, from, resize } = this.grabbed, { clientWidth: width, clientHeight: height } = this.image().nativeElement;
        this.move(resize ? { size: from.size + Math.max(clientX - x, clientY - y) / Math.min(width, height) } :
            { left: from.left + (clientX - x) / width, top: from.top + (clientY - y) / height });
    }
}
