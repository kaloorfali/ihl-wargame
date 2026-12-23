import { describe, expect, it } from 'vitest';
import { getMapViewportRegistryEntry } from './mapViewportRegistry';

describe('mapViewportRegistry', () => {
    it('returns engine metadata for the map viewports', () => {
        expect(getMapViewportRegistryEntry('maplibre')).toMatchObject({
            id: 'maplibre',
            capabilities: {
                engineId: 'maplibre',
                rendering: {
                    sceneGraph: true,
                },
            },
        });

        expect(getMapViewportRegistryEntry('maplibre-3d')).toMatchObject({
            id: 'maplibre-3d',
            capabilities: {
                engineId: 'maplibre-3d',
                camera: {
                    pitch: true,
                },
                rendering: {
                    terrain: true,
                },
            },
        });

        expect(getMapViewportRegistryEntry('blank')).toMatchObject({
            id: 'blank',
            capabilities: {
                engineId: 'blank',
                rendering: {
                    sceneGraph: true,
                },
            },
        });
    });
});
