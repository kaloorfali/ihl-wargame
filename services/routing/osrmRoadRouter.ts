import type { Position } from '../../types';
import { safeLocalStorage } from '../../utils/browserGuards';
import {
    buildRouteGeometryResult,
    calculateRouteDistanceMeters,
    DEFAULT_ROUTE_SPEED_MPS,
    sanitizeRoutePoints,
    type RouteGeometryResult,
} from './routeGeometry';

const OSRM_PROXY_URL = '/api/data/osrm';
const OSRM_DIRECT_ROUTE_URL = 'https://router.project-osrm.org/route/v1/driving';
const OSRM_CACHE_PREFIX = 'ihl_route_osrm_v1:';
const OSRM_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const OSRM_REQUEST_TIMEOUT_MS = 20_000;
const MAX_OSRM_ROUTE_POINTS = 25;

interface OsrmGeometry {
    type?: string;
    coordinates?: [number, number][];
}

interface OsrmRoute {
    distance?: number;
    duration?: number;
    geometry?: OsrmGeometry;
}

interface OsrmResponse {
    code?: string;
    message?: string;
    routes?: OsrmRoute[];
}

interface OsrmCacheEntry {
    expiresAt: number;
    response: OsrmResponse;
}

const memoryCache = new Map<string, OsrmCacheEntry>();

const getCacheKey = (points: readonly Position[]): string => {
    const route = sanitizeRoutePoints(points);
    return `${OSRM_CACHE_PREFIX}${route.map(point => `${point.lat.toFixed(6)},${point.lng.toFixed(6)}`).join(';')}`;
};

const buildDirectOsrmUrl = (points: readonly Position[]): string => {
    const coordinates = sanitizeRoutePoints(points)
        .map(point => `${point.lng},${point.lat}`)
        .join(';');
    return `${OSRM_DIRECT_ROUTE_URL}/${coordinates}?overview=full&geometries=geojson&steps=false`;
};

const readCachedResponse = (points: readonly Position[]): OsrmResponse | null => {
    const key = getCacheKey(points);
    const now = Date.now();
    const memoryEntry = memoryCache.get(key);
    if (memoryEntry && memoryEntry.expiresAt > now) {
        return memoryEntry.response;
    }
    if (memoryEntry) memoryCache.delete(key);

    const storageEntry = safeLocalStorage.getJSON<OsrmCacheEntry | null>(key, null);
    if (storageEntry && storageEntry.expiresAt > now && storageEntry.response) {
        memoryCache.set(key, storageEntry);
        return storageEntry.response;
    }
    return null;
};

const writeCachedResponse = (points: readonly Position[], response: OsrmResponse): void => {
    const key = getCacheKey(points);
    const entry = { expiresAt: Date.now() + OSRM_CACHE_TTL_MS, response };
    memoryCache.set(key, entry);
    safeLocalStorage.setJSON(key, entry);
    if (memoryCache.size > 40) {
        const oldestKey = memoryCache.keys().next().value;
        if (oldestKey) memoryCache.delete(oldestKey);
    }
};

const parseErrorMessage = async (response: Response): Promise<string> => {
    try {
        const body = await response.json() as { error?: unknown; message?: unknown };
        const message = body.error ?? body.message;
        if (typeof message === 'string' && message.trim()) {
            return message;
        }
    } catch {
        // Ignore malformed error bodies and use the status-based fallback.
    }
    return `OSRM route lookup failed (${response.status}).`;
};

const fetchOsrmRoute = async (points: readonly Position[]): Promise<OsrmResponse> => {
    const cached = readCachedResponse(points);
    if (cached) return cached;

    const route = sanitizeRoutePoints(points);
    const isBrowser = typeof window !== 'undefined';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), OSRM_REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(isBrowser ? OSRM_PROXY_URL : buildDirectOsrmUrl(route), {
            method: isBrowser ? 'POST' : 'GET',
            ...(isBrowser ? { body: JSON.stringify({ points: route }) } : {}),
            headers: {
                ...(isBrowser ? { 'Content-Type': 'application/json' } : {}),
                ...(isBrowser ? {} : { 'User-Agent': 'IHL-Wargame/1.0 route-planning-training' }),
            },
            signal: controller.signal,
        });

        if (!response.ok) {
            throw new Error(await parseErrorMessage(response));
        }

        const body = await response.json() as OsrmResponse;
        writeCachedResponse(route, body);
        return body;
    } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('OSRM route lookup timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

const getOsrmRoutePoints = (response: OsrmResponse): Position[] => {
    if (response.code && response.code !== 'Ok') {
        throw new Error(response.message || `OSRM route lookup failed (${response.code}).`);
    }

    const route = response.routes?.[0];
    const coordinates = route?.geometry?.coordinates;
    if (!route || !Array.isArray(coordinates) || coordinates.length < 2) {
        throw new Error('No routable road path found for this distance.');
    }

    return sanitizeRoutePoints(coordinates.map(([lng, lat]) => ({ lat, lng })));
};

export const resolveOsrmRoadRoute = async (
    from: Position,
    to: Position,
    waypoints: readonly Position[] = [],
): Promise<RouteGeometryResult> => {
    const controlPoints = sanitizeRoutePoints([from, ...waypoints, to]);
    if (controlPoints.length < 2) {
        return buildRouteGeometryResult(from, to, waypoints, 'FAILED', 'osrm', 'Route requires two distinct points.');
    }
    if (controlPoints.length > MAX_OSRM_ROUTE_POINTS) {
        return buildRouteGeometryResult(from, to, waypoints, 'FALLBACK', 'direct', 'Route has too many waypoints for road routing.');
    }

    try {
        const response = await fetchOsrmRoute(controlPoints);
        const osrmPoints = getOsrmRoutePoints(response);
        const points = sanitizeRoutePoints([controlPoints[0], ...osrmPoints, controlPoints[controlPoints.length - 1]]);
        const distanceMeters = calculateRouteDistanceMeters(points);
        return {
            points,
            status: 'READY',
            provider: 'osrm',
            distanceMeters,
            durationSeconds: Math.round(distanceMeters / DEFAULT_ROUTE_SPEED_MPS),
        };
    } catch (error) {
        return buildRouteGeometryResult(
            from,
            to,
            waypoints,
            'FALLBACK',
            'direct',
            error instanceof Error ? error.message : 'Long-distance road route lookup failed.',
        );
    }
};
