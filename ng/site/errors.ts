import { ErrorHandler, Provider } from '@angular/core';
import { reportError } from './analytics';

export function failed(error: unknown): void {
    console.error(error);
    reportError(error, 'angular');
}

// Angular's errors come through its ErrorHandler, everything else (libraries,
// promises nobody waits for) through the window
export function reportErrors(): Provider {
    window.addEventListener('error', event => reportError(event.error || event.message, 'window'));
    window.addEventListener('unhandledrejection', event => reportError(event.reason, 'promise'));
    return { provide: ErrorHandler, useValue: { handleError: failed } };
}
