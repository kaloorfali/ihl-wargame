/**
 * Error reporting for production.
 *
 * Errors are always logged to the console. They are also sent to Google
 * Analytics and Sentry when those are configured. Sentry is downloaded only if
 * NEXT_PUBLIC_SENTRY_DSN is set, so it costs nothing otherwise.
 */

import type * as SentryModule from '@sentry/nextjs';

export type ErrorSeverity = 'fatal' | 'error' | 'warning' | 'info';

export interface ErrorContext {
    component?: string;
    action?: string;
    extra?: Record<string, unknown>;
}

type Gtag = (...args: unknown[]) => void;

let currentUserId: string | null = null;
let sentryPromise: Promise<typeof SentryModule> | null = null;

const loadSentry = (): Promise<typeof SentryModule> | null => {
    const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
    if (!dsn || typeof window === 'undefined') return null;

    sentryPromise ??= import('@sentry/nextjs').then((sentry) => {
        sentry.init({
            dsn,
            environment: process.env.NODE_ENV,
            tracesSampleRate: 0,
            // Unhandled errors are reported by initErrorTracking below.
            integrations: (defaults) => defaults.filter((integration) => integration.name !== 'GlobalHandlers'),
        });
        return sentry;
    });
    return sentryPromise;
};

/** Connects later errors to an account id. Names and e-mail addresses are never sent. */
export function setUser(user: { id: string } | null): void {
    currentUserId = user?.id ?? null;
    void loadSentry()?.then((sentry) => sentry.setUser(user ? { id: user.id } : null)).catch(() => undefined);
}

export function trackError(error: unknown, context: ErrorContext = {}, severity: ErrorSeverity = 'error'): void {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[${severity.toUpperCase()}]`, message, context);
    if (process.env.NODE_ENV !== 'production' || typeof window === 'undefined') return;

    (window as unknown as { gtag?: Gtag }).gtag?.('event', 'exception', {
        description: message,
        fatal: severity === 'fatal',
        error_component: context.component,
        error_action: context.action,
        user_id: currentUserId ?? undefined,
    });

    void loadSentry()?.then((sentry) => sentry.captureException(error, {
        level: severity,
        tags: { component: context.component, action: context.action },
        extra: context.extra,
    })).catch(() => undefined);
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
