/**
 * Rate Limiter
 * Token bucket algorithm with request queuing for API rate limiting
 */

interface RateLimitConfig {
    /** Maximum requests per interval */
    maxRequests: number;
    /** Interval in milliseconds */
    intervalMs: number;
    /** Maximum queue size before rejecting */
    maxQueueSize: number;
}

interface QueuedRequest<T> {
    execute: () => Promise<T>;
    resolve: (value: T) => void;
    reject: (error: Error) => void;
    priority: number;
    timestamp: number;
}

export class RateLimiter {
    private tokens: number;
    private lastRefill: number;
    private queue: QueuedRequest<unknown>[] = [];
    private config: RateLimitConfig;
    private processing = false;

    constructor(config: RateLimitConfig) {
        this.config = config;
        this.tokens = config.maxRequests;
        this.lastRefill = Date.now();
    }

    /**
     * Execute a rate-limited request
     * @param fn The function to execute
     * @param priority Lower number = higher priority (default: 10)
     */
    async execute<T>(fn: () => Promise<T>, priority = 10): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            const request: QueuedRequest<T> = {
                execute: fn,
                resolve: resolve as (value: unknown) => void,
                reject,
                priority,
                timestamp: Date.now(),
            };

            // Check queue size limit
            if (this.queue.length >= this.config.maxQueueSize) {
                reject(new Error(`Rate limiter queue full (max ${this.config.maxQueueSize})`));
                return;
            }

            // Add to queue in priority order
            const insertIndex = this.queue.findIndex(q => q.priority > priority);
            if (insertIndex === -1) {
                this.queue.push(request as QueuedRequest<unknown>);
            } else {
                this.queue.splice(insertIndex, 0, request as QueuedRequest<unknown>);
            }

            this.processQueue();
        });
    }

    /**
     * Check if a request can execute immediately without queuing
     */
    canExecuteNow(): boolean {
        this.refillTokens();
        return this.tokens >= 1;
    }

    /**
     * Get current queue depth
     */
    getQueueDepth(): number {
        return this.queue.length;
    }

    /**
     * Get available tokens
     */
    getAvailableTokens(): number {
        this.refillTokens();
        return this.tokens;
    }

    /**
     * Clear all pending requests
     */
    clearQueue(): void {
        for (const request of this.queue) {
            request.reject(new Error('Queue cleared'));
        }
        this.queue = [];
    }

    /**
     * Refill tokens based on elapsed time
     */
    private refillTokens(): void {
        const now = Date.now();
        const elapsed = now - this.lastRefill;
        const tokensToAdd = Math.floor(elapsed / this.config.intervalMs) * this.config.maxRequests;

        if (tokensToAdd > 0) {
            this.tokens = Math.min(this.config.maxRequests, this.tokens + tokensToAdd);
            this.lastRefill = now - (elapsed % this.config.intervalMs);
        }
    }

    /**
     * Process queued requests
     */
    private async processQueue(): Promise<void> {
        if (this.processing) return;
        this.processing = true;

        while (this.queue.length > 0) {
            this.refillTokens();

            if (this.tokens < 1) {
                // Wait for next token
                const waitTime = this.config.intervalMs - (Date.now() - this.lastRefill);
                await this.sleep(Math.max(0, waitTime));
                continue;
            }

            const request = this.queue.shift();
            if (!request) break;

            this.tokens -= 1;

            try {
                const result = await request.execute();
                request.resolve(result);
            } catch (error) {
                request.reject(error instanceof Error ? error : new Error(String(error)));
            }
        }

        this.processing = false;
    }

    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

/**
 * Pre-configured rate limiters for each provider
 */
export const rateLimiters = {
    /** Nominatim: 1 request per second (OSM policy) */
    nominatim: new RateLimiter({
        maxRequests: 1,
        intervalMs: 1000,
        maxQueueSize: 50,
    }),

    /** Overpass: 2 requests per second (be nice to public API) */
    overpass: new RateLimiter({
        maxRequests: 2,
        intervalMs: 1000,
        maxQueueSize: 20,
    }),
};
