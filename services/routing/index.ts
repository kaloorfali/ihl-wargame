import type { MapArrow, Position, RouteSnapMode } from '../../types';
import {
    buildRouteArrowFields,
    buildRouteGeometryResult,
    sanitizeRoutePoints,
    type RouteGeometryResult,
} from './routeGeometry';
import { canResolveOsmRoadRoute, resolveOsmRoadRoute } from './osmRoadRouter';
import { resolveOsrmRoadRoute } from './osrmRoadRouter';

export {
    buildDirectRoutePoints,
    buildRouteArrowFields,
    calculateRouteDistanceMeters,
    getArrowRoutePoints,
    interpolateAlongRoute,
    normalizeRoutePoints,
    reshapeRouteForEndpoints,
    type RouteGeometryResult,
} from './routeGeometry';

export {
    canResolveOsmRoadRoute,
} from './osmRoadRouter';

export interface ResolveRouteInput {
    from?: Position;
    to?: Position;
    start?: Position;
    end?: Position;
    waypoints?: Position[];
    snapMode?: RouteSnapMode;
    // Try the OSRM driving service before the local Overpass graph. OSRM returns
    // a routable path in a single call and is markedly more reliable than the
    // heavier Overpass graph build, so point-to-point callers (e.g. recorded
    // movement legs) prefer it.
    preferOsrm?: boolean;
}

export const resolveRoute = async ({
    from,
    to,
    start,
    end,
    waypoints = [],
    snapMode = 'ROAD',
    preferOsrm = false,
}: ResolveRouteInput): Promise<RouteGeometryResult> => {
    const routeStart = start ?? from;
    const routeEnd = end ?? to;
    if (!routeStart || !routeEnd) {
        return buildRouteGeometryResult(
            { lat: 0, lng: 0 },
            { lat: 0, lng: 0 },
            [],
            'FAILED',
            'routing',
            'Route requires start and end points.',
        );
    }
    if (snapMode === 'FREE') {
        return buildRouteGeometryResult(routeStart, routeEnd, waypoints, 'READY', 'free');
    }

    const controlPoints = sanitizeRoutePoints([routeStart, ...waypoints, routeEnd]);
    const canUseLocalRoadGraph = canResolveOsmRoadRoute(controlPoints);
    const resolveWithOsrmFirst = async (): Promise<RouteGeometryResult> => {
        const osrmRoute = await resolveOsrmRoadRoute(routeStart, routeEnd, waypoints);
        if (osrmRoute.status !== 'FALLBACK') {
            return osrmRoute;
        }
        if (canUseLocalRoadGraph) {
            const localRoute = await resolveOsmRoadRoute(routeStart, routeEnd, waypoints);
            if (localRoute.status !== 'FALLBACK') {
                return localRoute;
            }
        }
        return osrmRoute;
    };
    const resolveWithLocalFirst = async (): Promise<RouteGeometryResult> => {
        const localRoute = await resolveOsmRoadRoute(routeStart, routeEnd, waypoints);
        if (localRoute.status !== 'FALLBACK') {
            return localRoute;
        }
        const osrmRoute = await resolveOsrmRoadRoute(routeStart, routeEnd, waypoints);
        return osrmRoute.status === 'FALLBACK' ? localRoute : osrmRoute;
    };

    const roadRoute = preferOsrm || !canUseLocalRoadGraph
        ? await resolveWithOsrmFirst()
        : await resolveWithLocalFirst();

    if (snapMode === 'MIXED' && roadRoute.status === 'FALLBACK') {
        return {
            ...roadRoute,
            status: 'PARTIAL',
        };
    }
    return roadRoute;
};

export const resolveRouteArrowFields = async ({
    from,
    to,
    start,
    end,
    waypoints = [],
    snapMode = 'ROAD',
}: ResolveRouteInput): Promise<Partial<MapArrow>> => {
    const routeStart = start ?? from;
    const routeEnd = end ?? to;
    if (!routeStart || !routeEnd) {
        return buildRouteArrowFields({
            start: { lat: 0, lng: 0 },
            end: { lat: 0, lng: 0 },
            waypoints,
            snapMode,
            status: 'FAILED',
            provider: 'routing',
            error: 'Route requires start and end points.',
        });
    }
    const result = await resolveRoute({ start: routeStart, end: routeEnd, waypoints, snapMode });
    return {
        ...buildRouteArrowFields({
            start: routeStart,
            end: routeEnd,
            waypoints,
            snapMode,
            status: result.status,
            provider: result.provider,
            error: result.error,
        }),
        routePoints: result.points,
        routeDistanceMeters: result.distanceMeters,
        routeDurationSeconds: result.durationSeconds,
        routeUpdatedAt: Date.now(),
    };
};
