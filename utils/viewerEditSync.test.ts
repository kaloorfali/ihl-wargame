import { describe, expect, it } from 'vitest';
import type {
    MapArrow,
    MapRuler,
    MapUnit,
    MapZone,
    ScenarioState,
    ViewerEdit,
    ViewerPermissions,
} from '../types';
import { applyViewerEditsToState } from './viewerEditSync';

const allPermissions: ViewerPermissions = {
    canPlaceUnits: true,
    canDrawArrows: true,
    canAddZones: true,
    canMeasure: true,
    canAddAnnotations: false,
    canChangeView: false,
};

const unitPayload: MapUnit = {
    id: 'unit-1',
    faction: 'BLUE',
    type: 'INFANTRY',
    position: { lat: 0, lng: 0 },
    status: 'ACTIVE',
};

const arrowPayload: MapArrow = {
    id: 'arrow-1',
    from: { lat: 0, lng: 0 },
    to: { lat: 0.1, lng: 0.1 },
    color: '#ffffff',
};

const zonePayload: MapZone = {
    id: 'zone-1',
    type: 'CIRCLE',
    position: { lat: 0, lng: 0 },
    radius: 100,
    color: '#ffffff',
};

const rulerPayload: MapRuler = {
    id: 'ruler-1',
    from: { lat: 0, lng: 0 },
    to: { lat: 0.1, lng: 0.1 },
};

function createScenarioState(overrides?: Partial<ScenarioState>): ScenarioState {
    return {
        units: [],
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
        } as ScenarioState['environment'],
        notes: '',
        ...overrides,
    };
}

describe('viewerEditSync', () => {
    it('applies batched additive edits in one pass', () => {
        const state = createScenarioState();
        const edits: ViewerEdit[] = [
            { viewerId: 'v-1', viewerName: 'Alpha', type: 'ADD_UNIT', payload: unitPayload },
            { viewerId: 'v-1', viewerName: 'Alpha', type: 'ADD_ARROW', payload: arrowPayload },
            { viewerId: 'v-1', viewerName: 'Alpha', type: 'ADD_ZONE', payload: zonePayload },
            { viewerId: 'v-1', viewerName: 'Alpha', type: 'ADD_RULER', payload: rulerPayload },
        ];

        const nextState = applyViewerEditsToState(state, edits, { permissions: allPermissions });

        expect(nextState.units).toHaveLength(1);
        expect(nextState.arrows).toHaveLength(1);
        expect(nextState.zones).toHaveLength(1);
        expect(nextState.rulers).toHaveLength(1);
        expect(nextState.units[0].createdByViewerId).toBe('v-1');
    });

    it('skips duplicate items already present in state', () => {
        const state = createScenarioState({
            units: [unitPayload],
        });

        const nextState = applyViewerEditsToState(state, [
            { viewerId: 'v-1', viewerName: 'Alpha', type: 'ADD_UNIT', payload: unitPayload },
        ], { permissions: allPermissions });

        expect(nextState).toBe(state);
    });

    it('rejects edits when the host has not granted the required permission', () => {
        const state = createScenarioState();
        const nextState = applyViewerEditsToState(state, [
            { viewerId: 'v-1', viewerName: 'Alpha', type: 'ADD_UNIT', payload: unitPayload },
        ], {
            permissions: {
                ...allPermissions,
                canPlaceUnits: false,
            },
        });

        expect(nextState).toBe(state);
    });

    it('rejects malformed edit payloads', () => {
        const state = createScenarioState();
        const nextState = applyViewerEditsToState(state, [
            { viewerId: 'v-1', viewerName: 'Alpha', type: 'ADD_UNIT', payload: { id: 'unit-1' } },
        ], { permissions: allPermissions });

        expect(nextState).toBe(state);
    });

    it('rejects UPDATE_STATE payloads unless full replacement is explicitly requested', () => {
        const replacement = createScenarioState({
            units: [{ ...unitPayload, id: 'unit-2' }],
        });

        const nextState = applyViewerEditsToState(createScenarioState(), [
            { viewerId: 'v-1', viewerName: 'Alpha', type: 'UPDATE_STATE', payload: replacement },
        ]);

        expect(nextState.units).toHaveLength(0);
    });

    it('accepts an UPDATE_STATE payload when a trusted caller requests full replacement', () => {
        const replacement = createScenarioState({
            units: [{ ...unitPayload, id: 'unit-2' }],
        });

        const nextState = applyViewerEditsToState(createScenarioState(), [
            { viewerId: 'v-1', viewerName: 'Alpha', type: 'UPDATE_STATE', payload: replacement },
        ], { allowFullStateReplacement: true });

        expect(nextState).toStrictEqual(replacement);
    });
});
