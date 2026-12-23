import { BoundingBox, CameraState, GeoPoint, MapEntity, MapGeometry, Position } from '../../types';

export const MAP_ENGINE_IDS = ['maplibre', 'maplibre-3d', 'blank'] as const;

export type MapEngineId = (typeof MAP_ENGINE_IDS)[number];

export interface MapEngineAdapter {
    readonly id: MapEngineId;
    project(point: GeoPoint): { x: number; y: number };
    unproject(point: { x: number; y: number }): GeoPoint;
    screenToWorld(screenX: number, screenY: number): GeoPoint | null;
    worldToScreen(point: GeoPoint): { x: number; y: number } | null;
    /** worldToScreen for many points at one moment. Don't keep it: it is wrong once the map moves. */
    createProjector?(): (point: GeoPoint) => { x: number; y: number } | null;
    getCamera(): CameraState;
    setCamera(camera: CameraState, options?: { animate?: boolean; durationMs?: number }): void;
    getViewportBounds(): BoundingBox;
    distance(from: GeoPoint, to: GeoPoint): number;
    queryRenderedBuildingAtScreenPoint?(screenX: number, screenY: number, options?: MapBuildingHitQueryOptions): MapBuildingFeatureCandidate | null;
    queryRenderedBuildingsInScreenBox?(startScreenX: number, startScreenY: number, endScreenX: number, endScreenY: number): MapBuildingFeatureCandidate[];
}

export interface MapBuildingHitQueryOptions {
    hitTolerancePx?: number;
}

export interface MapBuildingFeatureCandidate {
    footprint: Position[];
    footprints?: Position[][];
    heightMeters?: number;
    baseMeters?: number;
    sourceFeatureId?: string;
    sourceLayerId?: string;
    properties?: Record<string, unknown>;
}

export interface MapItemRegistryEntry<TProps extends Record<string, unknown> = Record<string, unknown>> {
    kind: string;
    geometryType: MapGeometry['type'];
    createDefaultProps(): TProps;
    validate(entity: MapEntity<MapGeometry, TProps>): { valid: boolean; errors?: string[] };
    serialize?(entity: MapEntity<MapGeometry, TProps>): unknown;
    deserialize?(raw: unknown): MapEntity<MapGeometry, TProps> | null;
}
