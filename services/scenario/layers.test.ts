import { describe, expect, it } from 'vitest';
import { ScenarioState } from '../../types';
import {
    getDefaultScenarioLayerStack,
    getLayerForScenarioMapItem,
    getLayerSourceIds,
    normalizeScenarioLayerStack,
} from './layers';

const createState = (): ScenarioState => ({
    units: [
        { id: 'unit-1', faction: 'BLUE', type: 'INFANTRY', position: { lat: 10, lng: 20 } },
        { id: 'unit-2', faction: 'RED', type: 'ARMOR', position: { lat: 11, lng: 21 } },
    ],
    arrows: [],
    annotations: [],
    rulers: [],
    drawings: [],
    mapImages: [{
        id: 'image-1',
        url: 'data:image/png;base64,abc',
        bounds: [[10, 20], [11, 21]],
        opacity: 0.8,
        locked: false,
    }],
    zones: [],
    environment: {
        time: '1200',
        weather: 'CLEAR',
        windSpeed: 0,
        visibility: 1000,
        civilianPattern: 'NORMAL',
        civilianDensity: 'SPARSE',
    },
    notes: '',
});

describe('scenario layers', () => {
    it('creates default layer stack metadata for every map item type', () => {
        expect(getDefaultScenarioLayerStack().map((layer) => layer.id)).toEqual([
            'layer-images',
            'layer-zones',
            'layer-building-classifications',
            'layer-drawings',
            'layer-arrows',
            'layer-rulers',
            'layer-units',
            'layer-annotations',
        ]);
    });

    it('normalizes explicit item layers without losing default fallback layers', () => {
        const state: ScenarioState = {
            ...createState(),
            layerStack: [{
                id: 'layer-blue-main',
                label: 'Blue Main Effort',
                kind: 'DATA',
                sourceType: 'SCENARIO_VECTOR',
                itemTypes: ['UNIT'],
                itemIds: ['unit-1', 'missing-unit'],
                zIndex: 75,
                visible: false,
                locked: true,
            }],
        };

        const layers = normalizeScenarioLayerStack(state);
        expect(layers.map((layer) => layer.id)).toContain('layer-blue-main');
        expect(layers.map((layer) => layer.id)).toContain('layer-units');
        expect(layers.find((layer) => layer.id === 'layer-blue-main')?.itemIds).toEqual(['unit-1']);
        expect(getLayerForScenarioMapItem(state, layers, 'UNIT', 'unit-1').id).toBe('layer-blue-main');
        expect(getLayerForScenarioMapItem(state, layers, 'UNIT', 'unit-2').id).toBe('layer-units');
    });

    it('derives raster overlay sources from image item ids', () => {
        const state = createState();
        const imageLayer = normalizeScenarioLayerStack(state).find((layer) => layer.id === 'layer-images');
        expect(imageLayer).toBeDefined();
        expect(getLayerSourceIds(state, imageLayer!)).toContain('overlay:image-1');
    });
});
