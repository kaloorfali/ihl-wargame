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
        // The undo data holds what was replaced or removed, which must not follow a shared file.
        mcpEditLog: scenarioPayload.mcpEditLog?.map((entry) => ({ ...entry, undoState: undefined })),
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
