import { describe, expect, it } from 'vitest';
import {
    buildDirectRoutePoints,
    buildRouteArrowFields,
    calculateRouteDistanceMeters,
    interpolateAlongRoute,
    reshapeRouteForEndpoints,
} from './routeGeometry';

describe('routeGeometry', () => {
    it('builds route fields with endpoints, waypoints, and distance', () => {
        const start = { lat: 51.5, lng: -0.12 };
        const waypoint = { lat: 51.501, lng: -0.11 };
        const end = { lat: 51.502, lng: -0.1 };

        const fields = buildRouteArrowFields({
            start,
            end,
            waypoints: [waypoint],
            snapMode: 'FREE',
            provider: 'test',
        });

        expect(fields.pathMode).toBe('ROUTED');
        expect(fields.routeSnapMode).toBe('FREE');
        expect(fields.routePoints).toEqual([start, waypoint, end]);
        expect(fields.routeWaypoints).toEqual([waypoint]);
        expect(fields.routeDistanceMeters ?? 0).toBeGreaterThan(0);
    });

    it('interpolates along the full routed geometry instead of the straight endpoint chord', () => {
        const points = buildDirectRoutePoints(
            { lat: 0, lng: 0 },
            { lat: 0, lng: 2 },
            [{ lat: 0, lng: 1 }],
        );

        const halfway = interpolateAlongRoute(points, 0.5);

        expect(halfway?.lat).toBeCloseTo(0, 6);
        expect(halfway?.lng).toBeCloseTo(1, 3);
        expect(calculateRouteDistanceMeters(points)).toBeGreaterThan(200000);
    });

    it('reshapes cached route geometry when linked endpoints move', () => {
        const route = [
            { lat: 1, lng: 1 },
            { lat: 1.1, lng: 1.1 },
            { lat: 1.2, lng: 1.2 },
        ];

        const reshaped = reshapeRouteForEndpoints(route, { lat: 2, lng: 2 }, { lat: 3, lng: 3 });

        expect(reshaped[0]).toEqual({ lat: 2, lng: 2 });
        expect(reshaped[1]).toEqual(route[1]);
        expect(reshaped[2]).toEqual({ lat: 3, lng: 3 });
    });
});
