import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Paging } from '../../shared/paging';

// « 1 / 3 », under a short list
@Component({
    selector: 'app-feed-pager',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `@if (paging().last() > 1) {<div class="feed-pagination">
        <ul class="pagination pagination-sm">
            <li [class.disabled]="paging().page() === 1">
                <a href="" aria-label="Previous page" (click)="go($event, -1)">&laquo;</a>
            </li>
            <li class="active"><a>{{ paging().page() }} / {{ paging().last() }}</a></li>
            <li [class.disabled]="paging().page() === paging().last()">
                <a href="" aria-label="Next page" (click)="go($event, 1)">&raquo;</a>
            </li>
        </ul>
    </div>}`
})
export class FeedPager {
    readonly paging = input.required<Paging<unknown>>();

    protected go(event: Event, pages: number): void {
        event.preventDefault();
        this.paging().go(this.paging().page() + pages);
    }
}
