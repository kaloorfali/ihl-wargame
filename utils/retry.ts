/**
 * Retry utility for API calls with exponential backoff
 */

export interface RetryOptions {
    /** Maximum number of retry attempts (default: 3) */
    maxAttempts?: number;
    /** Initial delay in ms before first retry (default: 1000) */
    initialDelayMs?: number;
    /** Maximum delay in ms between retries (default: 10000) */
    maxDelayMs?: number;
    /** Multiplier for exponential backoff (default: 2) */
    backoffMultiplier?: number;
    /** Whether to add jitter to prevent thundering herd (default: true) */
    jitter?: boolean;
    /** Function to determine if error is retryable (default: all errors are retryable) */
    isRetryable?: (error: unknown) => boolean;
    /** Abort signal to cancel retries */
    signal?: AbortSignal;
    /** Callback when retry is about to happen */
    onRetry?: (attempt: number, error: unknown, delayMs: number) => void;
}

const DEFAULT_OPTIONS: Required<Omit<RetryOptions, 'signal' | 'onRetry' | 'isRetryable'>> = {
    maxAttempts: 3,
    initialDelayMs: 1000,
    maxDelayMs: 10000,
    backoffMultiplier: 2,
    jitter: true,
};

/**
 * Default retryable error checker
 * Retries on network errors, 5xx errors, and 429 (rate limit)
 */
export const isRetryableError = (error: unknown): boolean => {
    // Network errors
    if (error instanceof TypeError && error.message.includes('fetch')) {
        return true;
    }

    // HTTP errors that are retryable
    if (error && typeof error === 'object' && 'status' in error) {
        const status = (error as { status: number }).status;
        // 5xx server errors and 429 rate limiting
        if (status >= 500 || status === 429) {
            return true;
        }
        // Don't retry client errors (4xx except 429)
        if (status >= 400 && status < 500) {
            return false;
        }
    }

    // Timeout errors
    if (error instanceof Error) {
        const message = error.message.toLowerCase();
        if (message.includes('timeout') ||
            message.includes('network') ||
            message.includes('econnreset') ||
            message.includes('econnrefused')) {
            return true;
        }
    }

    // Default: retry
    return true;
};

/**
 * Calculate delay with exponential backoff and optional jitter
 */
function calculateDelay(
    attempt: number,
    initialDelayMs: number,
    maxDelayMs: number,
    backoffMultiplier: number,
    jitter: boolean
): number {
    // Exponential backoff: initialDelay * (multiplier ^ attempt)
    const exponentialDelay = initialDelayMs * Math.pow(backoffMultiplier, attempt);
    const cappedDelay = Math.min(exponentialDelay, maxDelayMs);

    if (jitter) {
        // Add random jitter of +/- 25%
        const jitterRange = cappedDelay * 0.25;
        return cappedDelay + (Math.random() * jitterRange * 2 - jitterRange);
    }

    return cappedDelay;
}

/**
 * Sleep for specified milliseconds
 */
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(new DOMException('Aborted', 'AbortError'));
            return;
        }

        const timeout = setTimeout(resolve, ms);

        signal?.addEventListener('abort', () => {
            clearTimeout(timeout);
            reject(new DOMException('Aborted', 'AbortError'));
        });
    });
}

/**
 * Wraps an async function with retry logic
 *
 * @example
 * const result = await withRetry(
 *   () => fetch('/api/data').then(r => r.json()),
 *   { maxAttempts: 3, onRetry: (attempt, err) => console.log(`Retry ${attempt}`, err) }
 * );
 */
export async function withRetry<T>(
    fn: () => Promise<T>,
    options: RetryOptions = {}
): Promise<T> {
    const {
        maxAttempts = DEFAULT_OPTIONS.maxAttempts,
        initialDelayMs = DEFAULT_OPTIONS.initialDelayMs,
        maxDelayMs = DEFAULT_OPTIONS.maxDelayMs,
        backoffMultiplier = DEFAULT_OPTIONS.backoffMultiplier,
        jitter = DEFAULT_OPTIONS.jitter,
        isRetryable = isRetryableError,
        signal,
        onRetry,
    } = options;

    let lastError: unknown;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        // Check if aborted before attempting
        if (signal?.aborted) {
            throw new DOMException('Aborted', 'AbortError');
        }

        try {
            return await fn();
        } catch (error) {
            lastError = error;

            // Don't retry if aborted
            if (signal?.aborted) {
                throw error;
            }

            // Check if error is retryable
            if (!isRetryable(error)) {
                throw error;
            }

            // Check if we have more attempts
            if (attempt + 1 >= maxAttempts) {
                throw error;
            }

            // Calculate delay for next retry
            const delayMs = calculateDelay(
                attempt,
                initialDelayMs,
                maxDelayMs,
                backoffMultiplier,
                jitter
            );

            // Notify about retry
            onRetry?.(attempt + 1, error, delayMs);

            // Wait before retrying
            await sleep(delayMs, signal);
        }
    }

    // Should not reach here, but just in case
    throw lastError;
}

/**
 * Creates a retryable version of a fetch function
 *
 * @example
 * const fetchWithRetry = createRetryFetch({ maxAttempts: 3 });
 * const response = await fetchWithRetry('/api/data');
 */
export function createRetryFetch(
    defaultOptions: RetryOptions = {}
): typeof fetch {
    return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        return withRetry(
            async () => {
                const response = await fetch(input, init);
                // Throw on server errors to trigger retry
                if (response.status >= 500 || response.status === 429) {
                    const error = new Error(`HTTP ${response.status}`);
                    (error as unknown as { status: number }).status = response.status;
                    throw error;
                }
                return response;
            },
            {
                ...defaultOptions,
                signal: init?.signal ?? defaultOptions.signal,
            }
        );
    };
}
