import { describe, expect, it } from 'vitest';
import {
    generateGroundCirclePolygon,
    generateOverlayHexGridPolygons,
    generateOverlayRectGridLines,
    getRoundedScaleDisplay,
} from './mapOverlayGeometry';
import { snapToHex, snapToRect } from './grid';
import { haversineDistance, projectWebMercator, ProjectedPoint, unprojectWebMercator } from './spatial';
import type { Position } from '../types';

const project = (position: { lat: number; lng: number }) => (
    projectWebMercator(position)
);

const addProjectedPoint = (left: ProjectedPoint, right: ProjectedPoint): ProjectedPoint => ({
    x: left.x + right.x,
    y: left.y + right.y,
});

describe('mapOverlayGeometry', () => {
    it('rounds scale labels into readable metric values', () => {
        expect(getRoundedScaleDisplay(840)).toEqual({
            label: '800 m',
            meters: 800,
        });

        expect(getRoundedScaleDisplay(8400)).toEqual({
            label: '8 km',
            meters: 8000,
        });
    });

    it('generates bounded rectangular and hex grid geometry', () => {
        const bounds = {
            north: 1,
            south: -1,
            east: 1,
            west: -1,
        };

        const rectLines = generateOverlayRectGridLines(bounds, 50000);
        const hexPolygons = generateOverlayHexGridPolygons(bounds, 50000);

        expect(rectLines.length).toBeGreaterThan(0);
        expect(rectLines[0]).toHaveLength(2);
        expect(hexPolygons.length).toBeGreaterThan(0);
        expect(hexPolygons[0]).toHaveLength(6);
    });

    it('draws the grid where positions snap to, across the edge between two bands', () => {
        const bounds = { north: 60.1, south: 59.9, east: 18.2, west: 17.8 };
        const expectOnGrid = (point: Position, snapped: Position) => {
            expect(haversineDistance(point, snapped)).toBeLessThan(0.01);
        };

        const lines = generateOverlayRectGridLines(bounds, 1000);
        const crossings = lines.filter(([from, to]) => from.lng === to.lng).slice(0, 40).flatMap((vertical) => (
            lines.filter(([from, to]) => (
                Math.abs(from.lat - to.lat) < 1e-9
                && from.lat > vertical[0].lat + 1e-6
                && from.lat < vertical[1].lat - 1e-6
            )).map(([from]) => ({ lat: from.lat, lng: vertical[0].lng }))
        ));
        expect(crossings.length).toBeGreaterThan(100);
        crossings.forEach((point) => expectOnGrid(point, snapToRect(point.lat, point.lng, 1000, 'JUNCTION')));

        const hexagons = generateOverlayHexGridPolygons(bounds, 1000);
        expect(hexagons.length).toBeGreaterThan(100);
        hexagons.forEach((corners) => {
            const middle = corners.map(project).reduce(
                (sum, point) => addProjectedPoint(sum, { x: point.x / 6, y: point.y / 6 }),
                { x: 0, y: 0 },
            );
            const center = unprojectWebMercator(middle);
            expectOnGrid(center, snapToHex(center.lat, center.lng, 1000, 'CENTER'));
        });
    });

    it('generates a ground circle polygon at the requested radius', () => {
        const center = { lat: 59.33, lng: 18.06 };
        const points = generateGroundCirclePolygon(center, 1000, 36);

        expect(points).toHaveLength(36);
        for (const point of points) {
            const distance = haversineDistance(center, point);
            expect(distance).toBeGreaterThan(990);
            expect(distance).toBeLessThan(1010);
        }
    });
});
