import type { Poll } from '../types';

/**
 * The clocks of host and viewer can differ by minutes, so a poll is sent with the time that
 * is left. This turns that into a start time on the viewer's own clock, and gives the same
 * answer every time the same poll arrives.
 */
export function createPollClock(now: () => number = Date.now) {
    const known = new Map<string, { hostStartedAt: unknown; startedAt: number }>();

    return (received: unknown, poll: Poll): Poll => {
        const { startedAt: hostStartedAt, remainingMs } = (received ?? {}) as { startedAt?: unknown; remainingMs?: unknown };
        if (!poll.timeLimitSeconds || typeof remainingMs !== 'number' || !Number.isFinite(remainingMs)) return poll;

        const seen = known.get(poll.id);
        if (seen && seen.hostStartedAt === hostStartedAt) return { ...poll, startedAt: seen.startedAt };

        const limitMs = poll.timeLimitSeconds * 1000;
        const startedAt = now() - (limitMs - Math.max(0, Math.min(limitMs, remainingMs)));
        known.set(poll.id, { hostStartedAt, startedAt });
        return { ...poll, startedAt };
    };
}
