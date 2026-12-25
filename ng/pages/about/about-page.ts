import { ChangeDetectionStrategy, Component, Directive, ElementRef, computed, inject, output, signal } from '@angular/core';
import { SiteLink } from '../../site/site-link';
import { DISTANCES, LIFETIME, MAX_AGE, MIN_AGE, RULER, Sex, acrossOf, blendOf, lifetimeAt, nearest } from './age-factors';

// Where the pointer or finger is on a graph, in the graph's own units: null
// once the pointer has left
@Directive({
    selector: 'svg[appPointerX]',
    host: { '(mousemove)': 'move($event)', '(mouseleave)': 'appPointerX.emit(null)', '(touchstart)': 'touch($event)', '(touchmove)': 'touch($event)' }
})
export class PointerX {
    readonly appPointerX = output<number | null>();
    private readonly graph = inject<ElementRef<SVGSVGElement>>(ElementRef);

    protected touch(event: TouchEvent): void { if (event.touches[0]) this.move(event.touches[0]); }

    protected move({ clientX }: { clientX: number }): void {
        const graph = this.graph.nativeElement, box = graph.getBoundingClientRect(), view = graph.viewBox.baseVal;
        if (box.width) this.appPointerX.emit(view.x + (clientX - box.left) / box.width * view.width);
    }
}

// How age grading works
@Component({
    selector: 'app-about-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [PointerX, SiteLink],
    templateUrl: './about-page.html',
    styleUrl: './about-page.scss'
})
export class AboutPage {
    protected readonly lifetime = LIFETIME;
    protected readonly lifetimeAt = lifetimeAt;
    protected readonly nearest = nearest;
    protected readonly RULER = RULER;
    protected readonly MIN_AGE = MIN_AGE;
    protected readonly MAX_AGE = MAX_AGE;
    protected readonly between = DISTANCES.filter(distance => !distance.fitted);

    protected readonly life = signal<ReturnType<typeof lifetimeAt> | null>(null);

    // The runner to try it with
    protected readonly sex = signal<Sex>('male');
    protected readonly age = signal(50);
    protected readonly distance = signal('8k');
    protected readonly tryIt = computed(() => blendOf(this.sex(), this.age(), this.distance()));
    protected readonly across = computed(() => acrossOf(this.sex(), this.tryIt().age, this.distance()));
    // The distance under the pointer
    protected readonly hovered = signal<string | null>(null);
    protected readonly hover = computed(() => this.across().points.find(point => point.key === this.hovered()) ?? null);

    // (nothing to work out for a key distance)
    protected pick({ key, fitted }: { key: string; fitted: boolean }): void { if (!fitted) this.distance.set(key); }
    protected pickHovered(): void {
        const hover = this.hover();
        if (hover) this.pick(hover);
    }
}
