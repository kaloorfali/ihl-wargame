import { describe, expect, it } from 'vitest';
import { OverlayMotionTracker, type MotionProjection } from './overlayMotionTracker';

const rect = { left: 100, top: 50, width: 1000, height: 600 };

const flatMap = (camera: { x: number; y: number; scale: number; tilt?: number; turn?: number }): MotionProjection => ({
    screenToWorld: (x, y) => ({ lng: (x - camera.x) / camera.scale, lat: (y - camera.y) / camera.scale }),
    worldToScreen: ({ lat, lng }) => {
        const turn = camera.turn ?? 0;
        const y = camera.y + (lat * Math.cos(turn) + lng * Math.sin(turn)) * camera.scale;
        const x = camera.x + (lng * Math.cos(turn) - lat * Math.sin(turn)) * camera.scale * (1 + (camera.tilt ?? 0) * y);
        return { x, y };
    },
});

describe('OverlayMotionTracker', () => {
    it('reports the offset of a plain pan', () => {
        const tracker = new OverlayMotionTracker();
        tracker.anchor(flatMap({ x: 0, y: 0, scale: 10 }), rect);
        const motion = tracker.measure(flatMap({ x: 35, y: -12, scale: 10 }));
        expect(motion?.x).toBeCloseTo(35);
        expect(motion?.y).toBeCloseTo(-12);
        expect(motion?.scale).toBe(1);
    });

    it('moves overlay items with the map during a zoom', () => {
        const before = flatMap({ x: 0, y: 0, scale: 10 });
        const after = flatMap({ x: -80, y: 20, scale: 13 });
        const tracker = new OverlayMotionTracker();
        tracker.anchor(before, rect);
        const motion = tracker.measure(after);
        expect(motion?.scale).toBeCloseTo(1.3);

        // An item drawn at its old place and then transformed ends up where the map has it.
        const item = { lng: 47, lat: 31 };
        const drawn = before.worldToScreen(item)!;
        const wanted = after.worldToScreen(item)!;
        expect(rect.left + motion!.x + motion!.scale * (drawn.x - rect.left)).toBeCloseTo(wanted.x);
        expect(rect.top + motion!.y + motion!.scale * (drawn.y - rect.top)).toBeCloseTo(wanted.y);
    });

    it('refuses turned and tilted views', () => {
        const tracker = new OverlayMotionTracker();
        tracker.anchor(flatMap({ x: 0, y: 0, scale: 10 }), rect);
        expect(tracker.measure(flatMap({ x: 0, y: 0, scale: 10, turn: 0.01 }))).toBeNull();
        expect(tracker.measure(flatMap({ x: 5, y: 5, scale: 10, tilt: 0.001 }))).toBeNull();
    });

    it('has no answer before it is anchored, after a reset or without a visible map', () => {
        const map = flatMap({ x: 0, y: 0, scale: 10 });
        const tracker = new OverlayMotionTracker();
        expect(tracker.measure(map)).toBeNull();
        tracker.anchor(map, { ...rect, width: 0 });
        expect(tracker.measure(map)).toBeNull();
        tracker.anchor(map, rect);
        tracker.reset();
        expect(tracker.measure(map)).toBeNull();
    });
});
