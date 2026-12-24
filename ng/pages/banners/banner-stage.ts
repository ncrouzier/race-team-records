import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, model, signal } from '@angular/core';
import { Crop, Draft, clampCrop, sliderOf, widthAt, zoomTo } from './framing';

const PAD = 0.18; // dimmed context around the window, as a share of its width

// The banner editor's stage: the whole photo, dimmed outside the banner's
// window, with the real title badge and fade over the window. Drag the photo
// to move it, scroll or the slider to zoom, arrow keys to nudge (Shift: more).
@Component({
    selector: 'app-banner-stage',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { '(document:keydown)': 'pressed($event)' },
    template: `
        <div class="bstage-wrap">
            <div class="bstage" [class.is-title-hidden]="!showTitle()" [class.is-dragging]="dragging()"
                [style.width.px]="at().width + 2 * at().pad" [style.height.px]="at().height + 2 * at().pad"
                (pointerdown)="grab($event)" (pointermove)="drag($event)" (pointerup)="drop()" (pointercancel)="drop()" (wheel)="wheel($event, frame)">
                <img class="bstage-photo" [src]="draft().photoUrl" alt="" draggable="false"
                    [style.width.px]="draft().width * scale()" [style.height.px]="draft().height * scale()"
                    [style.left.px]="at().pad - crop().x * scale()" [style.top.px]="at().pad - crop().y * scale()">
                <div class="bstage-mask" [style.left.px]="at().pad" [style.top.px]="at().pad" [style.width.px]="at().width" [style.height.px]="at().height"></div>
                <!-- The banner's window: the photo shows through, with the fade and the
                     title badge exactly as on the site -->
                <div #frame class="bstage-window" [style.left.px]="at().pad" [style.top.px]="at().pad" [style.width.px]="at().width" [style.height.px]="at().height">
                    <!-- The banner is white where the photo ends (past the fade) -->
                    <div class="bstage-past" [style.width.px]="pastPhoto()"></div>
                    <img class="bstage-fade" src="/api/admin/banner-fade.svg" alt="" draggable="false" [style.height.px]="at().imageHeight">
                    <div class="banner-title banner-title-right">
                        <div class="banner-title-top">Montgomery County Road Runners</div>
                        <div class="banner-title-bottom">Racing Team</div>
                    </div>
                    <div class="bstage-wide-line" [style.top.px]="at().wideLine" [style.display]="mode() === 'wide' ? 'none' : null"><span>wide screens end here</span></div>
                </div>
            </div>
            <label class="bstage-zoom">
                <span class="bstage-label">Zoom</span>
                <input #slider type="range" min="0" max="1000" [value]="zoom()" (input)="slide(+slider.value)">
                <span class="bstage-zoom-value">{{ zoomLabel() }}</span>
            </label>
        </div>
    `,
    styleUrl: './banner-stage.scss'
})
export class BannerStage {
    readonly draft = input.required<Draft>();
    readonly crop = model.required<Crop>();
    readonly mode = input.required<'narrow' | 'wide'>();
    readonly showTitle = input(true);

    private readonly room = signal(900);
    // In screen pixels. The window shows the image's full height at this width
    // (narrow screen) or the top part of it (wide screen).
    protected readonly at = computed(() => {
        const { width, height, wideVisible } = this.draft().layout;
        const windowWidth = Math.round(Math.min(1100, this.room()) / (1 + 2 * PAD));
        const imageHeight = Math.round(windowWidth * height / width);
        const windowHeight = this.mode() === 'wide' ? Math.round(imageHeight * wideVisible) : imageHeight;
        return { width: windowWidth, height: windowHeight, imageHeight, pad: Math.round(windowWidth * PAD), wideLine: Math.round(windowHeight * wideVisible) };
    });
    // Screen pixels to one of the photo's
    protected readonly scale = computed(() => this.at().width / this.crop().width);
    protected readonly pastPhoto = computed(() => Math.max(0, this.at().width - (this.draft().width - this.crop().x) * this.scale()));
    protected readonly zoom = computed(() => sliderOf(this.draft(), this.crop()));
    protected readonly zoomLabel = computed(() => '×' + (this.draft().limits.maxWidth / this.crop().width).toFixed(2));

    private readonly held = signal<{ x: number; y: number; crop: Crop } | null>(null);
    protected readonly dragging = computed(() => !!this.held());

    constructor() {
        const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
        const resized = new ResizeObserver(() => { if (element.clientWidth) this.room.set(element.clientWidth); });
        resized.observe(element);
        inject(DestroyRef).onDestroy(() => resized.disconnect());
    }

    protected slide(value: number): void {
        const { width, height } = this.at();
        this.crop.set(zoomTo(this.draft(), this.crop(), widthAt(this.draft(), value), { x: 0.5, y: height / 2 / width }));
    }

    protected wheel(event: WheelEvent, frame: HTMLElement): void {
        event.preventDefault();
        const rect = frame.getBoundingClientRect(), { width } = this.at();
        this.crop.set(zoomTo(this.draft(), this.crop(), this.crop().width * Math.exp(event.deltaY * 0.0015),
            { x: (event.clientX - rect.left) / width, y: (event.clientY - rect.top) / width }));
    }

    protected grab(event: PointerEvent): void {
        this.held.set({ x: event.clientX, y: event.clientY, crop: this.crop() });
        try { (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); } catch { /* not a real pointer */ }
    }

    protected drag(event: PointerEvent): void {
        const held = this.held();
        if (!held) return;
        this.moveTo(held.crop.x - (event.clientX - held.x) / this.scale(), held.crop.y - (event.clientY - held.y) / this.scale());
    }

    protected drop(): void { this.held.set(null); }

    protected pressed(event: KeyboardEvent): void {
        if (/INPUT|TEXTAREA|SELECT/.test((event.target as HTMLElement).tagName)) return;
        const step = (event.shiftKey ? 40 : 8) / this.scale();
        const move = ({ ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] } as Record<string, number[]>)[event.key];
        if (!move) return;
        event.preventDefault();
        this.moveTo(this.crop().x + move[0], this.crop().y + move[1]);
    }

    private moveTo(x: number, y: number): void {
        this.crop.set(clampCrop(this.draft(), { x, y, width: this.crop().width }));
    }
}
