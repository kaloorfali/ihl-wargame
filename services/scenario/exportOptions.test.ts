import { describe, expect, it } from 'vitest';
import { DEFAULT_PRESENTER_SETTINGS, INITIAL_STATE } from '../../constants';
import type { FactionDefinition, ScenarioState, UnitDefinition } from '../../types';
import { createDefaultScenarioTimeline } from '../timeline';
import { createCurrentScenarioFile, parseAndMigrateScenario } from './schema';
import { buildScenarioExportPayload, ScenarioExportOptions } from './exportOptions';

const customUnit: UnitDefinition = {
    id: 'CUSTOM_RECON',
    label: 'Custom Recon',
    symbol: { type: 'SVG', svgKey: 'RECON' },
    type: 'LAND',
};

const faction: FactionDefinition = {
    id: 'BLUE',
    label: 'Blue',
    color: '#2563eb',
    unitLibrary: {
        units: [customUnit],
        categories: [{ id: 'cat-custom', label: 'Custom', order: 0 }],
    },
};

const createState = (): ScenarioState => ({
    ...INITIAL_STATE,
    units: [{ id: 'unit-1', faction: 'BLUE', type: 'CUSTOM_RECON', position: { lat: 10, lng: 20 } }],
    arrows: [{ id: 'arrow-1', from: { lat: 10, lng: 20 }, to: { lat: 11, lng: 21 }, color: '#ff0000' }],
    annotations: [{ id: 'annotation-1', position: { lat: 10, lng: 20 }, text: 'Note' }],
    rulers: [{ id: 'ruler-1', from: { lat: 10, lng: 20 }, to: { lat: 11, lng: 21 } }],
    drawings: [{ id: 'drawing-1', points: [{ lat: 10, lng: 20 }], color: '#00ff00' }],
    mapImages: [{
        id: 'image-1',
        url: 'data:image/png;base64,AAAA',
        bounds: [[10, 20], [11, 21]],
        opacity: 0.8,
        locked: false,
    }],
    zones: [{ id: 'zone-1', type: 'CIRCLE', position: { lat: 10, lng: 20 }, radius: 100, color: '#00ff00' }],
    notes: 'Strategic notes',
    operationalNotes: 'Operational notes',
    roe: 'Training ROE',
    missionBinder: [{ name: 'roe.pdf', mimeType: 'application/pdf', data: 'base64' }],
    decisionPoints: [{
        id: 'decision-1',
        phaseId: 'slide-1',
        title: 'Engage?',
        description: 'Choose an option',
        options: [],
        legalImplications: 'Assess proportionality',
    }],
    injects: [{
        id: 'inject-1',
        phaseId: 'slide-1',
        type: 'INTEL',
        title: 'New intel',
        description: 'Civilian movement observed',
        impact: 'MEDIUM',
        requiresAction: true,
    }],
});

const omitAllOptions: ScenarioExportOptions = {
    includeMapState: false,
    includeTrainingContext: false,
    includeLibraries: false,
    includeDisplaySettings: false,
    includePresenterSettings: false,
    includeTimeline: false,
};

const includeAllOptions: ScenarioExportOptions = {
    includeMapState: true,
    includeTrainingContext: true,
    includeLibraries: true,
    includeDisplaySettings: true,
    includePresenterSettings: true,
    includeTimeline: true,
};

describe('buildScenarioExportPayload', () => {
    it('keeps presenter settings in normal scenario exports', () => {
        const presenterSettings = {
            ...DEFAULT_PRESENTER_SETTINGS,
            pointerSettings: {
                ...DEFAULT_PRESENTER_SETTINGS.pointerSettings,
                enabled: true,
                style: 'cursor' as const,
            },
            annotationSettings: {
                ...DEFAULT_PRESENTER_SETTINGS.annotationSettings,
                defaultVisibility: 'presenter' as const,
            },
        };
        const source = createCurrentScenarioFile({
            scenarioName: 'Presentation Settings',
            slides: [{ id: 'slide-1', state: createState() }],
            factions: [faction],
            presenterSettings,
            scenarioTimeline: createDefaultScenarioTimeline(),
        });

        const exported = buildScenarioExportPayload(source, includeAllOptions);

        expect(exported.presenterSettings?.pointerSettings).toMatchObject({
            enabled: true,
            style: 'cursor',
        });
        expect(exported.presenterSettings?.annotationSettings?.defaultVisibility).toBe('presenter');
    });

    it('omits deselected optional sections while keeping a loadable scenario shell', () => {
        const source = createCurrentScenarioFile({
            scenarioName: 'Selective Export',
            slides: [{ id: 'slide-1', notes: 'Speaker notes', state: createState() }],
            factions: [faction],
            unitDefinitions: [customUnit],
            settings: { symbolSize: 42 },
            viewSettings: { leftPanelOpen: true, rightPanelOpen: false, bottomPanelOpen: true },
            presenterSettings: { locationSettings: { enabled: true } } as never,
            scenarioTimeline: createDefaultScenarioTimeline(),
        });

        const exported = buildScenarioExportPayload(source, omitAllOptions);
        const exportedState = exported.slides[0]?.state;

        expect(exported.schemaVersion).toBe('3.0');
        expect(exported.slides[0]?.id).toBe('slide-1');
        expect(exported.slides[0]?.notes).toBeUndefined();
        expect(exportedState?.units).toEqual([]);
        expect(exportedState?.arrows).toEqual([]);
        expect(exportedState?.annotations).toEqual([]);
        expect(exportedState?.missionBinder).toBeUndefined();
        expect(exportedState?.decisionPoints).toBeUndefined();
        expect(exportedState?.notes).toBe('');
        expect(exported.factions[0]?.id).toBe('BLUE');
        expect(exported.factions[0]?.unitLibrary.units).toEqual([]);
        expect(exported.unitDefinitions).toBeUndefined();
        expect(exported.settings).toBeUndefined();
        expect(exported.viewSettings).toBeUndefined();
        expect(exported.presenterSettings).toBeUndefined();
        expect(exported.scenarioTimeline).toBeUndefined();
    });

    it('leaves out ids of the account and the saved scenario, and can be opened again', () => {
        const source = createCurrentScenarioFile({
            scenarioName: 'Edited by an agent',
            slides: [{ id: 'slide-1', state: { ...createState(), drawings: [] } }],
            factions: [faction],
            mcpEditLog: [{
                id: 'edit-1', timestamp: '2026-01-01T00:00:00.000Z', clientId: 'client-secret', clientName: 'Claude',
                userId: 'user-secret', slotId: 'slot-secret', toolName: 'add_units', summary: 'Added units', undoState: { secret: true },
            }],
        });

        const text = JSON.stringify(buildScenarioExportPayload(source, includeAllOptions));
        expect(text).not.toContain('secret');
        expect(parseAndMigrateScenario(text).mcpEditLog?.[0]).toMatchObject({ clientName: 'Claude', summary: 'Added units' });
    });
});
