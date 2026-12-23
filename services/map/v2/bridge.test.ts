import { describe, expect, it } from 'vitest';
import { CameraState, ScenarioState } from '../../../types';
import {
    buildMapPlatformV2Runtime,
    createMapDocumentV2,
    createSceneGraphV2,
} from './bridge';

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
        },
    ],
    annotations: [{ id: 'annotation-1', position: { lat: 12, lng: 22 }, text: 'Note' }],
    rulers: [{ id: 'ruler-1', from: { lat: 12, lng: 22 }, to: { lat: 13, lng: 23 } }],
    drawings: [{ id: 'drawing-1', points: [{ lat: 12, lng: 22 }, { lat: 13, lng: 23 }], color: '#f00' }],
    mapImages: [
        {
            id: 'image-1',
            url: 'data:image/png;base64,abc',
            bounds: [[10, 20], [11, 21]],
            opacity: 0.8,
            locked: true,
        },
    ],
    zones: [{ id: 'zone-1', type: 'RECTANGLE', position: { lat: 14, lng: 24 }, width: 1000, height: 500, color: '#0f0' }],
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

const camera: CameraState = {
    center: { lat: 10, lng: 20 },
    zoom: 5,
};

describe('map v2 bridge', () => {
    it('creates a v2 document with layered entities and sources', () => {
        const state: ScenarioState = {
            ...createScenarioState(),
            layerStack: [{
                id: 'layer-blue-main',
                label: 'Blue Main Effort',
                kind: 'DATA',
                sourceType: 'SCENARIO_VECTOR',
                itemTypes: ['UNIT'],
                itemIds: ['unit-1'],
                zIndex: 75,
                visible: false,
                locked: true,
            }],
        };
        const document = createMapDocumentV2({
            state,
            camera,
            grid: { type: 'RECT', sizeMeters: 1000, snapEnabled: false },
            engineId: 'maplibre',
            visibleUnitIds: ['unit-1'],
            visibleArrowIds: [],
        });

        expect(document.version).toBe(2);
        expect(document.engineId).toBe('maplibre');
        expect(document.layers.map((layer) => layer.id)).toContain('layer-units');
        expect(document.layers.find((layer) => layer.id === 'layer-blue-main')).toMatchObject({
            visible: false,
            locked: true,
            entityKinds: ['UNIT'],
        });
        expect(document.sources).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ id: 'scenario-vector', type: 'vector' }),
                expect.objectContaining({ id: 'overlay:image-1', type: 'raster' }),
            ]),
        );
        expect(document.entities.find((entity) => entity.id === 'unit-1')).toMatchObject({
            kind: 'UNIT',
            visible: false,
            locked: true,
            layerId: 'layer-blue-main',
        });
        expect(document.entities.find((entity) => entity.id === 'unit-2')).toMatchObject({
            kind: 'UNIT',
            visible: false,
            layerId: 'layer-units',
        });
        expect(document.entities.find((entity) => entity.id === 'arrow-1')).toMatchObject({
            kind: 'ARROW',
            visible: false,
        });
    });

    it('creates a sorted scene graph and grouped collections', () => {
        const state = createScenarioState();
        const document = createMapDocumentV2({
            state,
            camera,
            grid: { type: 'HEX', sizeMeters: 500, snapEnabled: false },
            engineId: 'maplibre',
            visibleUnitIds: state.units.map((unit) => unit.id),
            visibleArrowIds: state.arrows.map((arrow) => arrow.id),
        });
        const sceneGraph = createSceneGraphV2(document);

        expect(sceneGraph.nodes[0]?.kind).toBe('IMAGE');
        expect(sceneGraph.collections.UNIT).toHaveLength(2);
        expect(sceneGraph.collections.ZONE[0]?.id).toBe('zone-1');
        expect(sceneGraph.nodesByKind.ARROW[0]?.data.id).toBe('arrow-1');
        expect(sceneGraph.nodesById.get('node:UNIT:unit-1')?.entityId).toBe('unit-1');
    });

    it('builds the v2 runtime bundle in one step', () => {
        const runtime = buildMapPlatformV2Runtime({
            state: createScenarioState(),
            camera,
            grid: { type: 'RECT', sizeMeters: 250, snapEnabled: false },
            engineId: 'maplibre',
            visibleUnitIds: ['unit-1', 'unit-2'],
            visibleArrowIds: ['arrow-1'],
        });

        expect(runtime.document.entities).toHaveLength(8);
        expect(runtime.sceneGraph.nodesByKind.IMAGE[0]?.sourceId).toBe('overlay:image-1');
    });
});
