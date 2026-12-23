import type { MapArrow, Position, RouteResolutionStatus, RouteSnapMode } from '../../types';

const EARTH_RADIUS_METERS = 6_371_008.8;
const POSITION_EPSILON = 0.0000001;
export const DEFAULT_ROUTE_SPEED_MPS = 1.4;

export interface RouteGeometryResult {
    points: Position[];
    status: RouteResolutionStatus;
    provider: string;
    distanceMeters: number;
    durationSeconds: number;
    error?: string;
}

export interface BuildRouteArrowFieldsInput {
    from?: Position;
    to?: Position;
    start?: Position;
    end?: Position;
    waypoints?: Position[];
    routePoints?: Position[];
    snapMode?: RouteSnapMode;
    status?: RouteResolutionStatus;
    provider?: string;
    error?: string;
}

export const isFinitePosition = (value: unknown): value is Position => {
    if (!value || typeof value !== 'object') return false;
    const candidate = value as Position;
    return Number.isFinite(candidate.lat)
        && Number.isFinite(candidate.lng)
        && candidate.lat >= -90
        && candidate.lat <= 90
        && candidate.lng >= -180
        && candidate.lng <= 180;
};

export const positionsNearlyEqual = (
    left: Position,
    right: Position,
    epsilon = POSITION_EPSILON,
): boolean => Math.abs(left.lat - right.lat) <= epsilon
    && Math.abs(left.lng - right.lng) <= epsilon
    && Math.abs((left.alt ?? 0) - (right.alt ?? 0)) <= epsilon;

export const sanitizeRoutePoints = (points: readonly Position[] | null | undefined): Position[] => {
    const cleaned: Position[] = [];
    for (const point of points ?? []) {
        if (!isFinitePosition(point)) continue;
        const nextPoint: Position = {
            lat: Math.max(-90, Math.min(90, point.lat)),
            lng: Math.max(-180, Math.min(180, point.lng)),
            ...(Number.isFinite(point.alt) ? { alt: point.alt } : {}),
        };
        const previous = cleaned[cleaned.length - 1];
        if (!previous || !positionsNearlyEqual(previous, nextPoint)) {
            cleaned.push(nextPoint);
        }
    }
    return cleaned;
};

export const normalizeRoutePoints = sanitizeRoutePoints;

export const buildDirectRoutePoints = (
    from: Position,
    to: Position,
    waypoints: readonly Position[] = [],
): Position[] => sanitizeRoutePoints([from, ...waypoints, to]);

export const calculateDistanceMeters = (from: Position, to: Position): number => {
    const fromLat = from.lat * Math.PI / 180;
    const toLat = to.lat * Math.PI / 180;
    const deltaLat = (to.lat - from.lat) * Math.PI / 180;
    const deltaLng = (to.lng - from.lng) * Math.PI / 180;
    const a = Math.sin(deltaLat / 2) ** 2
        + Math.cos(fromLat) * Math.cos(toLat) * Math.sin(deltaLng / 2) ** 2;
    return EARTH_RADIUS_METERS * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export const calculateRouteDistanceMeters = (points: readonly Position[]): number => {
    const route = sanitizeRoutePoints(points);
    let distance = 0;
    for (let index = 1; index < route.length; index += 1) {
        distance += calculateDistanceMeters(route[index - 1], route[index]);
    }
    return distance;
};

export const interpolatePosition = (
    from: Position,
    to: Position,
    ratio: number,
): Position => ({
    lat: from.lat + (to.lat - from.lat) * ratio,
    lng: from.lng + (to.lng - from.lng) * ratio,
    ...(from.alt !== undefined || to.alt !== undefined
        ? { alt: (from.alt ?? 0) + ((to.alt ?? 0) - (from.alt ?? 0)) * ratio }
        : {}),
});

export const interpolateAlongRoute = (
    points: readonly Position[] | null | undefined,
    ratio: number,
): Position | null => {
    const route = sanitizeRoutePoints(points ?? []);
    if (route.length === 0) return null;
    if (route.length === 1) return route[0];
    if (ratio <= 0) return route[0];
    if (ratio >= 1) return route[route.length - 1];

    const totalDistance = calculateRouteDistanceMeters(route);
    if (totalDistance <= 0) return route[route.length - 1];

    let walked = 0;
    const targetDistance = totalDistance * ratio;
    for (let index = 1; index < route.length; index += 1) {
        const segmentStart = route[index - 1];
        const segmentEnd = route[index];
        const segmentDistance = calculateDistanceMeters(segmentStart, segmentEnd);
        if (walked + segmentDistance >= targetDistance) {
            const segmentRatio = segmentDistance <= 0
                ? 1
                : (targetDistance - walked) / segmentDistance;
            return interpolatePosition(segmentStart, segmentEnd, segmentRatio);
        }
        walked += segmentDistance;
    }

    return route[route.length - 1];
};

export const reshapeRouteEndpoints = (
    points: readonly Position[] | undefined,
    from: Position,
    to: Position,
    waypoints: readonly Position[] = [],
): Position[] => {
    const route = sanitizeRoutePoints(points ?? []);
    if (route.length >= 2) {
        return sanitizeRoutePoints([from, ...route.slice(1, -1), to]);
    }
    return buildDirectRoutePoints(from, to, waypoints);
};

export const reshapeRouteForEndpoints = reshapeRouteEndpoints;

export const buildRouteGeometryResult = (
    from: Position,
    to: Position,
    waypoints: readonly Position[] = [],
    status: RouteResolutionStatus = 'FALLBACK',
    provider = 'direct',
    error?: string,
): RouteGeometryResult => {
    const points = buildDirectRoutePoints(from, to, waypoints);
    const distanceMeters = calculateRouteDistanceMeters(points);
    return {
        points,
        status,
        provider,
        distanceMeters,
        durationSeconds: Math.round(distanceMeters / DEFAULT_ROUTE_SPEED_MPS),
        ...(error ? { error } : {}),
    };
};

export const buildRouteArrowFields = ({
    from,
    to,
    start,
    end,
    waypoints = [],
    routePoints,
    snapMode = 'ROAD',
    status = snapMode === 'FREE' ? 'READY' : 'PENDING',
    provider = snapMode === 'FREE' ? 'free' : 'pending',
    error,
}: BuildRouteArrowFieldsInput): Partial<MapArrow> => {
    const routeStart = start ?? from;
    const routeEnd = end ?? to;
    if (!routeStart || !routeEnd) {
        return {
            pathMode: 'ROUTED',
            routeSnapMode: snapMode,
            routeStatus: 'FAILED',
            routeProvider: provider,
            routeError: 'Route requires start and end points.',
            routeUpdatedAt: Date.now(),
        };
    }
    const points = routePoints && routePoints.length >= 2
        ? reshapeRouteEndpoints(routePoints, routeStart, routeEnd, waypoints)
        : buildDirectRoutePoints(routeStart, routeEnd, waypoints);
    const distanceMeters = calculateRouteDistanceMeters(points);
    const route = {
        points,
        status,
        provider,
        distanceMeters,
        durationSeconds: Math.round(distanceMeters / DEFAULT_ROUTE_SPEED_MPS),
        ...(error ? { error } : {}),
    };
    return {
        pathMode: 'ROUTED',
        routeSnapMode: snapMode,
        routeStatus: route.status,
        routeProvider: route.provider,
        routeError: route.error,
        routePoints: route.points,
        routeWaypoints: sanitizeRoutePoints(waypoints),
        routeDistanceMeters: route.distanceMeters,
        routeDurationSeconds: route.durationSeconds,
        routeUpdatedAt: Date.now(),
    };
};

export const getArrowRoutePoints = (
    arrow: Pick<MapArrow, 'from' | 'to' | 'routePoints' | 'routeWaypoints' | 'pathMode'>,
    from: Position = arrow.from,
    to: Position = arrow.to,
): Position[] => {
    if (arrow.pathMode !== 'ROUTED') {
        return [from, to];
    }
    return reshapeRouteEndpoints(arrow.routePoints, from, to, arrow.routeWaypoints ?? []);
};
