import { describe, expect, it } from 'vitest';
import { getClientIp, RateLimiter, TaskQueue, toRateLimitKey } from './limits';

const request = (forwardedFor?: string) => ({
    headers: forwardedFor ? { 'x-forwarded-for': forwardedFor } : {},
    socket: { remoteAddress: '10.0.0.1' },
}) as unknown as Parameters<typeof getClientIp>[0];

describe('getClientIp', () => {
    it('ignores the header unless a proxy is configured', () => {
        expect(getClientIp(request('1.2.3.4'), 0)).toBe('10.0.0.1');
    });

    it('reads only what the trusted proxies added', () => {
        expect(getClientIp(request('6.6.6.6, 1.2.3.4'), 1)).toBe('1.2.3.4');
        expect(getClientIp(request('6.6.6.6, 1.2.3.4, 10.0.0.9'), 2)).toBe('1.2.3.4');
        expect(getClientIp(request('6.6.6.6'), 2)).toBe('10.0.0.1');
        expect(getClientIp(request(), 1)).toBe('10.0.0.1');
    });
});

describe('toRateLimitKey', () => {
    it('counts an IPv6 network as one visitor', () => {
        expect(toRateLimitKey('2001:db8:1:2:aaaa::1')).toBe(toRateLimitKey('2001:0db8:1:2:bbbb:0:0:2'));
        expect(toRateLimitKey('2001:db8:1:3::1')).not.toBe(toRateLimitKey('2001:db8:1:2::1'));
        expect(toRateLimitKey('::1')).toBe('0:0:0:0');
        expect(toRateLimitKey('::ffff:192.0.2.1')).toBe('192.0.2.1');
    });
});

describe('RateLimiter', () => {
    it('starts over when the period ends', () => {
        let now = 0;
        const limiter = new RateLimiter(2, 60_000, () => now);
        limiter.take('a');
        limiter.take('a');
        expect(() => limiter.take('a')).toThrow('Try again in 1 minute.');
        limiter.take('b');
        now = 60_000;
        limiter.take('a');
    });
});

describe('TaskQueue', () => {
    it('refuses more than it has room for, and continues after a failure', async () => {
        const queue = new TaskQueue(2);
        const first = queue.run('a', async () => { throw new Error('failed'); });
        const second = queue.run('a', async () => 'done');
        await expect(queue.run('a', async () => 'too many')).rejects.toMatchObject({ status: 429 });
        await expect(first).rejects.toThrow('failed');
        await expect(second).resolves.toBe('done');
        await expect(queue.run('a', async () => 'free again')).resolves.toBe('free again');
    });
});
