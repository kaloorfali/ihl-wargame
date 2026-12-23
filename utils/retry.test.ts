import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { withRetry, isRetryableError, createRetryFetch } from './retry';

describe('retry utilities', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('isRetryableError', () => {
        it('should return true for network errors', () => {
            const error = new TypeError('fetch failed');
            expect(isRetryableError(error)).toBe(true);
        });

        it('should return true for 5xx errors', () => {
            const error = { status: 500, message: 'Internal Server Error' };
            expect(isRetryableError(error)).toBe(true);

            const error502 = { status: 502, message: 'Bad Gateway' };
            expect(isRetryableError(error502)).toBe(true);
        });

        it('should return true for 429 rate limit', () => {
            const error = { status: 429, message: 'Too Many Requests' };
            expect(isRetryableError(error)).toBe(true);
        });

        it('should return false for 4xx client errors (except 429)', () => {
            const error400 = { status: 400, message: 'Bad Request' };
            expect(isRetryableError(error400)).toBe(false);

            const error404 = { status: 404, message: 'Not Found' };
            expect(isRetryableError(error404)).toBe(false);

            const error401 = { status: 401, message: 'Unauthorized' };
            expect(isRetryableError(error401)).toBe(false);
        });

        it('should return true for timeout errors', () => {
            const error = new Error('Request timeout');
            expect(isRetryableError(error)).toBe(true);
        });

        it('should return true for connection errors', () => {
            const econnreset = new Error('ECONNRESET');
            expect(isRetryableError(econnreset)).toBe(true);

            const econnrefused = new Error('ECONNREFUSED');
            expect(isRetryableError(econnrefused)).toBe(true);
        });

        it('should return true for network errors', () => {
            const error = new Error('Network error');
            expect(isRetryableError(error)).toBe(true);
        });
    });

    describe('withRetry', () => {
        it('should return result on first success', async () => {
            const fn = vi.fn().mockResolvedValue('success');
            const result = await withRetry(fn);
            expect(result).toBe('success');
            expect(fn).toHaveBeenCalledTimes(1);
        });

        it('should retry on failure and succeed', async () => {
            const fn = vi.fn()
                .mockRejectedValueOnce(new Error('fail'))
                .mockResolvedValue('success');

            const promise = withRetry(fn, { maxAttempts: 3, jitter: false });

            // Advance timers for the retry delay
            await vi.advanceTimersByTimeAsync(1000);

            const result = await promise;
            expect(result).toBe('success');
            expect(fn).toHaveBeenCalledTimes(2);
        });

        it('should throw after max attempts', async () => {
            const fn = vi.fn().mockRejectedValue(new Error('always fails'));

            const promise = withRetry(fn, { maxAttempts: 3, jitter: false });

            // Advance through all retries - need to catch the promise first
            // to prevent unhandled rejection warning
            const catchPromise = promise.catch(() => {}); // Prevent unhandled rejection

            await vi.advanceTimersByTimeAsync(1000); // First retry
            await vi.advanceTimersByTimeAsync(2000); // Second retry

            await expect(promise).rejects.toThrow('always fails');
            expect(fn).toHaveBeenCalledTimes(3);
            await catchPromise;
        });

        it('should not retry non-retryable errors', async () => {
            const error = { status: 404, message: 'Not Found' };
            const fn = vi.fn().mockRejectedValue(error);

            await expect(withRetry(fn)).rejects.toEqual(error);
            expect(fn).toHaveBeenCalledTimes(1);
        });

        it('should call onRetry callback', async () => {
            const onRetry = vi.fn();
            const fn = vi.fn()
                .mockRejectedValueOnce(new Error('fail'))
                .mockResolvedValue('success');

            const promise = withRetry(fn, {
                maxAttempts: 3,
                jitter: false,
                onRetry
            });

            await vi.advanceTimersByTimeAsync(1000);
            await promise;

            expect(onRetry).toHaveBeenCalledTimes(1);
            expect(onRetry).toHaveBeenCalledWith(1, expect.any(Error), 1000);
        });

        it('should respect custom isRetryable function', async () => {
            const fn = vi.fn().mockRejectedValue(new Error('custom error'));
            const isRetryable = vi.fn().mockReturnValue(false);

            await expect(withRetry(fn, { isRetryable })).rejects.toThrow('custom error');
            expect(fn).toHaveBeenCalledTimes(1);
            expect(isRetryable).toHaveBeenCalledWith(expect.any(Error));
        });

        it('should abort when signal is aborted', async () => {
            const controller = new AbortController();
            const fn = vi.fn()
                .mockRejectedValueOnce(new Error('fail'))
                .mockResolvedValue('success');

            const promise = withRetry(fn, {
                signal: controller.signal,
                jitter: false,
            });

            // Abort before retry completes
            controller.abort();

            await expect(promise).rejects.toThrow();
        });

        it('should use exponential backoff', async () => {
            const onRetry = vi.fn();
            const fn = vi.fn()
                .mockRejectedValueOnce(new Error('fail 1'))
                .mockRejectedValueOnce(new Error('fail 2'))
                .mockResolvedValue('success');

            const promise = withRetry(fn, {
                maxAttempts: 4,
                initialDelayMs: 100,
                backoffMultiplier: 2,
                jitter: false,
                onRetry
            });

            await vi.advanceTimersByTimeAsync(100); // First retry: 100ms
            await vi.advanceTimersByTimeAsync(200); // Second retry: 200ms

            await promise;

            expect(onRetry).toHaveBeenNthCalledWith(1, 1, expect.any(Error), 100);
            expect(onRetry).toHaveBeenNthCalledWith(2, 2, expect.any(Error), 200);
        });

        it('should cap delay at maxDelayMs', async () => {
            const onRetry = vi.fn();
            const fn = vi.fn()
                .mockRejectedValueOnce(new Error('fail 1'))
                .mockRejectedValueOnce(new Error('fail 2'))
                .mockRejectedValueOnce(new Error('fail 3'))
                .mockResolvedValue('success');

            const promise = withRetry(fn, {
                maxAttempts: 5,
                initialDelayMs: 1000,
                maxDelayMs: 2000,
                backoffMultiplier: 10,
                jitter: false,
                onRetry
            });

            await vi.advanceTimersByTimeAsync(1000);
            await vi.advanceTimersByTimeAsync(2000);
            await vi.advanceTimersByTimeAsync(2000);

            await promise;

            // Third retry should be capped at 2000ms
            expect(onRetry).toHaveBeenNthCalledWith(3, 3, expect.any(Error), 2000);
        });
    });

    describe('createRetryFetch', () => {
        it('should create a fetch wrapper with retry capability', async () => {
            const mockFetch = vi.fn().mockResolvedValue({
                status: 200,
                ok: true,
            });
            global.fetch = mockFetch;

            const retryFetch = createRetryFetch();
            const response = await retryFetch('/api/data');

            expect(response.status).toBe(200);
            expect(mockFetch).toHaveBeenCalledTimes(1);
        });

        it('should retry on 5xx errors', async () => {
            const mockFetch = vi.fn()
                .mockResolvedValueOnce({ status: 503 })
                .mockResolvedValue({ status: 200, ok: true });
            global.fetch = mockFetch;

            const retryFetch = createRetryFetch({ jitter: false });
            const promise = retryFetch('/api/data');

            await vi.advanceTimersByTimeAsync(1000);
            const response = await promise;

            expect(response.status).toBe(200);
            expect(mockFetch).toHaveBeenCalledTimes(2);
        });
    });
});
