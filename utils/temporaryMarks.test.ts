import { describe, expect, it, vi } from 'vitest';
import { INITIAL_STATE } from '../constants';
import {
    getNextTemporaryMarkExpiry,
    getTemporaryMarkExpiresAt,
    removeExpiredTemporaryMarks,
    TEMPORARY_MARK_LIFETIME_MS,
} from './temporaryMarks';

describe('temporaryMarks', () => {
    it('creates expiry timestamps only for temporary marks', () => {
        vi.useFakeTimers();
        vi.setSystemTime(10_000);

        expect(getTemporaryMarkExpiresAt('TEMPORARY')).toBe(10_000 + TEMPORARY_MARK_LIFETIME_MS);
        expect(getTemporaryMarkExpiresAt('PERMANENT')).toBeUndefined();
        expect(getTemporaryMarkExpiresAt(undefined)).toBeUndefined();

        vi.useRealTimers();
    });

    it('removes expired rulers and drawings while preserving permanent marks', () => {
        const state = {
            ...INITIAL_STATE,
            rulers: [
                { id: 'expired-ruler', from: { lat: 0, lng: 0 }, to: { lat: 0, lng: 1 }, expiresAt: 90 },
                { id: 'permanent-ruler', from: { lat: 0, lng: 0 }, to: { lat: 1, lng: 0 } },
                { id: 'future-ruler', from: { lat: 0, lng: 0 }, to: { lat: 1, lng: 1 }, expiresAt: 150 },
            ],
            drawings: [
                { id: 'expired-drawing', points: [{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }], color: '#ef4444', expiresAt: 100 },
                { id: 'permanent-drawing', points: [{ lat: 1, lng: 0 }, { lat: 1, lng: 1 }], color: '#3b82f6' },
            ],
        };

        const cleaned = removeExpiredTemporaryMarks(state, 100);

        expect(cleaned.rulers.map((ruler) => ruler.id)).toEqual(['permanent-ruler', 'future-ruler']);
        expect(cleaned.drawings.map((drawing) => drawing.id)).toEqual(['permanent-drawing']);
        expect(getNextTemporaryMarkExpiry(cleaned)).toBe(150);
    });
});
