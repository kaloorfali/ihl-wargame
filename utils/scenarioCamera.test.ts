import { describe, expect, it } from 'vitest';
import type { MapUnit, MapZone } from '../types';
import { getCameraForState, makeRoomForLearnPanel } from './scenarioCamera';

const unit = (lat: number, lng: number): MapUnit => ({ id: `${lat},${lng}`, faction: 'BLUE', type: 'INFANTRY', position: { lat, lng } });

describe('getCameraForState', () => {
    it('leaves the map alone when nothing is placed', () => {
        expect(getCameraForState({ units: [], arrows: [], zones: [] })).toBeUndefined();
    });

    it('centres on the units and shows all of them', () => {
        const camera = getCameraForState({ units: [unit(59.85, 17.6), unit(59.87, 17.7)] })!;
        expect(camera.center.lat).toBeCloseTo(59.86);
        expect(camera.center.lng).toBeCloseTo(17.65);
        const visibleDegrees = (600 * 360) / (512 * 2 ** camera.zoom);
        expect(visibleDegrees).toBeGreaterThanOrEqual(0.0999);
        expect(camera.zoom).toBeGreaterThan(10);
    });

    it('does not zoom in without limit on a single unit', () => {
        expect(getCameraForState({ units: [unit(0, 0)] })!.zoom).toBe(15);
    });

    it('makes room for a large zone', () => {
        const zone: MapZone = { id: 'z', type: 'CIRCLE', position: { lat: 59, lng: 18 }, radius: 50_000, color: '#fff' };
        expect(getCameraForState({ units: [unit(59, 18)], zones: [zone] })!.zoom).toBeLessThan(10);
    });
});

describe('makeRoomForLearnPanel', () => {
    const camera = { center: { lat: 56, lng: 14 }, zoom: 15 };

    it('moves the phase to the left of the panel on a computer', () => {
        const view = makeRoomForLearnPanel(camera, 1400);
        expect(view.zoom).toBe(15);
        expect(view.center.lat).toBe(56);
        expect((view.center.lng - 14) * 512 * 2 ** 15 / 360).toBeCloseTo(215);
    });

    it('shows a larger area on a phone, without moving it', () => {
        const view = makeRoomForLearnPanel(camera, 400);
        expect(view.zoom).toBe(14);
        expect(view.center).toEqual(camera.center);
    });
});
