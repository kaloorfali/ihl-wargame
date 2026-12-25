import { describe, expect, it } from 'vitest';
import type { Poll } from '../types';
import { createPollClock } from './pollClock';

const poll = (over: Partial<Poll> = {}): Poll => ({
    id: 'p', question: 'Q', type: 'quiz', options: [], allowMultiple: false, showResults: 'after_close',
    resultsMode: 'teams', individualDisplay: 'anonymous', status: 'active', timeLimitSeconds: 30, createdAt: 0, ...over,
});

describe('createPollClock', () => {
    it('counts from the time that is left, however wrong the clock of the viewer is', () => {
        const toLocal = createPollClock(() => 9_000_000);
        const local = toLocal({ startedAt: 1_000, remainingMs: 20_000 }, poll({ startedAt: 1_000 }));
        expect(local.startedAt! + 30_000 - 9_000_000).toBe(20_000);
    });

    it('keeps the start of a poll it has seen, and starts over when the host does', () => {
        let now = 100_000;
        const toLocal = createPollClock(() => now);
        const first = toLocal({ startedAt: 5, remainingMs: 30_000 }, poll());
        now += 7_300;
        expect(toLocal({ startedAt: 5, remainingMs: 22_800 }, poll()).startedAt).toBe(first.startedAt);
        expect(toLocal({ startedAt: 6, remainingMs: 30_000 }, poll()).startedAt).toBe(now);
    });

    it('leaves a poll without a time limit alone', () => {
        const unlimited = poll({ timeLimitSeconds: undefined, startedAt: 7 });
        expect(createPollClock()({ startedAt: 7 }, unlimited)).toBe(unlimited);
    });
});
