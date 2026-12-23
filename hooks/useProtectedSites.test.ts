import { describe, expect, it } from 'vitest';
import {
    getProtectedSiteSearchViewport,
    isProtectedSiteWithinBounds,
} from './useProtectedSites';

describe('useProtectedSites helpers', () => {
    it('derives a search radius that covers the visible viewport', () => {
        const viewport = getProtectedSiteSearchViewport({
            north: 51.55,
            south: 51.45,
            east: -0.02,
            west: -0.18,
        });

        expect(viewport.center.lat).toBeCloseTo(51.5, 6);
        expect(viewport.center.lng).toBeCloseTo(-0.1, 6);
        expect(viewport.radiusMeters).toBeGreaterThan(7000);
        expect(viewport.radiusMeters).toBeLessThan(9000);
    });

    it('filters provider results down to the actual visible bounds', () => {
        const bounds = {
            north: 51.55,
            south: 51.45,
            east: -0.02,
            west: -0.18,
        };

        expect(isProtectedSiteWithinBounds({
            id: 'inside',
            name: 'Visible School',
            category: 'SCHOOL',
            location: { lat: 51.5, lng: -0.1 },
            precision: 'CENTROID',
            sourceProvider: 'OSM',
        }, bounds)).toBe(true);

        expect(isProtectedSiteWithinBounds({
            id: 'outside',
            name: 'Outside School',
            category: 'SCHOOL',
            location: { lat: 52.2, lng: -0.1 },
            precision: 'CENTROID',
            sourceProvider: 'OSM',
        }, bounds)).toBe(false);
    });
});
