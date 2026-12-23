import { BoundingBox, Position } from '../types';
import {
    metersToLatitudeDegrees,
    metersToLongitudeDegrees,
    projectWebMercator,
    unprojectWebMercator,
} from './spatial';
import type { ProjectedPoint } from './spatial';

const MAX_RECT_GRID_LINES = 5000;
const MAX_HEX_GRID_CELLS = 12000;
type AxialHexPoint = { q: number; r: number };

export interface ScaleDisplay {
    label: string;
    meters: number;
}

export function getRoundedScaleDisplay(maxMeters: number): ScaleDisplay {
    if (!Number.isFinite(maxMeters) || maxMeters <= 0) {
        return { label: '100 m', meters: 100 };
    }

    // Rounded down to one digit, so the bar is never longer than its space.
    const powerOfTen = 10 ** Math.floor(Math.log10(maxMeters));
    const meters = powerOfTen * Math.floor(maxMeters / powerOfTen);

    return {
        label: meters >= 1000 ? `${meters / 1000} km` : `${meters} m`,
        meters,
    };
}

function projectPosition(position: Position) {
    return projectWebMercator(position);
}

function unprojectPosition(point: ProjectedPoint): Position {
    return unprojectWebMercator(point);
}

function getProjectedBounds(bounds: BoundingBox) {
    const corners = [
        projectPosition({ lat: bounds.north, lng: bounds.west }),
        projectPosition({ lat: bounds.north, lng: bounds.east }),
        projectPosition({ lat: bounds.south, lng: bounds.west }),
        projectPosition({ lat: bounds.south, lng: bounds.east }),
    ];
    const xValues = corners.map((corner) => corner.x);
    const yValues = corners.map((corner) => corner.y);

    return {
        minX: Math.min(...xValues),
        maxX: Math.max(...xValues),
        minY: Math.min(...yValues),
        maxY: Math.max(...yValues),
    };
}

export function generateOverlayRectGridLines(bounds: BoundingBox, sizeMeters: number): Position[][] {
    if (!Number.isFinite(sizeMeters) || sizeMeters <= 0) {
        return [];
    }

    const projectedBounds = getProjectedBounds(bounds);
    const widthMeters = projectedBounds.maxX - projectedBounds.minX;
    const heightMeters = projectedBounds.maxY - projectedBounds.minY;
    const estimatedLines = (widthMeters / sizeMeters) + (heightMeters / sizeMeters);
    if (estimatedLines > MAX_RECT_GRID_LINES) {
        return [];
    }

    const lines: Position[][] = [];
    const startX = Math.floor(projectedBounds.minX / sizeMeters) * sizeMeters - sizeMeters;
    const endX = projectedBounds.maxX + sizeMeters;
    const startY = Math.floor(projectedBounds.minY / sizeMeters) * sizeMeters - sizeMeters;
    const endY = projectedBounds.maxY + sizeMeters;

    for (let x = startX; x <= endX; x += sizeMeters) {
        lines.push([
            unprojectPosition({ x, y: startY }),
            unprojectPosition({ x, y: endY }),
        ]);
    }

    for (let y = startY; y <= endY; y += sizeMeters) {
        lines.push([
            unprojectPosition({ x: startX, y }),
            unprojectPosition({ x: endX, y }),
        ]);
    }

    return lines;
}

export function generateOverlayHexGridPolygons(bounds: BoundingBox, sizeMeters: number): Position[][] {
    if (!Number.isFinite(sizeMeters) || sizeMeters <= 0) {
        return [];
    }

    const projectedBounds = getProjectedBounds(bounds);
    const widthMeters = projectedBounds.maxX - projectedBounds.minX;
    const heightMeters = projectedBounds.maxY - projectedBounds.minY;
    const horizontalSpacingMeters = Math.sqrt(3) * sizeMeters;
    const verticalSpacingMeters = 1.5 * sizeMeters;
    const estimatedCells = (widthMeters / horizontalSpacingMeters) * (heightMeters / verticalSpacingMeters);
    if (estimatedCells > MAX_HEX_GRID_CELLS) {
        return [];
    }

    const polygons: Position[][] = [];
    const expandedBounds = {
        minX: projectedBounds.minX - horizontalSpacingMeters,
        maxX: projectedBounds.maxX + horizontalSpacingMeters,
        minY: projectedBounds.minY - verticalSpacingMeters,
        maxY: projectedBounds.maxY + verticalSpacingMeters,
    };
    const corners: AxialHexPoint[] = [
        { x: expandedBounds.minX, y: expandedBounds.minY },
        { x: expandedBounds.minX, y: expandedBounds.maxY },
        { x: expandedBounds.maxX, y: expandedBounds.minY },
        { x: expandedBounds.maxX, y: expandedBounds.maxY },
    ].map((corner) => ({
        q: (Math.sqrt(3) / 3 * corner.x - 1 / 3 * corner.y) / sizeMeters,
        r: (2 / 3 * corner.y) / sizeMeters,
    }));
    const minQ = Math.floor(Math.min(...corners.map((corner) => corner.q))) - 2;
    const maxQ = Math.ceil(Math.max(...corners.map((corner) => corner.q))) + 2;
    const minR = Math.floor(Math.min(...corners.map((corner) => corner.r))) - 2;
    const maxR = Math.ceil(Math.max(...corners.map((corner) => corner.r))) + 2;

    for (let q = minQ; q <= maxQ; q += 1) {
        for (let r = minR; r <= maxR; r += 1) {
            const centerX = sizeMeters * Math.sqrt(3) * (q + r / 2);
            const centerY = sizeMeters * 3 / 2 * r;

            if (
                centerX < expandedBounds.minX
                || centerX > expandedBounds.maxX
                || centerY < expandedBounds.minY
                || centerY > expandedBounds.maxY
            ) {
                continue;
            }

            polygons.push(Array.from({ length: 6 }, (_, vertexIndex) => {
                const angle = (30 + 60 * vertexIndex) * Math.PI / 180;
                return unprojectPosition({
                    x: centerX + sizeMeters * Math.cos(angle),
                    y: centerY + sizeMeters * Math.sin(angle),
                });
            }));
        }
    }

    return polygons;
}

export function generateGroundCirclePolygon(
    center: Position,
    radiusMeters: number,
    segmentCount = 72,
): Position[] {
    if (!Number.isFinite(radiusMeters) || radiusMeters <= 0) {
        return [];
    }

    const segments = Math.max(12, Math.min(144, Math.round(segmentCount)));

    return Array.from({ length: segments }, (_, index) => {
        const angle = (index / segments) * Math.PI * 2;
        const eastMeters = Math.cos(angle) * radiusMeters;
        const northMeters = Math.sin(angle) * radiusMeters;

        return {
            lat: center.lat + metersToLatitudeDegrees(northMeters),
            lng: center.lng + metersToLongitudeDegrees(eastMeters, center.lat),
        };
    });
}
