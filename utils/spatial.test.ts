import { describe, expect, it } from 'vitest';
import {
    getBoundingBoxSearchRadiusMeters,
    getSafeLongitudeScale,
    gridSizeMetersToKilometers,
    normalizeGeoBoundsTuple,
    normalizeGridSizeMeters,
    scaleGeoBoundsTuple,
} from './spatial';

describe('spatial utilities', () => {
    it('normalizes inverted bounds tuples', () => {
        expect(normalizeGeoBoundsTuple([[20, 30], [10, -5]])).toEqual([[10, -5], [20, 30]]);
    });

    it('scales bounds around their center', () => {
        expect(scaleGeoBoundsTuple([[10, 20], [12, 24]], 1.5)).toEqual([[9.5, 19], [12.5, 25]]);
        expect(scaleGeoBoundsTuple([[12, 24], [10, 20]], 0.5)).toEqual([[10.5, 21], [11.5, 23]]);
    });

    it('converts legacy kilometer grid sizes to meters', () => {
        expect(normalizeGridSizeMeters(1)).toBe(1000);
        expect(normalizeGridSizeMeters(0.5)).toBe(500);
    });

    it('preserves explicit meter grid sizes', () => {
        expect(normalizeGridSizeMeters(1500, 'meters')).toBe(1500);
        expect(gridSizeMetersToKilometers(1500)).toBe(1.5);
    });

    it('keeps longitude scale finite near the poles', () => {
        expect(getSafeLongitudeScale(89.999999)).toBeGreaterThan(0);
        expect(getSafeLongitudeScale(-89.999999)).toBeGreaterThan(0);
    });

    it('computes a viewport radius that covers map corners', () => {
        const radius = getBoundingBoxSearchRadiusMeters({
            north: 51.52,
            south: 51.5,
            east: -0.06,
            west: -0.12,
        });

        expect(radius).toBeGreaterThan(2000);
        expect(radius).toBeLessThan(3000);
    });
});
