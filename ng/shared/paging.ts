import { ChangeDetectionStrategy, Component, Signal, booleanAttribute, computed, input, linkedSignal, output } from '@angular/core';

// A long list, a page at a time (dir-paginate):
//   protected readonly paging = new Paging(this.jobs, 25);
//   @for (job of paging.rows(); track job._id) {...}
//   <app-pages [paging]="paging" />
// with fewer numbers, and « and » to the first and last: <app-pages [paging]="paging" [links]="5" ends />
export class Paging<T> {
    readonly last = computed(() => Math.max(1, Math.ceil(this.all().length / this.size())));
    // A search that leaves fewer pages goes to the last one
    readonly page = linkedSignal<number, number>({ source: () => this.last(), computation: (last, before) => Math.min(before?.value ?? 1, last) });
    readonly rows = computed(() => this.all().slice((this.page() - 1) * this.size(), this.page() * this.size()));

    private readonly size: () => number;

    // size: a signal where the visitor chooses it
    constructor(private readonly all: Signal<readonly T[]>, size: number | Signal<number>) { this.size = typeof size === 'number' ? () => size : size; }

    go(page: number): void {
        if (page >= 1 && page <= this.last()) this.page.set(page);
    }
}

export type PageLink = number | '...';
const LINKS = 9;

// The numbers offered: at most nine (or as many as asked), always with the first and the last
export function pageLinks(page: number, last: number, links = LINKS): PageLink[] {
    if (last <= links) return Array.from({ length: last }, (_, i) => i + 1);
    const half = Math.ceil(links / 2);
    const atStart = page <= half, atEnd = !atStart && last - half < page;
    const from = atStart ? 0 : atEnd ? last - links : page - half;
    return Array.from({ length: links }, (_, i): PageLink => {
        if (i === 0) return 1;
        if (i === links - 1) return last;
        if ((i === 1 && !atStart) || (i === links - 2 && !atEnd)) return '...';
        return from + i + 1;
    });
}

@Component({
    selector: 'app-pages',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (paging().last() > 1) {
            <ul class="pagination">
                @if (ends()) {<li class="page-item" [class.disabled]="paging().page() === 1"><a class="page-link" href="" aria-label="First page" (click)="go($event, 1)">&laquo;</a></li>}
                <li class="page-item" [class.disabled]="paging().page() === 1"><a class="page-link" href="" aria-label="Previous page" (click)="go($event, paging().page() - 1)">&lsaquo;</a></li>
                @for (link of numbers(); track $index) {
                    <li class="page-item" [class.active]="link === paging().page()" [class.disabled]="link === '...'"
                        ><a class="page-link" href="" [attr.aria-current]="link === paging().page() ? 'page' : null" (click)="go($event, link)">{{ link }}</a></li>
                }
                <li class="page-item" [class.disabled]="paging().page() === paging().last()"><a class="page-link" href="" aria-label="Next page" (click)="go($event, paging().page() + 1)">&rsaquo;</a></li>
                @if (ends()) {<li class="page-item" [class.disabled]="paging().page() === paging().last()"><a class="page-link" href="" aria-label="Last page" (click)="go($event, paging().last())">&raquo;</a></li>}
            </ul>
        }
    `
})
export class Pages {
    readonly paging = input.required<Paging<unknown>>();
    readonly links = input(LINKS);
    // Another page was asked for
    readonly turned = output<void>();
    readonly ends = input(false, { transform: booleanAttribute });
    protected readonly numbers = computed(() => pageLinks(this.paging().page(), this.paging().last(), this.links()));

    protected go(event: Event, link: PageLink): void {
        event.preventDefault();
        if (link === '...') return;
        this.paging().go(link);
        this.turned.emit();
    }
}
