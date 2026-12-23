import { ChangeDetectionStrategy, Component, OnDestroy, inject, input, signal } from '@angular/core';
import { copyText } from '../../shared/clipboard';
import { SITE } from '../../site/site';

const COPIED_MS = 1600;

// <app-copy-button [text]="text()" />, or [copy] for another way of doing it
@Component({
    selector: 'app-copy-button',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { style: 'display: contents' },
    template: `
        <button type="button" class="mcrrc-btn" (click)="run()" [class.is-on]="copied()">
            <i class="fa" [class]="copied() ? 'fa-check' : 'fa-clipboard'"></i>
            {{ copied() ? 'Copied' : 'Copy' }}
        </button>
    `
})
export class CopyButton implements OnDestroy {
    readonly text = input('');
    readonly copy = input<() => Promise<boolean>>();
    protected readonly copied = signal(false);
    private readonly site = inject(SITE);
    private timer?: ReturnType<typeof setTimeout>;

    ngOnDestroy(): void { clearTimeout(this.timer); }

    protected async run(): Promise<void> {
        const copy = this.copy();
        if (!copy && !this.text()) return;
        if (!await (copy ? copy() : copyText(this.text()))) return this.site.notify(false, 'Could not copy to the clipboard');
        this.copied.set(true);
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.copied.set(false), COPIED_MS);
    }
}
