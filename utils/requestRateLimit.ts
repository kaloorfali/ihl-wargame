import type { NextRequest } from 'next/server';

/** How many addresses are remembered at a time. The oldest is forgotten first. */
const MAX_TRACKED_CLIENTS = 5_000;

/**
 * The address the nearest proxy saw. Earlier entries in the header are written by the
 * caller and could be anything, so only the last one is used.
 */
export function getClientAddress(request: Pick<NextRequest, 'headers'>): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',').pop()?.trim();
  return forwarded || request.headers.get('x-real-ip')?.trim() || 'unknown';
}

/**
 * A simple limit per client in the memory of this process. It protects the free services
 * behind our proxy routes from being called through us in bulk.
 */
export function createRateLimiter(maxRequests: number, windowMs: number) {
  const clients = new Map<string, { startedAt: number; count: number }>();

  return {
    /** Counts one request. Returns 0 when it may go on, otherwise the seconds to wait. */
    check(client: string, now: number = Date.now()): number {
      const current = clients.get(client);
      if (!current || now - current.startedAt >= windowMs) {
        clients.delete(client);
        clients.set(client, { startedAt: now, count: 1 });
        if (clients.size > MAX_TRACKED_CLIENTS) {
          const oldest = clients.keys().next().value;
          if (oldest !== undefined) clients.delete(oldest);
        }
        return 0;
      }

      if (current.count >= maxRequests) {
        return Math.max(1, Math.ceil((current.startedAt + windowMs - now) / 1000));
      }
      current.count += 1;
      return 0;
    },
  };
}
