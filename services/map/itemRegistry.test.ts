import { describe, expect, it } from 'vitest';
import { MapBuildingClassification, MapOverlay, ScenarioState } from '../../types';
import {
    appendScenarioMapItem,
    findScenarioMapItem,
    getScenarioMapItemRegistryEntry,
    removeScenarioMapItems,
    updateScenarioMapItem,
} from './itemRegistry';

const createScenarioState = (): ScenarioState => ({
    units: [
        { id: 'unit-1', faction: 'BLUE', type: 'infantry', position: { lat: 10, lng: 20 } },
        { id: 'unit-2', faction: 'RED', type: 'armor', position: { lat: 11, lng: 21 } },
    ],
    arrows: [
        {
            id: 'arrow-1',
            from: { lat: 10, lng: 20 },
            to: { lat: 11, lng: 21 },
            color: '#fff',
            sourceUnitId: 'unit-1',
            targetUnitId: 'unit-2',
        },
    ],
    annotations: [{ id: 'annotation-1', position: { lat: 12, lng: 22 }, text: 'Note' }],
    rulers: [{ id: 'ruler-1', from: { lat: 12, lng: 22 }, to: { lat: 13, lng: 23 } }],
    drawings: [{ id: 'drawing-1', points: [{ lat: 12, lng: 22 }, { lat: 13, lng: 23 }], color: '#f00' }],
    mapImages: [
        {
            id: 'image-1',
            url: 'data:image/png;base64,abc',
            bounds: [[15, 30], [5, 10]],
            opacity: 0.8,
            locked: false,
        },
    ],
    zones: [{ id: 'zone-1', type: 'RECTANGLE', position: { lat: 14, lng: 24 }, width: 1000, height: 500, color: '#0f0' }],
    buildingClassifications: [
        {
            id: 'building-1',
            footprint: [
                { lat: 10, lng: 20 },
                { lat: 10, lng: 20.001 },
                { lat: 10.001, lng: 20.001 },
                { lat: 10.001, lng: 20 },
            ],
            centroid: { lat: 10.0005, lng: 20.0005 },
            legalStatus: 'MILITARY_OBJECTIVE',
            source: 'MANUAL',
        } satisfies MapBuildingClassification,
    ],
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

describe('itemRegistry', () => {
    it('removes arrows linked to deleted units', () => {
        const nextState = removeScenarioMapItems(createScenarioState(), 'UNIT', ['unit-1']);

        expect(nextState.units).toHaveLength(1);
        expect(nextState.units[0]?.id).toBe('unit-2');
        expect(nextState.arrows).toHaveLength(0);
    });

    it('removes arrows linked to deleted building targets', () => {
        const state = createScenarioState();
        const nextState = removeScenarioMapItems({
            ...state,
            arrows: [
                ...state.arrows,
                {
                    id: 'arrow-2',
                    from: { lat: 11, lng: 21 },
                    to: { lat: 10.0005, lng: 20.0005 },
                    color: '#fff',
                    sourceUnitId: 'unit-2',
                    targetBuildingId: 'building-1',
                },
            ],
        }, 'BUILDING', ['building-1']);

        expect(nextState.buildingClassifications).toHaveLength(0);
        expect(nextState.arrows.map((arrow) => arrow.id)).toEqual(['arrow-1']);
    });

    it('normalizes overlay bounds during updates', () => {
        const updatedState = updateScenarioMapItem(createScenarioState(), 'IMAGE', 'image-1', {
            bounds: [[20, 40], [10, 30]],
        } satisfies Partial<MapOverlay>);

        expect(updatedState.mapImages[0]?.bounds).toEqual([[10, 30], [20, 40]]);
    });

    it('appends items through the registry helpers', () => {
        const appendedState = appendScenarioMapItem(createScenarioState(), 'ANNOTATION', {
            id: 'annotation-2',
            position: { lat: 16, lng: 26 },
            text: 'Second note',
        });

        expect(appendedState.annotations).toHaveLength(2);
        expect(appendedState.annotations[1]).toMatchObject({
            id: 'annotation-2',
            text: 'Second note',
        });
    });

    it('finds items and exposes engine-agnostic entities', () => {
        const state = createScenarioState();
        const zone = findScenarioMapItem(state, 'ZONE', 'zone-1');

        expect(zone?.id).toBe('zone-1');

        const entity = getScenarioMapItemRegistryEntry('ZONE').toEntity(zone!, state);
        expect(entity.kind).toBe('zone');
        expect(entity.geometry).toEqual({
            type: 'rectangle',
            center: { lat: 14, lng: 24 },
            widthMeters: 1000,
            heightMeters: 500,
        });
    });
});
