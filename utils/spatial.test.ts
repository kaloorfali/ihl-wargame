import { describe, expect, it } from 'vitest';
import {
    getBoundingBoxSearchRadiusMeters,
    getSafeLongitudeScale,
    gridSizeMetersToKilometers,
    interpolatePosition,
    moveGeoBounds,
    normalizeGeoBoundsTuple,
    normalizeGridSizeMeters,
    normalizeLongitude,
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

    it('gives a longitude between -180 and 180 for every copy of the world', () => {
        expect([18, -180, 180, 181.5, -190, 378, 540].map(normalizeLongitude)).toEqual([18, -180, 180, -178.5, 170, 18, -180]);
    });

    it('moves an image without taking it off the map', () => {
        expect(moveGeoBounds([[10, 20], [12, 24]], 1, -2)).toEqual([[11, 18], [13, 22]]);
        expect(moveGeoBounds([[10, 176], [12, 178]], 0, 2.5)).toEqual([[10, 178], [12, 180]]);
        expect(moveGeoBounds([[10, 176], [12, 178]], 0, 6)).toEqual([[10, -178], [12, -176]]);
        expect(moveGeoBounds([[80, 0], [88, 4]], 30, 0)).toEqual([[82, 0], [90, 4]]);
    });

    it('goes the short way over the date line between two points', () => {
        const middle = interpolatePosition({ lat: 10, lng: 179 }, { lat: 20, lng: -179 }, 0.75);
        expect(middle.lat).toBeCloseTo(17.5);
        expect(middle.lng).toBeCloseTo(-179.5);
        expect(interpolatePosition({ lat: 0, lng: 0, alt: 100 }, { lat: 2, lng: 4, alt: 200 }, 0.5))
            .toEqual({ lat: 1, lng: 2, alt: 150 });
    });
});
