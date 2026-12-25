import { BoundingBox, Position } from '../types';
import { getGridBand } from './grid';
import type { GridBand } from './grid';
import {
    metersToLatitudeDegrees,
    metersToLongitudeDegrees,
    projectWebMercator,
    unprojectWebMercator,
} from './spatial';
import type { ProjectedPoint } from './spatial';

const MAX_RECT_GRID_LINES = 5000;
const MAX_HEX_GRID_CELLS = 12000;
/** A view of the whole world has 170 bands of one degree. */
const MAX_BANDS = 200;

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

/** The bands of the grid that are in view, from south to north, each cut to what is in view. */
function getVisibleBands(bounds: BoundingBox, sizeMeters: number) {
    const { minX, maxX, minY, maxY } = getProjectedBounds(bounds);
    const bands: Array<GridBand & { fromX: number; toX: number; fromY: number; toY: number }> = [];
    let bottomY = minY;
    while (bottomY < maxY && bands.length < MAX_BANDS) {
        const band = getGridBand(unprojectPosition({ x: 0, y: bottomY }).lat, sizeMeters);
        bands.push({
            ...band,
            fromX: minX - band.cellSize,
            toX: maxX + band.cellSize,
            fromY: Math.max(band.bottomY, minY - band.cellSize),
            toY: Math.min(band.topY, maxY + band.cellSize),
        });
        if (!(band.topY > bottomY)) break;
        bottomY = band.topY;
    }
    return bands;
}

export function generateOverlayRectGridLines(bounds: BoundingBox, sizeMeters: number): Position[][] {
    if (!Number.isFinite(sizeMeters) || sizeMeters <= 0) {
        return [];
    }

    const bands = getVisibleBands(bounds, sizeMeters);
    const estimatedLines = bands.reduce((sum, { fromX, toX, fromY, toY, cellSize }) => (
        sum + (toX - fromX) / cellSize + (toY - fromY) / cellSize
    ), 0);
    if (estimatedLines > MAX_RECT_GRID_LINES) {
        return [];
    }

    const lines: Position[][] = [];
    for (const { bottomY, cellSize, fromX, toX, fromY, toY } of bands) {
        for (let column = Math.ceil(fromX / cellSize); column * cellSize <= toX; column += 1) {
            lines.push([
                unprojectPosition({ x: column * cellSize, y: fromY }),
                unprojectPosition({ x: column * cellSize, y: toY }),
            ]);
        }
        for (let row = Math.ceil((fromY - bottomY) / cellSize); bottomY + row * cellSize <= toY; row += 1) {
            lines.push([
                unprojectPosition({ x: fromX, y: bottomY + row * cellSize }),
                unprojectPosition({ x: toX, y: bottomY + row * cellSize }),
            ]);
        }
    }

    return lines;
}

export function generateOverlayHexGridPolygons(bounds: BoundingBox, sizeMeters: number): Position[][] {
    if (!Number.isFinite(sizeMeters) || sizeMeters <= 0) {
        return [];
    }

    const bands = getVisibleBands(bounds, sizeMeters);
    const estimatedCells = bands.reduce((sum, { fromX, toX, fromY, toY, cellSize }) => (
        sum + ((toX - fromX) / (Math.sqrt(3) * cellSize)) * ((toY - fromY) / (1.5 * cellSize))
    ), 0);
    if (estimatedCells > MAX_HEX_GRID_CELLS) {
        return [];
    }

    const polygons: Position[][] = [];
    for (const { bottomY, cellSize, fromX, toX, fromY, toY } of bands) {
        const rowHeight = 1.5 * cellSize;
        const columnWidth = Math.sqrt(3) * cellSize;
        for (let r = Math.ceil((fromY - bottomY) / rowHeight); bottomY + r * rowHeight <= toY; r += 1) {
            const centerY = bottomY + r * rowHeight;
            for (let q = Math.ceil(fromX / columnWidth - r / 2); columnWidth * (q + r / 2) <= toX; q += 1) {
                const centerX = columnWidth * (q + r / 2);
                polygons.push(Array.from({ length: 6 }, (_, vertexIndex) => {
                    const angle = (30 + 60 * vertexIndex) * Math.PI / 180;
                    return unprojectPosition({
                        x: centerX + cellSize * Math.cos(angle),
                        y: centerY + cellSize * Math.sin(angle),
                    });
                }));
            }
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
