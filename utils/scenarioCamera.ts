import type { CameraState, Position, ScenarioState } from '../types';

const TILE_SIZE = 512;
const MAX_ZOOM = 15;
const MIN_ZOOM = 2;
const METERS_PER_DEGREE = 111_320;

const longitudeScale = (latitude: number): number => Math.max(0.01, Math.cos((latitude * Math.PI) / 180));

/** The outermost points of everything placed on the map. */
function getExtent({ units, arrows, zones, buildingClassifications }: Partial<ScenarioState>): Position[] {
    return [
        ...(units ?? []).map((unit) => unit.position),
        ...(arrows ?? []).flatMap((arrow) => [arrow.from, arrow.to]),
        ...(buildingClassifications ?? []).flatMap((building) => building.footprint),
        ...(zones ?? []).flatMap(({ position, radius, width, height }) => {
            const north = (radius ?? (height ?? 0) / 2) / METERS_PER_DEGREE;
            const east = (radius ?? (width ?? 0) / 2) / (METERS_PER_DEGREE * longitudeScale(position.lat));
            return [
                { lat: position.lat - north, lng: position.lng - east },
                { lat: position.lat + north, lng: position.lng + east },
            ];
        }),
    ];
}

/** A view that shows the whole phase, for scenarios saved without one. Undefined for an empty map. */
export function getCameraForState(state: Partial<ScenarioState>, visibleSize = { width: 600, height: 400 }): CameraState | undefined {
    const points = getExtent(state);
    if (points.length === 0) return undefined;

    let [south, north, west, east] = [90, -90, 180, -180];
    points.forEach(({ lat, lng }) => {
        south = Math.min(south, lat);
        north = Math.max(north, lat);
        west = Math.min(west, lng);
        east = Math.max(east, lng);
    });
    const center = { lat: (south + north) / 2, lng: (west + east) / 2 };
    const pixelsPerDegree = Math.min(
        visibleSize.width / Math.max(east - west, 1e-6),
        (visibleSize.height * longitudeScale(center.lat)) / Math.max(north - south, 1e-6),
    );
    const zoom = Math.log2((pixelsPerDegree * 360) / TILE_SIZE);
    return { center, zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)) };
}
