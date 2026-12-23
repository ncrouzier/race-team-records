import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

// Under a list the server gives a page at a time
//   <app-pager [page]="page()" [pages]="pages()" (go)="goTo($event)" />
@Component({
    selector: 'app-pager',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (pages() > 1) {
            <div class="activity-log-pager">
                <div>Page {{ page() }} of {{ pages() }}</div>
                <div>
                    <button class="mcrrc-btn" [disabled]="page() <= 1" (click)="go.emit(page() - 1)">
                        <i class="fa fa-chevron-left"></i> Previous
                    </button>
                    <button class="mcrrc-btn" [disabled]="page() >= pages()" (click)="go.emit(page() + 1)">
                        Next <i class="fa fa-chevron-right"></i>
                    </button>
                </div>
            </div>
        }
    `
})
export class Pager {
    readonly page = input.required<number>();
    readonly pages = input.required<number>();
    readonly go = output<number>();
}
