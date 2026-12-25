import { describe, expect, it } from 'vitest';
import { getGridBand, getSmartGridPosition, snapToHex, snapToRect, snapUnitsToGrid } from './grid';
import { haversineDistance, projectWebMercator, unprojectWebMercator } from './spatial';
import type { MapUnit, Position } from '../types';

const project = (position: Position) => (
    projectWebMercator(position)
);

const unproject = (x: number, y: number): Position => unprojectWebMercator({ x, y });

const expectProjectedCloseTo = (
    actual: Position,
    expectedX: number,
    expectedY: number,
) => {
    const point = project(actual);
    // Just north of the equator a metre on the projected map is a metre on the ground, almost.
    expect(Math.abs(point.x - expectedX)).toBeLessThan(0.1);
    expect(Math.abs(point.y - expectedY)).toBeLessThan(0.1);
};

const createUnit = (id: string, position: Position): MapUnit => ({
    id,
    faction: 'BLUE',
    type: 'INFANTRY',
    position,
});

describe('grid snapping', () => {
    it('snaps rectangular grids to junctions or cell centers', () => {
        const clicked = unproject(620, 740);

        expectProjectedCloseTo(snapToRect(clicked.lat, clicked.lng, 1000, 'JUNCTION'), 1000, 1000);
        expectProjectedCloseTo(snapToRect(clicked.lat, clicked.lng, 1000, 'CENTER'), 500, 500);
    });

    it('snaps hex grids to centers or nearest vertices', () => {
        const sizeMeters = 1000;
        const nearCenter = unproject(120, 80);
        const nearTopRightVertex = unproject(840, 520);
        const centerSnap = snapToHex(nearCenter.lat, nearCenter.lng, sizeMeters, 'CENTER');
        const junctionSnap = snapToHex(nearTopRightVertex.lat, nearTopRightVertex.lng, sizeMeters, 'JUNCTION');

        expectProjectedCloseTo(centerSnap, 0, 0);
        expectProjectedCloseTo(junctionSnap, Math.cos(Math.PI / 6) * sizeMeters, 0.5 * sizeMeters);
    });

    it('preserves legacy default anchors when no explicit anchor is provided', () => {
        const clicked = unproject(620, 740);
        const rectSnap = getSmartGridPosition(clicked, [], 'RECT', 1000);
        const hexSnap = getSmartGridPosition(clicked, [], 'HEX', 1000);

        expectProjectedCloseTo(rectSnap, 1000, 1000);
        expectProjectedCloseTo(hexSnap, Math.sqrt(3) * 0.5 * 1000, 1.5 * 1000);
    });

    it('moves units to the nearest point when the snap anchor changes', () => {
        const clicked = unproject(620, 740);
        const units = [
            createUnit('u1', snapToRect(clicked.lat, clicked.lng, 1000, 'CENTER')),
        ];

        const result = snapUnitsToGrid(units, 'RECT', 1000, 'JUNCTION');

        expect(result.changed).toBe(true);
        expect(result.units[0]).not.toBe(units[0]);
        expectProjectedCloseTo(result.units[0].position, 1000, 1000);
    });

    it('moves units to the nearest point when the grid type changes', () => {
        const clicked = unproject(620, 740);
        const units = [
            createUnit('u1', snapToRect(clicked.lat, clicked.lng, 1000, 'CENTER')),
        ];

        const result = snapUnitsToGrid(units, 'HEX', 1000, 'CENTER');

        expect(result.changed).toBe(true);
        expectProjectedCloseTo(result.units[0].position, 0, 0);
    });

    it('keeps the original unit objects when units are already snapped', () => {
        const clicked = unproject(620, 740);
        const units = [
            createUnit('u1', snapToRect(clicked.lat, clicked.lng, 1000, 'JUNCTION')),
        ];

        const result = snapUnitsToGrid(units, 'RECT', 1000, 'JUNCTION');

        expect(result.changed).toBe(false);
        expect(result.units).toBe(units);
        expect(result.units[0]).toBe(units[0]);
    });

    it.each([[0.5, 18], [33.3, 44.4], [59.6, 18.1], [-51.7, -57.9], [69.6, 18.9]])(
        'has cells of the chosen size in metres at latitude %s',
        (lat, lng) => {
            const here = snapToRect(lat, lng, 1000, 'JUNCTION');
            const { cellSize } = getGridBand(lat, 1000);
            const point = project(here);
            const east = unproject(point.x + cellSize, point.y);
            const north = unproject(point.x, point.y + cellSize);

            expect(snapToRect(east.lat, east.lng, 1000, 'JUNCTION').lng).toBeCloseTo(east.lng, 9);
            expect(Math.abs(haversineDistance(here, east) - 1000)).toBeLessThan(30);
            expect(Math.abs(haversineDistance(here, north) - 1000)).toBeLessThan(30);
        },
    );

    it.each(['RECT', 'HEX'] as const)('does not move a snapped position again (%s), nor off the map', (gridType) => {
        for (const anchor of ['JUNCTION', 'CENTER'] as const) {
            for (const size of [100, 7_000, 90_000]) {
                for (const lat of [-60.001, -0.0001, 0, 0.9999, 59.9995, 60, 74.99]) {
                    for (const lng of [-179.9999, 18.05]) {
                        const once = getSmartGridPosition({ lat, lng }, [], gridType, size, anchor);
                        const twice = getSmartGridPosition(once, [], gridType, size, anchor);
                        expect(Math.abs(once.lng)).toBeLessThanOrEqual(180);
                        expect(haversineDistance(once, { lat, lng })).toBeLessThan(size * 2);
                        if (lng > 0) expect(haversineDistance(once, twice)).toBeLessThan(0.01);
                    }
                }
            }
        }
    });
});
