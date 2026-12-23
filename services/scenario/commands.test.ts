import { describe, expect, it } from 'vitest';
import { ScenarioState } from '../../types';
import {
    applyScenarioEditCommand,
    applyScenarioEditCommands,
} from './commands';

const createState = (): ScenarioState => ({
    units: [
        { id: 'unit-1', faction: 'BLUE', type: 'INFANTRY', position: { lat: 10, lng: 20 } },
    ],
    arrows: [],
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

describe('scenario edit commands', () => {
    it('applies typed item commands through the registry', () => {
        const state = applyScenarioEditCommands(createState(), [
            {
                commandId: 'cmd-create',
                type: 'item.create',
                itemType: 'UNIT',
                item: { id: 'unit-2', faction: 'RED', type: 'ARMOR', position: { lat: 11, lng: 21 } },
            },
            {
                commandId: 'cmd-update',
                type: 'item.update',
                itemType: 'UNIT',
                itemId: 'unit-2',
                patch: { label: 'Red armor' },
            },
        ]);

        expect(state.units.map((unit) => unit.id)).toEqual(['unit-1', 'unit-2']);
        expect(state.units.find((unit) => unit.id === 'unit-2')?.label).toBe('Red armor');
        expect(state.layerStack?.map((layer) => layer.id)).toContain('layer-units');
    });

    it('updates layer metadata and applies layer visibility to persisted state', () => {
        const state = applyScenarioEditCommand(createState(), {
            commandId: 'cmd-hide-units',
            type: 'layer.update',
            layerId: 'layer-units',
            patch: { visible: false, locked: true },
        });

        const unitsLayer = state.layerStack?.find((layer) => layer.id === 'layer-units');
        expect(unitsLayer).toMatchObject({ visible: false, locked: true });
    });

    it('removes stale layer item ids when deleting items', () => {
        const state: ScenarioState = {
            ...createState(),
            layerStack: [{
                id: 'layer-blue',
                label: 'Blue',
                kind: 'DATA',
                sourceType: 'SCENARIO_VECTOR',
                itemTypes: ['UNIT'],
                itemIds: ['unit-1'],
                zIndex: 75,
                visible: true,
                locked: false,
            }],
        };

        const nextState = applyScenarioEditCommand(state, {
            commandId: 'cmd-delete',
            type: 'item.delete',
            itemType: 'UNIT',
            itemIds: ['unit-1'],
        });

        expect(nextState.units).toHaveLength(0);
        expect(nextState.layerStack?.find((layer) => layer.id === 'layer-blue')?.itemIds).toEqual([]);
    });
});
