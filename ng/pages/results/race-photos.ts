import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, signal } from '@angular/core';
import { PhotoLink } from '../../shared/result';
import { Tooltip } from '../../shared/tooltip';

// The photo albums of a race in a list: a camera, a link or a menu (racePhotos)
@Component({
    selector: 'race-photos',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Tooltip],
    host: { '(click)': '$event.stopPropagation()', '(document:click)': 'clickedAnywhere($event)', '(document:keydown.escape)': 'open.set(false)' },
    template: `
        @if (albums().length === 1) {<span style="margin-left: 5px;"><a [href]="albums()[0].url" target="_blank" class="hoverhand" [appTooltip]="albums()[0].label || 'Photos'"><i class="fa fa-camera race-photos-icon"></i></a></span>}
        @else if (albums().length) {<span style="margin-left: 5px; display: inline-block;" class="dropdown" [class.show]="open()"><a class="hoverhand dropdown-toggle" role="button" aria-haspopup="true" [attr.aria-expanded]="open()"
            (click)="open.set(!open())" appTooltip="Race Photos"><i class="fa fa-camera race-photos-icon"></i><span class="caret" style="margin-left: 2px;"></span></a><ul class="dropdown-menu">
            @for (album of albums(); track $index) {<li><a class="dropdown-item" [href]="album.url" target="_blank" (click)="open.set(false)"><i class="fa fa-external-link"></i> {{ album.label || 'Photos' }}</a></li>}
        </ul></span>}
    `,
    styleUrl: './race-photos.scss'
})
export class RacePhotos {
    readonly links = input<readonly PhotoLink[]>();
    protected readonly albums = computed(() => (this.links() ?? []).filter(({ url }) => url?.trim()));
    protected readonly open = signal(false);
    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

    protected clickedAnywhere(event: Event): void {
        if (!this.element.nativeElement.contains(event.target as Node)) this.open.set(false);
    }
}
