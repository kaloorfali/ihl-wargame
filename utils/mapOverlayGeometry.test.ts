import { describe, expect, it } from 'vitest';
import {
    generateGroundCirclePolygon,
    generateOverlayHexGridPolygons,
    generateOverlayRectGridLines,
    getRoundedScaleDisplay,
} from './mapOverlayGeometry';
import { haversineDistance, projectWebMercator, ProjectedPoint } from './spatial';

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

    it('aligns overlay grid geometry to the projected snap grid', () => {
        const bounds = {
            north: 60.1,
            south: 59.9,
            east: 18.2,
            west: 17.8,
        };
        const sizeMeters = 1000;
        const rectLines = generateOverlayRectGridLines(bounds, sizeMeters);
        const hexPolygons = generateOverlayHexGridPolygons(bounds, sizeMeters);

        expect(rectLines.length).toBeGreaterThan(0);
        for (const line of rectLines) {
            const [from, to] = line.map(project);
            const isVertical = Math.abs(from.x - to.x) < 0.000001;
            const gridCoordinate = isVertical ? from.x : from.y;
            expect(Math.abs(gridCoordinate / sizeMeters - Math.round(gridCoordinate / sizeMeters))).toBeLessThan(0.000001);
        }

        expect(hexPolygons.length).toBeGreaterThan(0);
        const firstHexCenter = hexPolygons[0]
            .map(project)
            .reduce(
                (sum, point) => addProjectedPoint(sum, { x: point.x / 6, y: point.y / 6 }),
                { x: 0, y: 0 },
            );
        const q = (Math.sqrt(3) / 3 * firstHexCenter.x - 1 / 3 * firstHexCenter.y) / sizeMeters;
        const r = (2 / 3 * firstHexCenter.y) / sizeMeters;
        expect(Math.abs(q - Math.round(q))).toBeLessThan(0.000001);
        expect(Math.abs(r - Math.round(r))).toBeLessThan(0.000001);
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
