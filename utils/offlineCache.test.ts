import { afterEach, describe, expect, it, vi } from 'vitest';
import { cachePresenterState, clearExpiredCache, deleteCachedState, getCachedState } from './offlineCache';
import type { ScenarioState } from '../types';

/** A database that opens, and then refuses every transaction, like one the browser has closed. */
const stubClosedDatabase = () => {
    const database = {
        close: vi.fn(),
        transaction: () => {
            throw new DOMException('The database connection is closing.', 'InvalidStateError');
        },
    };
    vi.stubGlobal('indexedDB', {
        open: () => {
            const request: { result: unknown; onsuccess?: () => void } = { result: database };
            queueMicrotask(() => request.onsuccess?.());
            return request;
        },
    });
};

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('offline cache', () => {
    it('never fails for the caller when the browser refuses the database', async () => {
        stubClosedDatabase();
        vi.spyOn(console, 'error').mockImplementation(() => {});

        await expect(cachePresenterState('ABC', {} as ScenarioState, 0, 1)).resolves.toBeUndefined();
        await expect(getCachedState('ABC')).resolves.toBeNull();
        await expect(deleteCachedState('ABC')).resolves.toBeUndefined();
        await expect(clearExpiredCache()).resolves.toBe(0);
    });
});
