import { Directive, signal } from '@angular/core';

// A row that lights up under the pointer (the site's ng-class="{hoverlistbg: hover}")
//   <li class="list-group-item" appHoverLit>
@Directive({
    selector: '[appHoverLit]', exportAs: 'lit', host: { '[class.hoverlistbg]': 'on()', '(mouseenter)': 'on.set(true)', '(mouseleave)': 'on.set(false)' }
})
export class HoverLit {
    readonly on = signal(false);
}
