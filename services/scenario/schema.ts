import {
    Faction,
    FactionDefinition,
    McpEditLogEntry,
    PresenterSettings,
    ScenarioTimeline,
    ScenarioState,
    Slide,
    UnitDefinition,
} from '../../types';
import {
    DEFAULT_UNIT_DEFINITIONS,
    migrateLegacyFactionDefinitions,
    migrateLegacyUnitDefinitions,
} from '../../constants';
import {
    detectScenarioVersion,
    ScenarioFileSchemaV3,
    validateScenarioFile,
    ValidatedScenarioFile,
    ValidatedScenarioFileV3,
} from '../../utils/validation';
import { expandScenarioFile } from './compact';
import { withNormalizedLayerStack } from './layers';
import { repairScenarioFile, ScenarioRepair } from './repair';
import { normalizeScenarioTimeline } from '../timeline';

export const CURRENT_SCENARIO_SCHEMA_VERSION = '3.0';
const MIN_REPAIRED_ZONE_SIZE_METERS = 1;

export type CurrentScenarioFile = ValidatedScenarioFileV3;

export interface CreateScenarioFileInput {
    scenarioName?: string;
    timestamp?: string;
    slides: Slide[];
    factions: FactionDefinition[];
    unitDefinitions?: UnitDefinition[];
    settings?: unknown;
    viewSettings?: unknown;
    presenterSettings?: PresenterSettings;
    scenarioTimeline?: ScenarioTimeline;
    migrationHistory?: CurrentScenarioFile['migrationHistory'];
    mcpEditLog?: McpEditLogEntry[];
}

function ensureRuntimeScenarioState(state: ValidatedScenarioFile['slides'][number]['state']): ScenarioState {
    return {
        ...state,
        units: state.units ?? [],
        arrows: state.arrows ?? [],
        annotations: state.annotations ?? [],
        rulers: state.rulers ?? [],
        drawings: state.drawings ?? [],
        mapImages: state.mapImages ?? [],
        zones: normalizeZoneDimensions(state.zones ?? []) as ScenarioState['zones'],
        buildingClassifications: state.buildingClassifications ?? [],
        notes: state.notes ?? '',
        learningObjectives: state.learningObjectives ?? [],
    } as ScenarioState;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function toPositiveZoneSize(value: unknown): number {
    const numeric = typeof value === 'number'
        ? value
        : (typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN);

    return Number.isFinite(numeric) && numeric > 0
        ? numeric
        : MIN_REPAIRED_ZONE_SIZE_METERS;
}

function normalizeZoneDimensions<T>(value: T): T {
    if (Array.isArray(value)) {
        return value.map(item => normalizeZoneDimensions(item)) as T;
    }

    if (!isRecord(value)) {
        return value;
    }

    const zoneType = typeof value.type === 'string' ? value.type.toUpperCase() : value.type;

    if (zoneType === 'CIRCLE' || zoneType === 'TRIANGLE') {
        return {
            ...value,
            radius: toPositiveZoneSize(value.radius),
        } as T;
    }

    if (zoneType === 'RECTANGLE') {
        return {
            ...value,
            width: toPositiveZoneSize(value.width),
            height: toPositiveZoneSize(value.height),
        } as T;
    }

    return value;
}

function normalizeScenarioZoneDimensionsForValidation(data: unknown): unknown {
    if (!isRecord(data) || !Array.isArray(data.slides)) {
        return data;
    }

    return {
        ...data,
        slides: data.slides.map(slide => {
            if (!isRecord(slide) || !isRecord(slide.state)) {
                return slide;
            }

            if (!Array.isArray(slide.state.zones)) {
                return slide;
            }

            return {
                ...slide,
                state: {
                    ...slide.state,
                    zones: normalizeZoneDimensions(slide.state.zones),
                },
            };
        }),
    };
}

function normalizeSlidesForCurrentSchema(slides: ValidatedScenarioFile['slides'] | Slide[]): Slide[] {
    return slides.map((slide) => ({
        ...slide,
        state: withNormalizedLayerStack(ensureRuntimeScenarioState(slide.state)),
    })) as Slide[];
}

function mergeLegacyUnitDefinitionsIntoFactions(
    factions: FactionDefinition[],
    unitDefinitions?: UnitDefinition[],
): FactionDefinition[] {
    if (!unitDefinitions || unitDefinitions.length === 0) {
        return factions;
    }

    const migratedUnits = migrateLegacyUnitDefinitions(unitDefinitions);
    const blueIndex = factions.findIndex((faction) => faction.id === Faction.BLUE);
    if (blueIndex < 0) {
        return factions;
    }

    return factions.map((faction, index) => {
        if (index !== blueIndex) return faction;

        // The app's own units are left out: they belong to a side by its library, and one that
        // is missing there was removed by somebody, or is civilian.
        const existingIds = new Set([...faction.unitLibrary.units, ...DEFAULT_UNIT_DEFINITIONS].map((unit) => unit.id));
        const newUnits = migratedUnits.filter((unit) => !existingIds.has(unit.id));
        if (newUnits.length === 0) return faction;

        return {
            ...faction,
            unitLibrary: {
                ...faction.unitLibrary,
                units: [...faction.unitLibrary.units, ...newUnits],
            },
        };
    });
}

function migrateFactionsForCurrentSchema(data: ValidatedScenarioFile): FactionDefinition[] {
    const dataWithLegacyDefinitions = data as ValidatedScenarioFile & {
        unitDefinitions?: UnitDefinition[];
    };
    const factions = migrateLegacyFactionDefinitions((data.factions ?? []) as never);
    return mergeLegacyUnitDefinitionsIntoFactions(factions, dataWithLegacyDefinitions.unitDefinitions);
}

function migrateGlobalUnitDefinitionsForCurrentSchema(data: ValidatedScenarioFile): UnitDefinition[] | undefined {
    const dataWithLegacyDefinitions = data as ValidatedScenarioFile & {
        unitDefinitions?: UnitDefinition[];
    };
    return dataWithLegacyDefinitions.unitDefinitions
        ? migrateLegacyUnitDefinitions(dataWithLegacyDefinitions.unitDefinitions)
        : undefined;
}

function getMigrationHistory(
    data: ValidatedScenarioFile,
    originalVersion: '1.0' | '2.0' | '3.0',
): CurrentScenarioFile['migrationHistory'] {
    const existingHistory = 'migrationHistory' in data && Array.isArray(data.migrationHistory)
        ? data.migrationHistory
        : [];

    if (originalVersion === CURRENT_SCENARIO_SCHEMA_VERSION) {
        return existingHistory;
    }

    return [
        ...existingHistory,
        {
            from: originalVersion,
            to: CURRENT_SCENARIO_SCHEMA_VERSION,
            migratedAt: new Date().toISOString(),
            note: 'Normalized scenario schema and added persisted layer stack metadata.',
        },
    ];
}

export function createCurrentScenarioFile(input: CreateScenarioFileInput): CurrentScenarioFile {
    return {
        scenarioName: input.scenarioName,
        timestamp: input.timestamp,
        schemaVersion: CURRENT_SCENARIO_SCHEMA_VERSION,
        version: CURRENT_SCENARIO_SCHEMA_VERSION,
        slides: normalizeSlidesForCurrentSchema(input.slides),
        factions: migrateLegacyFactionDefinitions(input.factions as never),
        unitDefinitions: input.unitDefinitions
            ? migrateLegacyUnitDefinitions(input.unitDefinitions)
            : undefined,
        settings: input.settings,
        viewSettings: input.viewSettings,
        presenterSettings: input.presenterSettings,
        scenarioTimeline: normalizeScenarioTimeline(input.scenarioTimeline),
        migrationHistory: input.migrationHistory,
        mcpEditLog: input.mcpEditLog,
    } as CurrentScenarioFile;
}

export function migrateScenarioFileToCurrent(data: unknown): CurrentScenarioFile {
    const normalizedInput = normalizeScenarioZoneDimensionsForValidation(expandScenarioFile(data));
    const originalVersion = detectScenarioVersion(normalizedInput);
    const validated = validateScenarioFile(normalizedInput);

    return ScenarioFileSchemaV3.parse({
        scenarioName: validated.scenarioName,
        timestamp: validated.timestamp ?? new Date().toISOString(),
        schemaVersion: CURRENT_SCENARIO_SCHEMA_VERSION,
        version: CURRENT_SCENARIO_SCHEMA_VERSION,
        slides: normalizeSlidesForCurrentSchema(validated.slides),
        factions: migrateFactionsForCurrentSchema(validated),
        unitDefinitions: migrateGlobalUnitDefinitionsForCurrentSchema(validated),
        settings: validated.settings,
        viewSettings: validated.viewSettings,
        presenterSettings: validated.presenterSettings,
        scenarioTimeline: normalizeScenarioTimeline((validated as { scenarioTimeline?: unknown }).scenarioTimeline),
        migrationHistory: getMigrationHistory(validated, originalVersion),
        mcpEditLog: 'mcpEditLog' in validated && Array.isArray(validated.mcpEditLog)
            ? validated.mcpEditLog
            : undefined,
    });
}

function parseScenarioJson(jsonString: string): unknown {
    try {
        return JSON.parse(jsonString);
    } catch {
        throw new Error('Invalid JSON format');
    }
}

/** Refuses a file with anything wrong in it. Use openScenario when a person opens their own work. */
export function parseAndMigrateScenario(jsonString: string): CurrentScenarioFile {
    return migrateScenarioFileToCurrent(parseScenarioJson(jsonString));
}

/**
 * Opens a scenario even if single things in it are damaged: those are left out, and `repair`
 * says so. Throws only when there is nothing to open.
 */
export function openScenario(jsonString: string): { data: CurrentScenarioFile; repair: ScenarioRepair | null } {
    const raw = parseScenarioJson(jsonString);
    try {
        return { data: migrateScenarioFileToCurrent(raw), repair: null };
    } catch (error) {
        const repaired = repairScenarioFile(expandScenarioFile(raw));
        if (!repaired) throw error;
        return { data: migrateScenarioFileToCurrent(repaired.data), repair: repaired.repair };
    }
}
