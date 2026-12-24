import { Injector, afterNextRender } from '@angular/core';

const FIELDS = ['input', 'textarea', 'button', 'select'].map(tag => '.submit-page .has-error ' + tag).join(', ');

// The first field with a message, into view
export function showFirstError(injector: Injector): void {
    afterNextRender(() => {
        const field = document.querySelector<HTMLElement>(FIELDS);
        field?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        field?.focus({ preventScroll: true });
    }, { injector });
}

export const toTop = (): void => window.scrollTo({ top: 0, behavior: 'smooth' });
