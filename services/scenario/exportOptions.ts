import { INITIAL_STATE } from '../../constants';
import type { FactionDefinition, ScenarioState, Slide } from '../../types';
import type { CurrentScenarioFile } from './schema';

export interface ScenarioExportOptions {
    includeMapState: boolean;
    includeTrainingContext: boolean;
    includeLibraries: boolean;
    includeDisplaySettings: boolean;
    includePresenterSettings: boolean;
    includeTimeline: boolean;
}

export const DEFAULT_SCENARIO_EXPORT_OPTIONS: ScenarioExportOptions = {
    includeMapState: true,
    includeTrainingContext: true,
    includeLibraries: true,
    includeDisplaySettings: true,
    includePresenterSettings: true,
    includeTimeline: true,
};

/** Whether the file holds all of the scenario itself. Settings are no part of it. */
export const isCompleteExport = (options: ScenarioExportOptions): boolean =>
    options.includeMapState && options.includeTrainingContext && options.includeLibraries && options.includeTimeline;

const deepClone = <T,>(value: T): T => {
    if (value === undefined) {
        return value;
    }

    if (typeof structuredClone === 'function') {
        return structuredClone(value);
    }

    return JSON.parse(JSON.stringify(value)) as T;
};

const stripFactionLibrary = (faction: FactionDefinition): FactionDefinition => ({
    ...faction,
    unitLibrary: {
        units: [],
        categories: [],
    },
});

const applyStateExportOptions = (
    state: ScenarioState,
    options: ScenarioExportOptions,
): ScenarioState => {
    const nextState = deepClone(state);

    if (!options.includeMapState) {
        nextState.units = [];
        nextState.arrows = [];
        nextState.annotations = [];
        nextState.rulers = [];
        nextState.drawings = [];
        nextState.mapImages = [];
        nextState.zones = [];
        nextState.layerStack = undefined;
    }

    if (!options.includeTrainingContext) {
        nextState.environment = deepClone(INITIAL_STATE.environment);
        nextState.notes = '';
        nextState.operationalNotes = undefined;
        nextState.roe = undefined;
        nextState.missionBinder = undefined;
        nextState.decisionPoints = undefined;
        nextState.injects = undefined;
    }

    return nextState;
};

const applySlideExportOptions = (
    slide: Slide,
    options: ScenarioExportOptions,
): Slide => {
    const nextSlide: Slide = {
        ...deepClone(slide),
        state: applyStateExportOptions(slide.state, options),
    };

    if (!options.includeTrainingContext) {
        nextSlide.notes = undefined;
    }

    return nextSlide;
};

export function buildScenarioExportPayload(
    scenarioPayload: CurrentScenarioFile,
    options: ScenarioExportOptions,
): CurrentScenarioFile {
    const resolvedOptions: ScenarioExportOptions = {
        ...DEFAULT_SCENARIO_EXPORT_OPTIONS,
        ...options,
    };

    return {
        ...deepClone(scenarioPayload),
        // A shared file must not carry what was replaced or removed, nor ids of the one who made it.
        // The file format requires the two that are left empty.
        mcpEditLog: scenarioPayload.mcpEditLog?.map(({ undoState, clientId, ...entry }) => {
            void undoState;
            void clientId;
            return { ...entry, userId: '', slotId: '' };
        }),
        slides: scenarioPayload.slides.map(slide => applySlideExportOptions(slide as Slide, resolvedOptions)),
        factions: resolvedOptions.includeLibraries
            ? deepClone(scenarioPayload.factions)
            : scenarioPayload.factions.map(faction => stripFactionLibrary(faction as FactionDefinition)),
        unitDefinitions: resolvedOptions.includeLibraries
            ? deepClone(scenarioPayload.unitDefinitions)
            : undefined,
        settings: resolvedOptions.includeDisplaySettings
            ? deepClone(scenarioPayload.settings)
            : undefined,
        viewSettings: resolvedOptions.includeDisplaySettings
            ? deepClone(scenarioPayload.viewSettings)
            : undefined,
        presenterSettings: resolvedOptions.includePresenterSettings
            ? deepClone(scenarioPayload.presenterSettings)
            : undefined,
        scenarioTimeline: resolvedOptions.includeTimeline
            ? deepClone(scenarioPayload.scenarioTimeline)
            : undefined,
    } as CurrentScenarioFile;
}
