import { describe, expect, it } from 'vitest';
import { ScenarioState } from '../../types';
import {
    denormalizeScenarioState,
    normalizeScenarioState,
} from './normalized';

const createState = (): ScenarioState => ({
    units: [
        { id: 'unit-1', faction: 'BLUE', type: 'INFANTRY', position: { lat: 10, lng: 20 } },
    ],
    arrows: [{
        id: 'arrow-1',
        from: { lat: 10, lng: 20 },
        to: { lat: 11, lng: 21 },
        color: '#fff',
    }],
    annotations: [],
    rulers: [],
    drawings: [],
    mapImages: [],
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

describe('normalized scenario state', () => {
    it('indexes flat scenario collections by type and layer', () => {
        const normalized = normalizeScenarioState(createState());

        expect(normalized.idsByType.UNIT).toEqual(['unit-1']);
        expect(normalized.idsByType.ARROW).toEqual(['arrow-1']);
        expect(normalized.itemLayerIds.UNIT['unit-1']).toBe('layer-units');
        expect(normalized.itemsByLayerId['layer-arrows']).toEqual(['arrow-1']);
    });

    it('can denormalize back to the flat runtime state shape', () => {
        const normalized = normalizeScenarioState(createState());
        normalized.itemsByType.UNIT = [
            ...normalized.itemsByType.UNIT,
            { id: 'unit-2', faction: 'RED', type: 'ARMOR', position: { lat: 12, lng: 22 } },
        ];

        const state = denormalizeScenarioState(normalized);
        expect(state.units.map((unit) => unit.id)).toEqual(['unit-1', 'unit-2']);
        expect(state.layerStack?.map((layer) => layer.id)).toContain('layer-units');
    });
});
