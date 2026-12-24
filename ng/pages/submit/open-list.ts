import { signal } from '@angular/core';

// Time for a click in the list to land before leaving the field closes it
const BLUR_MS = 150;

// A list under a field, as its keys and the mouse move through it
export class OpenList {
    readonly open = signal(false);
    readonly active = signal(0);

    constructor(private readonly size: () => number, private readonly pick: (index: number) => void, private readonly escaped = () => {}) {}

    show(active = 0): void {
        this.open.set(true);
        this.active.set(active);
    }
    close(): void { this.open.set(false); }
    closeSoon(): void { setTimeout(() => this.close(), BLUR_MS); }

    press(event: KeyboardEvent): void {
        const size = this.size(), step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (step) {
            event.preventDefault();
            this.open.set(true);
            if (size) this.active.set((this.active() + step + size) % size);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            if (this.open() && this.active() < size) this.pick(this.active());
            else this.close();
        } else if (event.key === 'Escape') {
            this.close();
            this.escaped();
        }
    }
}
