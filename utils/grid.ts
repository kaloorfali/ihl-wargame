import { Position, MapUnit, GridSnapAnchor } from '../types';
import { projectWebMercator, unprojectWebMercator } from './spatial';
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

/**
 * Snap a position to the nearest hex grid cell
 */
export const snapToHex = (
    lat: number,
    lng: number,
    sizeMeters: number,
    snapAnchor: GridSnapAnchor = 'CENTER',
): Position => {
    const point = projectWebMercator({ lat, lng });
    const q = (Math.sqrt(3) / 3 * point.x - 1 / 3 * point.y) / sizeMeters;
    const r = (2 / 3 * point.y) / sizeMeters;
    const s = -q - r;
    const rounded = hexRound(q, r, s);
    const getCenterPoint = (hexQ: number, hexR: number): ProjectedPoint => ({
        x: sizeMeters * Math.sqrt(3) * (hexQ + hexR / 2),
        y: sizeMeters * 3 / 2 * hexR,
    });

    if (snapAnchor === 'JUNCTION') {
        let nearestVertex = getCenterPoint(rounded.q, rounded.r);
        let nearestDistance = Number.POSITIVE_INFINITY;

        for (let dq = -2; dq <= 2; dq += 1) {
            for (let dr = -2; dr <= 2; dr += 1) {
                const center = getCenterPoint(rounded.q + dq, rounded.r + dr);

                for (let vertexIndex = 0; vertexIndex < 6; vertexIndex += 1) {
                    const angle = (30 + 60 * vertexIndex) * Math.PI / 180;
                    const vertex = {
                        x: center.x + sizeMeters * Math.cos(angle),
                        y: center.y + sizeMeters * Math.sin(angle),
                    };
                    const distance = Math.hypot(point.x - vertex.x, point.y - vertex.y);

                    if (distance < nearestDistance) {
                        nearestDistance = distance;
                        nearestVertex = vertex;
                    }
                }
            }
        }

        return unprojectWebMercator(nearestVertex);
    }

    const center = getCenterPoint(rounded.q, rounded.r);
    return unprojectWebMercator(center);
};

const getRectSnapCoordinate = (
    coordinate: number,
    sizeMeters: number,
    snapAnchor: GridSnapAnchor,
) => {
    const roundGridRatio = (ratio: number) => Math.round(ratio + GRID_SNAP_RATIO_EPSILON);

    if (snapAnchor === 'CENTER') {
        return (roundGridRatio(coordinate / sizeMeters - 0.5) + 0.5) * sizeMeters;
    }

    return roundGridRatio(coordinate / sizeMeters) * sizeMeters;
};

/**
 * Snap a position to the nearest rectangular grid cell
 */
export const snapToRect = (
    lat: number,
    lng: number,
    sizeMeters: number,
    snapAnchor: GridSnapAnchor = 'JUNCTION',
): Position => {
    const point = projectWebMercator({ lat, lng });
    const x = getRectSnapCoordinate(point.x, sizeMeters, snapAnchor);
    const y = getRectSnapCoordinate(point.y, sizeMeters, snapAnchor);
    return unprojectWebMercator({ x, y });
};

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
