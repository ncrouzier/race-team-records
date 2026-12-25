import { Injectable } from '@angular/core';

const FOR_MS = 2000, GAP = 15, TOP = 10, SHADOW = 10;

// A few words at the top right for two seconds: what went well, or not. The
// latest is on top. (Styles: .notify-message in ng/styles/_frame.scss and
// css/libs/small-parts.css, which slide and fade them.)
@Injectable({ providedIn: 'root' })
export class Notices {
    private readonly shown: { box: HTMLElement; closing: boolean }[] = [];

    show(successful: boolean, text: string): void {
        const box = document.createElement('div'), words = document.createElement('div'), button = document.createElement('button');
        box.className = 'cg-notify-message notify-message-' + (successful ? 'success' : 'failure');
        box.setAttribute('role', 'status');
        words.className = 'cg-notify-message-words';
        words.textContent = text;
        button.type = 'button';
        button.className = 'cg-notify-close';
        button.setAttribute('aria-label', 'Close');
        button.textContent = '×';
        box.append(words, button);
        document.body.append(box);

        const notice = { box, closing: false };
        const close = () => {
            if (notice.closing) return;
            notice.closing = true;
            box.style.opacity = '0';
            this.place();
            setTimeout(() => {
                box.remove();
                this.shown.splice(this.shown.indexOf(notice), 1);
                this.place();
            }, 250);
        };
        button.addEventListener('click', close);
        this.shown.push(notice);
        setTimeout(() => this.place());
        setTimeout(close, FOR_MS);
    }

    private place(): void {
        let next = TOP;
        for (const { box, closing } of [...this.shown].reverse()) {
            const height = box.offsetHeight;
            box.style.top = next + height + SHADOW + (closing ? 20 : 0) + 'px';
            box.style.marginTop = -(height + SHADOW) + 'px';
            box.style.visibility = 'visible';
            if (!closing) next += height + GAP;
        }
    }
}
