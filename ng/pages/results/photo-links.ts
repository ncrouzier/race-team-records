import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, signal } from '@angular/core';
import { PhotoLink } from '../../shared/result';

// The photo albums of a race: one is a link, several are a menu
@Component({
    selector: 'app-photo-links',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { 'style': 'display: contents', '(document:click)': 'clickedAnywhere($event)', '(keydown.escape)': 'open.set(false)' },
    template: `
        @if (albums().length === 1) {
            <a class="rd-meta-item rd-photo-link" [href]="albums()[0].url" target="_blank" rel="noopener">
                <i class="fa fa-camera"></i> <span class="rd-photo-text">{{ albums()[0].label || 'Photos' }}</span>
            </a>
        } @else if (albums().length) {
            <span class="rd-meta-item dropdown" [class.show]="open()">
                <a class="rd-photo-link hoverhand" href="" role="button" aria-haspopup="true" [attr.aria-expanded]="open()" (click)="toggle($event)" (mousedown)="$event.preventDefault()">
                    <i class="fa fa-camera"></i> <span class="rd-photo-text">Photos ({{ albums().length }})</span>
                    <span class="caret"></span>
                </a>
                <ul class="dropdown-menu">
                    @for (album of albums(); track $index) {
                        <li><a class="dropdown-item" [href]="album.url" target="_blank" rel="noopener">{{ album.label || 'Album ' + ($index + 1) }}</a></li>
                    }
                </ul>
            </span>
        }
    `
})
export class PhotoLinks {
    readonly links = input<readonly PhotoLink[]>();
    // (the race form can leave empty ones)
    protected readonly albums = computed(() => (this.links() ?? []).filter(({ url }) => url?.trim()));
    protected readonly open = signal(false);
    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

    protected toggle(event: Event): void {
        event.preventDefault();
        this.open.update(open => !open);
    }
    protected clickedAnywhere(event: Event): void {
        const button = this.element.nativeElement.querySelector('.rd-photo-link');
        if (!button?.contains(event.target as Node)) this.open.set(false);
    }
}
