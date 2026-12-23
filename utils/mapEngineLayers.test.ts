import { describe, expect, it } from 'vitest';
import {
    getBaseLayersForEngine,
    getDefaultBaseLayerForEngine,
    isBaseLayerCompatibleWithEngine,
} from './mapEngineLayers';

describe('mapEngineLayers', () => {
    it('offers terrain-capable base layers for the 3D engine', () => {
        expect(getBaseLayersForEngine('maplibre-3d')).toEqual([
            ...getBaseLayersForEngine('maplibre'),
            'LIBERTY_3D',
        ]);
        expect(isBaseLayerCompatibleWithEngine('maplibre-3d', 'DARK')).toBe(true);
        expect(isBaseLayerCompatibleWithEngine('maplibre-3d', 'OPEN_TOPO')).toBe(true);
        expect(isBaseLayerCompatibleWithEngine('maplibre-3d', 'SATELLITE')).toBe(true);
        expect(isBaseLayerCompatibleWithEngine('maplibre-3d', 'TERRAIN')).toBe(true);
        expect(isBaseLayerCompatibleWithEngine('maplibre-3d', 'LIBERTY_3D')).toBe(true);
        expect(isBaseLayerCompatibleWithEngine('maplibre', 'LIBERTY_3D')).toBe(false);
    });

    it('keeps engine-specific defaults stable', () => {
        expect(getDefaultBaseLayerForEngine('maplibre')).toBe('DARK');
        expect(getDefaultBaseLayerForEngine('maplibre-3d')).toBe('DARK');
        expect(getDefaultBaseLayerForEngine('blank')).toBe('DARK');
    });
});
