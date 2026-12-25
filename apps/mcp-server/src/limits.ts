import type { IncomingMessage } from 'node:http';
import { OAuthHttpError } from './oauth';

const MAX_KEYS = 50_000;

/**
 * Counts per key in a fixed period of time. Kept in memory, so that requests from
 * people who are not signed in never write to the database.
 */
export class RateLimiter {
    private readonly entries = new Map<string, { count: number; endsAt: number }>();

    constructor(
        private readonly limit: number,
        private readonly periodMs: number,
        private readonly now: () => number = Date.now,
    ) {}

    /** Counts one use. Throws when there have been too many. */
    take(key: string): void {
        const now = this.now();
        let entry = this.entries.get(key);
        if (!entry || entry.endsAt <= now) {
            this.entries.delete(key);
            this.makeRoom(now);
            entry = { count: 0, endsAt: now + this.periodMs };
            this.entries.set(key, entry);
        }
        if (entry.count >= this.limit) {
            const minutes = Math.ceil((entry.endsAt - now) / 60_000);
            throw new OAuthHttpError(429, 'rate_limited', `Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`);
        }
        entry.count += 1;
    }

    forget(key: string): void {
        this.entries.delete(key);
    }

    /** All periods are equally long, so the oldest entries come first and end first. */
    private makeRoom(now: number): void {
        for (const [key, entry] of this.entries) {
            if (entry.endsAt > now && this.entries.size < MAX_KEYS) return;
            this.entries.delete(key);
        }
    }
}

/** Runs one task at a time per key. A user's calls then neither collide nor fill the memory. */
export class TaskQueue {
    private readonly queues = new Map<string, { last: Promise<unknown>; length: number }>();

    constructor(private readonly maxLength: number) {}

    async run<T>(key: string, task: () => Promise<T>): Promise<T> {
        const queue = this.queues.get(key) ?? { last: Promise.resolve(), length: 0 };
        if (queue.length >= this.maxLength) {
            throw new OAuthHttpError(429, 'rate_limited', 'Too many requests at the same time. Wait for the earlier ones to finish.');
        }
        this.queues.set(key, queue);
        queue.length += 1;
        const result = queue.last.then(task);
        queue.last = result.catch(() => undefined);
        try {
            return await result;
        } finally {
            queue.length -= 1;
            if (queue.length === 0) this.queues.delete(key);
        }
    }
}

/**
 * The address of the visitor. Anyone can send X-Forwarded-For, so only the part
 * that our own proxies added is read, counted from the end.
 */
export function getClientIp(request: Pick<IncomingMessage, 'headers' | 'socket'>, trustedProxyHops: number): string {
    const direct = request.socket.remoteAddress ?? 'unknown';
    if (trustedProxyHops < 1) return direct;
    const forwarded = String(request.headers['x-forwarded-for'] ?? '').split(',').map((part) => part.trim()).filter(Boolean);
    return forwarded.at(-trustedProxyHops) ?? direct;
}

/** One household or server often has a whole /64 of IPv6 addresses, so they count as one. */
export function toRateLimitKey(ip: string): string {
    const address = ip.toLowerCase().replace(/^::ffff:(?=\d+\.)/, '');
    if (!address.includes(':')) return address;
    const [start, end] = address.split('::');
    const groups = start ? start.split(':') : [];
    if (end !== undefined) {
        const tail = end ? end.split(':') : [];
        while (groups.length + tail.length < 8) groups.push('0');
        groups.push(...tail);
    }
    return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':');
}
