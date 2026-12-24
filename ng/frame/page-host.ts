import { ApplicationRef, ChangeDetectionStrategy, Component, ComponentRef, ElementRef, ErrorHandler, OnDestroy, createComponent, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { PAGES } from '../pages';
import { Dialogs } from '../shared/dialogs';
import type { Place } from '../site/addresses';
import { Visits } from '../site/visits';

// Where a page is drawn. Downloads it (once), and removes it with its dialogs
// when the visitor leaves.
@Component({
    selector: 'site-page',
    changeDetection: ChangeDetectionStrategy.OnPush,
    // (the browser tests wait for that class to go: tests/browser/fixtures.js)
    host: { style: 'display: block', class: 'site-page-loading' },
    template: `@if (failed()) {<div class="alert alert-warning">This page could not be loaded. <a href="" (click)="$event.preventDefault(); reload()">Reload it</a>.</div>}`
})
export class PageHost implements OnDestroy {
    protected readonly failed = signal(false);
    private readonly app = inject(ApplicationRef);
    private readonly dialogs = inject(Dialogs);
    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private page: ComponentRef<unknown> | null = null;
    private gone = false;

    constructor() {
        const { data, params } = inject(ActivatedRoute).snapshot, errors = inject(ErrorHandler);
        inject(Visits).opened(data as Place, params);
        PAGES[(data as Place).page]().then(type => {
            if (this.gone) return;
            const host = this.element.appendChild(document.createElement('div'));
            this.page = createComponent(type, { environmentInjector: this.app.injector, hostElement: host });
            this.app.attachView(this.page.hostView);
            this.page.changeDetectorRef.detectChanges();
        }).catch(error => {
            // Most likely no connection, or a new version of the site put online
            // since this one was opened, with files of other names
            errors.handleError(error);
            this.failed.set(true);
        }).finally(() => this.element.classList.remove('site-page-loading'));
    }

    ngOnDestroy(): void {
        this.gone = true;
        this.dialogs.closeAll();
        this.page?.destroy();
    }

    protected reload(): void { location.reload(); }
}
