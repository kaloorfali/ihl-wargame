// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveRoute } from './index';
import {
    canResolveOsmRoadRoute,
    resolveOsmRoadRoute,
} from './osmRoadRouter';

const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
});

describe('road routing providers', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('keeps Overpass road snapping limited to local route extents', () => {
        expect(canResolveOsmRoadRoute([
            { lat: 59.33, lng: 18.06 },
            { lat: 59.34, lng: 18.07 },
        ])).toBe(true);

        expect(canResolveOsmRoadRoute([
            { lat: 0, lng: 0 },
            { lat: 0, lng: 1 },
        ])).toBe(false);
    });

    it('does not ask Overpass for route extents outside the local graph range', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const result = await resolveOsmRoadRoute(
            { lat: 0, lng: 0 },
            { lat: 0, lng: 1 },
        );

        expect(fetchMock).not.toHaveBeenCalled();
        expect(result.status).toBe('FALLBACK');
        expect(result.provider).toBe('direct');
        expect(result.error).toMatch(/local road-snapping range/i);
    });

    it('resolves a simple local Overpass road graph', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({
            elements: [{
                type: 'way',
                id: 1,
                geometry: [
                    { lat: 0.01, lon: 0.01 },
                    { lat: 0.01, lon: 0.011 },
                    { lat: 0.01, lon: 0.012 },
                ],
            }],
        })));

        const result = await resolveOsmRoadRoute(
            { lat: 0.01, lng: 0.01 },
            { lat: 0.01, lng: 0.012 },
        );

        expect(result.status).toBe('READY');
        expect(result.provider).toBe('osm-overpass');
        expect(result.points.length).toBeGreaterThanOrEqual(3);
        expect(result.points).toContainEqual({ lat: 0.01, lng: 0.011 });
        expect(result.distanceMeters).toBeGreaterThan(0);
    });

    it('uses OSRM instead of the local graph for long road routes', async () => {
        const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
            expect(String(input)).toBe('/api/data/osrm');
            return jsonResponse({
                code: 'Ok',
                routes: [{
                    distance: 120000,
                    duration: 3600,
                    geometry: {
                        type: 'LineString',
                        coordinates: [
                            [0, 0],
                            [0.5, 0.1],
                            [1, 0],
                        ],
                    },
                }],
            });
        });
        vi.stubGlobal('fetch', fetchMock);

        const result = await resolveRoute({
            start: { lat: 0, lng: 0 },
            end: { lat: 0, lng: 1 },
            snapMode: 'ROAD',
        });

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(result.status).toBe('READY');
        expect(result.provider).toBe('osrm');
        expect(result.points).toContainEqual({ lat: 0.1, lng: 0.5 });
    });

    it('tries OSRM when a local route has no routable Overpass graph', async () => {
        const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
            const url = String(input);
            if (url === '/api/data/overpass') {
                return jsonResponse({ elements: [] });
            }
            if (url === '/api/data/osrm') {
                return jsonResponse({
                    code: 'Ok',
                    routes: [{
                        geometry: {
                            type: 'LineString',
                            coordinates: [
                                [18.06, 59.33],
                                [18.061, 59.331],
                                [18.062, 59.332],
                            ],
                        },
                    }],
                });
            }
            return jsonResponse({ error: 'unexpected url' }, 500);
        });
        vi.stubGlobal('fetch', fetchMock);

        const result = await resolveRoute({
            start: { lat: 59.33, lng: 18.06 },
            end: { lat: 59.332, lng: 18.062 },
            snapMode: 'ROAD',
        });

        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(result.status).toBe('READY');
        expect(result.provider).toBe('osrm');
    });
});
