/**
 * Error reporting for production.
 *
 * Errors are always logged to the console, and are also sent to Google
 * Analytics when that is configured.
 */

export type ErrorSeverity = 'fatal' | 'error' | 'warning' | 'info';

export interface ErrorContext {
    component?: string;
    action?: string;
    extra?: Record<string, unknown>;
}

type Gtag = (...args: unknown[]) => void;

export function trackError(error: unknown, context: ErrorContext = {}, severity: ErrorSeverity = 'error'): void {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[${severity.toUpperCase()}]`, message, context);
    if (process.env.NODE_ENV !== 'production' || typeof window === 'undefined') return;

    (window as unknown as { gtag?: Gtag }).gtag?.('event', 'exception', {
        description: message,
        fatal: severity === 'fatal',
        error_component: context.component,
        error_action: context.action,
    });
}

/** Harmless browser noise that says nothing about the app. */
const IGNORED_ERRORS = ['ResizeObserver loop'];

let isInitialized = false;

/** Reports errors that nothing else has caught. Call once when the app starts. */
export function initErrorTracking(): void {
    if (typeof window === 'undefined' || isInitialized) return;
    isInitialized = true;

    window.addEventListener('error', (event) => {
        if (IGNORED_ERRORS.some((text) => event.message?.includes(text))) return;
        trackError(event.error ?? event.message, {
            action: 'unhandled_error',
            extra: { filename: event.filename, lineno: event.lineno, colno: event.colno },
        }, 'fatal');
    });

    window.addEventListener('unhandledrejection', (event) => {
        trackError(event.reason, { action: 'unhandled_rejection' });
    });
}
