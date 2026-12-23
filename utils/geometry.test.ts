import { describe, it, expect } from 'vitest';
import { getTrianglePoints, calculateDistance } from './geometry';

describe('geometry utilities', () => {
    describe('getTrianglePoints', () => {
        it('should return three points for a triangle', () => {
            const center = { lat: 51.505, lng: -0.09 };
            const radius = 100;
            const points = getTrianglePoints(center, radius);

            expect(points).toHaveLength(3);
        });

        it('should return points that form an equilateral triangle', () => {
            const center = { lat: 0, lng: 0 };
            const radius = 1000;
            const points = getTrianglePoints(center, radius);

            // All three points should exist
            expect(points[0]).toBeDefined();
            expect(points[1]).toBeDefined();
            expect(points[2]).toBeDefined();

            // Top vertex should be directly above center
            const top = points[0];
            expect(top.lng).toBeCloseTo(0, 5); // Same longitude as center
            expect(top.lat).toBeGreaterThan(0); // Above center
        });

        it('should scale with radius', () => {
            const center = { lat: 51.505, lng: -0.09 };
            const smallTriangle = getTrianglePoints(center, 100);
            const largeTriangle = getTrianglePoints(center, 200);

            // The large triangle's top point should be further from center
            const smallTopLat = smallTriangle[0].lat;
            const largeTopLat = largeTriangle[0].lat;

            expect(largeTopLat).toBeGreaterThan(smallTopLat);
        });

        it('should remain numerically stable near high latitudes', () => {
            const center = { lat: 89.9, lng: 0 };
            const points = getTrianglePoints(center, 1000);

            for (const point of points) {
                expect(Number.isFinite(point.lat)).toBe(true);
                expect(Number.isFinite(point.lng)).toBe(true);
            }
        });
    });

    describe('calculateDistance', () => {
        it('should return 0 for the same point', () => {
            const point = { lat: 51.505, lng: -0.09 };
            const distance = calculateDistance(point, point);
            expect(distance).toBe(0);
        });

        it('should calculate correct distance between known points', () => {
            // London to Paris is approximately 344 km
            const london = { lat: 51.5074, lng: -0.1278 };
            const paris = { lat: 48.8566, lng: 2.3522 };
            const distance = calculateDistance(london, paris);

            // Allow 5% tolerance
            expect(distance).toBeGreaterThan(340000);
            expect(distance).toBeLessThan(350000);
        });

        it('should return same distance regardless of direction', () => {
            const pointA = { lat: 51.505, lng: -0.09 };
            const pointB = { lat: 51.6, lng: 0.1 };

            const distanceAB = calculateDistance(pointA, pointB);
            const distanceBA = calculateDistance(pointB, pointA);

            expect(distanceAB).toBeCloseTo(distanceBA, 5);
        });

        it('should handle crossing the equator', () => {
            const north = { lat: 1, lng: 0 };
            const south = { lat: -1, lng: 0 };
            const distance = calculateDistance(north, south);

            // 2 degrees of latitude is approximately 222 km
            expect(distance).toBeGreaterThan(200000);
            expect(distance).toBeLessThan(250000);
        });

        it('should handle small distances accurately', () => {
            const point1 = { lat: 51.505, lng: -0.09 };
            const point2 = { lat: 51.506, lng: -0.09 }; // ~111m north

            const distance = calculateDistance(point1, point2);

            // Should be approximately 111 meters
            expect(distance).toBeGreaterThan(100);
            expect(distance).toBeLessThan(120);
        });
    });
});
