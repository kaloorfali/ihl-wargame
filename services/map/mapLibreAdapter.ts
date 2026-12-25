import type { LayerSpecification, Map as MapLibreMap, RasterDEMSourceSpecification, StyleSpecification } from 'maplibre-gl';
import { BoundingBox, CameraState, GeoPoint, Position, TerrainDemProvider } from '../../types';
import { haversineDistance, normalizeLongitude } from '../../utils/spatial';
import { MapBuildingFeatureCandidate, MapBuildingHitQueryOptions, MapEngineAdapter, MapEngineId } from './contracts';

export interface MapLibreBlankStyleOptions {
    tileUrl: string;
    labelTileUrl?: string;
    backgroundColor: string;
    showTiles: boolean;
}

export interface MapLibreTerrainStyleOptions {
    tileUrl: string;
    labelTileUrl?: string;
    backgroundColor: string;
    showTiles: boolean;
    terrainEnabled?: boolean;
    terrainDemProvider?: TerrainDemProvider;
}

export const MAPLIBRE_TERRAIN_SOURCE_ID = 'terrainSource';
export const MAPLIBRE_HILLSHADE_SOURCE_ID = 'hillshadeSource';
export const MAPLIBRE_HILLSHADE_LAYER_ID = 'hills';
export const MAPLIBRE_TERRAIN_DEM_TILEJSON_URL = 'https://tiles.mapterhorn.com/tilejson.json';
export const MAPLIBRE_TERRAIN_DEM_TILE_SIZE = 512;
export const MAPLIBRE_TERRAIN_DEM_MAXZOOM = 12;
export const MAPLIBRE_TERRAIN_DEM_ENCODING = 'terrarium';
export const MAPLIBRE_TERRAIN_EXAGGERATION = 1.8;
const MAPLIBRE_RASTER_TILE_SUBDOMAINS = ['a', 'b', 'c', 'd'] as const;
const DEFAULT_BUILDING_CLICK_HIT_TOLERANCE_PX = 5;
const MAX_BUILDING_CLICK_HIT_TOLERANCE_PX = 32;
const MAX_GROUPED_MULTIPOLYGON_FOOTPRINTS = 8;
const MAX_GROUPED_MULTIPOLYGON_DIAGONAL_METERS = 600;

interface TerrainDemProviderConfig {
    tiles?: readonly string[];
    url?: string;
    tileSize: number;
    attribution: string;
    maxzoom?: number;
}

const TERRAIN_DEM_PROVIDER_CONFIGS: Record<TerrainDemProvider, TerrainDemProviderConfig> = {
    MAPTERHORN: {
        url: MAPLIBRE_TERRAIN_DEM_TILEJSON_URL,
        tileSize: MAPLIBRE_TERRAIN_DEM_TILE_SIZE,
        attribution: '<a href="https://mapterhorn.com/attribution">Mapterhorn</a>',
        // Mapterhorn z13+ coverage is regional; z0-z12 is the global baseline.
        maxzoom: MAPLIBRE_TERRAIN_DEM_MAXZOOM,
    },
    AWS_MAPZEN: {
        tiles: ['https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png'],
        tileSize: 256,
        attribution: '<a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a>',
        maxzoom: 15,
    },
};

interface CreateMapLibreMapEngineAdapterOptions {
    engineId: Extract<MapEngineId, 'maplibre' | 'maplibre-3d' | 'blank'>;
    getMap(): MapLibreMap | null;
    getContainerRect(): DOMRect | null;
    getCamera(): CameraState;
    setCamera(camera: CameraState, options?: { animate?: boolean; durationMs?: number }): void;
}

const readNumericProperty = (properties: Record<string, unknown>, keys: string[]): number | undefined => {
    for (const key of keys) {
        const value = properties[key];
        const numeric = typeof value === 'number'
            ? value
            : typeof value === 'string'
                ? Number(value)
                : NaN;
        if (Number.isFinite(numeric) && numeric >= 0) {
            return numeric;
        }
    }
    return undefined;
};

const readBuildingHeightMeters = (properties: Record<string, unknown>): number | undefined => {
    const explicitHeight = readNumericProperty(properties, ['render_height', 'height', 'building:height']);
    if (explicitHeight !== undefined) {
        return explicitHeight;
    }

    const levels = readNumericProperty(properties, ['levels', 'building:levels', 'render_min_height']);
    return levels !== undefined ? levels * 3 : undefined;
};

const getBuildingLayerIds = (map: MapLibreMap): string[] => {
    const layers: LayerSpecification[] = map.getStyle()?.layers ?? [];
    return layers
        .filter((layer) => {
            const id = layer.id.toLowerCase();
            const sourceLayer = 'source-layer' in layer ? String(layer['source-layer']).toLowerCase() : '';
            return (layer.type === 'fill-extrusion' || layer.type === 'fill')
                && (id.includes('building') || sourceLayer.includes('building'));
        })
        .map((layer) => layer.id);
};

const getFeatureLayerId = (feature: { layer?: unknown }): string => {
    const layer = feature.layer as { id?: unknown } | undefined;
    return typeof layer?.id === 'string' ? layer.id : 'building';
};

const getFootprintKey = (footprint: Position[]): string => (
    footprint
        .map((point) => `${point.lat.toFixed(7)},${point.lng.toFixed(7)}`)
        .join('|')
);

const getFootprintArea = (footprint: Position[]): number => {
    if (footprint.length < 3) {
        return 0;
    }

    return Math.abs(footprint.reduce((sum, point, index) => {
        const next = footprint[(index + 1) % footprint.length];
        return sum + point.lng * next.lat - next.lng * point.lat;
    }, 0) / 2);
};

const getPrimaryFootprint = (footprints: Position[][]): Position[] => (
    footprints.reduce<Position[] | null>((largest, footprint) => (
        !largest || getFootprintArea(footprint) > getFootprintArea(largest) ? footprint : largest
    ), null) ?? []
);

const getFootprintsBounds = (footprints: Position[][]): BoundingBox | null => {
    const points = footprints.flat();
    if (points.length === 0) {
        return null;
    }

    return points.reduce<BoundingBox>((bounds, point) => ({
        north: Math.max(bounds.north, point.lat),
        south: Math.min(bounds.south, point.lat),
        east: Math.max(bounds.east, point.lng),
        west: Math.min(bounds.west, point.lng),
    }), {
        north: -Infinity,
        south: Infinity,
        east: -Infinity,
        west: Infinity,
    });
};

const getFootprintsDiagonalMeters = (footprints: Position[][]): number => {
    const bounds = getFootprintsBounds(footprints);
    if (!bounds) {
        return 0;
    }

    return haversineDistance(
        { lat: bounds.north, lng: bounds.west },
        { lat: bounds.south, lng: bounds.east },
    );
};

const shouldSplitMultiFootprintFeature = (footprints: Position[][]): boolean => (
    footprints.length > MAX_GROUPED_MULTIPOLYGON_FOOTPRINTS
    || getFootprintsDiagonalMeters(footprints) > MAX_GROUPED_MULTIPOLYGON_DIAGONAL_METERS
);

const getStableBuildingFeatureId = (
    feature: { id?: unknown; layer?: unknown; sourceLayer?: unknown },
    footprints: Position[][],
): string => {
    const layerId = getFeatureLayerId(feature);
    const sourceLayerId = typeof feature.sourceLayer === 'string' ? feature.sourceLayer : '';
    const footprintKey = footprints.map(getFootprintKey).join('||');
    if (feature.id !== undefined && feature.id !== null) {
        return [layerId, sourceLayerId, String(feature.id), footprintKey].filter(Boolean).join(':');
    }

    return [layerId, sourceLayerId, footprintKey].filter(Boolean).join(':');
};

const isBuildingFeature = (feature: {
    geometry?: unknown;
    properties?: unknown;
    layer?: unknown;
}): boolean => {
    const properties = (feature.properties ?? {}) as Record<string, unknown>;
    const layerId = getFeatureLayerId(feature);
    return Boolean(
        extractPolygonRings(feature.geometry).length > 0
        && (
            properties.building
            || properties.height
            || properties.render_height
            || layerId.toLowerCase().includes('building')
        )
    );
};

const toBuildingCandidates = (feature: {
    id?: unknown;
    geometry?: unknown;
    properties?: unknown;
    layer?: unknown;
    sourceLayer?: unknown;
}): MapBuildingFeatureCandidate[] => {
    const footprints = extractPolygonRings(feature.geometry);
    if (footprints.length === 0) {
        return [];
    }

    const properties = (feature.properties ?? {}) as Record<string, unknown>;
    const heightMeters = readBuildingHeightMeters(properties);
    const baseMeters = readNumericProperty(properties, ['render_min_height', 'min_height', 'building:min_height']);
    const sourceLayerId = typeof feature.sourceLayer === 'string'
        ? feature.sourceLayer
        : getFeatureLayerId(feature);
    const footprintGroups = shouldSplitMultiFootprintFeature(footprints)
        ? footprints.map((footprint) => [footprint])
        : [footprints];

    return footprintGroups.map((footprintGroup) => {
        const footprint = getPrimaryFootprint(footprintGroup);
        return {
            footprint,
            footprints: footprintGroup.length > 1 ? footprintGroup : undefined,
            heightMeters,
            baseMeters,
            sourceFeatureId: getStableBuildingFeatureId(feature, footprintGroup),
            sourceLayerId,
            properties,
        };
    });
};

const extractRing = (ring: unknown): Position[] => {
    if (!Array.isArray(ring)) {
        return [];
    }

    return ring
        .map((coord): Position | null => {
            if (!Array.isArray(coord) || coord.length < 2) {
                return null;
            }
            const lng = Number(coord[0]);
            const lat = Number(coord[1]);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
                return null;
            }
            return { lat, lng };
        })
        .filter((point): point is Position => point !== null)
        .filter((point, index, points) => (
            index < points.length - 1
            || point.lat !== points[0]?.lat
            || point.lng !== points[0]?.lng
        ));
};

const extractPolygonRings = (geometry: unknown): Position[][] => {
    if (!geometry || typeof geometry !== 'object') {
        return [];
    }

    const candidate = geometry as {
        type?: string;
        coordinates?: unknown;
    };

    const rings = candidate.type === 'Polygon' && Array.isArray(candidate.coordinates)
        ? [candidate.coordinates[0]]
        : candidate.type === 'MultiPolygon' && Array.isArray(candidate.coordinates)
            ? candidate.coordinates.map((polygon) => Array.isArray(polygon) ? polygon[0] : null)
            : [];

    return rings
        .map(extractRing)
        .filter((ring) => ring.length >= 3);
};

interface ScreenPoint {
    x: number;
    y: number;
}

interface ScreenBounds {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

const getCandidateFootprints = (candidate: MapBuildingFeatureCandidate): Position[][] => (
    candidate.footprints?.length ? candidate.footprints : [candidate.footprint]
);

/** The map repeats itself east and west. Gives the longitude on the copy nearest the middle of the view. */
const toLongitudeInView = (lng: number, centerLng: number): number => (
    lng + 360 * Math.round((centerLng - lng) / 360)
);

const projectFootprint = (map: MapLibreMap, footprint: Position[]): ScreenPoint[] => {
    const centerLng = map.getCenter().lng;
    return footprint
        .map((point) => {
            const projected = map.project([toLongitudeInView(point.lng, centerLng), point.lat]);
            const x = Number(projected?.x);
            const y = Number(projected?.y);
            return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
        })
        .filter((point): point is ScreenPoint => point !== null);
};

const getScreenBounds = (points: ScreenPoint[]): ScreenBounds | null => {
    if (points.length === 0) {
        return null;
    }

    return points.reduce<ScreenBounds>((bounds, point) => ({
        minX: Math.min(bounds.minX, point.x),
        minY: Math.min(bounds.minY, point.y),
        maxX: Math.max(bounds.maxX, point.x),
        maxY: Math.max(bounds.maxY, point.y),
    }), {
        minX: Infinity,
        minY: Infinity,
        maxX: -Infinity,
        maxY: -Infinity,
    });
};

const screenBoundsIntersect = (left: ScreenBounds, right: ScreenBounds, padding = 0): boolean => (
    left.maxX + padding >= right.minX
    && left.minX - padding <= right.maxX
    && left.maxY + padding >= right.minY
    && left.minY - padding <= right.maxY
);

const pointInScreenPolygon = (point: ScreenPoint, polygon: ScreenPoint[]): boolean => {
    let inside = false;
    for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
        const currentPoint = polygon[index];
        const previousPoint = polygon[previous];
        const intersects = ((currentPoint.y > point.y) !== (previousPoint.y > point.y))
            && point.x < ((previousPoint.x - currentPoint.x) * (point.y - currentPoint.y))
                / ((previousPoint.y - currentPoint.y) || Number.EPSILON) + currentPoint.x;
        if (intersects) {
            inside = !inside;
        }
    }
    return inside;
};

const distanceToSegment = (point: ScreenPoint, from: ScreenPoint, to: ScreenPoint): number => {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const lengthSquared = dx * dx + dy * dy;
    if (lengthSquared === 0) {
        return Math.hypot(point.x - from.x, point.y - from.y);
    }

    const t = Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared));
    const projected = {
        x: from.x + t * dx,
        y: from.y + t * dy,
    };
    return Math.hypot(point.x - projected.x, point.y - projected.y);
};

const distanceToScreenPolygon = (point: ScreenPoint, polygon: ScreenPoint[]): number => {
    if (polygon.length === 0) {
        return Number.POSITIVE_INFINITY;
    }
    if (pointInScreenPolygon(point, polygon)) {
        return 0;
    }

    return polygon.reduce((minDistance, currentPoint, index) => {
        const nextPoint = polygon[(index + 1) % polygon.length];
        return Math.min(minDistance, distanceToSegment(point, currentPoint, nextPoint));
    }, Number.POSITIVE_INFINITY);
};

const getCandidateScreenFootprints = (
    map: MapLibreMap,
    candidate: MapBuildingFeatureCandidate,
): ScreenPoint[][] => (
    getCandidateFootprints(candidate)
        .map((footprint) => projectFootprint(map, footprint))
        .filter((points) => points.length >= 3)
);

const candidateIntersectsScreenBounds = (
    map: MapLibreMap,
    candidate: MapBuildingFeatureCandidate,
    queryBounds: ScreenBounds,
): boolean => {
    const projectedFootprints = getCandidateScreenFootprints(map, candidate);
    if (projectedFootprints.length === 0) {
        return true;
    }

    return projectedFootprints.some((footprint) => {
        const bounds = getScreenBounds(footprint);
        return bounds ? screenBoundsIntersect(bounds, queryBounds, 1) : false;
    });
};

const getCandidatePointScore = (
    map: MapLibreMap,
    candidate: MapBuildingFeatureCandidate,
    point: ScreenPoint,
): number => {
    const projectedFootprints = getCandidateScreenFootprints(map, candidate);
    if (projectedFootprints.length === 0) {
        return Number.POSITIVE_INFINITY;
    }

    return projectedFootprints.reduce((score, footprint) => (
        Math.min(score, distanceToScreenPolygon(point, footprint))
    ), Number.POSITIVE_INFINITY);
};

const getCandidateScreenArea = (map: MapLibreMap, candidate: MapBuildingFeatureCandidate): number => {
    const projectedFootprints = getCandidateScreenFootprints(map, candidate);
    const areas = projectedFootprints
        .map(getScreenBounds)
        .filter((bounds): bounds is ScreenBounds => bounds !== null)
        .map((bounds) => Math.max(0, bounds.maxX - bounds.minX) * Math.max(0, bounds.maxY - bounds.minY));

    return areas.length > 0 ? Math.min(...areas) : Number.POSITIVE_INFINITY;
};

export function resolveMapLibreRasterTiles(tileUrl: string): string[] {
    const urlWithoutRetinaToken = tileUrl.replace(/\{r\}/g, '');

    if (!urlWithoutRetinaToken.includes('{s}')) {
        return [urlWithoutRetinaToken];
    }

    return MAPLIBRE_RASTER_TILE_SUBDOMAINS.map((subdomain) => (
        urlWithoutRetinaToken.replace(/\{s\}/g, subdomain)
    ));
}

const OSM_CREDIT = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
const TILE_CREDITS: ReadonlyArray<[host: string, credit: string]> = [
    ['arcgisonline.com', 'Tiles © <a href="https://www.esri.com/" target="_blank" rel="noopener">Esri</a> and its data providers'],
    ['opentopomap.org', `${OSM_CREDIT}, SRTM | © <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (CC-BY-SA)`],
];

/** The credit each tile provider requires to be shown on the map. */
export function getTileAttribution(tileUrl: string): string {
    return TILE_CREDITS.find(([host]) => tileUrl.includes(host))?.[1] ?? OSM_CREDIT;
}

export function createMapLibreBlankStyle(options: MapLibreBlankStyleOptions): StyleSpecification {
    const showLabels = options.showTiles && Boolean(options.labelTileUrl);

    return {
        version: 8,
        sources: options.showTiles
            ? {
                'base-raster': {
                    type: 'raster',
                    tiles: resolveMapLibreRasterTiles(options.tileUrl),
                    tileSize: 256,
                    attribution: getTileAttribution(options.tileUrl),
                },
                ...(showLabels
                    ? {
                        'label-raster': {
                            type: 'raster' as const,
                            tiles: resolveMapLibreRasterTiles(options.labelTileUrl ?? ''),
                            tileSize: 256,
                            attribution: getTileAttribution(options.labelTileUrl ?? ''),
                        },
                    }
                    : {}),
            }
            : {},
        layers: [
            {
                id: 'background',
                type: 'background',
                paint: {
                    'background-color': options.backgroundColor,
                },
            },
            ...(options.showTiles
                ? [{
                    id: 'base-raster-layer',
                    type: 'raster' as const,
                    source: 'base-raster',
                }]
                : []),
            ...(showLabels
                ? [{
                    id: 'label-raster-layer',
                    type: 'raster' as const,
                    source: 'label-raster',
                }]
                : []),
        ],
    };
}

export function createMapLibreTerrainDemSource(
    provider: TerrainDemProvider = 'MAPTERHORN',
): RasterDEMSourceSpecification {
    const config = TERRAIN_DEM_PROVIDER_CONFIGS[provider];
    const sourceTiles = config.tiles ? { tiles: [...config.tiles] } : {};
    const sourceUrl = config.url ? { url: config.url } : {};

    return {
        type: 'raster-dem',
        ...sourceTiles,
        ...sourceUrl,
        tileSize: config.tileSize,
        encoding: MAPLIBRE_TERRAIN_DEM_ENCODING,
        bounds: [-180, -85.0511287, 180, 85.0511287],
        attribution: config.attribution,
        ...(typeof config.maxzoom === 'number' ? { maxzoom: config.maxzoom } : {}),
    };
}

export function createMapLibreTerrainStyle(options: MapLibreTerrainStyleOptions): StyleSpecification {
    const terrainEnabled = options.terrainEnabled ?? true;
    const terrainDemProvider = options.terrainDemProvider ?? 'MAPTERHORN';
    const showLabels = options.showTiles && Boolean(options.labelTileUrl);

    return {
        version: 8,
        sources: {
            ...(options.showTiles
                ? {
                    osm: {
                        type: 'raster' as const,
                        tiles: resolveMapLibreRasterTiles(options.tileUrl),
                        tileSize: 256,
                        attribution: getTileAttribution(options.tileUrl),
                        maxzoom: 19,
                    },
                    ...(showLabels
                        ? {
                            labels: {
                                type: 'raster' as const,
                                tiles: resolveMapLibreRasterTiles(options.labelTileUrl ?? ''),
                                tileSize: 256,
                                attribution: getTileAttribution(options.labelTileUrl ?? ''),
                                maxzoom: 19,
                            },
                        }
                        : {}),
                }
                : {}),
            ...(terrainEnabled
                ? {
                    [MAPLIBRE_TERRAIN_SOURCE_ID]: createMapLibreTerrainDemSource(terrainDemProvider),
                    [MAPLIBRE_HILLSHADE_SOURCE_ID]: createMapLibreTerrainDemSource(terrainDemProvider),
                }
                : {}),
        },
        layers: [
            {
                id: 'background',
                type: 'background',
                paint: {
                    'background-color': options.backgroundColor,
                },
            },
            ...(options.showTiles
                ? [{
                    id: 'osm',
                    type: 'raster' as const,
                    source: 'osm',
                }]
                : []),
            ...(terrainEnabled
                ? [{
                    id: MAPLIBRE_HILLSHADE_LAYER_ID,
                    type: 'hillshade' as const,
                    source: MAPLIBRE_HILLSHADE_SOURCE_ID,
                    layout: { visibility: 'visible' as const },
                    paint: {
                        'hillshade-shadow-color': '#473B24',
                        'hillshade-highlight-color': '#f3e7c6',
                        'hillshade-accent-color': '#6b8f71',
                    },
                }]
                : []),
            ...(showLabels
                ? [{
                    id: 'labels',
                    type: 'raster' as const,
                    source: 'labels',
                }]
                : []),
        ],
        ...(terrainEnabled
            ? {
                terrain: {
                    source: MAPLIBRE_TERRAIN_SOURCE_ID,
                    exaggeration: MAPLIBRE_TERRAIN_EXAGGERATION,
                },
                sky: {},
            }
            : {}),
    };
}

export function createMapLibreMapEngineAdapter(
    options: CreateMapLibreMapEngineAdapterOptions,
): MapEngineAdapter {
    const getViewportBounds = (): BoundingBox => {
        const map = options.getMap();
        if (!map) {
            const camera = options.getCamera();
            return {
                north: camera.center.lat + 1,
                south: camera.center.lat - 1,
                east: camera.center.lng + 1,
                west: camera.center.lng - 1,
            };
        }

        const bounds = map.getBounds();
        if (!bounds) {
            const camera = options.getCamera();
            return {
                north: camera.center.lat + 1,
                south: camera.center.lat - 1,
                east: camera.center.lng + 1,
                west: camera.center.lng - 1,
            };
        }

        // Past the edge of the map MapLibre counts on beyond 180 degrees. The middle is kept
        // on the map; east or west can still pass 180 when the edge is in view.
        const middle = (bounds.getEast() + bounds.getWest()) / 2;
        const shift = normalizeLongitude(middle) - middle;
        return {
            north: bounds.getNorth(),
            south: bounds.getSouth(),
            east: bounds.getEast() + shift,
            west: bounds.getWest() + shift,
        };
    };

    const mergeBuildingCandidate = (
        current: MapBuildingFeatureCandidate | undefined,
        next: MapBuildingFeatureCandidate,
    ): MapBuildingFeatureCandidate => {
        if (!current) {
            return next;
        }

        const footprints = [...(current.footprints ?? [current.footprint])];
        const seen = new Set(footprints.map(getFootprintKey));
        (next.footprints ?? [next.footprint]).forEach((footprint) => {
            const key = getFootprintKey(footprint);
            if (!seen.has(key)) {
                seen.add(key);
                footprints.push(footprint);
            }
        });
        const heights = [current.heightMeters, next.heightMeters].filter((height): height is number => height !== undefined);
        const bases = [current.baseMeters, next.baseMeters].filter((base): base is number => base !== undefined);

        return {
            ...current,
            footprint: getPrimaryFootprint(footprints),
            footprints,
            heightMeters: heights.length > 0 ? Math.max(...heights) : undefined,
            baseMeters: bases.length > 0 ? Math.min(...bases) : undefined,
            properties: {
                ...(current.properties ?? {}),
                ...(next.properties ?? {}),
            },
        };
    };

    const featuresToBuildingCandidates = (
        features: ReturnType<MapLibreMap['queryRenderedFeatures']>,
        onlyKeys?: Set<string>,
    ): Map<string, MapBuildingFeatureCandidate> => {
        const candidates = new Map<string, MapBuildingFeatureCandidate>();
        features
            .filter(isBuildingFeature)
            .forEach((feature) => {
                toBuildingCandidates(feature).forEach((candidate) => {
                    const key = candidate.sourceFeatureId ?? getFootprintKey(candidate.footprint);
                    if (onlyKeys && !onlyKeys.has(key)) {
                        return;
                    }

                    candidates.set(key, mergeBuildingCandidate(candidates.get(key), candidate));
                });
            });

        return candidates;
    };

    const queryRenderedBuildingFeatures = (
        queryGeometry?: [number, number] | [[number, number], [number, number]],
    ): ReturnType<MapLibreMap['queryRenderedFeatures']> => {
        const map = options.getMap();
        if (!map) {
            return [];
        }

        const buildingLayerIds = getBuildingLayerIds(map);
        try {
            if (queryGeometry) {
                return buildingLayerIds.length > 0
                    ? map.queryRenderedFeatures(queryGeometry, { layers: buildingLayerIds })
                    : map.queryRenderedFeatures(queryGeometry);
            }

            return buildingLayerIds.length > 0
                ? map.queryRenderedFeatures({ layers: buildingLayerIds })
                : map.queryRenderedFeatures();
        } catch {
            return [];
        }
    };

    const queryRenderedBuildingCandidates = (
        queryGeometry: [number, number] | [[number, number], [number, number]],
    ): MapBuildingFeatureCandidate[] => {
        const candidates = featuresToBuildingCandidates(queryRenderedBuildingFeatures(queryGeometry));
        return Array.from(candidates.values());
    };

    const getLocalScreenPoint = (
        screenX: number,
        screenY: number,
    ): [number, number] | null => {
        const map = options.getMap();
        const rect = options.getContainerRect();
        if (!map || !rect) {
            return null;
        }

        const localX = screenX - rect.left;
        const localY = screenY - rect.top;
        if (localX < 0 || localY < 0 || localX > rect.width || localY > rect.height) {
            return null;
        }

        return [localX, localY];
    };

    return {
        id: options.engineId,
        project(point: GeoPoint) {
            const screen = this.worldToScreen(point);
            return screen ?? {
                x: point.lng * 1000,
                y: point.lat * -1000,
            };
        },
        unproject(point: { x: number; y: number }) {
            return this.screenToWorld(point.x, point.y) ?? {
                lat: point.y / -1000,
                lng: point.x / 1000,
            };
        },
        screenToWorld(screenX: number, screenY: number) {
            const map = options.getMap();
            const rect = options.getContainerRect();
            if (!map || !rect) {
                return null;
            }

            const localX = screenX - rect.left;
            const localY = screenY - rect.top;
            if (localX < 0 || localY < 0 || localX > rect.width || localY > rect.height) {
                return null;
            }

            const lngLat = map.unproject([localX, localY]);
            return {
                lat: lngLat.lat,
                lng: normalizeLongitude(lngLat.lng),
            };
        },
        worldToScreen(point: GeoPoint) {
            return this.createProjector?.()(point) ?? null;
        },
        createProjector() {
            const map = options.getMap();
            const rect = options.getContainerRect();
            if (!map || !rect) {
                return () => null;
            }

            // In pitched views MapLibre mirrors positions behind the camera to
            // screen coordinates above the horizon, which makes overlay items
            // (units, markers, shape vertices) appear to float in the sky.
            // Treat those projections as off-screen.
            const transform = (map as unknown as {
                transform?: { isPointOnMapSurface?: (p: { x: number; y: number }) => boolean };
            }).transform;

            const centerLng = map.getCenter().lng;

            return (point: GeoPoint) => {
                const projected = map.project([toLongitudeInView(point.lng, centerLng), point.lat]);
                if (typeof transform?.isPointOnMapSurface === 'function' && !transform.isPointOnMapSurface(projected)) {
                    return null;
                }

                return {
                    x: rect.left + projected.x,
                    y: rect.top + projected.y,
                };
            };
        },
        getCamera() {
            return options.getCamera();
        },
        setCamera(camera: CameraState, adapterOptions) {
            options.setCamera(camera, adapterOptions);
        },
        getViewportBounds() {
            return getViewportBounds();
        },
        distance(from: Position, to: Position) {
            return haversineDistance(from, to);
        },
        queryRenderedBuildingAtScreenPoint(screenX: number, screenY: number, queryOptions?: MapBuildingHitQueryOptions): MapBuildingFeatureCandidate | null {
            const map = options.getMap();
            const localPoint = getLocalScreenPoint(screenX, screenY);
            if (!map || !localPoint) {
                return null;
            }

            const [localX, localY] = localPoint;
            const hitTolerancePx = Math.min(
                MAX_BUILDING_CLICK_HIT_TOLERANCE_PX,
                Math.max(DEFAULT_BUILDING_CLICK_HIT_TOLERANCE_PX, queryOptions?.hitTolerancePx ?? DEFAULT_BUILDING_CLICK_HIT_TOLERANCE_PX),
            );
            const queryBounds: ScreenBounds = {
                minX: localX - hitTolerancePx,
                minY: localY - hitTolerancePx,
                maxX: localX + hitTolerancePx,
                maxY: localY + hitTolerancePx,
            };
            const rawCandidates = queryRenderedBuildingCandidates([
                [localX - hitTolerancePx, localY - hitTolerancePx],
                [localX + hitTolerancePx, localY + hitTolerancePx],
            ]);
            const candidates = rawCandidates.filter((candidate) => candidateIntersectsScreenBounds(map, candidate, queryBounds));
            const rankableCandidates = candidates.length > 0 ? candidates : rawCandidates;
            if (rankableCandidates.length === 0) {
                return null;
            }

            const clickPoint = { x: localX, y: localY };
            const scoredCandidates = rankableCandidates
                .map((candidate, index) => ({
                    candidate,
                    index,
                    score: getCandidatePointScore(map, candidate, clickPoint),
                    area: getCandidateScreenArea(map, candidate),
                }))
                .sort((left, right) => (
                    left.score - right.score
                    || left.area - right.area
                    || left.index - right.index
                ));

            return scoredCandidates[0]?.candidate ?? rankableCandidates[0] ?? null;
        },
        queryRenderedBuildingsInScreenBox(
            startScreenX: number,
            startScreenY: number,
            endScreenX: number,
            endScreenY: number,
        ): MapBuildingFeatureCandidate[] {
            const map = options.getMap();
            const start = getLocalScreenPoint(startScreenX, startScreenY);
            const end = getLocalScreenPoint(endScreenX, endScreenY);
            if (!map || !start || !end) {
                return [];
            }

            const queryBounds: ScreenBounds = {
                minX: Math.min(start[0], end[0]),
                minY: Math.min(start[1], end[1]),
                maxX: Math.max(start[0], end[0]),
                maxY: Math.max(start[1], end[1]),
            };

            return queryRenderedBuildingCandidates([
                [queryBounds.minX, queryBounds.minY],
                [queryBounds.maxX, queryBounds.maxY],
            ]).filter((candidate) => candidateIntersectsScreenBounds(map, candidate, queryBounds));
        },
    };
}
