import { describe, expect, it } from 'vitest';
import { createRateLimiter, getClientAddress } from './requestRateLimit';

const withHeaders = (headers: Record<string, string>) => ({ headers: new Headers(headers) }) as Parameters<typeof getClientAddress>[0];

describe('createRateLimiter', () => {
  it('stops a client at its limit and lets it in again when the window is over', () => {
    const limiter = createRateLimiter(2, 60_000);
    expect(limiter.check('a', 0)).toBe(0);
    expect(limiter.check('a', 1_000)).toBe(0);
    expect(limiter.check('a', 2_000)).toBe(58);
    expect(limiter.check('b', 2_000)).toBe(0);
    expect(limiter.check('a', 60_000)).toBe(0);
  });
});

describe('getClientAddress', () => {
  it('trusts only what the nearest proxy wrote', () => {
    expect(getClientAddress(withHeaders({ 'x-forwarded-for': 'made-up, 203.0.113.7' }))).toBe('203.0.113.7');
    expect(getClientAddress(withHeaders({ 'x-real-ip': '203.0.113.8' }))).toBe('203.0.113.8');
    expect(getClientAddress(withHeaders({}))).toBe('unknown');
  });
});
