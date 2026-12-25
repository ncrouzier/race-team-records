import { ApplicationRef, ComponentRef, Injectable, Type, createComponent, inject } from '@angular/core';
import { ConfirmDialog } from './confirm-dialog';

export interface DialogOptions {
    // 'lg' unless said otherwise; null for Bootstrap's own width
    size?: 'sm' | 'lg' | null;
    // On the whole pop-up, for styles of its own (windowClass)
    className?: string;
    // The same markup as angular-dialog-service's confirm, which has classes
    // of its own and does not fade
    plain?: boolean;
    // A click outside does not cancel: forms worth keeping ($uibModal's
    // backdrop: 'static')
    keepOpen?: boolean;
    // Nor does Escape (keyboard: false)
    noEscape?: boolean;
}

// What is inside a dialog: closes itself by calling close(), with a result or
// with nothing when cancelled
export interface DialogContent<R> {
    close: (result?: R) => void;
}

interface OpenDialog {
    dismiss: () => void;
}

const FADE_MS = 300;

// Pop-ups with the markup, classes and keys of UI Bootstrap's $uibModal, so the
// site's styles apply as they are: Escape and a click outside cancel, Tab stays
// inside, and the focus goes back to where it was.
@Injectable({ providedIn: 'root' })
export class Dialogs {
    private readonly app = inject(ApplicationRef);
    private readonly stack: OpenDialog[] = [];

    // The result, or undefined when cancelled
    open<R, C extends DialogContent<R>>(content: Type<C>, inputs: Record<string, unknown> = {}, options: DialogOptions = {}): Promise<R | undefined> {
        const { size = 'lg', className = '', plain = false, keepOpen = false, noEscape = false } = options;
        const before = document.activeElement as HTMLElement | null;
        const level = this.stack.length;

        const backdrop = div(plain ? 'modal-backdrop dialogs-backdrop-default' : 'modal-backdrop fade');
        backdrop.style.zIndex = String(1040 + (level ? 1 : 0) + level * 10);
        const modal = div((plain ? 'modal dialogs-default' : 'modal fade') + (className && ' ' + className));
        modal.style.cssText = 'display: block; z-index: ' + (1050 + level * 10);
        modal.tabIndex = -1;
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        const box = modal.appendChild(div('modal-dialog' + (size ? ' modal-' + size : '')));
        const host = box.appendChild(div('modal-content'));

        const hidden = Array.from(document.body.children).filter(el => !el.hasAttribute('aria-hidden') && el.tagName !== 'SCRIPT');
        hidden.forEach(el => el.setAttribute('aria-hidden', 'true'));
        document.body.append(backdrop, modal);
        document.body.classList.add('modal-open');

        const ref: ComponentRef<C> = createComponent(content, { environmentInjector: this.app.injector, hostElement: host });
        Object.entries(inputs).forEach(([name, value]) => ref.setInput(name, value));

        return new Promise<R | undefined>(resolve => {
            const entry: OpenDialog = { dismiss: () => close() };
            const onKey = (event: KeyboardEvent) => {
                if (this.stack[this.stack.length - 1] !== entry || event.defaultPrevented) return;
                if (event.key === 'Escape') {
                    event.preventDefault();
                    if (!noEscape) close();
                } else if (event.key === 'Tab') {
                    keepInside(modal, event);
                }
            };
            const close = (result?: R) => {
                const index = this.stack.indexOf(entry);
                if (index === -1) return;
                this.stack.splice(index, 1);
                document.removeEventListener('keydown', onKey);
                hidden.forEach(el => el.removeAttribute('aria-hidden'));
                if (!this.stack.length) document.body.classList.remove('modal-open');
                [modal, backdrop].forEach(el => el.classList.remove('show'));
                setTimeout(() => {
                    ref.destroy();
                    modal.remove();
                    backdrop.remove();
                }, plain ? 0 : FADE_MS);
                if (before && document.contains(before)) before.focus();
                resolve(result);
            };

            ref.instance.close = close;
            this.stack.push(entry);
            document.addEventListener('keydown', onKey);
            modal.addEventListener('click', event => { if (event.target === modal && !keepOpen) close(); });
            this.app.attachView(ref.hostView);
            ref.changeDetectorRef.detectChanges();
            void modal.offsetWidth; // (drawn once without "show", or it would not fade in)
            [modal, backdrop].forEach(el => el.classList.add('show'));
            modal.focus();
        });
    }

    // message: a text, or its three parts when the middle one is in bold
    async confirm(title: string, message: string | [string, string, string]): Promise<boolean> {
        const [before, bold, after] = typeof message === 'string' ? [message, '', ''] : message;
        return !!await this.open<boolean, ConfirmDialog>(ConfirmDialog, { title, before, bold, after }, { plain: true });
    }

    // The page they belong to is gone (the browser's Back button)
    closeAll(): void {
        [...this.stack].reverse().forEach(dialog => dialog.dismiss());
    }
}

function div(className: string): HTMLElement {
    const element = document.createElement('div');
    element.className = className;
    return element;
}

function keepInside(modal: HTMLElement, event: KeyboardEvent): void {
    const stops = Array.from(modal.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]'))
        .filter(el => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && el.getClientRects().length);
    if (!stops.length) return event.preventDefault();
    const first = stops[0], last = stops[stops.length - 1];
    const active = document.activeElement;
    if (event.shiftKey ? active === first || active === modal : active === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
    }
}
