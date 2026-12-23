import { describe, expect, it } from 'vitest';
import { FactionDefinition, ScenarioState, UnitDefinition } from '../../types';
import {
    createCurrentScenarioFile,
    CURRENT_SCENARIO_SCHEMA_VERSION,
    migrateScenarioFileToCurrent,
} from './schema';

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

const createFaction = (): FactionDefinition => ({
    id: 'BLUE',
    label: 'Blue',
    color: '#2563eb',
    unitLibrary: {
        units: [],
        categories: [],
    },
});

const createCustomUnit = (): UnitDefinition => ({
    id: 'CUSTOM_RECON',
    label: 'Custom Recon',
    symbol: {
        type: 'SVG',
        svgKey: 'RECON',
    },
    type: 'LAND',
});

describe('scenario schema migration', () => {
    it('creates current schema files with normalized layer stacks', () => {
        const editLogEntry = {
            id: 'audit-1',
            timestamp: '2026-05-08T00:00:00.000Z',
            clientId: 'client-1',
            userId: '00000000-0000-4000-8000-000000000000',
            toolName: 'deploy_unit',
            slotId: '11111111-1111-4111-8111-111111111111',
            phaseId: 'slide-1',
            phaseIndex: 0,
            summary: 'Deployed test unit.',
        };
        const file = createCurrentScenarioFile({
            scenarioName: 'Layered Scenario',
            slides: [{ id: 'slide-1', state: createState() }],
            factions: [createFaction()],
            unitDefinitions: [createCustomUnit()],
            settings: {},
            viewSettings: {},
            mcpEditLog: [editLogEntry],
        });

        expect(file.schemaVersion).toBe(CURRENT_SCENARIO_SCHEMA_VERSION);
        expect(file.version).toBe(CURRENT_SCENARIO_SCHEMA_VERSION);
        expect(file.slides[0]?.state.layerStack?.map((layer) => layer.id)).toContain('layer-units');
        expect(file.unitDefinitions?.some((unit) => unit.id === 'CUSTOM_RECON')).toBe(true);
        expect(file.mcpEditLog?.[0]).toMatchObject(editLogEntry);
    });

    it('repairs zero-sized runtime zones when creating current schema files', () => {
        const file = createCurrentScenarioFile({
            scenarioName: 'Repaired Zones',
            slides: [{
                id: 'slide-1',
                state: {
                    ...createState(),
                    zones: [
                        { id: 'zone-circle', type: 'CIRCLE', position: { lat: 10, lng: 20 }, radius: 0, color: '#00ff00' },
                        { id: 'zone-rect', type: 'RECTANGLE', position: { lat: 10, lng: 20 }, width: 0, height: -5, color: '#00ff00' },
                    ],
                },
            }],
            factions: [createFaction()],
            unitDefinitions: [],
            settings: {},
            viewSettings: {},
        });

        const zones = file.slides[0]?.state.zones ?? [];
        expect(zones[0]).toMatchObject({ radius: 1 });
        expect(zones[1]).toMatchObject({ width: 1, height: 1 });
    });

    it('migrates V2 files into the current schema', () => {
        const migrated = migrateScenarioFileToCurrent({
            scenarioName: 'V2 Scenario',
            version: '2.0',
            slides: [{ id: 'slide-1', state: createState() }],
            factions: [createFaction()],
            unitDefinitions: [createCustomUnit()],
            settings: {},
            viewSettings: {},
        });

        expect(migrated.schemaVersion).toBe('3.0');
        expect(migrated.migrationHistory?.[0]).toMatchObject({ from: '2.0', to: '3.0' });
        expect(migrated.slides[0]?.state.layerStack?.find((layer) => layer.id === 'layer-units')).toBeDefined();
        expect(migrated.unitDefinitions?.some((unit) => unit.id === 'CUSTOM_RECON')).toBe(true);
        expect(migrated.factions[0]?.unitLibrary.units.some((unit) => unit.id === 'CUSTOM_RECON')).toBe(true);
    });

    it('repairs persisted zero-sized zones before validation during migration', () => {
        const migrated = migrateScenarioFileToCurrent({
            scenarioName: 'Legacy Zero Zones',
            version: '2.0',
            slides: [{
                id: 'slide-1',
                state: {
                    ...createState(),
                    zones: [
                        { id: 'zone-circle', type: 'CIRCLE', position: { lat: 10, lng: 20 }, radius: 0, color: '#00ff00' },
                        { id: 'zone-triangle', type: 'TRIANGLE', position: { lat: 10, lng: 20 }, radius: -10, color: '#00ff00' },
                        { id: 'zone-rect', type: 'RECTANGLE', position: { lat: 10, lng: 20 }, width: 0, height: 0, color: '#00ff00' },
                    ],
                },
            }],
            factions: [createFaction()],
            unitDefinitions: [],
            settings: {},
            viewSettings: {},
        });

        const zones = migrated.slides[0]?.state.zones ?? [];
        expect(zones[0]?.radius).toBe(1);
        expect(zones[1]?.radius).toBe(1);
        expect(zones[2]?.width).toBe(1);
        expect(zones[2]?.height).toBe(1);
    });

    it('preserves legacy V1 unit definitions by merging them into faction libraries', () => {
        const migrated = migrateScenarioFileToCurrent({
            scenarioName: 'V1 Scenario',
            slides: [{ id: 'slide-1', state: createState() }],
            unitDefinitions: [{
                id: 'CUSTOM_RECON',
                label: 'Custom Recon',
                symbol: 'R',
                type: 'LAND',
            }],
            factions: [{
                id: 'BLUE',
                label: 'Blue',
                color: '#2563eb',
            }],
            settings: {},
            viewSettings: {},
        });

        expect(migrated.migrationHistory?.[0]).toMatchObject({ from: '1.0', to: '3.0' });
        expect(migrated.factions[0]?.unitLibrary.units.some((unit) => unit.id === 'CUSTOM_RECON')).toBe(true);
        expect(migrated.unitDefinitions?.some((unit) => unit.id === 'CUSTOM_RECON')).toBe(true);
    });
});
