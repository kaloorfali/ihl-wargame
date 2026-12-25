import { Position, MapUnit, GridSnapAnchor } from '../types';
import { normalizeLongitude, projectWebMercator, unprojectWebMercator } from './spatial';
import type { ProjectedPoint } from './spatial';

const GRID_SNAP_RATIO_EPSILON = 1e-9;

const getLegacyGridSnapAnchor = (gridType: 'RECT' | 'HEX'): GridSnapAnchor => (
    gridType === 'HEX' ? 'CENTER' : 'JUNCTION'
);

const positionsAreEqual = (a: Position, b: Position) => (
    Math.abs(a.lat - b.lat) < 1e-10 && Math.abs(a.lng - b.lng) < 1e-10
);

/**
 * Round axial hex coordinates to the nearest hex cell
 */
export const hexRound = (q: number, r: number, s: number) => {
    let rq = Math.round(q);
    let rr = Math.round(r);
    let rs = Math.round(s);
    const q_diff = Math.abs(rq - q);
    const r_diff = Math.abs(rr - r);
    const s_diff = Math.abs(rs - s);
    if (q_diff > r_diff && q_diff > s_diff) {
        rq = -rr - rs;
    } else if (r_diff > s_diff) {
        rr = -rq - rs;
    } else {
        rs = -rq - rr;
    }
    return { q: rq, r: rr };
};

const WEB_MERCATOR_MAX_LATITUDE = 85.05;
const METERS_PER_LATITUDE_DEGREE = 111_320;
/** Each divides 90, so that the equator is always the edge of a band. */
const BAND_HEIGHTS_DEGREES = [1, 5, 15, 45];
const MIN_ROWS_PER_BAND = 8;
const BAND_EDGE_TOLERANCE_DEGREES = 1e-9;

/** Part of the grid between two parallels. Lengths are in Web Mercator units. */
export interface GridBand {
    bottomY: number;
    topY: number;
    /** What the size in metres is on the projected map at this latitude. */
    cellSize: number;
}

/**
 * The map stretches everything more the further it is from the equator: twice at 60 degrees.
 * The grid is therefore laid out anew in bands of latitude, each with cells of the right size in
 * metres. Within a band cells differ by a few per cent at most, unless they are very large.
 */
export const getGridBand = (lat: number, sizeMeters: number): GridBand => {
    const height = BAND_HEIGHTS_DEGREES.find((degrees) => (
        degrees * METERS_PER_LATITUDE_DEGREE >= MIN_ROWS_PER_BAND * sizeMeters
    )) ?? BAND_HEIGHTS_DEGREES[BAND_HEIGHTS_DEGREES.length - 1];
    const latitude = Math.max(-WEB_MERCATOR_MAX_LATITUDE, Math.min(WEB_MERCATOR_MAX_LATITUDE, lat));
    const bottom = Math.floor((latitude + BAND_EDGE_TOLERANCE_DEGREES) / height) * height;
    const middle = bottom + height / 2;
    return {
        bottomY: projectWebMercator({ lat: bottom, lng: 0 }).y,
        topY: projectWebMercator({ lat: bottom + height, lng: 0 }).y,
        cellSize: sizeMeters / Math.cos(middle * Math.PI / 180),
    };
};

/**
 * Finds the nearest grid point, and keeps to the band of the position: a point beyond its edge
 * is not on the grid that is drawn there.
 */
const snapWithinBand = (
    position: Position,
    sizeMeters: number,
    findNearest: (x: number, y: number, cellSize: number) => ProjectedPoint,
): Position => {
    const { bottomY, topY, cellSize } = getGridBand(position.lat, sizeMeters);
    const point = projectWebMercator(position);
    const tolerance = cellSize * GRID_SNAP_RATIO_EPSILON;
    let y = point.y - bottomY;
    let nearest = findNearest(point.x, y, cellSize);
    for (let step = 0; step < 4; step += 1) {
        if (nearest.y < -tolerance) y += cellSize / 2;
        else if (nearest.y > topY - bottomY + tolerance) y -= cellSize / 2;
        else break;
        nearest = findNearest(point.x, y, cellSize);
    }
    const snapped = unprojectWebMercator({ x: nearest.x, y: nearest.y + bottomY });
    return { lat: snapped.lat, lng: normalizeLongitude(snapped.lng) };
};

/**
 * Snap a position to the nearest hex grid cell
 */
export const snapToHex = (
    lat: number,
    lng: number,
    sizeMeters: number,
    snapAnchor: GridSnapAnchor = 'CENTER',
): Position => snapWithinBand({ lat, lng }, sizeMeters, (x, y, cellSize) => {
    const q = (Math.sqrt(3) / 3 * x - 1 / 3 * y) / cellSize;
    const r = (2 / 3 * y) / cellSize;
    const rounded = hexRound(q, r, -q - r);
    const getCenterPoint = (hexQ: number, hexR: number): ProjectedPoint => ({
        x: cellSize * Math.sqrt(3) * (hexQ + hexR / 2),
        y: cellSize * 3 / 2 * hexR,
    });
    const center = getCenterPoint(rounded.q, rounded.r);
    if (snapAnchor === 'CENTER') return center;

    // The nearest corner is always one of the corners of the cell that holds the point.
    return Array.from({ length: 6 }, (_, vertexIndex) => {
        const angle = (30 + 60 * vertexIndex) * Math.PI / 180;
        return { x: center.x + cellSize * Math.cos(angle), y: center.y + cellSize * Math.sin(angle) };
    }).reduce((nearest, vertex) => (
        Math.hypot(x - vertex.x, y - vertex.y) < Math.hypot(x - nearest.x, y - nearest.y) ? vertex : nearest
    ));
});

const getRectSnapCoordinate = (
    coordinate: number,
    cellSize: number,
    snapAnchor: GridSnapAnchor,
) => {
    const roundGridRatio = (ratio: number) => Math.round(ratio + GRID_SNAP_RATIO_EPSILON);

    if (snapAnchor === 'CENTER') {
        return (roundGridRatio(coordinate / cellSize - 0.5) + 0.5) * cellSize;
    }

    return roundGridRatio(coordinate / cellSize) * cellSize;
};

/**
 * Snap a position to the nearest rectangular grid cell
 */
export const snapToRect = (
    lat: number,
    lng: number,
    sizeMeters: number,
    snapAnchor: GridSnapAnchor = 'JUNCTION',
): Position => snapWithinBand({ lat, lng }, sizeMeters, (x, y, cellSize) => ({
    x: getRectSnapCoordinate(x, cellSize, snapAnchor),
    y: getRectSnapCoordinate(y, cellSize, snapAnchor),
}));

/**
 * Get smart grid position based on grid type
 */
export const getSmartGridPosition = (
    pos: Position,
    _units: MapUnit[],
    gridType: 'RECT' | 'HEX',
    gridSize: number, // meters
    snapAnchor?: GridSnapAnchor,
): Position => {
    if (gridSize <= 0) return pos;
    const resolvedSnapAnchor = snapAnchor ?? getLegacyGridSnapAnchor(gridType);
    if (gridType === 'HEX') return snapToHex(pos.lat, pos.lng, gridSize, resolvedSnapAnchor);
    return snapToRect(pos.lat, pos.lng, gridSize, resolvedSnapAnchor);
};

export const snapUnitsToGrid = (
    units: MapUnit[],
    gridType: 'RECT' | 'HEX',
    gridSize: number,
    snapAnchor?: GridSnapAnchor,
): { units: MapUnit[]; changed: boolean } => {
    if (gridSize <= 0 || units.length === 0) {
        return { units, changed: false };
    }

    let changed = false;
    const snappedUnits = units.map((unit) => {
        const position = getSmartGridPosition(unit.position, units, gridType, gridSize, snapAnchor);
        if (positionsAreEqual(unit.position, position)) {
            return unit;
        }

        changed = true;
        return {
            ...unit,
            position,
        };
    });

    return changed ? { units: snappedUnits, changed } : { units, changed };
};
