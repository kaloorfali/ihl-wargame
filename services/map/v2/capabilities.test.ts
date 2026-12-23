import { describe, expect, it } from 'vitest';
import { getMapEngineCapabilities, MAP_ENGINE_CAPABILITIES } from './capabilities';

describe('map v2 capabilities', () => {
    it('exposes capability matrices for all registered engines', () => {
        expect(Object.keys(MAP_ENGINE_CAPABILITIES).sort()).toEqual(['blank', 'maplibre', 'maplibre-3d']);
        expect(getMapEngineCapabilities('maplibre')).toMatchObject({
            engineId: 'maplibre',
            collaboration: {
                operationBatches: true,
            },
        });
        expect(getMapEngineCapabilities('maplibre-3d')).toMatchObject({
            engineId: 'maplibre-3d',
            camera: {
                pitch: true,
            },
            rendering: {
                terrain: true,
            },
        });
        expect(getMapEngineCapabilities('blank')).toMatchObject({
            engineId: 'blank',
            sources: {
                raster: false,
            },
            rendering: {
                sceneGraph: true,
            },
        });
    });
});
