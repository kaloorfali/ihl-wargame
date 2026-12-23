import { describe, expect, it } from 'vitest';
import {
    buildArrowHeadPoints,
    buildChevronPoints,
    getTrimmedArrowScreenPoints,
    trimPolylineEnd,
} from './arrowOverlayGeometry';

const parseSvgPoints = (points: string): { x: number; y: number }[] => (
    points.split(' ').map((pair) => {
        const [x, y] = pair.split(',').map(Number);
        return { x: x ?? 0, y: y ?? 0 };
    })
);

describe('arrowOverlayGeometry', () => {
    it('builds attack chevrons between endpoints instead of on top of them', () => {
        const chevrons = buildChevronPoints({ x: 0, y: 0 }, { x: 100, y: 0 }, 10);
        const firstChevron = parseSvgPoints(chevrons[0] ?? '');
        const lastChevron = parseSvgPoints(chevrons[chevrons.length - 1] ?? '');
        const allXValues = [...firstChevron, ...lastChevron].map((point) => point.x);

        expect(chevrons.length).toBeGreaterThan(0);
        expect(Math.min(...allXValues)).toBeGreaterThan(0);
        expect(Math.max(...allXValues)).toBeLessThan(100);
        expect(firstChevron[1]?.x).toBeGreaterThan(firstChevron[0]?.x ?? 0);
        expect(firstChevron[1]?.x).toBeGreaterThan(firstChevron[2]?.x ?? 0);
    });

    it('spaces larger chevrons so thick attack arrows do not overlap', () => {
        const smallChevrons = buildChevronPoints({ x: 0, y: 0 }, { x: 180, y: 0 }, 10);
        const largeChevrons = buildChevronPoints({ x: 0, y: 0 }, { x: 180, y: 0 }, 40);

        expect(largeChevrons.length).toBeLessThan(smallChevrons.length);
    });

    it('trims linked arrow endpoints away from unit symbols', () => {
        const trimmed = getTrimmedArrowScreenPoints(
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            {
                sourceAttached: true,
                targetAttached: true,
                symbolSize: 40,
                strokeWidth: 5,
            },
        );

        expect(trimmed.startPoint.x).toBe(30);
        expect(trimmed.endPoint.x).toBe(70);
    });

    it('does not invert very short linked arrows while trimming', () => {
        const trimmed = getTrimmedArrowScreenPoints(
            { x: 0, y: 0 },
            { x: 40, y: 0 },
            {
                sourceAttached: true,
                targetAttached: true,
                symbolSize: 40,
                strokeWidth: 5,
            },
        );

        expect(trimmed).toEqual({
            startPoint: { x: 0, y: 0 },
            endPoint: { x: 40, y: 0 },
        });
    });

    it('builds a movement arrow head with the tip at the requested endpoint', () => {
        const head = buildArrowHeadPoints({ x: 20, y: 0 }, 0, 10);

        expect(head.startsWith('20,0 ')).toBe(true);
    });

    it('trims the visible movement shaft before the arrow head tip', () => {
        const points = trimPolylineEnd([{ x: 0, y: 0 }, { x: 100, y: 0 }], 12);

        expect(points).toEqual([{ x: 0, y: 0 }, { x: 88, y: 0 }]);
    });
});
