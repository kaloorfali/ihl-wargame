import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { generateId } from './id';

describe('generateId', () => {
    describe('with crypto.randomUUID available', () => {
        it('should return a valid UUID format', () => {
            const id = generateId();
            // UUID v4 format: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
            expect(id).toMatch(
                /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
            );
        });

        it('should generate unique IDs', () => {
            const ids = new Set<string>();
            for (let i = 0; i < 1000; i++) {
                ids.add(generateId());
            }
            expect(ids.size).toBe(1000);
        });

        it('should not generate collisions under rapid calls', () => {
            const ids = Array.from({ length: 100 }, () => generateId());
            const uniqueIds = new Set(ids);
            expect(uniqueIds.size).toBe(100);
        });
    });

    describe('fallback behavior', () => {
        const originalCrypto = global.crypto;

        beforeEach(() => {
            // Remove crypto.randomUUID to test fallback
            Object.defineProperty(global, 'crypto', {
                value: { randomUUID: undefined },
                configurable: true,
            });
        });

        afterEach(() => {
            Object.defineProperty(global, 'crypto', {
                value: originalCrypto,
                configurable: true,
            });
        });

        it('should use fallback format when crypto.randomUUID is unavailable', () => {
            const id = generateId();
            // Fallback format: timestamp-randomstring
            expect(id).toMatch(/^\d+-[a-z0-9]+$/);
        });

        it('should generate unique fallback IDs', () => {
            const ids = new Set<string>();
            for (let i = 0; i < 100; i++) {
                ids.add(generateId());
            }
            expect(ids.size).toBe(100);
        });
    });
});
