import { Injectable } from '@angular/core';

const element = (html: string): HTMLElement => {
    const box = document.createElement('div');
    box.innerHTML = html;
    return box.firstElementChild as HTMLElement;
};

// The thin bar at the top of the window, and the small wheel, while the server
// is asked something for more than a moment. Their styles: ng/styles/vendor/small-parts.css.
@Injectable({ providedIn: 'root' })
export class LoadingBar {
    private readonly bar = element('<div id="loading-bar"><div class="bar"><div class="peg"></div></div></div>');
    private readonly wheel = element('<div id="loading-bar-spinner"><div class="spinner-icon"></div></div>');
    private asked = 0;
    private answered = 0;
    private share = 0;
    private appearing = 0;
    private creeping = 0;
    private leaving = 0;

    begin(): void {
        if (!this.asked) this.appearing = window.setTimeout(() => this.show(), 100);
        this.asked++;
        this.fill(this.answered / this.asked);
    }

    end(): void {
        this.answered++;
        if (this.answered < this.asked) return this.fill(this.answered / this.asked);
        clearTimeout(this.appearing);
        this.asked = this.answered = 0;
        this.fill(1);
        // (another request within the half second goes on with the same bar)
        clearTimeout(this.leaving);
        this.leaving = window.setTimeout(() => {
            clearTimeout(this.creeping);
            this.bar.remove();
            this.wheel.remove();
        }, 500);
    }

    private show(): void {
        clearTimeout(this.leaving);
        if (this.bar.isConnected) return;
        document.body.append(this.bar, this.wheel);
        this.fill(0.02);
    }

    private fill(share: number): void {
        if (!this.bar.isConnected) return;
        this.share = share;
        (this.bar.firstElementChild as HTMLElement).style.width = share * 100 + '%';
        // On its own meanwhile, slower and slower: something is going on
        clearTimeout(this.creeping);
        this.creeping = window.setTimeout(() => {
            const { share } = this;
            if (share < 0.99) this.fill(share + (share < 0.25 ? 0.045 : share < 0.65 ? 0.015 : share < 0.9 ? 0.01 : 0.005));
        }, 250);
    }
}
