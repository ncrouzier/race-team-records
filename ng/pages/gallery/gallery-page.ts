import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
    selector: 'app-gallery-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<div class="jumbotron"><h2 class="center">Coming (back) "soon"</h2></div>`
})
export class GalleryPage {}
