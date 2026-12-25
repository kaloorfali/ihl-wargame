import { BoundingBox, Position } from '../types';

export const EARTH_RADIUS_METERS = 6378137;
const MIN_LONGITUDE_SCALE = 1e-6;
const MAX_PROJECTION_LATITUDE = 89.999999;
const LEGACY_GRID_SIZE_MAX_KM = 500;

export type GridSizeUnit = 'meters' | 'kilometers';
export type GeoBoundsTuple = [[number, number], [number, number]];
export interface ProjectedPoint {
    x: number;
    y: number;
}

const WEB_MERCATOR_MAX_LATITUDE = 85.0511287798066;

export const clampProjectionLatitude = (lat: number): number =>
    Math.max(-MAX_PROJECTION_LATITUDE, Math.min(MAX_PROJECTION_LATITUDE, lat));

export const isFiniteCoordinate = (value: unknown): value is number =>
    typeof value === 'number' && Number.isFinite(value);

export const isLatitudeInRange = (lat: number): boolean =>
    isFiniteCoordinate(lat) && lat >= -90 && lat <= 90;

export const isLongitudeInRange = (lng: number): boolean =>
    isFiniteCoordinate(lng) && lng >= -180 && lng <= 180;

export const isGeoPoint = (point: Position | null | undefined): point is Position =>
    !!point && isLatitudeInRange(point.lat) && isLongitudeInRange(point.lng);

export const isSamePosition = (left: Position, right: Position): boolean => (
    left.lat === right.lat && left.lng === right.lng
);

/** The same meridian between -180 and 180. A map can be panned past its edge and then counts on. */
export const normalizeLongitude = (lng: number): number => (
    lng >= -180 && lng <= 180 ? lng : ((((lng + 180) % 360) + 360) % 360) - 180
);

/** A point on the way between two others, the short way around the world. */
export const interpolatePosition = (from: Position, to: Position, ratio: number): Position => ({
    lat: from.lat + (to.lat - from.lat) * ratio,
    lng: normalizeLongitude(from.lng + normalizeLongitude(to.lng - from.lng) * ratio),
    ...(from.alt !== undefined || to.alt !== undefined
        ? { alt: (from.alt ?? 0) + ((to.alt ?? 0) - (from.alt ?? 0)) * ratio }
        : {}),
});

export const getSafeLongitudeScale = (lat: number): number => {
    const latitude = clampProjectionLatitude(lat);
    const scale = Math.cos(latitude * Math.PI / 180);
    return Math.max(Math.abs(scale), MIN_LONGITUDE_SCALE);
};

export const projectWebMercator = (position: Position): ProjectedPoint => {
    const lat = Math.max(-WEB_MERCATOR_MAX_LATITUDE, Math.min(WEB_MERCATOR_MAX_LATITUDE, position.lat));
    return {
        x: EARTH_RADIUS_METERS * position.lng * Math.PI / 180,
        y: EARTH_RADIUS_METERS * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI / 180) / 2)),
    };
};

export const unprojectWebMercator = (point: ProjectedPoint): Position => ({
    lat: (2 * Math.atan(Math.exp(point.y / EARTH_RADIUS_METERS)) - Math.PI / 2) * 180 / Math.PI,
    lng: point.x / EARTH_RADIUS_METERS * 180 / Math.PI,
});

export const metersToLatitudeDegrees = (meters: number): number =>
    (meters / EARTH_RADIUS_METERS) * (180 / Math.PI);

export const metersToLongitudeDegrees = (meters: number, lat: number): number =>
    (meters / (EARTH_RADIUS_METERS * getSafeLongitudeScale(lat))) * (180 / Math.PI);

export const latitudeDegreesToMeters = (degrees: number): number =>
    (degrees * Math.PI / 180) * EARTH_RADIUS_METERS;

export const longitudeDegreesToMeters = (degrees: number, lat: number): number =>
    (degrees * Math.PI / 180) * (EARTH_RADIUS_METERS * getSafeLongitudeScale(lat));

export const haversineDistance = (from: Position, to: Position): number => {
    const lat1 = from.lat * Math.PI / 180;
    const lat2 = to.lat * Math.PI / 180;
    const deltaLat = (to.lat - from.lat) * Math.PI / 180;
    const deltaLng = (to.lng - from.lng) * Math.PI / 180;

    const a = Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
        Math.cos(lat1) * Math.cos(lat2) *
        Math.sin(deltaLng / 2) * Math.sin(deltaLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return EARTH_RADIUS_METERS * c;
};

export const normalizeGeoBoundsTuple = (bounds: GeoBoundsTuple): GeoBoundsTuple => {
    const [[latA, lngA], [latB, lngB]] = bounds;
    const south = Math.min(latA, latB);
    const north = Math.max(latA, latB);
    const west = Math.min(lngA, lngB);
    const east = Math.max(lngA, lngB);

    return [
        [south, west],
        [north, east],
    ];
};

/** Moves an image. It cannot lie across the edge of the map, so it stops there. */
export const moveGeoBounds = (bounds: GeoBoundsTuple, deltaLat: number, deltaLng: number): GeoBoundsTuple => {
    const [[south, west], [north, east]] = normalizeGeoBoundsTuple(bounds);
    const halfHeight = Math.min((north - south) / 2, 90);
    const halfWidth = Math.min((east - west) / 2, 180);
    const lat = Math.max(-90 + halfHeight, Math.min(90 - halfHeight, (north + south) / 2 + deltaLat));
    const lng = Math.max(-180 + halfWidth, Math.min(180 - halfWidth, normalizeLongitude((east + west) / 2 + deltaLng)));
    return [
        [lat - halfHeight, lng - halfWidth],
        [lat + halfHeight, lng + halfWidth],
    ];
};

export const getGeoBoundsCenter = (bounds: GeoBoundsTuple): Position => {
    const normalized = normalizeGeoBoundsTuple(bounds);
    return {
        lat: (normalized[0][0] + normalized[1][0]) / 2,
        lng: (normalized[0][1] + normalized[1][1]) / 2,
    };
};

export const scaleGeoBoundsTuple = (
    bounds: GeoBoundsTuple,
    scale: number,
    minSpanDegrees: number = 1e-6,
): GeoBoundsTuple => {
    const normalized = normalizeGeoBoundsTuple(bounds);
    const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
    const safeMinSpan = Number.isFinite(minSpanDegrees) && minSpanDegrees > 0 ? minSpanDegrees : 1e-6;
    const center = getGeoBoundsCenter(normalized);
    const latHalfSpan = Math.max(((normalized[1][0] - normalized[0][0]) * safeScale) / 2, safeMinSpan);
    const lngHalfSpan = Math.max(((normalized[1][1] - normalized[0][1]) * safeScale) / 2, safeMinSpan);

    return normalizeGeoBoundsTuple([
        [
            Math.max(-90, center.lat - latHalfSpan),
            Math.max(-180, center.lng - lngHalfSpan),
        ],
        [
            Math.min(90, center.lat + latHalfSpan),
            Math.min(180, center.lng + lngHalfSpan),
        ],
    ]);
};

/** Also when the box lies across the 180th meridian and its east or west is counted on past it. */
export const isWithinBounds = ({ lat, lng }: Position, bounds: BoundingBox): boolean => (
    lat >= bounds.south && lat <= bounds.north
    && [lng, lng + 360, lng - 360].some((longitude) => longitude >= bounds.west && longitude <= bounds.east)
);

export const getBoundingBoxCenter = (bounds: BoundingBox): Position => ({
    lat: (bounds.north + bounds.south) / 2,
    lng: (bounds.east + bounds.west) / 2,
});

export const getBoundingBoxSearchRadiusMeters = (bounds: BoundingBox): number => {
    const center = getBoundingBoxCenter(bounds);
    const corners: Position[] = [
        { lat: bounds.north, lng: bounds.east },
        { lat: bounds.north, lng: bounds.west },
        { lat: bounds.south, lng: bounds.east },
        { lat: bounds.south, lng: bounds.west },
    ];

    return corners.reduce((maxDistance, corner) => {
        return Math.max(maxDistance, haversineDistance(center, corner));
    }, 0);
};

export const normalizeGridSizeMeters = (
    value: number | null | undefined,
    unit: GridSizeUnit | null | undefined = null
): number => {
    if (!isFiniteCoordinate(value) || value <= 0) {
        return 1000;
    }

    if (unit === 'meters') {
        return value;
    }

    if (unit === 'kilometers') {
        return value * 1000;
    }

    return value <= LEGACY_GRID_SIZE_MAX_KM ? value * 1000 : value;
};

export const gridSizeMetersToKilometers = (sizeMeters: number): number =>
    normalizeGridSizeMeters(sizeMeters, 'meters') / 1000;
