import { ChangeDetectionStrategy, Component, Signal, computed, input, linkedSignal } from '@angular/core';

// A long list, a page at a time (dir-paginate):
//   protected readonly paging = new Paging(this.jobs, 25);
//   @for (job of paging.rows(); track job._id) {...}
//   <app-pages [paging]="paging" />
export class Paging<T> {
    readonly last = computed(() => Math.max(1, Math.ceil(this.all().length / this.size)));
    // A search that leaves fewer pages goes to the last one
    readonly page = linkedSignal<number, number>({ source: () => this.last(), computation: (last, before) => Math.min(before?.value ?? 1, last) });
    readonly rows = computed(() => this.all().slice((this.page() - 1) * this.size, this.page() * this.size));

    constructor(private readonly all: Signal<readonly T[]>, private readonly size: number) {}

    go(page: number): void {
        if (page >= 1 && page <= this.last()) this.page.set(page);
    }
}

export type PageLink = number | '...';
const LINKS = 9;

// The numbers offered: at most nine, always with the first and the last
export function pageLinks(page: number, last: number): PageLink[] {
    if (last <= LINKS) return Array.from({ length: last }, (_, i) => i + 1);
    const half = Math.ceil(LINKS / 2);
    const atStart = page <= half, atEnd = !atStart && last - half < page;
    const from = atStart ? 0 : atEnd ? last - LINKS : page - half;
    return Array.from({ length: LINKS }, (_, i): PageLink => {
        if (i === 0) return 1;
        if (i === LINKS - 1) return last;
        if ((i === 1 && !atStart) || (i === LINKS - 2 && !atEnd)) return '...';
        return from + i + 1;
    });
}

@Component({
    selector: 'app-pages',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (paging().last() > 1) {
            <ul class="pagination">
                <li [class.disabled]="paging().page() === 1"><a href="" aria-label="Previous page" (click)="go($event, paging().page() - 1)">&lsaquo;</a></li>
                @for (link of links(); track $index) {
                    <li [class.active]="link === paging().page()" [class.disabled]="link === '...'"
                        ><a href="" [attr.aria-current]="link === paging().page() ? 'page' : null" (click)="go($event, link)">{{ link }}</a></li>
                }
                <li [class.disabled]="paging().page() === paging().last()"><a href="" aria-label="Next page" (click)="go($event, paging().page() + 1)">&rsaquo;</a></li>
            </ul>
        }
    `
})
export class Pages {
    readonly paging = input.required<Paging<unknown>>();
    protected readonly links = computed(() => pageLinks(this.paging().page(), this.paging().last()));

    protected go(event: Event, link: PageLink): void {
        event.preventDefault();
        if (link !== '...') this.paging().go(link);
    }
}
