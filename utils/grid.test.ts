import { describe, expect, it } from 'vitest';
import { getSmartGridPosition, snapToHex, snapToRect, snapUnitsToGrid } from './grid';
import { projectWebMercator, unprojectWebMercator } from './spatial';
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
    expect(point.x).toBeCloseTo(expectedX, 6);
    expect(point.y).toBeCloseTo(expectedY, 6);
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
});
