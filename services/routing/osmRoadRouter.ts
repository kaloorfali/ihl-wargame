import type { Position } from '../../types';
import { safeLocalStorage } from '../../utils/browserGuards';
import {
    buildRouteGeometryResult,
    calculateDistanceMeters,
    calculateRouteDistanceMeters,
    DEFAULT_ROUTE_SPEED_MPS,
    sanitizeRoutePoints,
    type RouteGeometryResult,
} from './routeGeometry';

const OVERPASS_PROXY_URL = '/api/data/overpass';
const OVERPASS_DIRECT_URL = 'https://overpass-api.de/api/interpreter';
const ROAD_CACHE_PREFIX = 'ihl_route_graph_v1:';
const ROAD_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const OVERPASS_REQUEST_TIMEOUT_MS = 20_000;
export const MAX_LOCAL_ROAD_ROUTE_EXTENT_METERS = 30_000;
const MIN_BBOX_BUFFER_METERS = 850;
const MAX_GRAPH_NODES = 18_000;
const PARTIAL_SNAP_DISTANCE_METERS = 500;

interface OverpassGeometryPoint {
    lat: number;
    lon: number;
}

interface OverpassWayElement {
    type: 'way';
    id: number;
    geometry?: OverpassGeometryPoint[];
}

interface OverpassResponse {
    elements?: OverpassWayElement[];
}

interface RoadNode {
    id: string;
    position: Position;
}

interface RoadEdge {
    to: string;
    distance: number;
}

interface RoadGraph {
    nodes: Map<string, RoadNode>;
    edges: Map<string, RoadEdge[]>;
}

interface RoadGraphCacheEntry {
    expiresAt: number;
    response: OverpassResponse;
}

const memoryCache = new Map<string, RoadGraphCacheEntry>();

const nodeKey = (position: Position): string => `${position.lat.toFixed(7)},${position.lng.toFixed(7)}`;

const computeBoundingBox = (points: readonly Position[]) => {
    const route = sanitizeRoutePoints(points);
    const first = route[0];
    const bounds = route.reduce((acc, point) => ({
        north: Math.max(acc.north, point.lat),
        south: Math.min(acc.south, point.lat),
        east: Math.max(acc.east, point.lng),
        west: Math.min(acc.west, point.lng),
    }), {
        north: first.lat,
        south: first.lat,
        east: first.lng,
        west: first.lng,
    });

    const maxSpanMeters = Math.max(
        calculateDistanceMeters({ lat: bounds.north, lng: bounds.west }, { lat: bounds.south, lng: bounds.west }),
        calculateDistanceMeters({ lat: bounds.north, lng: bounds.west }, { lat: bounds.north, lng: bounds.east }),
    );
    const bufferMeters = Math.max(MIN_BBOX_BUFFER_METERS, Math.min(2_500, maxSpanMeters * 0.08));
    const bufferLat = bufferMeters / 111_320;
    const centerLat = (bounds.north + bounds.south) / 2;
    const metersPerLngDegree = Math.max(1, 111_320 * Math.cos(centerLat * Math.PI / 180));
    const bufferLng = bufferMeters / metersPerLngDegree;

    return {
        north: Math.min(90, bounds.north + bufferLat),
        south: Math.max(-90, bounds.south - bufferLat),
        east: Math.min(180, bounds.east + bufferLng),
        west: Math.max(-180, bounds.west - bufferLng),
        maxSpanMeters,
    };
};

export const getOsmRoadRouteExtentMeters = (points: readonly Position[]): number => {
    const route = sanitizeRoutePoints(points);
    if (route.length < 2) return 0;
    return computeBoundingBox(route).maxSpanMeters;
};

export const canResolveOsmRoadRoute = (points: readonly Position[]): boolean => {
    const route = sanitizeRoutePoints(points);
    return route.length >= 2 && getOsmRoadRouteExtentMeters(route) <= MAX_LOCAL_ROAD_ROUTE_EXTENT_METERS;
};

const buildOverpassQuery = (points: readonly Position[]): string | null => {
    const route = sanitizeRoutePoints(points);
    if (route.length < 2) return null;
    const bounds = computeBoundingBox(route);
    if (bounds.maxSpanMeters > MAX_LOCAL_ROAD_ROUTE_EXTENT_METERS) {
        return null;
    }

    return [
        '[out:json][timeout:25];',
        '(',
        `way["highway"]["highway"!~"^(footway|steps|cycleway|path|bridleway|corridor|platform)$"](${bounds.south},${bounds.west},${bounds.north},${bounds.east});`,
        ');',
        'out geom;',
    ].join('');
};

const getCacheKey = (query: string): string => `${ROAD_CACHE_PREFIX}${query}`;

const readCachedResponse = (query: string): OverpassResponse | null => {
    const now = Date.now();
    const memoryEntry = memoryCache.get(query);
    if (memoryEntry && memoryEntry.expiresAt > now) {
        return memoryEntry.response;
    }
    if (memoryEntry) memoryCache.delete(query);

    const storageEntry = safeLocalStorage.getJSON<RoadGraphCacheEntry | null>(getCacheKey(query), null);
    if (storageEntry && storageEntry.expiresAt > now && storageEntry.response) {
        memoryCache.set(query, storageEntry);
        return storageEntry.response;
    }
    return null;
};

const writeCachedResponse = (query: string, response: OverpassResponse): void => {
    const entry = { expiresAt: Date.now() + ROAD_CACHE_TTL_MS, response };
    memoryCache.set(query, entry);
    safeLocalStorage.setJSON(getCacheKey(query), entry);
    if (memoryCache.size > 40) {
        const oldestKey = memoryCache.keys().next().value;
        if (oldestKey) memoryCache.delete(oldestKey);
    }
};

const fetchOverpassRoads = async (query: string): Promise<OverpassResponse> => {
    const cached = readCachedResponse(query);
    if (cached) return cached;

    const isBrowser = typeof window !== 'undefined';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), OVERPASS_REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(isBrowser ? OVERPASS_PROXY_URL : OVERPASS_DIRECT_URL, {
            method: 'POST',
            body: query,
            headers: {
                'Content-Type': 'text/plain; charset=utf-8',
                ...(isBrowser ? {} : { 'User-Agent': 'IHL-Wargame/1.0 route-planning-training' }),
            },
            signal: controller.signal,
        });

        if (!response.ok) {
            throw new Error(`Overpass road lookup failed (${response.status})`);
        }

        const body = await response.json() as OverpassResponse;
        writeCachedResponse(query, body);
        return body;
    } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Overpass road lookup timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

const addGraphNode = (graph: RoadGraph, position: Position): string => {
    const id = nodeKey(position);
    if (!graph.nodes.has(id)) {
        graph.nodes.set(id, { id, position });
    }
    return id;
};

const addGraphEdge = (graph: RoadGraph, from: string, to: string, distance: number): void => {
    if (from === to || distance <= 0 || !Number.isFinite(distance)) return;
    const fromEdges = graph.edges.get(from) ?? [];
    fromEdges.push({ to, distance });
    graph.edges.set(from, fromEdges);

    const toEdges = graph.edges.get(to) ?? [];
    toEdges.push({ to: from, distance });
    graph.edges.set(to, toEdges);
};

const buildRoadGraph = (response: OverpassResponse): RoadGraph => {
    const graph: RoadGraph = { nodes: new Map(), edges: new Map() };
    for (const element of response.elements ?? []) {
        if (element.type !== 'way' || !Array.isArray(element.geometry)) continue;
        const points = element.geometry
            .map(point => ({ lat: point.lat, lng: point.lon }))
            .filter((point): point is Position => (
                Number.isFinite(point.lat)
                && Number.isFinite(point.lng)
            ));
        for (let index = 1; index < points.length; index += 1) {
            const from = addGraphNode(graph, points[index - 1]);
            const to = addGraphNode(graph, points[index]);
            addGraphEdge(graph, from, to, calculateDistanceMeters(points[index - 1], points[index]));
            if (graph.nodes.size > MAX_GRAPH_NODES) {
                return graph;
            }
        }
    }
    return graph;
};

const findNearestRoadNode = (graph: RoadGraph, position: Position): { id: string; distance: number } | null => {
    let nearest: { id: string; distance: number } | null = null;
    for (const node of graph.nodes.values()) {
        const distance = calculateDistanceMeters(position, node.position);
        if (!nearest || distance < nearest.distance) {
            nearest = { id: node.id, distance };
        }
    }
    return nearest;
};

const reconstructPath = (previous: Map<string, string>, endId: string): string[] => {
    const path = [endId];
    let current = endId;
    while (previous.has(current)) {
        current = previous.get(current)!;
        path.push(current);
    }
    return path.reverse();
};

class RoutePriorityQueue {
    private items: { id: string; distance: number }[] = [];

    get size(): number {
        return this.items.length;
    }

    push(item: { id: string; distance: number }): void {
        this.items.push(item);
        this.bubbleUp(this.items.length - 1);
    }

    pop(): { id: string; distance: number } | undefined {
        if (this.items.length === 0) return undefined;
        const first = this.items[0];
        const last = this.items.pop();
        if (last && this.items.length > 0) {
            this.items[0] = last;
            this.bubbleDown(0);
        }
        return first;
    }

    private bubbleUp(index: number): void {
        let currentIndex = index;
        while (currentIndex > 0) {
            const parentIndex = Math.floor((currentIndex - 1) / 2);
            if (this.items[parentIndex].distance <= this.items[currentIndex].distance) {
                break;
            }
            [this.items[parentIndex], this.items[currentIndex]] = [this.items[currentIndex], this.items[parentIndex]];
            currentIndex = parentIndex;
        }
    }

    private bubbleDown(index: number): void {
        let currentIndex = index;
        while (true) {
            const leftIndex = currentIndex * 2 + 1;
            const rightIndex = currentIndex * 2 + 2;
            let smallestIndex = currentIndex;

            if (
                leftIndex < this.items.length
                && this.items[leftIndex].distance < this.items[smallestIndex].distance
            ) {
                smallestIndex = leftIndex;
            }

            if (
                rightIndex < this.items.length
                && this.items[rightIndex].distance < this.items[smallestIndex].distance
            ) {
                smallestIndex = rightIndex;
            }

            if (smallestIndex === currentIndex) {
                break;
            }

            [this.items[currentIndex], this.items[smallestIndex]] = [this.items[smallestIndex], this.items[currentIndex]];
            currentIndex = smallestIndex;
        }
    }
}

const findShortestPath = (graph: RoadGraph, startId: string, endId: string): string[] | null => {
    if (startId === endId) return [startId];

    const distances = new Map<string, number>([[startId, 0]]);
    const previous = new Map<string, string>();
    const visited = new Set<string>();
    const queue = new RoutePriorityQueue();
    queue.push({ id: startId, distance: 0 });

    while (queue.size > 0) {
        const current = queue.pop()!;
        if (visited.has(current.id)) continue;
        if (current.id === endId) {
            return reconstructPath(previous, endId);
        }
        visited.add(current.id);

        for (const edge of graph.edges.get(current.id) ?? []) {
            if (visited.has(edge.to)) continue;
            const nextDistance = current.distance + edge.distance;
            if (nextDistance < (distances.get(edge.to) ?? Number.POSITIVE_INFINITY)) {
                distances.set(edge.to, nextDistance);
                previous.set(edge.to, current.id);
                queue.push({ id: edge.to, distance: nextDistance });
            }
        }
    }

    return null;
};

export const resolveOsmRoadRoute = async (
    from: Position,
    to: Position,
    waypoints: readonly Position[] = [],
): Promise<RouteGeometryResult> => {
    const controlPoints = sanitizeRoutePoints([from, ...waypoints, to]);
    if (controlPoints.length < 2) {
        return buildRouteGeometryResult(from, to, waypoints, 'FAILED', 'osm-overpass', 'Route requires two distinct points.');
    }

    const query = buildOverpassQuery(controlPoints);
    if (!query) {
        return buildRouteGeometryResult(from, to, waypoints, 'FALLBACK', 'direct', 'Route is outside the local road-snapping range.');
    }

    try {
        const response = await fetchOverpassRoads(query);
        const graph = buildRoadGraph(response);
        if (graph.nodes.size < 2) {
            return buildRouteGeometryResult(from, to, waypoints, 'FALLBACK', 'direct', 'No routable roads found near this route.');
        }

        let status: RouteGeometryResult['status'] = 'READY';
        const routePoints: Position[] = [controlPoints[0]];
        for (let index = 1; index < controlPoints.length; index += 1) {
            const segmentStart = controlPoints[index - 1];
            const segmentEnd = controlPoints[index];
            const nearestStart = findNearestRoadNode(graph, segmentStart);
            const nearestEnd = findNearestRoadNode(graph, segmentEnd);
            if (!nearestStart || !nearestEnd) {
                status = 'PARTIAL';
                routePoints.push(segmentEnd);
                continue;
            }
            if (nearestStart.distance > PARTIAL_SNAP_DISTANCE_METERS || nearestEnd.distance > PARTIAL_SNAP_DISTANCE_METERS) {
                status = 'PARTIAL';
            }
            const roadPath = findShortestPath(graph, nearestStart.id, nearestEnd.id);
            if (!roadPath) {
                status = 'PARTIAL';
                routePoints.push(segmentEnd);
                continue;
            }

            const roadPoints = roadPath
                .map(id => graph.nodes.get(id)?.position)
                .filter((point): point is Position => Boolean(point));
            routePoints.push(...roadPoints, segmentEnd);
        }

        const points = sanitizeRoutePoints(routePoints);
        const distanceMeters = calculateRouteDistanceMeters(points);
        return {
            points,
            status,
            provider: 'osm-overpass',
            distanceMeters,
            durationSeconds: Math.round(distanceMeters / DEFAULT_ROUTE_SPEED_MPS),
            ...(status === 'PARTIAL' ? { error: 'Some endpoints or waypoints were connected off-road to the nearest road.' } : {}),
        };
    } catch (error) {
        return buildRouteGeometryResult(
            from,
            to,
            waypoints,
            'FALLBACK',
            'direct',
            error instanceof Error ? error.message : 'Road route lookup failed.',
        );
    }
};
