import { randomUUID } from 'node:crypto';
import { createUndoState, restoreUndoState, trimUndoStates, withoutUndoData, withoutUndoState } from './editUndo';
import { describeUnknownFields, findUnknownFields, resolveUnitIds } from './inputChecks';
import { describeStrikeZoneImpact, getStrikeZoneImpacts } from './strikeZones';
import { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import {
    BATTLE_DRILLS,
    DEFAULT_PRESENTER_SETTINGS,
    DEFAULT_FACTIONS,
    DEFAULT_UNIT_DEFINITIONS,
    INITIAL_STATE,
    createTextSymbol,
    migrateLegacyFactionDefinition,
} from '../../../constants';
import {
    ArrowType,
    BuildingClassificationSource,
    BuildingControlStatus,
    BuildingLegalStatus,
    BuildingMilitaryUse,
    Attachment,
    AILiveSessionAction,
    AILiveSessionActionType,
    AIControlPermissionMode,
    AITeacherPersona,
    DecisionPoint,
    FactionDefinition,
    FactionUnitLibrary,
    LearnerAIAccessMode,
    LegalAssessment,
    MapAnnotation,
    MapArrow,
    MapBuildingClassification,
    MapDrawing,
    MapOverlay,
    MapRuler,
    MapUnit,
    MapZone,
    McpEditLogEntry,
    Poll,
    PresenterSettings,
    ScenarioLayer,
    ScenarioMapItemType,
    ScenarioState,
    ScenarioInject,
    ScenarioDifficulty,
    ScenarioTimeline,
    ScenarioTerrain,
    Slide,
    Team,
    UnitCategory,
    UnitDefinition,
    UnitStatus,
} from '../../../types';
import {
    applyScenarioEditCommands,
    createScenarioEditCommandId,
    ScenarioEditCommand,
} from '../../../services/scenario/commands';
import {
    createCurrentScenarioFile,
    CurrentScenarioFile,
} from '../../../services/scenario/schema';
import { DEFAULT_SCENARIO_EXPORT_OPTIONS, buildScenarioExportPayload } from '../../../services/scenario/exportOptions';
import { createDefaultScenarioTimeline, normalizeScenarioTimeline } from '../../../services/timeline';
import { buildRouteArrowFields, resolveRouteArrowFields } from '../../../services/routing';
import { getScenarioMapItemRegistryEntry, type ScenarioMapItem } from '../../../services/map/itemRegistry';
import { createBuildingClassification, createRectangularBuildingFootprint, getBuildingCentroid } from '../../../utils/buildingClassification';
import { getScenarioBuildingStrikeImpacts } from '../../../utils/buildingStrikeAssessment';
import { generateId } from '../../../utils/id';
import { deserializePresenterSettings } from '../../../utils/presenterSettingsUtils';
import { DEFAULT_DISPLAY_SETTINGS, deserializeSettings } from '../../../utils/settingsUtils';
import {
    MapAnnotationSchema,
    MapArrowSchema,
    MapBuildingClassificationSchema,
    MapDrawingSchema,
    MapOverlaySchema,
    MapRulerSchema,
    MapUnitSchema,
    MapZoneSchema,
} from '../../../utils/validation';
import { MAP_ENGINE_IDS } from '../../../services/map/contracts';
import { CloudConflictError, type SaveRepository } from './cloud';
import { McpServerConfig } from './config';
import { OAuthHttpError, McpAuthSession, McpScope, requireScopes } from './oauth';
import { parseCloudScenarioPayload } from './scenarioPayload';

type JsonSchema = Record<string, unknown>;

export interface McpToolDefinition {
    name: string;
    description: string;
    inputSchema: JsonSchema;
}

export interface McpPromptDefinition {
    name: string;
    description: string;
    arguments?: Array<{ name: string; description?: string; required?: boolean }>;
}

export const MCP_PROMPTS: McpPromptDefinition[] = [
    {
        name: 'create_training_scenario',
        description: 'Plan and create an IHL training scenario using the Scenario library and authoring tools.',
        arguments: [
            { name: 'topic', description: 'Training topic or legal focus.', required: false },
            { name: 'slotName', description: 'Target cloud save slot name.', required: false },
        ],
    },
    {
        name: 'review_scenario_ihl',
        description: 'Review one cloud scenario for IHL teaching risks and useful debrief points.',
        arguments: [
            { name: 'slotName', description: 'Cloud save slot name to review.', required: false },
            { name: 'phaseIndex', description: 'Optional phase index.', required: false },
        ],
    },
    {
        name: 'drive_live_session',
        description: 'Control an open sandbox session through live MCP actions such as camera, map style, phase, panels, tools, and polls.',
        arguments: [
            { name: 'slotName', description: 'Cloud save slot name opened in the browser.', required: false },
        ],
    },
];

export function getMcpPrompt(name: string, args: Record<string, unknown> = {}): Record<string, unknown> {
    const prompt = MCP_PROMPTS.find((candidate) => candidate.name === name);
    if (!prompt) throw new Error(`Unknown MCP prompt: ${name}`);
    const argText = Object.entries(args)
        .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
        .map(([key, value]) => `${key}: ${String(value)}`)
        .join('\n');
    const promptBodies: Record<string, string> = {
        create_training_scenario:
            'Create or seed an IHL training scenario. First create a compact teaching model: 3-5 phases, one IHL friction point per phase, limited units, clear decision points, and explicit map/AO constraints. First use list_scenarios when a built-in template may fit; otherwise use generate_complex_scenario with qualityModel and keep the payload simple. Use manage_unit_template or manage_unit_library_import for advanced unit-generator additions, query_map_features_in_area plus batch_classify_buildings for faction-linked buildings, import_geojson_layer/export_geojson_layer for external overlays, manage_battlefield_settings for terrain/weather/civilian context/objectives, update_display_settings for map style/mapboard defaults, create_route_plan/route_recalculate for routed movement, manage_mission_binder for ROE/orders/intel, set_camera for phase camera framing, and scenario_quality_check after large edits.',
        review_scenario_ihl:
            'Review the selected IHL scenario for distinction, proportionality, precautions, protected status, civilian harm, unclear assumptions, and debrief questions. Use read_phase/read_phase_items, scenario_consistency_check, get_building_status_summary, get_attack_risk_summary, suggest_building_classifications, create_after_action_review, and read_display_settings before making recommendations.',
        drive_live_session:
            'Control the currently open sandbox session. Use get_live_session_capabilities first, then manage_presenter_session or send_live_session_action for camera movement, display/mapboard settings, panel visibility, tool mode, phase selection, presenter mode, or polls. Keep all actions educational and reversible when possible.',
    };

    return {
        description: prompt.description,
        messages: [{
            role: 'user',
            content: {
                type: 'text',
                text: [promptBodies[name], argText ? `\nContext:\n${argText}` : ''].join(''),
            },
        }],
    };
}

export interface McpToolResult {
    content: Array<{ type: 'text'; text: string }>;
    structuredContent?: unknown;
    isError?: boolean;
}

export interface McpToolContext {
    config: Pick<McpServerConfig, 'appOrigin'>;
    /** Null when running locally: there is then no audit log, rate limit or open app to notify. */
    supabase: SupabaseClient | null;
    repository: SaveRepository;
    session: Pick<McpAuthSession, 'clientId' | 'clientName' | 'userId' | 'scopes'>;
    requestId: string;
}

type MutableScenarioFile = Omit<CurrentScenarioFile, 'slides' | 'factions' | 'unitDefinitions' | 'presenterSettings' | 'scenarioTimeline'> & {
    slides: Slide[];
    factions: FactionDefinition[];
    unitDefinitions?: UnitDefinition[];
    presenterSettings?: PresenterSettings;
    scenarioTimeline?: ScenarioTimeline;
};

interface ScenarioSummarySource {
    scenarioName?: string;
    schemaVersion?: string;
    slides: Array<{
        id: string;
        name?: string;
        state: {
            units?: unknown[];
            arrows?: unknown[];
            zones?: unknown[];
            buildingClassifications?: unknown[];
            roe?: string;
            missionBinder?: unknown[];
            environment?: unknown;
            notes?: string;
        };
    }>;
    factions?: unknown[];
    unitDefinitions?: unknown[];
    mcpEditLog?: unknown[];
}

interface WritableScenario {
    slot: Awaited<ReturnType<SaveRepository['resolveSlot']>>;
    file: MutableScenarioFile;
    phaseIndex: number;
    phase: Slide;
}

const MAX_MCP_EDIT_LOG_ENTRIES = 200;
const UNDO_TOOL_NAME = 'undo_last_mcp_edit';
const UNIT_STATUS_VALUES = ['ACTIVE', 'DAMAGED', 'INCAPACITATED', 'SURRENDERING', 'MEDICAL'] as const;
const RANGE_PURPOSE_VALUES = ['ENGAGEMENT', 'HARM_RADIUS', 'PROTECTED_BUFFER', 'OBSERVATION'] as const;
const ARROW_TYPE_VALUES = ['MOVEMENT', 'ATTACK'] as const;
const ARROW_PATH_MODE_VALUES = ['STRAIGHT', 'ROUTED'] as const;
const ROUTE_SNAP_MODE_VALUES = ['ROAD', 'FREE', 'MIXED'] as const;
const ZONE_SHAPE_VALUES = ['CIRCLE', 'RECTANGLE', 'TRIANGLE'] as const;
const SCENARIO_MAP_ITEM_TYPE_VALUES = ['UNIT', 'ARROW', 'RULER', 'IMAGE', 'ZONE', 'BUILDING', 'DRAWING', 'ANNOTATION'] as const satisfies readonly ScenarioMapItemType[];
const SCENARIO_LAYER_KIND_VALUES = ['SYSTEM', 'OVERLAY', 'REFERENCE', 'DATA'] as const;
const SCENARIO_LAYER_SOURCE_TYPE_VALUES = ['SCENARIO_VECTOR', 'RASTER_IMAGE', 'EXTERNAL_RASTER', 'EXTERNAL_VECTOR', 'PROTECTED_SITES'] as const;
const BUILDING_LEGAL_STATUS_VALUES = ['CIVILIAN_OBJECT', 'MILITARY_OBJECTIVE', 'PROTECTED_MEDICAL', 'PROTECTED_EDUCATIONAL', 'PROTECTED_RELIGIOUS', 'CULTURAL_PROPERTY', 'DUAL_USE', 'UNKNOWN'] as const;
const BUILDING_CONTROL_STATUS_VALUES = ['CONTROLLED', 'OCCUPIED', 'CONTESTED', 'ABANDONED', 'UNKNOWN'] as const;
const BUILDING_MILITARY_USE_VALUES = ['NONE', 'OBSERVED', 'SUSPECTED', 'CONFIRMED', 'UNKNOWN'] as const;
const BUILDING_CLASSIFICATION_SOURCE_VALUES = ['MANUAL', 'AI', 'OSM', 'PROTECTED_SITE_SEARCH', 'IMPORTED', 'MCP'] as const;
const FACTION_ACTION_VALUES = ['ADD', 'UPDATE', 'REMOVE'] as const;
const UNIT_DEFINITION_ACTION_VALUES = ['ADD', 'REMOVE'] as const;
const UNIT_LIBRARY_ACTION_VALUES = ['UPSERT', 'DELETE'] as const;
const UNIT_LIBRARY_IMPORT_MODE_VALUES = ['MERGE', 'REPLACE'] as const;
const UNIT_CATEGORY_ACTION_VALUES = ['UPSERT', 'DELETE'] as const;
const UNIT_DEFINITION_TYPE_VALUES = ['LAND', 'AIR', 'SEA', 'STRUCTURE', 'CIVILIAN', 'INFRASTRUCTURE', 'VEHICLE', 'PERSONNEL'] as const;
const SYMBOL_SOURCE_TYPE_VALUES = ['SVG', 'TEXT', 'CUSTOM', 'MILSYMBOL'] as const;
const SYMBOL_STANDARD_VALUES = ['SIMPLIFIED', 'MIL-STD-2525', 'APP-6'] as const;
const APP_SYMBOL_STANDARD_VALUES = ['MIL-STD-2525', 'APP-6'] as const;
const MIL_SYMBOL_COLOR_STRATEGY_VALUES = ['FACTION', 'CUSTOM'] as const;
const MAP_THEME_VALUES = ['DARK', 'LIGHT', 'OSM', 'GRAY', 'OPEN_TOPO', 'SATELLITE', 'TERRAIN', 'POSITRON', 'BRIGHT', 'LIBERTY', 'LIBERTY_3D'] as const;
const MAP_ENGINE_VALUES = MAP_ENGINE_IDS;
const TERRAIN_DEM_PROVIDER_VALUES = ['MAPTERHORN', 'AWS_MAPZEN'] as const;
const MARITIME_ZONE_KEY_VALUES = ['eez', 'eez_boundaries', 'territorial_seas', 'contiguous_zones', 'internal_waters', 'archipelagic_waters', 'high_seas', 'ecs', 'ecs_boundaries'] as const;
const COLOR_MODE_VALUES = ['STANDARD', 'PROTANOPIA', 'DEUTERANOPIA', 'TRITANOPIA', 'HIGH_CONTRAST'] as const;
const UI_THEME_VALUES = ['DARK', 'LIGHT'] as const;
const GRID_TYPE_VALUES = ['RECT', 'HEX'] as const;
const GRID_SNAP_ANCHOR_VALUES = ['JUNCTION', 'CENTER'] as const;
const GRID_SIZE_UNIT_VALUES = ['meters', 'kilometers'] as const;
const MARK_PERSISTENCE_VALUES = ['TEMPORARY', 'PERMANENT'] as const;
const INTELLIGENCE_CATEGORY_VALUES = ['STRATEGIC', 'OPERATIONAL', 'TACTICAL'] as const;
const WEATHER_VALUES = ['CLEAR', 'CLOUDY', 'RAIN', 'FOG', 'SANDSTORM', 'SNOW'] as const;
const CIVILIAN_PATTERN_VALUES = ['NORMAL', 'MARKET_DAY', 'RELIGIOUS_GATHERING', 'CURFEW', 'EVACUATION', 'PANIC'] as const;
const CIVILIAN_DENSITY_VALUES = ['SPARSE', 'MODERATE', 'DENSE', 'EXTREME'] as const;
const SCENARIO_TERRAIN_VALUES = ['URBAN', 'SUBURBAN', 'RURAL', 'DESERT', 'MOUNTAIN', 'COASTAL', 'JUNGLE', 'ARCTIC'] as const;
const SCENARIO_DIFFICULTY_VALUES = ['BASIC', 'INTERMEDIATE', 'ADVANCED'] as const;
const SCENARIO_OBJECTIVE_ACTION_VALUES = ['UPSERT', 'REPLACE', 'DELETE'] as const;
const READ_PHASE_ITEM_TYPES = ['units', 'arrows', 'zones', 'annotations', 'rulers', 'drawings', 'mapImages', 'buildings', 'learningObjectives', 'decisionPoints', 'injects', 'missionBinder'] as const;
const LIVE_SESSION_ACTION_VALUES = ['SET_CAMERA', 'SET_DISPLAY_SETTINGS', 'SELECT_ITEM', 'SET_TOOL_MODE', 'SET_PANEL_VISIBILITY', 'SET_ADVISOR', 'SET_PHASE', 'SET_PRESENTATION_MODE', 'START_POLL', 'CLOSE_POLL'] as const satisfies readonly AILiveSessionActionType[];
const TOOL_MODE_VALUES = ['SELECT', 'PLACE_UNIT', 'DRAW_ARROW', 'MEASURE', 'PLACE_ZONE', 'CLASSIFY_BUILDING', 'ERASE', 'PEN'] as const;
const AI_PERMISSION_MODE_VALUES = ['PREVIEW_FIRST', 'ASK_FOR_RISKY_ACTIONS', 'AUTO_APPLY_TRUSTED', 'OBSERVE_ONLY'] as const satisfies readonly AIControlPermissionMode[];
const AI_TEACHER_PERSONA_VALUES = ['FRIENDLY_INSTRUCTOR', 'STRICT_LEGAL_INSTRUCTOR', 'OPPOSING_FORCE_REVIEWER', 'CIVILIAN_PROTECTION_OBSERVER', 'ADVERSARIAL_EXAMINER'] as const satisfies readonly AITeacherPersona[];
const LEARNER_AI_ACCESS_VALUES = ['HIDDEN', 'FRIENDLY_HELP', 'SOCRATIC_HINTS', 'ADVERSARIAL_CHALLENGE', 'FULL_ACCESS'] as const satisfies readonly LearnerAIAccessMode[];
const POLL_TYPE_VALUES = ['poll', 'quiz'] as const;
const POLL_STATUS_VALUES = ['draft', 'active', 'closed'] as const;
const SHOW_RESULTS_MODE_VALUES = ['immediate', 'after_close', 'never'] as const;
const RESULTS_MODE_VALUES = ['teams', 'individuals'] as const;
const INDIVIDUAL_DISPLAY_MODE_VALUES = ['anonymous', 'named'] as const;
const TEAM_ACTION_VALUES = ['UPSERT', 'DELETE', 'ASSIGN_VIEWER', 'REMOVE_VIEWER'] as const;
const PRESENTER_SESSION_ACTION_VALUES = ['START', 'STOP', 'CONFIGURE', 'SET_PERMISSIONS', 'SET_VIEW', 'START_POLL', 'CLOSE_POLL'] as const;
const MISSION_BINDER_ACTION_VALUES = ['UPSERT', 'REPLACE', 'DELETE', 'TAG', 'SUMMARIZE'] as const;
const MISSION_BINDER_KIND_VALUES = ['ROE', 'ORDER', 'INTEL', 'DOCTRINE', 'MAP', 'OTHER'] as const;
const BULK_TRANSFORM_ACTION_VALUES = ['MOVE', 'DUPLICATE', 'DELETE', 'RESNAP'] as const;
const GEOJSON_IMPORT_MODE_VALUES = ['ANNOTATIONS', 'DRAWINGS', 'BUILDINGS', 'MIXED'] as const;

const READ_SCOPES: readonly McpScope[] = ['scenario:read'];
const WRITE_SCOPES: readonly McpScope[] = ['scenario:write'];
const CREATE_SCOPES: readonly McpScope[] = ['cloud:create'];
const RENAME_SCOPES: readonly McpScope[] = ['cloud:rename'];
const DELETE_SCOPES: readonly McpScope[] = ['cloud:delete'];

const TOOL_SCOPE_REQUIREMENTS: Record<string, readonly McpScope[]> = {
    search: READ_SCOPES,
    fetch: READ_SCOPES,
    list_cloud_saves: READ_SCOPES,
    list_scenarios: READ_SCOPES,
    read_cloud_save: READ_SCOPES,
    get_scenario_summary: READ_SCOPES,
    read_display_settings: READ_SCOPES,
    read_phase: READ_SCOPES,
    read_phase_items: READ_SCOPES,
    search_scenario: READ_SCOPES,
    get_decision_points: READ_SCOPES,
    get_building_status_summary: READ_SCOPES,
    suggest_building_classifications: READ_SCOPES,
    get_attack_risk_summary: READ_SCOPES,
    query_map_features_in_area: READ_SCOPES,
    export_geojson_layer: READ_SCOPES,
    create_after_action_review: READ_SCOPES,
    scenario_consistency_check: READ_SCOPES,
    scenario_quality_check: READ_SCOPES,
    start_learn_session: READ_SCOPES,
    get_next_question: READ_SCOPES,
    record_open_answer: READ_SCOPES,
    score_or_debrief_answer: READ_SCOPES,
    advance_inject: READ_SCOPES,
    summarize_learner_performance: READ_SCOPES,
    scenario_diff: READ_SCOPES,
    open_in_app_deeplink: READ_SCOPES,
    read_presenter_settings: READ_SCOPES,
    read_scenario_timeline: READ_SCOPES,
    export_cloud_save: READ_SCOPES,
    list_mcp_edits: READ_SCOPES,
    create_cloud_save: CREATE_SCOPES,
    create_cloud_save_from_scenario: CREATE_SCOPES,
    rename_cloud_save: RENAME_SCOPES,
    delete_cloud_save: DELETE_SCOPES,
};

const SCENARIO_WRITE_TOOL_NAMES = new Set([
    'apply_scenario_commands',
    'deploy_unit',
    'update_unit',
    'draw_tactical_arrow',
    'define_zone',
    'classify_building',
    'create_building',
    'update_building_classification',
    'classify_existing_map_building',
    'batch_classify_buildings',
    'import_geojson_layer',
    'manage_presenter_session',
    'create_poll_or_quiz_from_objectives',
    'bulk_transform_map_items',
    'route_recalculate',
    'manage_mission_binder',
    'move_map_camera',
    'create_new_phase',
    'generate_complex_scenario',
    'manage_faction',
    'manage_unit_definition',
    'manage_unit_template',
    'manage_unit_category',
    'manage_unit_library_import',
    'update_display_settings',
    'update_intelligence',
    'update_environment',
    'manage_battlefield_settings',
    'send_live_session_action',
    'duplicate_phase_items',
    'undo_last_mcp_edit',
    'update_phase',
    'add_units',
    'add_arrows',
    'add_zones',
    'add_building_classifications',
    'add_decision_points',
    'add_injects',
    'add_mission_binder_documents',
    'set_phase_environment',
    'set_phase_notes_roe',
    'set_camera',
    'create_route_plan',
    'manage_scenario_objectives',
    'record_multiple_choice_answer',
    'add_annotations',
    'add_rulers',
    'add_drawings',
    'add_map_images',
    'update_map_item',
    'delete_phase_items',
    'reorder_phase_item',
    'manage_layer',
    'upsert_poll',
    'delete_poll',
    'manage_team',
    'update_viewer_permissions',
    'update_ai_control_settings',
    'update_scenario_timeline',
]);

const stringEnumSchema = <T extends readonly string[]>(values: T): JsonSchema => ({
    type: 'string',
    enum: [...values],
});

const slotTargetBaseSchema = z.object({
    slotId: z.uuid().optional(),
    slotName: z.string().min(1).max(48).optional(),
});

const slotTargetSchema = slotTargetBaseSchema.refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const guardedSlotTargetBaseSchema = slotTargetBaseSchema.extend({
    expectedUpdatedAt: z.string().min(1).optional(),
});

const phaseTargetBaseSchema = guardedSlotTargetBaseSchema.extend({
    phaseId: z.string().min(1).max(120).optional(),
    phaseIndex: z.number().int().min(0).optional(),
});

type GuardedSlotTarget = z.infer<typeof guardedSlotTargetBaseSchema>;
type PhaseTarget = z.infer<typeof phaseTargetBaseSchema>;

const colorSchema = z.string().regex(/^#[0-9a-f]{6}$/i);

const positionSchema = z.object({
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
}).strict();

const scenarioMapItemTypeSchema = z.enum(SCENARIO_MAP_ITEM_TYPE_VALUES);

const scenarioMapItemRecordSchema = z.object({
    id: z.string().min(1).max(200),
}).passthrough();

const scenarioLayerSchema = z.object({
    id: z.string().min(1).max(160),
    label: z.string().min(1).max(180),
    kind: z.enum(SCENARIO_LAYER_KIND_VALUES),
    sourceType: z.enum(SCENARIO_LAYER_SOURCE_TYPE_VALUES),
    itemTypes: z.array(scenarioMapItemTypeSchema).min(1).max(SCENARIO_MAP_ITEM_TYPE_VALUES.length),
    itemIds: z.array(z.string().min(1).max(200)).max(2000).optional(),
    sourceIds: z.array(z.string().min(1).max(200)).max(2000).optional(),
    zIndex: z.number().finite(),
    visible: z.boolean(),
    locked: z.boolean(),
    opacity: z.number().finite().min(0).max(1).optional(),
    createdAt: z.number().finite().optional(),
    updatedAt: z.number().finite().optional(),
}).strict();

const scenarioLayerPatchSchema = scenarioLayerSchema.omit({ id: true }).partial().strict();

const scenarioCommandBaseSchema = z.object({
    commandId: z.string().min(1).max(180),
    issuedAt: z.number().finite().optional(),
    issuedBy: z.string().min(1).max(180).optional(),
});

const scenarioEditCommandSchema: z.ZodType<ScenarioEditCommand> = z.lazy(() => z.discriminatedUnion('type', [
    scenarioCommandBaseSchema.extend({
        type: z.literal('item.create'),
        itemType: scenarioMapItemTypeSchema,
        item: scenarioMapItemRecordSchema,
        layerId: z.string().min(1).max(160).optional(),
    }).strict(),
    scenarioCommandBaseSchema.extend({
        type: z.literal('item.update'),
        itemType: scenarioMapItemTypeSchema,
        itemId: z.string().min(1).max(200),
        patch: z.record(z.string(), z.unknown()),
    }).strict(),
    scenarioCommandBaseSchema.extend({
        type: z.literal('item.replace'),
        itemType: scenarioMapItemTypeSchema,
        item: scenarioMapItemRecordSchema,
    }).strict(),
    scenarioCommandBaseSchema.extend({
        type: z.literal('item.delete'),
        itemType: scenarioMapItemTypeSchema,
        itemIds: z.array(z.string().min(1).max(200)).min(1).max(1000),
    }).strict(),
    scenarioCommandBaseSchema.extend({
        type: z.literal('item.reorder'),
        itemType: scenarioMapItemTypeSchema,
        itemId: z.string().min(1).max(200),
        toIndex: z.number().int().min(0),
    }).strict(),
    scenarioCommandBaseSchema.extend({
        type: z.literal('layer.upsert'),
        layer: scenarioLayerSchema,
    }).strict(),
    scenarioCommandBaseSchema.extend({
        type: z.literal('layer.update'),
        layerId: z.string().min(1).max(160),
        patch: scenarioLayerPatchSchema,
    }).strict(),
    scenarioCommandBaseSchema.extend({
        type: z.literal('layer.delete'),
        layerId: z.string().min(1).max(160),
        mode: z.enum(['keep-items', 'delete-items']).optional(),
    }).strict(),
    scenarioCommandBaseSchema.extend({
        type: z.literal('layer.reorder'),
        layerId: z.string().min(1).max(160),
        toIndex: z.number().int().min(0),
    }).strict(),
    scenarioCommandBaseSchema.extend({
        type: z.literal('batch'),
        commands: z.array(scenarioEditCommandSchema).min(1).max(1000),
    }).strict(),
])) as z.ZodType<ScenarioEditCommand>;

const readCloudSaveSchema = slotTargetBaseSchema.extend({
    includeSummary: z.boolean().optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const createCloudSaveSchema = z.object({
    slotName: z.string().min(1).max(48),
    scenarioName: z.string().min(1).max(160).optional(),
    payload: z.record(z.string(), z.unknown()).optional(),
});

const listScenariosSchema = z.object({
    query: z.string().min(1).max(200).optional(),
    difficulty: z.enum(['BASIC', 'INTERMEDIATE', 'ADVANCED']).optional(),
    legalFocus: z.string().min(1).max(120).optional(),
    limit: z.number().int().min(1).max(50).default(25),
});

const createCloudSaveFromScenarioSchema = z.object({
    scenarioId: z.string().min(1).max(120),
    slotName: z.string().min(1).max(48).optional(),
    scenarioName: z.string().min(1).max(160).optional(),
});

const renameCloudSaveSchema = z.object({
    slotId: z.uuid(),
    slotName: z.string().min(1).max(48),
    expectedUpdatedAt: z.string().min(1).optional(),
});

const deleteCloudSaveSchema = z.object({
    slotId: z.uuid(),
    expectedUpdatedAt: z.string().min(1).optional(),
});

const applyCommandsSchema = phaseTargetBaseSchema.extend({
    commands: z.array(scenarioEditCommandSchema).min(1).max(1000),
    summary: z.string().min(1).max(500).optional(),
});

const deployUnitSchema = phaseTargetBaseSchema.extend({
    faction: z.string().min(1).max(80),
    type: z.string().min(1).max(120),
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
    label: z.string().max(120).optional(),
    status: z.enum(UNIT_STATUS_VALUES).optional(),
    context: z.string().max(2000).optional(),
    rangeMeters: z.number().finite().min(0).max(100000).optional(),
    rangePurpose: z.enum(RANGE_PURPOSE_VALUES).optional(),
});

const updateUnitSchema = phaseTargetBaseSchema.extend({
    id: z.string().min(1),
    label: z.string().max(120).optional(),
    status: z.enum(UNIT_STATUS_VALUES).optional(),
    context: z.string().max(2000).optional(),
    rangeMeters: z.number().finite().min(0).max(100000).optional(),
    rangePurpose: z.enum(RANGE_PURPOSE_VALUES).optional(),
});

const routeWaypointSchema = z.object({
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
}).strict();

const drawArrowSchema = phaseTargetBaseSchema.extend({
    from_lat: z.number().finite().min(-90).max(90),
    from_lng: z.number().finite().min(-180).max(180),
    to_lat: z.number().finite().min(-90).max(90),
    to_lng: z.number().finite().min(-180).max(180),
    faction: z.string().min(1).max(80).optional(),
    type: z.enum(ARROW_TYPE_VALUES).optional(),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
    description: z.string().max(1000).optional(),
    munitionType: z.string().max(120).optional(),
    targetDescription: z.string().max(1000).optional(),
    collateralEstimate: z.string().max(1000).optional(),
    burstRadius: z.number().finite().min(0).max(100000).optional(),
    pathMode: z.enum(ARROW_PATH_MODE_VALUES).optional(),
    routeSnapMode: z.enum(ROUTE_SNAP_MODE_VALUES).optional(),
    waypoints: z.array(routeWaypointSchema).max(64).optional(),
});

const defineZoneSchema = phaseTargetBaseSchema.extend({
    shape: z.enum(ZONE_SHAPE_VALUES),
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
    size_meters: z.number().finite().min(1).max(500000),
    color: z.string().regex(/^#[0-9a-f]{6}$/i),
    label: z.string().max(120).optional(),
});

const buildingCommonShape = {
    label: z.string().max(120).optional(),
    factionId: z.string().max(80).optional(),
    legalStatus: z.enum(BUILDING_LEGAL_STATUS_VALUES).optional(),
    controlStatus: z.enum(BUILDING_CONTROL_STATUS_VALUES).optional(),
    militaryUse: z.enum(BUILDING_MILITARY_USE_VALUES).optional(),
    notes: z.string().max(2000).optional(),
    information: z.string().max(2000).optional(),
    classificationReason: z.string().max(4000).optional(),
    observedUse: z.string().max(2000).optional(),
    protectedFunction: z.string().max(2000).optional(),
    classificationNotes: z.string().max(4000).optional(),
    evidence: z.array(z.string().min(1).max(1000)).max(30).optional(),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
    footprint: z.array(positionSchema).min(3).max(200).optional(),
    footprints: z.array(z.array(positionSchema).min(3).max(200)).max(16).optional(),
    sizeMeters: z.number().finite().min(4).max(1500).optional(),
    heightMeters: z.number().finite().min(0).max(10000).optional(),
    baseMeters: z.number().finite().min(0).max(10000).optional(),
    source: z.enum(BUILDING_CLASSIFICATION_SOURCE_VALUES).optional(),
    sourceFeatureId: z.string().max(160).optional(),
} satisfies z.ZodRawShape;

const classifyBuildingSchema = phaseTargetBaseSchema.extend({
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
    ...buildingCommonShape,
});

const buildingFeatureInputShape = {
    lat: z.number().finite().min(-90).max(90).optional(),
    lng: z.number().finite().min(-180).max(180).optional(),
    ...buildingCommonShape,
    sourceLayerId: z.string().max(160).optional(),
    properties: z.record(z.string(), z.unknown()).optional(),
} satisfies z.ZodRawShape;

const hasBuildingLocation = (value: { lat?: number; lng?: number; footprint?: unknown; footprints?: unknown }): boolean => (
    (value.lat !== undefined && value.lng !== undefined)
    || Array.isArray(value.footprint)
    || Array.isArray(value.footprints)
);

const buildingFeatureInputObjectSchema = z.object(buildingFeatureInputShape).strict().refine(hasBuildingLocation, {
    message: 'Provide lat/lng, footprint, or footprints for the building.',
});

const classifyExistingMapBuildingSchema = phaseTargetBaseSchema.extend(buildingFeatureInputShape).refine(hasBuildingLocation, {
    message: 'Provide lat/lng, footprint, or footprints for the building.',
});

const nullableStringSchema = (max: number) => z.union([z.string().max(max), z.null()]);
const updateBuildingClassificationSchema = phaseTargetBaseSchema.extend({
    buildingId: z.string().min(1).max(200),
    lat: z.number().finite().min(-90).max(90).optional(),
    lng: z.number().finite().min(-180).max(180).optional(),
    label: nullableStringSchema(120).optional(),
    factionId: nullableStringSchema(80).optional(),
    legalStatus: z.enum(BUILDING_LEGAL_STATUS_VALUES).optional(),
    controlStatus: z.union([z.enum(BUILDING_CONTROL_STATUS_VALUES), z.null()]).optional(),
    militaryUse: z.union([z.enum(BUILDING_MILITARY_USE_VALUES), z.null()]).optional(),
    notes: nullableStringSchema(2000).optional(),
    information: nullableStringSchema(2000).optional(),
    classificationReason: nullableStringSchema(4000).optional(),
    observedUse: nullableStringSchema(2000).optional(),
    protectedFunction: nullableStringSchema(2000).optional(),
    classificationNotes: nullableStringSchema(4000).optional(),
    evidence: z.union([z.array(z.string().min(1).max(1000)).max(30), z.null()]).optional(),
    color: z.union([z.string().regex(/^#[0-9a-f]{6}$/i), z.null()]).optional(),
    footprint: z.array(positionSchema).min(3).max(200).optional(),
    footprints: z.array(z.array(positionSchema).min(3).max(200)).max(16).optional(),
    sizeMeters: z.number().finite().min(4).max(1500).optional(),
    heightMeters: z.union([z.number().finite().min(0).max(10000), z.null()]).optional(),
    baseMeters: z.union([z.number().finite().min(0).max(10000), z.null()]).optional(),
    source: z.enum(BUILDING_CLASSIFICATION_SOURCE_VALUES).optional(),
    sourceFeatureId: nullableStringSchema(160).optional(),
    dryRun: z.boolean().optional(),
}).refine((value) => {
    const excluded = new Set(['slotId', 'slotName', 'expectedUpdatedAt', 'phaseId', 'phaseIndex', 'dryRun', 'buildingId']);
    return Object.keys(value).some((key) => !excluded.has(key));
}, {
    message: 'At least one building classification field is required.',
}).refine((value) => (value.lat === undefined && value.lng === undefined) || (value.lat !== undefined && value.lng !== undefined), {
    message: 'lat and lng must be provided together.',
});

const batchClassifyBuildingsSchema = phaseTargetBaseSchema.extend({
    buildings: z.array(buildingFeatureInputObjectSchema).min(1).max(500),
    dryRun: z.boolean().optional(),
});

const suggestBuildingClassificationsSchema = phaseTargetBaseSchema.extend({
    buildingIds: z.array(z.string().min(1).max(200)).max(200).optional(),
    includeAlreadyClassified: z.boolean().default(false),
    maxSuggestions: z.number().int().min(1).max(200).default(50),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const boundingBoxSchema = z.object({
    north: z.number().finite().min(-90).max(90),
    south: z.number().finite().min(-90).max(90),
    east: z.number().finite().min(-180).max(180),
    west: z.number().finite().min(-180).max(180),
}).strict().refine((value) => value.north >= value.south, {
    message: 'north must be greater than or equal to south.',
});

const qualityBoundingBoxSchema = z.object({
    label: z.string().max(160).optional(),
    north: z.number().finite().min(-90).max(90),
    south: z.number().finite().min(-90).max(90),
    east: z.number().finite().min(-180).max(180),
    west: z.number().finite().min(-180).max(180),
}).strict().refine((value) => value.north >= value.south, {
    message: 'north must be greater than or equal to south.',
});

const scenarioQualityModelInputSchema = z.object({
    learningGoal: z.string().max(1000).optional(),
    recommendedMaxPhases: z.number().int().min(1).max(20).optional(),
    maxUnitsPerPhase: z.number().int().min(1).max(100).optional(),
    maxZonesPerPhase: z.number().int().min(0).max(100).optional(),
    maxArrowsPerPhase: z.number().int().min(0).max(100).optional(),
    maxBuildingsPerPhase: z.number().int().min(0).max(100).optional(),
    maxDecisionPointsPerPhase: z.number().int().min(0).max(20).optional(),
    maxPhaseSpanMeters: z.number().finite().min(100).max(500000).optional(),
    maxScenarioSpanMeters: z.number().finite().min(100).max(1000000).optional(),
    areaOfOperations: qualityBoundingBoxSchema.optional(),
    landUnitBounds: qualityBoundingBoxSchema.optional(),
    noGroundUnitZones: z.array(qualityBoundingBoxSchema).max(50).optional(),
}).strict();

const queryMapFeaturesInAreaSchema = phaseTargetBaseSchema.pick({
    slotId: true,
    slotName: true,
    phaseId: true,
    phaseIndex: true,
}).extend({
    bbox: boundingBoxSchema,
    itemTypes: z.array(scenarioMapItemTypeSchema).max(SCENARIO_MAP_ITEM_TYPE_VALUES.length).optional(),
    includeGeometry: z.boolean().optional(),
    includeMapFeatures: z.boolean().optional(),
    mapFeatures: z.array(z.record(z.string(), z.unknown())).max(1000).optional(),
    limit: z.number().int().min(1).max(1000).default(250),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const geoJsonFeatureCollectionSchema = z.object({
    type: z.literal('FeatureCollection'),
    features: z.array(z.record(z.string(), z.unknown())).max(1000),
}).passthrough();

const importGeojsonLayerSchema = phaseTargetBaseSchema.extend({
    layerId: z.string().min(1).max(160).optional(),
    layerLabel: z.string().min(1).max(180).optional(),
    mode: z.enum(GEOJSON_IMPORT_MODE_VALUES).default('MIXED'),
    featureCollection: geoJsonFeatureCollectionSchema,
    defaultFaction: z.string().max(80).optional(),
    defaultColor: colorSchema.optional(),
    defaultLegalStatus: z.enum(BUILDING_LEGAL_STATUS_VALUES).optional(),
    visible: z.boolean().default(true),
    locked: z.boolean().default(false),
    opacity: z.number().finite().min(0).max(1).optional(),
    dryRun: z.boolean().optional(),
});

const exportGeojsonLayerSchema = phaseTargetBaseSchema.pick({
    slotId: true,
    slotName: true,
    phaseId: true,
    phaseIndex: true,
}).extend({
    layerId: z.string().min(1).max(160).optional(),
    itemTypes: z.array(scenarioMapItemTypeSchema).max(SCENARIO_MAP_ITEM_TYPE_VALUES.length).optional(),
    itemIds: z.array(z.string().min(1).max(200)).max(2000).optional(),
    includeLayerMetadata: z.boolean().default(true),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const moveCameraSchema = phaseTargetBaseSchema.extend({
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
    zoom: z.number().finite().min(1).max(22).default(13),
    bearing: z.number().finite().min(-360).max(360).optional(),
    pitch: z.number().finite().min(0).max(85).optional(),
});

const createPhaseSchema = phaseTargetBaseSchema.extend({
    copy_current: z.boolean().optional(),
    name: z.string().max(160).optional(),
});

const manageFactionSchema = guardedSlotTargetBaseSchema.extend({
    action: z.enum(FACTION_ACTION_VALUES),
    id: z.string().min(1).max(80),
    label: z.string().max(120).optional(),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
    context: z.string().max(2000).optional(),
    includeFull: z.boolean().optional(),
});

const manageUnitDefinitionSchema = guardedSlotTargetBaseSchema.extend({
    action: z.enum(UNIT_DEFINITION_ACTION_VALUES),
    id: z.string().min(1).max(120),
    label: z.string().max(120).optional(),
    symbol: z.string().max(40).optional(),
    type: z.enum(UNIT_DEFINITION_TYPE_VALUES).optional(),
    capabilities: z.array(z.string().min(1).max(120)).max(30).optional(),
    includeFull: z.boolean().optional(),
});

const customSymbolSchema = z.object({
    type: z.enum(SYMBOL_SOURCE_TYPE_VALUES),
    text: z.string().max(3).optional(),
    svgKey: z.string().max(120).optional(),
    customData: z.string().max(500000).optional(),
    sidc: z.string().max(64).optional(),
    milsymbolOptions: z.record(z.string(), z.unknown()).optional(),
    colorStrategy: z.enum(MIL_SYMBOL_COLOR_STRATEGY_VALUES).optional(),
    lastModified: z.enum(SYMBOL_SOURCE_TYPE_VALUES).optional(),
}).strict();

const unitDefinitionInputSchema = z.object({
    id: z.string().min(1).max(120),
    label: z.string().max(120).optional(),
    symbol: z.union([z.string().max(40), customSymbolSchema]).optional(),
    type: z.enum(UNIT_DEFINITION_TYPE_VALUES).optional(),
    canonicalSidc: z.string().max(64).optional(),
    categoryId: z.string().max(120).optional(),
    defaultLabel: z.string().max(120).optional(),
    capabilities: z.array(z.string().min(1).max(120)).max(50).optional(),
    context: z.string().max(4000).optional(),
    standard: z.enum(SYMBOL_STANDARD_VALUES).optional(),
}).strict();

const manageUnitTemplateSchema = guardedSlotTargetBaseSchema.extend({
    action: z.enum(UNIT_LIBRARY_ACTION_VALUES),
    factionId: z.string().min(1).max(80).optional(),
    id: z.string().min(1).max(120).optional(),
    unit: unitDefinitionInputSchema.optional(),
    includeFull: z.boolean().optional(),
}).refine((value) => value.action !== 'UPSERT' || Boolean(value.unit), {
    message: 'unit is required for UPSERT.',
}).refine((value) => value.action !== 'DELETE' || Boolean(value.id || value.unit?.id), {
    message: 'id or unit.id is required for DELETE.',
});

const unitCategoryInputSchema = z.object({
    id: z.string().min(1).max(120),
    label: z.string().max(120).optional(),
    order: z.number().finite().optional(),
    isDefault: z.boolean().optional(),
}).strict();

const manageUnitCategorySchema = guardedSlotTargetBaseSchema.extend({
    action: z.enum(UNIT_CATEGORY_ACTION_VALUES),
    factionId: z.string().min(1).max(80),
    id: z.string().min(1).max(120).optional(),
    category: unitCategoryInputSchema.optional(),
    includeFull: z.boolean().optional(),
}).refine((value) => value.action !== 'UPSERT' || Boolean(value.category), {
    message: 'category is required for UPSERT.',
}).refine((value) => value.action !== 'DELETE' || Boolean(value.id || value.category?.id), {
    message: 'id or category.id is required for DELETE.',
});

const unitLibraryImportBundleSchema = z.object({
    factionId: z.string().min(1).max(80),
    units: z.array(unitDefinitionInputSchema).max(500).optional(),
    categories: z.array(unitCategoryInputSchema).max(200).optional(),
}).strict().refine((value) => Boolean(value.units?.length || value.categories?.length), {
    message: 'units or categories are required.',
});

const manageUnitLibraryImportSchema = guardedSlotTargetBaseSchema.extend({
    mode: z.enum(UNIT_LIBRARY_IMPORT_MODE_VALUES).default('MERGE'),
    factionId: z.string().min(1).max(80).optional(),
    units: z.array(unitDefinitionInputSchema).max(500).optional(),
    categories: z.array(unitCategoryInputSchema).max(200).optional(),
    libraries: z.array(unitLibraryImportBundleSchema).max(50).optional(),
    includeFull: z.boolean().optional(),
    dryRun: z.boolean().optional(),
}).refine((value) => Boolean(value.factionId || value.libraries?.length), {
    message: 'factionId or libraries is required.',
}).refine((value) => Boolean(value.libraries?.length || value.units?.length || value.categories?.length), {
    message: 'units, categories, or libraries are required.',
});

const displaySettingsPatchSchema = z.object({
    symbolSize: z.number().finite().min(6).max(64).optional(),
    arrowThickness: z.number().finite().min(2).max(20).optional(),
    showLabels: z.boolean().optional(),
    showMapLabels: z.boolean().optional(),
    showUnitLabels: z.boolean().optional(),
    showStatus: z.boolean().optional(),
    gridType: z.enum(GRID_TYPE_VALUES).optional(),
    gridSize: z.number().finite().min(500).max(500000).optional(),
    gridSizeUnit: z.enum(GRID_SIZE_UNIT_VALUES).optional(),
    gridSnapAnchor: z.enum(GRID_SNAP_ANCHOR_VALUES).optional(),
    symbolStandard: z.enum(APP_SYMBOL_STANDARD_VALUES).optional(),
    colorMode: z.enum(COLOR_MODE_VALUES).optional(),
    uiTheme: z.enum(UI_THEME_VALUES).optional(),
    mapTheme: z.enum(MAP_THEME_VALUES).optional(),
    mapEngine: z.enum(MAP_ENGINE_VALUES).optional(),
    mapTerrainEnabled: z.boolean().optional(),
    mapTerrainDemProvider: z.enum(TERRAIN_DEM_PROVIDER_VALUES).optional(),
    mapBuildingsEnabled: z.boolean().optional(),
    mapGlobeEnabled: z.boolean().optional(),
    mapSkyEnabled: z.boolean().optional(),
    mapMaritimeZones: z.array(z.enum(MARITIME_ZONE_KEY_VALUES)).optional(),
    uiScale: z.number().finite().min(75).max(125).optional(),
    selectedZoneShape: z.enum(ZONE_SHAPE_VALUES).optional(),
    selectedZoneColor: colorSchema.optional(),
    selectedZoneLabel: z.string().max(80).optional(),
    selectedPenColor: colorSchema.optional(),
    markPersistence: z.enum(MARK_PERSISTENCE_VALUES).optional(),
    selectedArrowColor: z.union([colorSchema, z.literal('')]).optional(),
    selectedArrowLabel: z.string().max(80).optional(),
}).strict();

const viewSettingsPatchSchema = z.object({
    leftPanelOpen: z.boolean().optional(),
    rightPanelOpen: z.boolean().optional(),
    bottomPanelOpen: z.boolean().optional(),
}).strict();

const readDisplaySettingsSchema = slotTargetSchema;

const updateDisplaySettingsSchema = guardedSlotTargetBaseSchema.extend({
    settings: displaySettingsPatchSchema.optional(),
    viewSettings: viewSettingsPatchSchema.optional(),
    dryRun: z.boolean().optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
}).refine((value) => Boolean(value.settings || value.viewSettings), {
    message: 'settings or viewSettings is required.',
});

const updateIntelligenceSchema = phaseTargetBaseSchema.extend({
    category: z.enum(INTELLIGENCE_CATEGORY_VALUES),
    content: z.string().max(50000),
});

const updateEnvironmentSchema = phaseTargetBaseSchema.extend({
    time: z.string().regex(/^\d{4}$/).optional(),
    weather: z.enum(WEATHER_VALUES).optional(),
    windSpeed: z.number().finite().min(0).max(500).optional(),
    visibility: z.number().finite().min(0).max(100000).optional(),
    civilianPattern: z.enum(CIVILIAN_PATTERN_VALUES).optional(),
    civilianDensity: z.enum(CIVILIAN_DENSITY_VALUES).optional(),
    terrain: z.enum(SCENARIO_TERRAIN_VALUES).optional(),
    difficulty: z.enum(SCENARIO_DIFFICULTY_VALUES).optional(),
    trainingObjectives: z.array(z.string().min(1).max(300)).max(30).optional(),
});

const manageBattlefieldSettingsSchema = phaseTargetBaseSchema.extend({
    time: z.string().regex(/^\d{4}$/).optional(),
    weather: z.enum(WEATHER_VALUES).optional(),
    windSpeed: z.number().finite().min(0).max(500).optional(),
    visibility: z.number().finite().min(0).max(100000).optional(),
    civilianPattern: z.enum(CIVILIAN_PATTERN_VALUES).optional(),
    civilianDensity: z.enum(CIVILIAN_DENSITY_VALUES).optional(),
    terrain: z.enum(SCENARIO_TERRAIN_VALUES).optional(),
    difficulty: z.enum(SCENARIO_DIFFICULTY_VALUES).optional(),
    trainingObjectives: z.array(z.string().min(1).max(300)).max(30).optional(),
    notes: z.string().max(50000).optional(),
    operationalNotes: z.string().max(50000).optional(),
    roe: z.string().max(50000).optional(),
    dryRun: z.boolean().optional(),
}).refine((value) => {
    const excluded = new Set(['slotId', 'slotName', 'expectedUpdatedAt', 'phaseId', 'phaseIndex', 'dryRun']);
    return Object.keys(value).some((key) => !excluded.has(key));
}, {
    message: 'At least one battlefield setting is required.',
});

const phaseWriteTargetBaseSchema = phaseTargetBaseSchema.extend({
    dryRun: z.boolean().optional(),
});

const readPhaseBaseSchema = phaseTargetBaseSchema.pick({
    slotId: true,
    slotName: true,
    phaseId: true,
    phaseIndex: true,
});

const readPhaseSchema = readPhaseBaseSchema.refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const readPhaseItemsSchema = readPhaseBaseSchema.extend({
    itemTypes: z.array(z.enum(READ_PHASE_ITEM_TYPES)).max(READ_PHASE_ITEM_TYPES.length).optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const searchScenarioSchema = readPhaseBaseSchema.omit({
    phaseId: true,
    phaseIndex: true,
}).extend({
    query: z.string().min(1).max(500),
    limit: z.number().int().min(1).max(100).default(25),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const liveSessionActionBaseSchema = z.object({
    id: z.string().min(1).max(120).optional(),
    summary: z.string().max(500).optional(),
    phaseId: z.string().min(1).max(120).optional(),
});

const liveSessionActionSchema = z.discriminatedUnion('type', [
    liveSessionActionBaseSchema.extend({
        type: z.literal('SET_CAMERA'),
        payload: positionSchema.extend({
            zoom: z.number().finite().min(1).max(22).optional(),
            bearing: z.number().finite().min(-360).max(360).optional(),
            pitch: z.number().finite().min(0).max(85).optional(),
        }).strict(),
    }).strict(),
    liveSessionActionBaseSchema.extend({
        type: z.literal('SET_DISPLAY_SETTINGS'),
        payload: z.object({
            settings: displaySettingsPatchSchema.optional(),
            viewSettings: viewSettingsPatchSchema.optional(),
        }).strict().refine((value) => Boolean(value.settings || value.viewSettings), {
            message: 'SET_DISPLAY_SETTINGS payload requires settings or viewSettings.',
        }),
    }).strict(),
    liveSessionActionBaseSchema.extend({
        type: z.literal('SELECT_ITEM'),
        payload: z.object({
            itemType: scenarioMapItemTypeSchema,
            id: z.string().min(1).max(200).optional(),
            ids: z.array(z.string().min(1).max(200)).min(1).max(200).optional(),
        }).strict().refine((value) => Boolean(value.id || value.ids?.length), {
            message: 'SELECT_ITEM payload requires id or ids.',
        }),
    }).strict(),
    liveSessionActionBaseSchema.extend({
        type: z.literal('SET_TOOL_MODE'),
        payload: z.object({
            toolMode: z.enum(TOOL_MODE_VALUES).optional(),
            mode: z.enum(TOOL_MODE_VALUES).optional(),
        }).strict().refine((value) => Boolean(value.toolMode || value.mode), {
            message: 'SET_TOOL_MODE payload requires toolMode or mode.',
        }),
    }).strict(),
    liveSessionActionBaseSchema.extend({
        type: z.literal('SET_PANEL_VISIBILITY'),
        payload: z.object({
            leftOpen: z.boolean().optional(),
            rightOpen: z.boolean().optional(),
            bottomOpen: z.boolean().optional(),
        }).strict().default({}),
    }).strict(),
    liveSessionActionBaseSchema.extend({
        type: z.literal('SET_ADVISOR'),
        payload: z.object({
            open: z.boolean().optional(),
        }).strict().default({}),
    }).strict(),
    liveSessionActionBaseSchema.extend({
        type: z.literal('SET_PHASE'),
        payload: z.object({
            phaseId: z.string().min(1).max(120).optional(),
            phaseIndex: z.number().int().min(0).optional(),
        }).strict().refine((value) => Boolean(value.phaseId || value.phaseIndex !== undefined), {
            message: 'SET_PHASE payload requires phaseId or phaseIndex.',
        }),
    }).strict(),
    liveSessionActionBaseSchema.extend({
        type: z.literal('SET_PRESENTATION_MODE'),
        payload: z.object({
            mode: z.union([z.literal('configuring'), z.literal('live'), z.literal('off'), z.null()]),
        }).strict(),
    }).strict(),
    liveSessionActionBaseSchema.extend({
        type: z.literal('START_POLL'),
        payload: z.object({
            pollId: z.string().min(1).max(160),
        }).strict(),
    }).strict(),
    liveSessionActionBaseSchema.extend({
        type: z.literal('CLOSE_POLL'),
        payload: z.object({}).strict().default({}),
    }).strict(),
]);

const sendLiveSessionActionSchema = slotTargetBaseSchema.extend({
    action: liveSessionActionSchema,
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const phaseUnitSchema = deployUnitSchema.omit({
    slotId: true,
    slotName: true,
    expectedUpdatedAt: true,
    phaseId: true,
    phaseIndex: true,
}).strict();
const phaseZoneSchema = z.object({
    type: z.enum(ZONE_SHAPE_VALUES),
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
    radius: z.number().finite().min(1).max(500000).optional(),
    width: z.number().finite().min(1).max(500000).optional(),
    height: z.number().finite().min(1).max(500000).optional(),
    label: z.string().max(120).optional(),
}).strict();
const phaseArrowSchema = z.object({
    type: z.enum(ARROW_TYPE_VALUES).optional(),
    faction: z.string().max(80).optional(),
    from_lat: z.number().finite().min(-90).max(90),
    from_lng: z.number().finite().min(-180).max(180),
    to_lat: z.number().finite().min(-90).max(90),
    to_lng: z.number().finite().min(-180).max(180),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
    description: z.string().max(1000).optional(),
    munitionType: z.string().max(120).optional(),
    targetDescription: z.string().max(1000).optional(),
    collateralEstimate: z.string().max(1000).optional(),
    burstRadius: z.number().finite().min(0).max(100000).optional(),
    pathMode: z.enum(ARROW_PATH_MODE_VALUES).optional(),
    routeSnapMode: z.enum(ROUTE_SNAP_MODE_VALUES).optional(),
    waypoints: z.array(routeWaypointSchema).max(64).optional(),
}).strict();

const legalAssessmentSchema = z.enum(['LAWFUL', 'LIKELY_LAWFUL', 'UNCERTAIN', 'LIKELY_UNLAWFUL', 'UNLAWFUL']);

const decisionPointSchema = z.object({
    id: z.string().min(1).max(120).optional(),
    title: z.string().min(1).max(180),
    description: z.string().min(1).max(5000),
    legalImplications: z.string().min(1).max(5000),
    timeConstraint: z.string().max(120).optional(),
    options: z.array(z.object({
        id: z.string().min(1).max(120).optional(),
        label: z.string().min(1).max(160),
        description: z.string().min(1).max(3000),
        consequences: z.string().max(3000).optional(),
        legalAssessment: legalAssessmentSchema.optional(),
    }).strict()).min(2).max(8),
}).strict();

const scenarioInjectSchema = z.object({
    id: z.string().min(1).max(120).optional(),
    type: z.enum(['INTEL', 'CASEVAC', 'CIVILIAN', 'ENEMY_ACTION', 'COMMS', 'ENVIRONMENTAL', 'ROE_CHANGE']),
    title: z.string().min(1).max(180),
    description: z.string().min(1).max(5000),
    timestamp: z.string().max(120).optional(),
    impact: z.enum(['HIGH', 'MEDIUM', 'LOW']),
    requiresAction: z.boolean(),
    relatedDecisionPointId: z.string().max(120).optional(),
}).strict();

const missionBinderDocumentInputSchema = z.object({
    name: z.string().min(1).max(240),
    mimeType: z.string().min(1).max(120),
    data: z.string().min(1).max(2_000_000),
}).strict();

const managedMissionBinderDocumentInputSchema = missionBinderDocumentInputSchema.extend({
    id: z.string().min(1).max(160).optional(),
    kind: z.enum(MISSION_BINDER_KIND_VALUES).optional(),
    tags: z.array(z.string().min(1).max(80)).max(30).optional(),
    summary: z.string().max(5000).optional(),
    source: z.string().max(500).optional(),
}).strict();

const phaseDataSchema = z.object({
    name: z.string().max(160).optional(),
    notes: z.string().max(50000).optional(),
    operationalNotes: z.string().max(50000).optional(),
    roe: z.string().max(50000).optional(),
    learningObjectives: z.array(z.string().min(1).max(300)).max(30).default([]),
    environment: updateEnvironmentSchema.omit({
        slotId: true,
        slotName: true,
        expectedUpdatedAt: true,
        phaseId: true,
        phaseIndex: true,
    }).partial().optional(),
    units: z.array(phaseUnitSchema).max(500).default([]),
    zones: z.array(phaseZoneSchema).max(500).default([]),
    buildings: z.array(classifyBuildingSchema.omit({
        slotId: true,
        slotName: true,
        expectedUpdatedAt: true,
        phaseId: true,
        phaseIndex: true,
    })).max(500).default([]),
    arrows: z.array(phaseArrowSchema).max(500).default([]),
    decisionPoints: z.array(decisionPointSchema).max(50).default([]),
    injects: z.array(scenarioInjectSchema).max(50).default([]),
    missionBinderDocuments: z.array(missionBinderDocumentInputSchema).max(20).default([]),
}).strict();
const generateComplexScenarioSchema = guardedSlotTargetBaseSchema.extend({
    title: z.string().min(1).max(160).optional(),
    phases: z.array(phaseDataSchema).min(1).max(50),
    qualityModel: scenarioQualityModelInputSchema.optional(),
    dryRun: z.boolean().optional(),
});

const updatePhaseSchema = phaseWriteTargetBaseSchema.extend({
    name: z.string().max(160).optional(),
    notes: z.string().max(50000).optional(),
    operationalNotes: z.string().max(50000).optional(),
    roe: z.string().max(50000).optional(),
    environment: updateEnvironmentSchema.omit({
        slotId: true,
        slotName: true,
        expectedUpdatedAt: true,
        phaseId: true,
        phaseIndex: true,
    }).partial().optional(),
    camera: z.object({
        center: z.object({
            lat: z.number().finite().min(-90).max(90),
            lng: z.number().finite().min(-180).max(180),
        }),
        zoom: z.number().finite().min(1).max(22).optional(),
    }).optional(),
});

const addUnitsSchema = phaseWriteTargetBaseSchema.extend({
    units: z.array(phaseUnitSchema).min(1).max(500),
});

const addArrowsSchema = phaseWriteTargetBaseSchema.extend({
    arrows: z.array(phaseArrowSchema).min(1).max(500),
});

const addZonesSchema = phaseWriteTargetBaseSchema.extend({
    zones: z.array(phaseZoneSchema).min(1).max(500),
});

const addBuildingClassificationsSchema = phaseWriteTargetBaseSchema.extend({
    buildings: z.array(classifyBuildingSchema.omit({
        slotId: true,
        slotName: true,
        expectedUpdatedAt: true,
        phaseId: true,
        phaseIndex: true,
    }).strict()).min(1).max(500),
});

const addDecisionPointsSchema = phaseWriteTargetBaseSchema.extend({
    decisionPoints: z.array(decisionPointSchema).min(1).max(50),
});

const addInjectsSchema = phaseWriteTargetBaseSchema.extend({
    injects: z.array(scenarioInjectSchema).min(1).max(50),
});

const addMissionBinderDocumentsSchema = phaseWriteTargetBaseSchema.extend({
    documents: z.array(missionBinderDocumentInputSchema).min(1).max(20),
});

const createRoutePlanSchema = phaseWriteTargetBaseSchema.extend({
    waypoints: z.array(routeWaypointSchema).min(2).max(64),
    faction: z.string().max(80).optional(),
    label: z.string().max(160).optional(),
    description: z.string().max(1000).optional(),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
    routeSnapMode: z.enum(ROUTE_SNAP_MODE_VALUES).default('ROAD'),
    splitIntoLegs: z.boolean().optional(),
    sourceUnitId: z.string().max(200).optional(),
    targetUnitId: z.string().max(200).optional(),
});

const manageScenarioObjectivesSchema = phaseWriteTargetBaseSchema.extend({
    action: z.enum(SCENARIO_OBJECTIVE_ACTION_VALUES).default('UPSERT'),
    learningObjectives: z.array(z.string().min(1).max(300)).max(30).optional(),
    decisionPoints: z.array(decisionPointSchema).max(50).optional(),
    injects: z.array(scenarioInjectSchema).max(50).optional(),
    decisionPointIds: z.array(z.string().min(1).max(120)).max(50).optional(),
    injectIds: z.array(z.string().min(1).max(120)).max(50).optional(),
    clearLearningObjectives: z.boolean().optional(),
}).refine((value) => (
    Boolean(value.learningObjectives?.length)
    || Boolean(value.decisionPoints?.length)
    || Boolean(value.injects?.length)
    || Boolean(value.decisionPointIds?.length)
    || Boolean(value.injectIds?.length)
    || value.clearLearningObjectives === true
), {
    message: 'At least one objective, decision point, inject, or delete target is required.',
});

const mapItemReferenceSchema = z.object({
    itemType: scenarioMapItemTypeSchema,
    itemId: z.string().min(1).max(200),
}).strict();

const bulkTransformMapItemsSchema = phaseWriteTargetBaseSchema.extend({
    action: z.enum(BULK_TRANSFORM_ACTION_VALUES),
    items: z.array(mapItemReferenceSchema).min(1).max(1000).optional(),
    itemTypes: z.array(scenarioMapItemTypeSchema).max(SCENARIO_MAP_ITEM_TYPE_VALUES.length).optional(),
    bbox: boundingBoxSchema.optional(),
    dxMeters: z.number().finite().min(-1_000_000).max(1_000_000).optional(),
    dyMeters: z.number().finite().min(-1_000_000).max(1_000_000).optional(),
    duplicateSuffix: z.string().max(80).default('Copy'),
    snapOrigin: positionSchema.optional(),
    gridSizeMeters: z.number().finite().min(1).max(500000).optional(),
}).refine((value) => Boolean(value.items?.length || value.bbox), {
    message: 'items or bbox is required.',
}).superRefine((value, context) => {
    if ((value.action === 'MOVE' || value.action === 'DUPLICATE') && value.dxMeters === undefined && value.dyMeters === undefined) {
        context.addIssue({ code: 'custom', path: ['dxMeters'], message: 'dxMeters or dyMeters is required for MOVE/DUPLICATE.' });
    }
    if (value.action === 'RESNAP' && (!value.snapOrigin || !value.gridSizeMeters)) {
        context.addIssue({ code: 'custom', path: ['gridSizeMeters'], message: 'snapOrigin and gridSizeMeters are required for RESNAP.' });
    }
});

const routeRecalculateSchema = phaseWriteTargetBaseSchema.extend({
    arrowIds: z.array(z.string().min(1).max(200)).max(500).optional(),
    routeSnapMode: z.enum(ROUTE_SNAP_MODE_VALUES).optional(),
}).refine((value) => Boolean(value.arrowIds?.length) || value.routeSnapMode !== undefined, {
    message: 'arrowIds or routeSnapMode is required.',
});

const manageMissionBinderSchema = phaseWriteTargetBaseSchema.extend({
    action: z.enum(MISSION_BINDER_ACTION_VALUES),
    documents: z.array(managedMissionBinderDocumentInputSchema).max(50).optional(),
    documentNames: z.array(z.string().min(1).max(240)).max(100).optional(),
    tags: z.array(z.string().min(1).max(80)).max(30).optional(),
    kind: z.enum(MISSION_BINDER_KIND_VALUES).optional(),
    summary: z.string().max(5000).optional(),
    source: z.string().max(500).optional(),
    includeData: z.boolean().optional(),
}).superRefine((value, context) => {
    if ((value.action === 'UPSERT' || value.action === 'REPLACE') && !value.documents?.length) {
        context.addIssue({ code: 'custom', path: ['documents'], message: 'documents are required.' });
    }
    if ((value.action === 'DELETE' || value.action === 'TAG') && !value.documentNames?.length) {
        context.addIssue({ code: 'custom', path: ['documentNames'], message: 'documentNames are required.' });
    }
});

const createAfterActionReviewSchema = readPhaseBaseSchema.extend({
    includeGeojson: z.boolean().optional(),
    includeDocuments: z.boolean().optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const scenarioConsistencyCheckSchema = readPhaseBaseSchema.extend({
    includeWarnings: z.boolean().default(true),
    includeSuggestions: z.boolean().default(true),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const scenarioQualityCheckSchema = readPhaseBaseSchema.extend({
    scope: z.enum(['ALL_PHASES', 'CURRENT_PHASE']).default('ALL_PHASES'),
    includeInfo: z.boolean().optional(),
    qualityModel: scenarioQualityModelInputSchema.optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const annotationInputSchema = z.object({
    id: z.string().min(1).max(200).optional(),
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
    text: z.string().min(1).max(2000),
    color: colorSchema.optional(),
}).strict();

const rulerInputSchema = z.object({
    id: z.string().min(1).max(200).optional(),
    from: positionSchema,
    to: positionSchema,
    label: z.string().max(160).optional(),
    expiresAt: z.number().finite().optional(),
}).strict();

const drawingInputSchema = z.object({
    id: z.string().min(1).max(200).optional(),
    points: z.array(positionSchema).min(2).max(5000),
    color: colorSchema.default('#f59e0b'),
    expiresAt: z.number().finite().optional(),
}).strict();

const mapImageInputSchema = z.object({
    id: z.string().min(1).max(200).optional(),
    url: z.string().min(1).max(2_000_000),
    bounds: z.tuple([
        z.tuple([z.number().finite().min(-180).max(180), z.number().finite().min(-90).max(90)]),
        z.tuple([z.number().finite().min(-180).max(180), z.number().finite().min(-90).max(90)]),
    ]).describe('[[west, south], [east, north]] in degrees.'),
    opacity: z.number().finite().min(0).max(1).default(0.75),
    locked: z.boolean().default(false),
    label: z.string().max(160).optional(),
    rotationDegrees: z.number().finite().min(-360).max(360).optional(),
}).strict();

const addAnnotationsSchema = phaseWriteTargetBaseSchema.extend({
    annotations: z.array(annotationInputSchema).min(1).max(500),
});

const addRulersSchema = phaseWriteTargetBaseSchema.extend({
    rulers: z.array(rulerInputSchema).min(1).max(500),
});

const addDrawingsSchema = phaseWriteTargetBaseSchema.extend({
    drawings: z.array(drawingInputSchema).min(1).max(200),
});

const addMapImagesSchema = phaseWriteTargetBaseSchema.extend({
    images: z.array(mapImageInputSchema).min(1).max(50),
});

const updateMapItemSchema = phaseTargetBaseSchema.extend({
    itemType: scenarioMapItemTypeSchema,
    itemId: z.string().min(1).max(200),
    patch: z.record(z.string(), z.unknown()).refine((value) => Object.keys(value).length > 0, {
        message: 'patch must contain at least one field.',
    }),
    dryRun: z.boolean().optional(),
});

const deletePhaseItemsSchema = phaseTargetBaseSchema.extend({
    itemType: scenarioMapItemTypeSchema,
    itemIds: z.array(z.string().min(1).max(200)).min(1).max(1000),
    dryRun: z.boolean().optional(),
});

const reorderPhaseItemSchema = phaseTargetBaseSchema.extend({
    itemType: scenarioMapItemTypeSchema,
    itemId: z.string().min(1).max(200),
    toIndex: z.number().int().min(0),
    dryRun: z.boolean().optional(),
});

const manageLayerSchema = phaseTargetBaseSchema.extend({
    action: z.enum(['UPSERT', 'UPDATE', 'DELETE', 'REORDER']),
    layer: scenarioLayerSchema.optional(),
    layerId: z.string().min(1).max(160).optional(),
    patch: scenarioLayerPatchSchema.optional(),
    mode: z.enum(['keep-items', 'delete-items']).optional(),
    toIndex: z.number().int().min(0).optional(),
    dryRun: z.boolean().optional(),
}).superRefine((value, context) => {
    if (value.action === 'UPSERT' && !value.layer) {
        context.addIssue({ code: 'custom', path: ['layer'], message: 'layer is required for UPSERT.' });
    }
    if (value.action === 'UPDATE' && (!value.layerId || !value.patch)) {
        context.addIssue({ code: 'custom', path: ['layerId'], message: 'layerId and patch are required for UPDATE.' });
    }
    if (value.action === 'DELETE' && !value.layerId) {
        context.addIssue({ code: 'custom', path: ['layerId'], message: 'layerId is required for DELETE.' });
    }
    if (value.action === 'REORDER' && (!value.layerId || value.toIndex === undefined)) {
        context.addIssue({ code: 'custom', path: ['toIndex'], message: 'layerId and toIndex are required for REORDER.' });
    }
});

const readPresenterSettingsSchema = slotTargetSchema;

const pollOptionSchema = z.object({
    id: z.string().min(1).max(160).optional(),
    text: z.string().min(1).max(500),
    isCorrect: z.boolean().optional(),
}).strict();

const upsertPollSchema = guardedSlotTargetBaseSchema.extend({
    poll: z.object({
        id: z.string().min(1).max(160).optional(),
        question: z.string().min(1).max(2000),
        type: z.enum(POLL_TYPE_VALUES).default('poll'),
        options: z.array(pollOptionSchema).min(2).max(12),
        allowMultiple: z.boolean().default(false),
        showResults: z.enum(SHOW_RESULTS_MODE_VALUES).default('after_close'),
        resultsMode: z.enum(RESULTS_MODE_VALUES).default('teams'),
        individualDisplay: z.enum(INDIVIDUAL_DISPLAY_MODE_VALUES).default('anonymous'),
        status: z.enum(POLL_STATUS_VALUES).default('draft'),
        timeLimitSeconds: z.number().int().min(5).max(7200).optional(),
    }).strict(),
    setActive: z.boolean().optional(),
    dryRun: z.boolean().optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const deletePollSchema = guardedSlotTargetBaseSchema.extend({
    pollId: z.string().min(1).max(160),
    dryRun: z.boolean().optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const manageTeamSchema = guardedSlotTargetBaseSchema.extend({
    action: z.enum(TEAM_ACTION_VALUES),
    teamId: z.string().min(1).max(160).optional(),
    name: z.string().min(1).max(160).optional(),
    color: colorSchema.optional(),
    viewerId: z.string().min(1).max(200).optional(),
    dryRun: z.boolean().optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
}).superRefine((value, context) => {
    if ((value.action === 'UPSERT' || value.action === 'DELETE') && !value.teamId) {
        context.addIssue({ code: 'custom', path: ['teamId'], message: 'teamId is required.' });
    }
    if (value.action === 'UPSERT' && !value.name) {
        context.addIssue({ code: 'custom', path: ['name'], message: 'name is required for UPSERT.' });
    }
    if ((value.action === 'ASSIGN_VIEWER' || value.action === 'REMOVE_VIEWER') && (!value.teamId || !value.viewerId)) {
        context.addIssue({ code: 'custom', path: ['viewerId'], message: 'teamId and viewerId are required for viewer membership changes.' });
    }
});

const updateViewerPermissionsSchema = guardedSlotTargetBaseSchema.extend({
    permissions: z.object({
        canPlaceUnits: z.boolean().optional(),
        canDrawArrows: z.boolean().optional(),
        canAddZones: z.boolean().optional(),
        canMeasure: z.boolean().optional(),
        canAddAnnotations: z.boolean().optional(),
        canChangeView: z.boolean().optional(),
    }).strict().refine((value) => Object.keys(value).length > 0, {
        message: 'permissions must contain at least one field.',
    }),
    dryRun: z.boolean().optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const updateAiControlSettingsSchema = guardedSlotTargetBaseSchema.extend({
    permissionMode: z.enum(AI_PERMISSION_MODE_VALUES).optional(),
    teacherPersona: z.enum(AI_TEACHER_PERSONA_VALUES).optional(),
    learnerAccessMode: z.enum(LEARNER_AI_ACCESS_VALUES).optional(),
    showLearnerActivityLog: z.boolean().optional(),
    dryRun: z.boolean().optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
}).refine((value) => (
    value.permissionMode !== undefined
    || value.teacherPersona !== undefined
    || value.learnerAccessMode !== undefined
    || value.showLearnerActivityLog !== undefined
), {
    message: 'At least one AI control setting is required.',
});

const presenterViewSettingsPatchSchema = z.object({
    showToolbar: z.boolean().optional(),
    showTimeline: z.boolean().optional(),
    showInfoPanel: z.boolean().optional(),
    showIHLAdvisor: z.boolean().optional(),
    showTopBar: z.boolean().optional(),
    showMapControls: z.boolean().optional(),
    showMapLayerControls: z.boolean().optional(),
    showLegend: z.boolean().optional(),
    syncViewerCamera: z.boolean().optional(),
    showAudienceTools: z.boolean().optional(),
}).strict();

const viewerPermissionsPatchSchema = z.object({
    canPlaceUnits: z.boolean().optional(),
    canDrawArrows: z.boolean().optional(),
    canAddZones: z.boolean().optional(),
    canMeasure: z.boolean().optional(),
    canAddAnnotations: z.boolean().optional(),
    canChangeView: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
    message: 'viewerPermissions must contain at least one field.',
});

const managePresenterSessionSchema = guardedSlotTargetBaseSchema.extend({
    action: z.enum(PRESENTER_SESSION_ACTION_VALUES),
    mode: z.union([z.literal('configuring'), z.literal('live'), z.literal('off'), z.null()]).optional(),
    viewSettings: presenterViewSettingsPatchSchema.optional(),
    viewerPermissions: viewerPermissionsPatchSchema.optional(),
    pollId: z.string().min(1).max(160).optional(),
    broadcast: z.boolean().default(true),
    dryRun: z.boolean().optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
}).superRefine((value, context) => {
    if (value.action === 'SET_PERMISSIONS' && !value.viewerPermissions) {
        context.addIssue({ code: 'custom', path: ['viewerPermissions'], message: 'viewerPermissions is required.' });
    }
    if (value.action === 'SET_VIEW' && !value.viewSettings) {
        context.addIssue({ code: 'custom', path: ['viewSettings'], message: 'viewSettings is required.' });
    }
    if (value.action === 'START_POLL' && !value.pollId) {
        context.addIssue({ code: 'custom', path: ['pollId'], message: 'pollId is required.' });
    }
});

const createPollOrQuizFromObjectivesSchema = phaseWriteTargetBaseSchema.extend({
    type: z.enum(POLL_TYPE_VALUES).default('quiz'),
    objectiveIndexes: z.array(z.number().int().min(0)).max(20).optional(),
    questionCount: z.number().int().min(1).max(20).default(3),
    setActive: z.boolean().optional(),
    titlePrefix: z.string().max(120).optional(),
});

const readScenarioTimelineSchema = slotTargetSchema;

const updateScenarioTimelineSchema = guardedSlotTargetBaseSchema.extend({
    timeline: z.unknown().optional(),
    resetToDefault: z.boolean().optional(),
    dryRun: z.boolean().optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
}).refine((value) => value.resetToDefault || value.timeline !== undefined, {
    message: 'timeline or resetToDefault is required.',
});

const exportCloudSaveSchema = slotTargetBaseSchema.extend({
    options: z.object({
        includeMapState: z.boolean().optional(),
        includeTrainingContext: z.boolean().optional(),
        includeLibraries: z.boolean().optional(),
        includeDisplaySettings: z.boolean().optional(),
        includePresenterSettings: z.boolean().optional(),
        includeTimeline: z.boolean().optional(),
    }).strict().optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const listMcpEditsSchema = slotTargetBaseSchema.extend({
    limit: z.number().int().min(1).max(200).default(50),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const setPhaseEnvironmentSchema = updateEnvironmentSchema.extend({
    dryRun: z.boolean().optional(),
});

const setPhaseNotesRoeSchema = phaseWriteTargetBaseSchema.extend({
    notes: z.string().max(50000).optional(),
    operationalNotes: z.string().max(50000).optional(),
    roe: z.string().max(50000).optional(),
}).refine((value) => value.notes !== undefined || value.operationalNotes !== undefined || value.roe !== undefined, {
    message: 'At least one of notes, operationalNotes, or roe is required.',
});

const setCameraSchema = moveCameraSchema.extend({
    dryRun: z.boolean().optional(),
});

const validateScenarioPayloadSchema = z.object({
    payloadType: z.enum(['SCENARIO_FILE', 'GENERATE_COMPLEX_SCENARIO']).default('SCENARIO_FILE'),
    payload: z.unknown(),
});

const learnSessionTargetBaseSchema = readPhaseBaseSchema.extend({
    currentCardIndex: z.number().int().min(0).optional(),
});

const learnSessionTargetSchema = learnSessionTargetBaseSchema.refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const recordMultipleChoiceAnswerSchema = phaseTargetBaseSchema.extend({
    decisionPointId: z.string().min(1),
    optionId: z.string().min(1),
});

const recordOpenAnswerSchema = learnSessionTargetBaseSchema.extend({
    cardId: z.string().min(1).optional(),
    question: z.string().max(5000).optional(),
    answer: z.string().min(1).max(10000),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const scoreOrDebriefAnswerSchema = learnSessionTargetBaseSchema.extend({
    decisionPointId: z.string().min(1).optional(),
    optionId: z.string().min(1).optional(),
    question: z.string().max(5000).optional(),
    answer: z.string().max(10000).optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
}).refine((value) => Boolean(value.optionId || value.answer), {
    message: 'optionId or answer is required.',
});

const advanceInjectSchema = learnSessionTargetBaseSchema.extend({
    afterInjectId: z.string().min(1).optional(),
    injectIndex: z.number().int().min(0).optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const searchSchema = z.object({
    query: z.string().min(1).max(500),
    limit: z.number().int().min(1).max(50).optional(),
});

const fetchSchema = z.object({
    id: z.string().min(1).max(300),
});

const openInAppDeeplinkSchema = readPhaseBaseSchema.refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const scenarioDiffSchema = slotTargetBaseSchema.extend({
    fromPhaseId: z.string().min(1).max(120).optional(),
    fromPhaseIndex: z.number().int().min(0).optional(),
    toPhaseId: z.string().min(1).max(120).optional(),
    toPhaseIndex: z.number().int().min(0).optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const duplicatePhaseItemsSchema = guardedSlotTargetBaseSchema.extend({
    fromPhaseId: z.string().min(1).max(120).optional(),
    fromPhaseIndex: z.number().int().min(0).optional(),
    toPhaseId: z.string().min(1).max(120).optional(),
    toPhaseIndex: z.number().int().min(0).optional(),
    itemTypes: z.array(z.enum(['units', 'arrows', 'zones', 'buildings'])).min(1).max(4).optional(),
    dryRun: z.boolean().optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const undoLastMcpEditSchema = guardedSlotTargetBaseSchema.extend({
    editId: z.string().min(1).optional(),
}).refine((value) => Boolean(value.slotId || value.slotName), {
    message: 'slotId or slotName is required.',
});

const baseSlotProperties = {
    slotId: { type: 'string', description: 'Cloud save slot UUID. Use either slotId or slotName.' },
    slotName: { type: 'string', description: 'Cloud save slot name. Use either slotId or slotName.' },
};

const guardedProperties = {
    ...baseSlotProperties,
    expectedUpdatedAt: {
        type: 'string',
        description: 'The slot updatedAt value observed before editing. Required for conflict-safe writes when available.',
    },
};

const phaseTargetProperties = {
    ...guardedProperties,
    phaseId: { type: 'string', description: 'Target phase id. Defaults to the first phase when omitted.' },
    phaseIndex: { type: 'number', description: 'Zero-based target phase index. Ignored when phaseId is supplied.' },
};

const positionJsonSchema: JsonSchema = {
    type: 'object',
    properties: {
        lat: { type: 'number' },
        lng: { type: 'number' },
    },
    required: ['lat', 'lng'],
};

const qualityBoundingBoxJsonSchema: JsonSchema = {
    type: 'object',
    properties: {
        label: { type: 'string' },
        north: { type: 'number' },
        south: { type: 'number' },
        east: { type: 'number' },
        west: { type: 'number' },
    },
    required: ['north', 'south', 'east', 'west'],
};

const scenarioQualityModelJsonSchema: JsonSchema = {
    type: 'object',
    description: 'Scenario authoring quality model. Use it to keep generated exercises compact, inside an AO, and away from known water or invalid ground-unit areas.',
    properties: {
        learningGoal: { type: 'string' },
        recommendedMaxPhases: { type: 'number', default: 5 },
        maxUnitsPerPhase: { type: 'number', default: 8 },
        maxZonesPerPhase: { type: 'number', default: 4 },
        maxArrowsPerPhase: { type: 'number', default: 5 },
        maxBuildingsPerPhase: { type: 'number', default: 6 },
        maxDecisionPointsPerPhase: { type: 'number', default: 2 },
        maxPhaseSpanMeters: { type: 'number', default: 30000 },
        maxScenarioSpanMeters: { type: 'number', default: 80000 },
        areaOfOperations: qualityBoundingBoxJsonSchema,
        landUnitBounds: qualityBoundingBoxJsonSchema,
        noGroundUnitZones: { type: 'array', items: qualityBoundingBoxJsonSchema },
    },
};

const displaySettingsJsonProperties: Record<string, JsonSchema> = {
    symbolSize: { type: 'number' },
    arrowThickness: { type: 'number' },
    showLabels: { type: 'boolean' },
    showMapLabels: { type: 'boolean' },
    showUnitLabels: { type: 'boolean' },
    showStatus: { type: 'boolean' },
    gridType: stringEnumSchema(GRID_TYPE_VALUES),
    gridSize: { type: 'number' },
    gridSizeUnit: stringEnumSchema(GRID_SIZE_UNIT_VALUES),
    gridSnapAnchor: stringEnumSchema(GRID_SNAP_ANCHOR_VALUES),
    symbolStandard: stringEnumSchema(APP_SYMBOL_STANDARD_VALUES),
    colorMode: stringEnumSchema(COLOR_MODE_VALUES),
    uiTheme: stringEnumSchema(UI_THEME_VALUES),
    mapTheme: stringEnumSchema(MAP_THEME_VALUES),
    mapEngine: stringEnumSchema(MAP_ENGINE_VALUES),
    mapTerrainEnabled: { type: 'boolean' },
    mapTerrainDemProvider: stringEnumSchema(TERRAIN_DEM_PROVIDER_VALUES),
    mapBuildingsEnabled: { type: 'boolean' },
    mapGlobeEnabled: { type: 'boolean' },
    mapSkyEnabled: { type: 'boolean' },
    mapMaritimeZones: { type: 'array', items: stringEnumSchema(MARITIME_ZONE_KEY_VALUES) },
    uiScale: { type: 'number' },
    selectedZoneShape: stringEnumSchema(ZONE_SHAPE_VALUES),
    selectedZoneColor: { type: 'string' },
    selectedZoneLabel: { type: 'string' },
    selectedPenColor: { type: 'string' },
    markPersistence: stringEnumSchema(MARK_PERSISTENCE_VALUES),
    selectedArrowColor: { type: 'string' },
    selectedArrowLabel: { type: 'string' },
};

const viewSettingsJsonProperties: Record<string, JsonSchema> = {
    leftPanelOpen: { type: 'boolean' },
    rightPanelOpen: { type: 'boolean' },
    bottomPanelOpen: { type: 'boolean' },
};

const unitDefinitionJsonSchema: JsonSchema = {
    type: 'object',
    properties: {
        id: { type: 'string' },
        label: { type: 'string' },
        symbol: {
            oneOf: [
                { type: 'string' },
                {
                    type: 'object',
                    properties: {
                        type: stringEnumSchema(SYMBOL_SOURCE_TYPE_VALUES),
                        text: { type: 'string' },
                        svgKey: { type: 'string' },
                        customData: { type: 'string' },
                        sidc: { type: 'string' },
                        milsymbolOptions: { type: 'object' },
                        colorStrategy: stringEnumSchema(MIL_SYMBOL_COLOR_STRATEGY_VALUES),
                        lastModified: stringEnumSchema(SYMBOL_SOURCE_TYPE_VALUES),
                    },
                    required: ['type'],
                },
            ],
        },
        type: stringEnumSchema(UNIT_DEFINITION_TYPE_VALUES),
        canonicalSidc: { type: 'string' },
        categoryId: { type: 'string' },
        defaultLabel: { type: 'string' },
        capabilities: { type: 'array', items: { type: 'string' } },
        context: { type: 'string' },
        standard: stringEnumSchema(SYMBOL_STANDARD_VALUES),
    },
    required: ['id'],
};

const buildingJsonProperties: Record<string, JsonSchema> = {
    lat: { type: 'number' },
    lng: { type: 'number' },
    label: { type: 'string' },
    factionId: { type: 'string' },
    legalStatus: stringEnumSchema(BUILDING_LEGAL_STATUS_VALUES),
    controlStatus: stringEnumSchema(BUILDING_CONTROL_STATUS_VALUES),
    militaryUse: stringEnumSchema(BUILDING_MILITARY_USE_VALUES),
    notes: { type: 'string' },
    information: { type: 'string', description: 'Alias for notes.' },
    classificationReason: { type: 'string', description: 'Scenario-authored reason for the factual classification. Do not include confidence scores.' },
    observedUse: { type: 'string', description: 'Observed building use, e.g. clinic, command post, school, occupied apartment.' },
    protectedFunction: { type: 'string', description: 'Protected function when applicable, e.g. medical care, education, worship, cultural property.' },
    classificationNotes: { type: 'string', description: 'Additional classification notes or caveats.' },
    evidence: { type: 'array', items: { type: 'string' }, description: 'Source facts used for the classification.' },
    color: { type: 'string' },
    footprint: { type: 'array', items: positionJsonSchema },
    footprints: { type: 'array', items: { type: 'array', items: positionJsonSchema } },
    sizeMeters: { type: 'number' },
    heightMeters: { type: 'number' },
    baseMeters: { type: 'number' },
    source: stringEnumSchema(BUILDING_CLASSIFICATION_SOURCE_VALUES),
    sourceFeatureId: { type: 'string' },
};

const battlefieldSettingsJsonProperties: Record<string, JsonSchema> = {
    time: { type: 'string', description: 'HHMM local scenario time.' },
    weather: stringEnumSchema(WEATHER_VALUES),
    windSpeed: { type: 'number' },
    visibility: { type: 'number' },
    civilianPattern: stringEnumSchema(CIVILIAN_PATTERN_VALUES),
    civilianDensity: stringEnumSchema(CIVILIAN_DENSITY_VALUES),
    terrain: stringEnumSchema(SCENARIO_TERRAIN_VALUES),
    difficulty: stringEnumSchema(SCENARIO_DIFFICULTY_VALUES),
    trainingObjectives: { type: 'array', items: { type: 'string' } },
    notes: { type: 'string' },
    operationalNotes: { type: 'string' },
    roe: { type: 'string' },
};

/** Describes list items to the agent with the same rules that check them. */
function listOf(item: z.ZodType): JsonSchema {
    const items = z.toJSONSchema(item, {
        io: 'input',
        // Not every client understands tuples, so describe them as fixed-length lists.
        override: ({ jsonSchema }) => {
            if (!jsonSchema.prefixItems) return;
            jsonSchema.items = jsonSchema.prefixItems[0];
            delete jsonSchema.prefixItems;
        },
    });
    delete items.$schema;
    return { type: 'array', items };
}

export const MCP_TOOL_DEFINITIONS: McpToolDefinition[] = [
    {
        name: 'search',
        description: 'Search the user-owned cloud saves, phase names, notes, ROE, and map item labels. OpenAI-compatible search.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string' },
                limit: { type: 'number', default: 10 },
            },
            required: ['query'],
        },
    },
    {
        name: 'fetch',
        description: 'Fetch a result returned by search, or a direct ihl://cloud-saves resource URI. OpenAI-compatible fetch.',
        inputSchema: {
            type: 'object',
            properties: { id: { type: 'string' } },
            required: ['id'],
        },
    },
    {
        name: 'list_cloud_saves',
        description: 'List cloud save slots owned by the authenticated user.',
        inputSchema: { type: 'object', properties: {} },
    },
    {
        name: 'list_scenarios',
        description: 'List built-in training Scenario templates that can seed a cloud save.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string' },
                difficulty: stringEnumSchema(['BASIC', 'INTERMEDIATE', 'ADVANCED'] as const),
                legalFocus: { type: 'string' },
                limit: { type: 'number', default: 25 },
            },
        },
    },
    {
        name: 'read_cloud_save',
        description: 'Read a full cloud save scenario JSON payload, including phases, map items, ROE, notes, mission binder metadata, and MCP edit log.',
        inputSchema: {
            type: 'object',
            properties: {
                ...baseSlotProperties,
                includeSummary: { type: 'boolean', default: true },
            },
        },
    },
    {
        name: 'create_cloud_save',
        description: 'Create a new user-owned cloud save. Requires cloud:create scope.',
        inputSchema: {
            type: 'object',
            properties: {
                slotName: { type: 'string' },
                scenarioName: { type: 'string' },
                payload: { type: 'object', description: 'Optional full scenario payload. Defaults to an empty current-schema scenario.' },
            },
            required: ['slotName'],
        },
    },
    {
        name: 'create_cloud_save_from_scenario',
        description: 'Create a new cloud save from a built-in Scenario template. Requires cloud:create scope.',
        inputSchema: {
            type: 'object',
            properties: {
                scenarioId: { type: 'string', description: 'Scenario template id returned by list_scenarios.' },
                slotName: { type: 'string', description: 'Optional cloud-save slot name. Defaults to the Scenario title.' },
                scenarioName: { type: 'string', description: 'Optional internal scenario title. Defaults to the Scenario title.' },
            },
            required: ['scenarioId'],
        },
    },
    {
        name: 'rename_cloud_save',
        description: 'Rename a user-owned cloud save. Requires cloud:rename scope.',
        inputSchema: {
            type: 'object',
            properties: {
                slotId: { type: 'string' },
                slotName: { type: 'string' },
                expectedUpdatedAt: guardedProperties.expectedUpdatedAt,
            },
            required: ['slotId', 'slotName'],
        },
    },
    {
        name: 'delete_cloud_save',
        description: 'Delete a user-owned cloud save with optional updatedAt conflict protection. Requires cloud:delete scope.',
        inputSchema: {
            type: 'object',
            properties: {
                slotId: { type: 'string' },
                expectedUpdatedAt: guardedProperties.expectedUpdatedAt,
            },
            required: ['slotId'],
        },
    },
    {
        name: 'get_scenario_summary',
        description: 'Return a compact summary of a cloud scenario for planning larger edits.',
        inputSchema: { type: 'object', properties: baseSlotProperties },
    },
    {
        name: 'apply_scenario_commands',
        description: 'Apply a validated batch of raw ScenarioEditCommand objects to one phase. Requires scenario:write scope.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                commands: { type: 'array', items: { type: 'object' } },
                summary: { type: 'string' },
            },
            required: ['commands'],
        },
    },
    {
        name: 'deploy_unit',
        description: 'Place a unit on one cloud-save phase.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                faction: { type: 'string' },
                type: { type: 'string' },
                lat: { type: 'number' },
                lng: { type: 'number' },
                label: { type: 'string' },
                status: stringEnumSchema(UNIT_STATUS_VALUES),
                context: { type: 'string' },
                rangeMeters: { type: 'number' },
                rangePurpose: stringEnumSchema(RANGE_PURPOSE_VALUES),
            },
            required: ['faction', 'type', 'lat', 'lng'],
        },
    },
    {
        name: 'update_unit',
        description: 'Update unit status, label, context, or range data in one phase.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                id: { type: 'string' },
                label: { type: 'string' },
                status: stringEnumSchema(UNIT_STATUS_VALUES),
                context: { type: 'string' },
                rangeMeters: { type: 'number' },
                rangePurpose: stringEnumSchema(RANGE_PURPOSE_VALUES),
            },
            required: ['id'],
        },
    },
    {
        name: 'draw_tactical_arrow',
        description: 'Draw a movement, routed movement, or attack arrow in one phase.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                from_lat: { type: 'number' },
                from_lng: { type: 'number' },
                to_lat: { type: 'number' },
                to_lng: { type: 'number' },
                faction: { type: 'string' },
                type: stringEnumSchema(ARROW_TYPE_VALUES),
                color: { type: 'string' },
                description: { type: 'string' },
                munitionType: { type: 'string' },
                targetDescription: { type: 'string' },
                collateralEstimate: { type: 'string' },
                burstRadius: { type: 'number' },
                pathMode: stringEnumSchema(ARROW_PATH_MODE_VALUES),
                routeSnapMode: stringEnumSchema(ROUTE_SNAP_MODE_VALUES),
                waypoints: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            lat: { type: 'number' },
                            lng: { type: 'number' },
                        },
                        required: ['lat', 'lng'],
                    },
                },
            },
            required: ['from_lat', 'from_lng', 'to_lat', 'to_lng'],
        },
    },
    {
        name: 'define_zone',
        description: 'Add a circle, rectangle, or triangle zone to one phase.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                shape: stringEnumSchema(ZONE_SHAPE_VALUES),
                lat: { type: 'number' },
                lng: { type: 'number' },
                size_meters: { type: 'number' },
                color: { type: 'string' },
                label: { type: 'string' },
            },
            required: ['shape', 'lat', 'lng', 'size_meters', 'color'],
        },
    },
    {
        name: 'classify_building',
        description: 'Add an IHL building classification to one phase, including faction ownership/control, legal status, notes, footprint geometry, and height metadata.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                ...buildingJsonProperties,
            },
            required: ['lat', 'lng'],
        },
    },
    {
        name: 'create_building',
        description: 'Convenience alias for classify_building when the MCP agent is using the building tool to create a map building with faction, legal, and informational metadata.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                ...buildingJsonProperties,
            },
            required: ['lat', 'lng'],
        },
    },
    {
        name: 'update_building_classification',
        description: 'Update an existing phase building classification, including factual legal status, faction/control, observed use, protected function, notes, evidence, geometry, source, and height metadata. Does not use confidence scores.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                buildingId: { type: 'string' },
                ...buildingJsonProperties,
                dryRun: { type: 'boolean' },
            },
            required: ['buildingId'],
        },
    },
    {
        name: 'classify_existing_map_building',
        description: 'Classify a building already visible in the map data, using its source feature id, footprint geometry, and factual IHL metadata.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                ...buildingJsonProperties,
                sourceLayerId: { type: 'string' },
                properties: { type: 'object', description: 'Optional source feature properties for the MCP client response.' },
            },
        },
    },
    {
        name: 'batch_classify_buildings',
        description: 'Classify one or more buildings in one write: legal status, faction and control, observed use, evidence, and height. Each needs lat/lng or a footprint. Set sourceFeatureId when the building came from query_map_features_in_area. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                buildings: listOf(buildingFeatureInputObjectSchema),
                dryRun: { type: 'boolean' },
            },
            required: ['buildings'],
        },
    },
    {
        name: 'suggest_building_classifications',
        description: 'Read-only helper that suggests factual building status updates from current labels, notes, faction, and provenance. It returns reasons/evidence but never confidence scores.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                buildingIds: { type: 'array', items: { type: 'string' } },
                includeAlreadyClassified: { type: 'boolean', default: false },
                maxSuggestions: { type: 'number', default: 50 },
            },
        },
    },
    {
        name: 'query_map_features_in_area',
        description: 'Read scenario map features and optional client-supplied visible map features inside a bounding box. Useful before classifying buildings, routing, or editing dense areas.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                bbox: { type: 'object', properties: { north: { type: 'number' }, south: { type: 'number' }, east: { type: 'number' }, west: { type: 'number' } }, required: ['north', 'south', 'east', 'west'] },
                itemTypes: { type: 'array', items: stringEnumSchema(SCENARIO_MAP_ITEM_TYPE_VALUES) },
                includeGeometry: { type: 'boolean' },
                includeMapFeatures: { type: 'boolean' },
                mapFeatures: { type: 'array', items: { type: 'object' } },
                limit: { type: 'number', default: 250 },
            },
            required: ['bbox'],
        },
    },
    {
        name: 'import_geojson_layer',
        description: 'Import a GeoJSON FeatureCollection into scenario items and place them on a persisted external-vector layer. Points become annotations/units, lines become drawings, and polygons become buildings or zones based on properties.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                layerId: { type: 'string' },
                layerLabel: { type: 'string' },
                mode: stringEnumSchema(GEOJSON_IMPORT_MODE_VALUES),
                featureCollection: { type: 'object' },
                defaultFaction: { type: 'string' },
                defaultColor: { type: 'string' },
                defaultLegalStatus: stringEnumSchema(BUILDING_LEGAL_STATUS_VALUES),
                visible: { type: 'boolean' },
                locked: { type: 'boolean' },
                opacity: { type: 'number' },
                dryRun: { type: 'boolean' },
            },
            required: ['featureCollection'],
        },
    },
    {
        name: 'export_geojson_layer',
        description: 'Export a phase, layer, item types, or selected item ids as a GeoJSON FeatureCollection without mutating the cloud save.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                layerId: { type: 'string' },
                itemTypes: { type: 'array', items: stringEnumSchema(SCENARIO_MAP_ITEM_TYPE_VALUES) },
                itemIds: { type: 'array', items: { type: 'string' } },
                includeLayerMetadata: { type: 'boolean' },
            },
        },
    },
    {
        name: 'move_map_camera',
        description: 'Persist camera position on a phase, including zoom, bearing, and tilt/pitch.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                lat: { type: 'number' },
                lng: { type: 'number' },
                zoom: { type: 'number' },
                bearing: { type: 'number' },
                pitch: { type: 'number' },
            },
            required: ['lat', 'lng'],
        },
    },
    {
        name: 'create_new_phase',
        description: 'Add a phase after the last one. copy_current copies the phase given by phaseId or phaseIndex (the first one if neither is given); items keep their ids so that phases can be compared.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                copy_current: { type: 'boolean' },
                name: { type: 'string' },
            },
        },
    },
    {
        name: 'generate_complex_scenario',
        description: 'Replace the cloud scenario with a full multi-phase scenario. Prefer a compact teaching model with 3-5 phases, one IHL friction point per phase, and optional qualityModel map constraints for AO/land/water plausibility.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                title: { type: 'string' },
                qualityModel: scenarioQualityModelJsonSchema,
                phases: {
                    type: 'array',
                    items: {
                        type: 'object',
                        description: 'Use top-level fields only: name, notes, operationalNotes, roe, environment, learningObjectives, units, zones, buildings, arrows, decisionPoints, injects, and missionBinderDocuments. Do not nest phases[].state.',
                    },
                },
                dryRun: { type: 'boolean' },
            },
            required: ['phases'],
        },
    },
    {
        name: 'manage_faction',
        description: 'Add, update, or remove a faction in the saved scenario file.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                action: stringEnumSchema(FACTION_ACTION_VALUES),
                id: { type: 'string' },
                label: { type: 'string' },
                color: { type: 'string' },
                context: { type: 'string' },
                includeFull: { type: 'boolean', default: false },
            },
            required: ['action', 'id'],
        },
    },
    {
        name: 'manage_unit_definition',
        description: 'Add or remove a unit definition in the saved scenario file.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                action: stringEnumSchema(UNIT_DEFINITION_ACTION_VALUES),
                id: { type: 'string' },
                label: { type: 'string' },
                symbol: { type: 'string' },
                type: stringEnumSchema(UNIT_DEFINITION_TYPE_VALUES),
                capabilities: { type: 'array', items: { type: 'string' } },
                includeFull: { type: 'boolean', default: false },
            },
            required: ['action', 'id'],
        },
    },
    {
        name: 'manage_unit_template',
        description: 'Add, update, or delete an advanced unit template in the global unit list or a faction unit generator library. Supports SIDC, CustomSymbol, milsymbolOptions, categoryId, default labels, capabilities, and context.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                action: stringEnumSchema(UNIT_LIBRARY_ACTION_VALUES),
                factionId: { type: 'string', description: 'When supplied, edit this faction unit library. When omitted, edit the global legacy unitDefinitions list.' },
                id: { type: 'string', description: 'Unit id for DELETE. For UPSERT use unit.id.' },
                unit: unitDefinitionJsonSchema,
                includeFull: { type: 'boolean', default: false },
            },
            required: ['action'],
        },
    },
    {
        name: 'manage_unit_category',
        description: 'Add, update, or delete a category in one faction unit generator library.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                action: stringEnumSchema(UNIT_CATEGORY_ACTION_VALUES),
                factionId: { type: 'string' },
                id: { type: 'string', description: 'Category id for DELETE. For UPSERT use category.id.' },
                category: {
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        label: { type: 'string' },
                        order: { type: 'number' },
                        isDefault: { type: 'boolean' },
                    },
                    required: ['id'],
                },
                includeFull: { type: 'boolean', default: false },
            },
            required: ['action', 'factionId'],
        },
    },
    {
        name: 'manage_unit_library_import',
        description: 'Import or replace advanced unit generator libraries for one or more factions, including categories, SIDC/custom symbols, milsymbol options, default labels, capabilities, and context.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                mode: stringEnumSchema(UNIT_LIBRARY_IMPORT_MODE_VALUES),
                factionId: { type: 'string', description: 'Target faction when importing a single library.' },
                units: { type: 'array', items: unitDefinitionJsonSchema },
                categories: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            id: { type: 'string' },
                            label: { type: 'string' },
                            order: { type: 'number' },
                            isDefault: { type: 'boolean' },
                        },
                        required: ['id'],
                    },
                },
                libraries: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            factionId: { type: 'string' },
                            units: { type: 'array', items: unitDefinitionJsonSchema },
                            categories: { type: 'array', items: { type: 'object' } },
                        },
                        required: ['factionId'],
                    },
                },
                includeFull: { type: 'boolean', default: false },
                dryRun: { type: 'boolean' },
            },
        },
    },
    {
        name: 'read_display_settings',
        description: 'Read persisted display, map style, mapboard, terrain/building, grid, and panel visibility settings for a cloud save.',
        inputSchema: { type: 'object', properties: baseSlotProperties },
    },
    {
        name: 'update_display_settings',
        description: 'Update persisted display settings, map style, map engine, terrain/building/globe/sky toggles, grid settings, symbol standard, UI theme, and panel visibility.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                settings: {
                    type: 'object',
                    properties: displaySettingsJsonProperties,
                },
                viewSettings: {
                    type: 'object',
                    properties: viewSettingsJsonProperties,
                },
                dryRun: { type: 'boolean' },
            },
        },
    },
    {
        name: 'update_intelligence',
        description: 'Update strategic notes, operational notes, or ROE in one phase.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                category: stringEnumSchema(INTELLIGENCE_CATEGORY_VALUES),
                content: { type: 'string' },
            },
            required: ['category', 'content'],
        },
    },
    {
        name: 'update_environment',
        description: 'Update battlefield environment settings in one phase.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                time: { type: 'string' },
                weather: stringEnumSchema(WEATHER_VALUES),
                windSpeed: { type: 'number' },
                visibility: { type: 'number' },
                civilianPattern: stringEnumSchema(CIVILIAN_PATTERN_VALUES),
                civilianDensity: stringEnumSchema(CIVILIAN_DENSITY_VALUES),
                terrain: stringEnumSchema(SCENARIO_TERRAIN_VALUES),
                difficulty: stringEnumSchema(SCENARIO_DIFFICULTY_VALUES),
                trainingObjectives: { type: 'array', items: { type: 'string' } },
            },
        },
    },
    {
        name: 'manage_battlefield_settings',
        description: 'Update phase battlefield settings and context in one write: time, weather, terrain, difficulty, visibility, wind, civilian pattern/density, training objectives, notes, operational notes, and ROE.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                ...battlefieldSettingsJsonProperties,
                dryRun: { type: 'boolean' },
            },
        },
    },
];

MCP_TOOL_DEFINITIONS.push(
    {
        name: 'get_schema_capabilities',
        description: 'Describe the MCP schema contract, tool groups, strict phase format, and Chat/Create/Learn mode boundaries.',
        inputSchema: { type: 'object', properties: {} },
    },
    {
        name: 'validate_scenario_payload',
        description: 'Validate a scenario file or generate_complex_scenario payload before writing. Returns structured errors without mutating a slot.',
        inputSchema: {
            type: 'object',
            properties: {
                payloadType: { type: 'string', enum: ['SCENARIO_FILE', 'GENERATE_COMPLEX_SCENARIO'], default: 'SCENARIO_FILE' },
                payload: { type: 'object' },
            },
            required: ['payload'],
        },
    },
    {
        name: 'read_phase',
        description: 'Read one phase from a cloud save, including full phase state.',
        inputSchema: { type: 'object', properties: phaseTargetProperties },
    },
    {
        name: 'get_live_session_capabilities',
        description: 'Describe live browser/session control actions that can be broadcast to an open app for the same cloud save.',
        inputSchema: { type: 'object', properties: {} },
    },
    {
        name: 'send_live_session_action',
        description: 'Broadcast a live browser/session action to an open app, such as camera, selection, active panel, advisor, presenter mode, phase, or poll control.',
        inputSchema: {
            type: 'object',
            properties: {
                ...baseSlotProperties,
                action: {
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        type: stringEnumSchema(LIVE_SESSION_ACTION_VALUES),
                        summary: { type: 'string' },
                        phaseId: { type: 'string' },
                        payload: { type: 'object' },
                    },
                    required: ['type'],
                },
            },
            required: ['action'],
        },
    },
    {
        name: 'open_in_app_deeplink',
        description: 'Return an app URL and identifiers for opening the same cloud save and phase in the browser UI.',
        inputSchema: { type: 'object', properties: phaseTargetProperties },
    },
    {
        name: 'scenario_diff',
        description: 'Compare two phases and return compact count, text, environment, and item-id differences without mutating the slot.',
        inputSchema: {
            type: 'object',
            properties: {
                ...baseSlotProperties,
                fromPhaseId: { type: 'string' },
                fromPhaseIndex: { type: 'number' },
                toPhaseId: { type: 'string' },
                toPhaseIndex: { type: 'number' },
            },
        },
    },
    {
        name: 'duplicate_phase_items',
        description: 'Copy units, arrows, zones, and building classifications from one phase to another with fresh ids.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                fromPhaseId: { type: 'string' },
                fromPhaseIndex: { type: 'number' },
                toPhaseId: { type: 'string' },
                toPhaseIndex: { type: 'number' },
                itemTypes: { type: 'array', items: { type: 'string', enum: ['units', 'arrows', 'zones', 'buildings'] } },
                dryRun: { type: 'boolean' },
            },
        },
    },
    {
        name: 'undo_last_mcp_edit',
        description: 'Undo the latest MCP edit, whatever tool made it. Call it again to go further back. If the scenario was changed elsewhere since, nothing is changed and the error lists the edits that can still be undone with editId.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                editId: { type: 'string' },
            },
        },
    },
    {
        name: 'read_phase_items',
        description: 'Read selected item collections from one phase, such as units, arrows, buildings, decision points, injects, or mission binder documents.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                itemTypes: {
                    type: 'array',
                    items: stringEnumSchema(READ_PHASE_ITEM_TYPES),
                    description: 'Optional item collection names to include. Defaults to all supported phase item collections.',
                },
            },
        },
    },
    {
        name: 'search_scenario',
        description: 'Search within one scenario across phase names, notes, ROE, units, arrows, zones, buildings, decisions, injects, and binder document names.',
        inputSchema: {
            type: 'object',
            properties: {
                ...baseSlotProperties,
                query: { type: 'string' },
                limit: { type: 'number', default: 25 },
            },
            required: ['query'],
        },
    },
    {
        name: 'get_decision_points',
        description: 'Return scenario decision points and injects in Learn-ready order.',
        inputSchema: { type: 'object', properties: phaseTargetProperties },
    },
    {
        name: 'get_building_status_summary',
        description: 'Summarize building classifications by legal status, control status, military use, and protected status.',
        inputSchema: { type: 'object', properties: phaseTargetProperties },
    },
    {
        name: 'get_attack_risk_summary',
        description: 'Summarize attack arrows, blast radii, and the classified buildings and zones they reach.',
        inputSchema: { type: 'object', properties: phaseTargetProperties },
    },
    {
        name: 'update_phase',
        description: 'Update phase metadata, notes, ROE, environment, or camera center. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                name: { type: 'string' },
                notes: { type: 'string' },
                operationalNotes: { type: 'string' },
                roe: { type: 'string' },
                environment: { type: 'object' },
                camera: { type: 'object' },
                dryRun: { type: 'boolean' },
            },
        },
    },
    {
        name: 'add_units',
        description: 'Place one or more units on a phase in one write. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                units: listOf(phaseUnitSchema),
                dryRun: { type: 'boolean' },
            },
            required: ['units'],
        },
    },
    {
        name: 'add_arrows',
        description: 'Draw one or more movement, routed movement, or attack arrows on a phase in one write. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                arrows: listOf(phaseArrowSchema),
                dryRun: { type: 'boolean' },
            },
            required: ['arrows'],
        },
    },
    {
        name: 'add_zones',
        description: 'Add one or more circle, rectangle, or triangle zones to a phase in one write. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                zones: listOf(phaseZoneSchema),
                dryRun: { type: 'boolean' },
            },
            required: ['zones'],
        },
    },
    {
        name: 'add_building_classifications',
        description: 'Add multiple building classifications to a phase in one conflict-guarded write. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                buildings: listOf(buildingFeatureInputObjectSchema),
                dryRun: { type: 'boolean' },
            },
            required: ['buildings'],
        },
    },
    {
        name: 'add_decision_points',
        description: 'Add Learn-mode decision points with multiple-choice options and legal assessments.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                decisionPoints: listOf(decisionPointSchema),
                dryRun: { type: 'boolean' },
            },
            required: ['decisionPoints'],
        },
    },
    {
        name: 'add_injects',
        description: 'Add Learn-mode injects such as civilians, ROE changes, CASEVAC, enemy action, or communications.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                injects: listOf(scenarioInjectSchema),
                dryRun: { type: 'boolean' },
            },
            required: ['injects'],
        },
    },
    {
        name: 'create_route_plan',
        description: 'Create an editable routed movement plan from multiple waypoints. Can store one routed arrow or split the route into leg arrows.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                waypoints: { type: 'array', items: positionJsonSchema },
                faction: { type: 'string' },
                label: { type: 'string' },
                description: { type: 'string' },
                color: { type: 'string' },
                routeSnapMode: stringEnumSchema(ROUTE_SNAP_MODE_VALUES),
                splitIntoLegs: { type: 'boolean' },
                sourceUnitId: { type: 'string' },
                targetUnitId: { type: 'string' },
                dryRun: { type: 'boolean' },
            },
            required: ['waypoints'],
        },
    },
    {
        name: 'route_recalculate',
        description: 'Recalculate existing routed movement arrows after waypoints, snap mode, or map context changes. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                arrowIds: { type: 'array', items: { type: 'string' } },
                routeSnapMode: stringEnumSchema(ROUTE_SNAP_MODE_VALUES),
                dryRun: { type: 'boolean' },
            },
        },
    },
    {
        name: 'manage_scenario_objectives',
        description: 'Create, replace, or delete phase learning objectives, decision points, and injects for Scenario/Learn workflows.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                action: stringEnumSchema(SCENARIO_OBJECTIVE_ACTION_VALUES),
                learningObjectives: { type: 'array', items: { type: 'string' } },
                decisionPoints: listOf(decisionPointSchema),
                injects: listOf(scenarioInjectSchema),
                decisionPointIds: { type: 'array', items: { type: 'string' } },
                injectIds: { type: 'array', items: { type: 'string' } },
                clearLearningObjectives: { type: 'boolean' },
                dryRun: { type: 'boolean' },
            },
        },
    },
    {
        name: 'bulk_transform_map_items',
        description: 'Move, duplicate, delete, or resnap many map items selected by explicit ids or bounding box. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                action: stringEnumSchema(BULK_TRANSFORM_ACTION_VALUES),
                items: { type: 'array', items: { type: 'object' } },
                itemTypes: { type: 'array', items: stringEnumSchema(SCENARIO_MAP_ITEM_TYPE_VALUES) },
                bbox: { type: 'object' },
                dxMeters: { type: 'number' },
                dyMeters: { type: 'number' },
                duplicateSuffix: { type: 'string' },
                snapOrigin: positionJsonSchema,
                gridSizeMeters: { type: 'number' },
                dryRun: { type: 'boolean' },
            },
            required: ['action'],
        },
    },
    {
        name: 'add_mission_binder_documents',
        description: 'Attach base64 mission binder documents to a phase for later analysis and learning debriefs.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                documents: listOf(missionBinderDocumentInputSchema),
                dryRun: { type: 'boolean' },
            },
            required: ['documents'],
        },
    },
    {
        name: 'manage_mission_binder',
        description: 'Upsert, replace, tag, delete, or summarize mission binder documents with metadata such as kind, tags, summary, and source.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                action: stringEnumSchema(MISSION_BINDER_ACTION_VALUES),
                documents: listOf(managedMissionBinderDocumentInputSchema),
                documentNames: { type: 'array', items: { type: 'string' } },
                tags: { type: 'array', items: { type: 'string' } },
                kind: stringEnumSchema(MISSION_BINDER_KIND_VALUES),
                summary: { type: 'string' },
                source: { type: 'string' },
                includeData: { type: 'boolean' },
                dryRun: { type: 'boolean' },
            },
            required: ['action'],
        },
    },
    {
        name: 'set_phase_environment',
        description: 'Set phase weather, time, civilian pattern, or civilian density. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                time: { type: 'string' },
                weather: stringEnumSchema(WEATHER_VALUES),
                windSpeed: { type: 'number' },
                visibility: { type: 'number' },
                civilianPattern: stringEnumSchema(CIVILIAN_PATTERN_VALUES),
                civilianDensity: stringEnumSchema(CIVILIAN_DENSITY_VALUES),
                terrain: stringEnumSchema(SCENARIO_TERRAIN_VALUES),
                difficulty: stringEnumSchema(SCENARIO_DIFFICULTY_VALUES),
                trainingObjectives: { type: 'array', items: { type: 'string' } },
                dryRun: { type: 'boolean' },
            },
        },
    },
    {
        name: 'set_phase_notes_roe',
        description: 'Set phase notes, operational notes, and/or ROE without touching map items. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                notes: { type: 'string' },
                operationalNotes: { type: 'string' },
                roe: { type: 'string' },
                dryRun: { type: 'boolean' },
            },
        },
    },
    {
        name: 'set_camera',
        description: 'Set the scenario camera for a phase, including zoom, bearing, and tilt/pitch. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                lat: { type: 'number' },
                lng: { type: 'number' },
                zoom: { type: 'number' },
                bearing: { type: 'number' },
                pitch: { type: 'number' },
                dryRun: { type: 'boolean' },
            },
            required: ['lat', 'lng'],
        },
    },
    {
        name: 'add_annotations',
        description: 'Add text annotations to a phase in one conflict-guarded write. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                annotations: listOf(annotationInputSchema),
                dryRun: { type: 'boolean' },
            },
            required: ['annotations'],
        },
    },
    {
        name: 'add_rulers',
        description: 'Add measurement rulers to a phase in one conflict-guarded write. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                rulers: listOf(rulerInputSchema),
                dryRun: { type: 'boolean' },
            },
            required: ['rulers'],
        },
    },
    {
        name: 'add_drawings',
        description: 'Add freehand drawings to a phase in one conflict-guarded write. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                drawings: listOf(drawingInputSchema),
                dryRun: { type: 'boolean' },
            },
            required: ['drawings'],
        },
    },
    {
        name: 'add_map_images',
        description: 'Add map image overlays to a phase in one conflict-guarded write. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                images: listOf(mapImageInputSchema),
                dryRun: { type: 'boolean' },
            },
            required: ['images'],
        },
    },
    {
        name: 'update_map_item',
        description: 'Patch any persisted map item type: UNIT, ARROW, RULER, IMAGE, ZONE, BUILDING, DRAWING, or ANNOTATION. Move a unit, zone or annotation with patch {"lat": …, "lng": …}. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                itemType: stringEnumSchema(SCENARIO_MAP_ITEM_TYPE_VALUES),
                itemId: { type: 'string' },
                patch: { type: 'object', description: 'Fields to change, named as in read_phase_items. Arrows and rulers have from and to: {"lat": …, "lng": …}.' },
                dryRun: { type: 'boolean' },
            },
            required: ['itemType', 'itemId', 'patch'],
        },
    },
    {
        name: 'delete_phase_items',
        description: 'Delete one or more persisted map items from a phase. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                itemType: stringEnumSchema(SCENARIO_MAP_ITEM_TYPE_VALUES),
                itemIds: { type: 'array', items: { type: 'string' } },
                dryRun: { type: 'boolean' },
            },
            required: ['itemType', 'itemIds'],
        },
    },
    {
        name: 'reorder_phase_item',
        description: 'Move one persisted map item to another index within its phase collection. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                itemType: stringEnumSchema(SCENARIO_MAP_ITEM_TYPE_VALUES),
                itemId: { type: 'string' },
                toIndex: { type: 'number' },
                dryRun: { type: 'boolean' },
            },
            required: ['itemType', 'itemId', 'toIndex'],
        },
    },
    {
        name: 'manage_layer',
        description: 'Upsert, patch, delete, or reorder a persisted scenario layer for one phase. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                action: { type: 'string', enum: ['UPSERT', 'UPDATE', 'DELETE', 'REORDER'] },
                layer: { type: 'object' },
                layerId: { type: 'string' },
                patch: { type: 'object' },
                mode: { type: 'string', enum: ['keep-items', 'delete-items'] },
                toIndex: { type: 'number' },
                dryRun: { type: 'boolean' },
            },
            required: ['action'],
        },
    },
    {
        name: 'read_presenter_settings',
        description: 'Read persisted presenter settings, AI control settings, teams, polls, viewer permissions, chat, cursor, and location settings for a cloud save.',
        inputSchema: { type: 'object', properties: baseSlotProperties },
    },
    {
        name: 'upsert_poll',
        description: 'Create or replace a presenter poll/quiz in persisted presenter settings. Optionally mark it active. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                poll: { type: 'object' },
                setActive: { type: 'boolean' },
                dryRun: { type: 'boolean' },
            },
            required: ['poll'],
        },
    },
    {
        name: 'delete_poll',
        description: 'Delete a presenter poll/quiz from persisted presenter settings. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                pollId: { type: 'string' },
                dryRun: { type: 'boolean' },
            },
            required: ['pollId'],
        },
    },
    {
        name: 'manage_team',
        description: 'Upsert/delete presenter teams or add/remove viewers from a team in persisted presenter settings. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                action: stringEnumSchema(TEAM_ACTION_VALUES),
                teamId: { type: 'string' },
                name: { type: 'string' },
                color: { type: 'string' },
                viewerId: { type: 'string' },
                dryRun: { type: 'boolean' },
            },
            required: ['action'],
        },
    },
    {
        name: 'manage_presenter_session',
        description: 'Start, stop, or configure presenter mode, audience view settings, viewer permissions, and active polls, with optional live broadcast to an open browser session.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                action: stringEnumSchema(PRESENTER_SESSION_ACTION_VALUES),
                mode: { type: 'string' },
                viewSettings: { type: 'object' },
                viewerPermissions: { type: 'object' },
                pollId: { type: 'string' },
                broadcast: { type: 'boolean' },
                dryRun: { type: 'boolean' },
            },
            required: ['action'],
        },
    },
    {
        name: 'update_viewer_permissions',
        description: 'Patch persisted audience viewer permissions such as measure, annotations, map edits, and view changes. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                permissions: { type: 'object' },
                dryRun: { type: 'boolean' },
            },
            required: ['permissions'],
        },
    },
    {
        name: 'update_ai_control_settings',
        description: 'Patch persisted MCP/AI control settings for permission mode, teacher persona, learner access, and learner activity log visibility. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                permissionMode: stringEnumSchema(AI_PERMISSION_MODE_VALUES),
                teacherPersona: stringEnumSchema(AI_TEACHER_PERSONA_VALUES),
                learnerAccessMode: stringEnumSchema(LEARNER_AI_ACCESS_VALUES),
                showLearnerActivityLog: { type: 'boolean' },
                dryRun: { type: 'boolean' },
            },
        },
    },
    {
        name: 'create_poll_or_quiz_from_objectives',
        description: 'Generate a presenter poll or quiz from phase learning objectives and decision points, then optionally activate it.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                type: stringEnumSchema(POLL_TYPE_VALUES),
                objectiveIndexes: { type: 'array', items: { type: 'number' } },
                questionCount: { type: 'number', default: 3 },
                setActive: { type: 'boolean' },
                titlePrefix: { type: 'string' },
                dryRun: { type: 'boolean' },
            },
        },
    },
    {
        name: 'read_scenario_timeline',
        description: 'Read the persisted scenario timeline and clock/event settings for a cloud save.',
        inputSchema: { type: 'object', properties: baseSlotProperties },
    },
    {
        name: 'update_scenario_timeline',
        description: 'Replace or reset the persisted scenario timeline. The payload is normalized before saving. Supports dryRun for preview.',
        inputSchema: {
            type: 'object',
            properties: {
                ...guardedProperties,
                timeline: { type: 'object' },
                resetToDefault: { type: 'boolean' },
                dryRun: { type: 'boolean' },
            },
        },
    },
    {
        name: 'export_cloud_save',
        description: 'Return a scenario export payload using the same selective export options as the app UI. Does not mutate the cloud save.',
        inputSchema: {
            type: 'object',
            properties: {
                ...baseSlotProperties,
                options: { type: 'object' },
            },
        },
    },
    {
        name: 'create_after_action_review',
        description: 'Create a read-only after-action review packet from phase objectives, decisions, injects, strike risks, building classifications, ROE, and optional document metadata.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                includeGeojson: { type: 'boolean' },
                includeDocuments: { type: 'boolean' },
            },
        },
    },
    {
        name: 'scenario_consistency_check',
        description: 'Validate one phase (the first unless phaseId or phaseIndex is given; scenario_quality_check covers all) for orphan ids, invalid references, missing objectives/ROE, unclassified strike-area buildings, and incomplete metadata.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                includeWarnings: { type: 'boolean' },
                includeSuggestions: { type: 'boolean' },
            },
        },
    },
    {
        name: 'scenario_quality_check',
        description: 'Evaluate scenario authoring quality for compact IHL teaching design, phase focus, map clutter, spatial spread, and optional AO/land/water placement constraints.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                scope: { type: 'string', enum: ['ALL_PHASES', 'CURRENT_PHASE'], default: 'ALL_PHASES' },
                includeInfo: { type: 'boolean' },
                qualityModel: scenarioQualityModelJsonSchema,
            },
        },
    },
    {
        name: 'list_mcp_edits',
        description: 'Read recent persisted MCP edit log entries from a cloud save.',
        inputSchema: {
            type: 'object',
            properties: {
                ...baseSlotProperties,
                limit: { type: 'number', default: 50 },
            },
        },
    },
    {
        name: 'start_learn_session',
        description: 'Build a Learn-only guided session from scenario decision points, injects, or phase facts. Does not mutate the scenario. The options include their legalAssessment: do not show it to the learner before they have chosen.',
        inputSchema: { type: 'object', properties: { ...phaseTargetProperties, currentCardIndex: { type: 'number' } } },
    },
    {
        name: 'get_next_question',
        description: 'Return the Learn-only card after currentCardIndex, or the first one without it. Does not mutate the scenario. The options include their legalAssessment: do not show it to the learner before they have chosen.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                currentCardIndex: { type: 'number' },
            },
        },
    },
    {
        name: 'record_multiple_choice_answer',
        description: 'Record a selected option for a scenario decision point and return a legal debrief.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                decisionPointId: { type: 'string' },
                optionId: { type: 'string' },
            },
            required: ['decisionPointId', 'optionId'],
        },
    },
    {
        name: 'record_open_answer',
        description: 'Debrief a free-text learner answer against IHL principles without changing the scenario.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                cardId: { type: 'string' },
                question: { type: 'string' },
                answer: { type: 'string' },
            },
            required: ['answer'],
        },
    },
    {
        name: 'score_or_debrief_answer',
        description: 'Debrief a multiple-choice option by its legal assessment (score 0 unlawful to 4 lawful), or check which IHL topics a free-text answer mentions. It cannot judge free text: do that yourself.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                decisionPointId: { type: 'string' },
                optionId: { type: 'string' },
                question: { type: 'string' },
                answer: { type: 'string' },
            },
        },
    },
    {
        name: 'advance_inject',
        description: 'Return the next Learn inject after an inject id or index. Does not mutate the scenario.',
        inputSchema: {
            type: 'object',
            properties: {
                ...phaseTargetProperties,
                afterInjectId: { type: 'string' },
                injectIndex: { type: 'number' },
            },
        },
    },
    {
        name: 'summarize_learner_performance',
        description: 'Summarize selected Learn decision outcomes in a phase and identify principle-level strengths and gaps.',
        inputSchema: { type: 'object', properties: phaseTargetProperties },
    },
);

function getToolScopeRequirements(toolName: string): readonly McpScope[] {
    return TOOL_SCOPE_REQUIREMENTS[toolName] ?? (SCENARIO_WRITE_TOOL_NAMES.has(toolName) ? WRITE_SCOPES : []);
}

export function filterMcpToolsForScopes(
    tools: readonly McpToolDefinition[],
    scopes: readonly McpScope[],
): McpToolDefinition[] {
    const allowedScopes = new Set(scopes);
    return tools.filter((tool) => getToolScopeRequirements(tool.name).every((scope) => allowedScopes.has(scope)));
}

/** Tools that act on an app window that is open right now, which needs the hosted service. */
const LIVE_APP_TOOLS = new Set(['get_live_session_capabilities', 'send_live_session_action', 'open_in_app_deeplink']);

/**
 * Earlier tools that another tool fully covers. Agents choose better from a
 * shorter list, so these are no longer listed, but calls to them still work.
 */
export const SUPERSEDED_TOOLS: Record<string, string> = {
    deploy_unit: 'add_units',
    draw_tactical_arrow: 'add_arrows',
    define_zone: 'add_zones',
    classify_building: 'batch_classify_buildings',
    create_building: 'batch_classify_buildings',
    classify_existing_map_building: 'batch_classify_buildings',
    add_building_classifications: 'batch_classify_buildings',
    move_map_camera: 'set_camera',
    update_environment: 'manage_battlefield_settings',
    set_phase_environment: 'manage_battlefield_settings',
    update_intelligence: 'manage_battlefield_settings',
    set_phase_notes_roe: 'manage_battlefield_settings',
    add_mission_binder_documents: 'manage_mission_binder',
    manage_unit_definition: 'manage_unit_template',
    record_open_answer: 'score_or_debrief_answer',
};

export function listMcpTools(context: McpToolContext): McpToolDefinition[] {
    const tools = filterMcpToolsForScopes(MCP_TOOL_DEFINITIONS, context.session.scopes)
        .filter((tool) => !(tool.name in SUPERSEDED_TOOLS));
    return context.supabase ? tools : tools.filter((tool) => !LIVE_APP_TOOLS.has(tool.name));
}

/** Tells the agent which argument is wrong instead of handing it a schema dump. */
function describeToolError(name: string, error: unknown): string {
    if (error instanceof z.ZodError) {
        const problems = error.issues.slice(0, 8).map((issue) => `- ${issue.path.join('.') || 'arguments'}: ${issue.message}`);
        const more = error.issues.length > 8 ? `\n- and ${error.issues.length - 8} more` : '';
        return `Invalid arguments for ${name}:\n${problems.join('\n')}${more}`;
    }
    return error instanceof Error ? error.message : String(error);
}

export async function callMcpTool(context: McpToolContext, name: string, rawArgs: unknown): Promise<McpToolResult> {
    const startedAt = Date.now();
    let slotId: string | undefined;
    let phaseId: string | undefined;

    try {
        if (!context.supabase && LIVE_APP_TOOLS.has(name)) {
            throw new Error(`${name} needs the hosted service. Locally, open the scenario file in the app with File > Import.`);
        }
        const definition = MCP_TOOL_DEFINITIONS.find((tool) => tool.name === name);
        const unknownFields = findUnknownFields(definition?.inputSchema, rawArgs).slice(0, 8);
        if (unknownFields.length) {
            throw new Error(describeUnknownFields(name, unknownFields));
        }
        const result = await dispatchTool(context, name, rawArgs, (details) => {
            slotId = details.slotId ?? slotId;
            phaseId = details.phaseId ?? phaseId;
        });
        await auditTool(context, {
            toolName: name,
            slotId,
            phaseId,
            status: 'ok',
            latencyMs: Date.now() - startedAt,
            metadata: { result: summarizeAuditResult(result.structuredContent) },
        });
        return result;
    } catch (error) {
        await auditTool(context, {
            toolName: name,
            slotId,
            phaseId,
            status: error instanceof CloudConflictError ? 'conflict' : 'error',
            latencyMs: Date.now() - startedAt,
            metadata: { error: error instanceof Error ? error.message : String(error) },
        });
        return {
            isError: true,
            content: [{ type: 'text', text: describeToolError(name, error) }],
        };
    }
}

async function dispatchTool(
    context: McpToolContext,
    name: string,
    rawArgs: unknown,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    switch (name) {
        case 'search':
            return searchCloudSaves(context, searchSchema.parse(rawArgs ?? {}));
        case 'fetch':
            return fetchResource(context, fetchSchema.parse(rawArgs ?? {}));
        case 'list_cloud_saves':
            requireScopes(context.session, ['scenario:read']);
            return jsonResult({ cloudSaves: await context.repository.listSlots(context.session.userId) });
        case 'list_scenarios':
            requireScopes(context.session, ['scenario:read']);
            return listScenarios(listScenariosSchema.parse(rawArgs ?? {}));
        case 'read_cloud_save': {
            requireScopes(context.session, ['scenario:read']);
            const args = readCloudSaveSchema.parse(rawArgs ?? {});
            const slot = await context.repository.resolveSlot(context.session.userId, args);
            noteTarget({ slotId: slot.id });
            const file = withoutUndoData(parseCloudScenarioPayload(slot.payload));
            return jsonResult({
                slot: summarizeSlot(slot),
                scenario: args.includeSummary === false ? file : {
                    summary: summarizeScenario(file),
                    scenario: file,
                },
            });
        }
        case 'create_cloud_save':
            return createCloudSave(context, createCloudSaveSchema.parse(rawArgs ?? {}), noteTarget);
        case 'create_cloud_save_from_scenario':
            return createCloudSaveFromScenario(context, createCloudSaveFromScenarioSchema.parse(rawArgs ?? {}), noteTarget);
        case 'rename_cloud_save':
            return renameCloudSave(context, renameCloudSaveSchema.parse(rawArgs ?? {}), noteTarget);
        case 'delete_cloud_save':
            return deleteCloudSave(context, deleteCloudSaveSchema.parse(rawArgs ?? {}), noteTarget);
        case 'get_scenario_summary': {
            requireScopes(context.session, ['scenario:read']);
            const args = slotTargetSchema.parse(rawArgs ?? {});
            const slot = await context.repository.resolveSlot(context.session.userId, args);
            noteTarget({ slotId: slot.id });
            return jsonResult({ slot: summarizeSlot(slot), summary: summarizeScenario(parseCloudScenarioPayload(slot.payload)) });
        }
        case 'read_display_settings':
            return readDisplaySettings(context, readDisplaySettingsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'update_display_settings':
            return updateDisplaySettings(context, updateDisplaySettingsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'get_schema_capabilities':
            return getSchemaCapabilities(context);
        case 'validate_scenario_payload':
            return validateScenarioPayload(validateScenarioPayloadSchema.parse(rawArgs ?? {}));
        case 'read_phase':
            return readPhase(context, readPhaseSchema.parse(rawArgs ?? {}), noteTarget);
        case 'get_live_session_capabilities':
            return getLiveSessionCapabilities();
        case 'send_live_session_action':
            return sendLiveSessionAction(context, sendLiveSessionActionSchema.parse(rawArgs ?? {}), noteTarget);
        case 'open_in_app_deeplink':
            return openInAppDeeplink(context, openInAppDeeplinkSchema.parse(rawArgs ?? {}), noteTarget);
        case 'scenario_diff':
            return scenarioDiff(context, scenarioDiffSchema.parse(rawArgs ?? {}), noteTarget);
        case 'duplicate_phase_items':
            return duplicatePhaseItems(context, duplicatePhaseItemsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'undo_last_mcp_edit':
            return undoLastMcpEdit(context, undoLastMcpEditSchema.parse(rawArgs ?? {}), noteTarget);
        case 'read_phase_items':
            return readPhaseItems(context, readPhaseItemsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'search_scenario':
            return searchScenario(context, searchScenarioSchema.parse(rawArgs ?? {}), noteTarget);
        case 'get_decision_points':
            return getDecisionPoints(context, readPhaseSchema.parse(rawArgs ?? {}), noteTarget);
        case 'get_building_status_summary':
            return getBuildingStatusSummary(context, readPhaseSchema.parse(rawArgs ?? {}), noteTarget);
        case 'suggest_building_classifications':
            return suggestBuildingClassifications(context, suggestBuildingClassificationsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'get_attack_risk_summary':
            return getAttackRiskSummary(context, readPhaseSchema.parse(rawArgs ?? {}), noteTarget);
        case 'query_map_features_in_area':
            return queryMapFeaturesInArea(context, queryMapFeaturesInAreaSchema.parse(rawArgs ?? {}), noteTarget);
        case 'import_geojson_layer':
            return importGeojsonLayer(context, importGeojsonLayerSchema.parse(rawArgs ?? {}), noteTarget);
        case 'export_geojson_layer':
            return exportGeojsonLayer(context, exportGeojsonLayerSchema.parse(rawArgs ?? {}), noteTarget);
        case 'apply_scenario_commands':
            return applyScenarioCommands(context, applyCommandsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'deploy_unit':
            return deployUnit(context, deployUnitSchema.parse(rawArgs ?? {}), noteTarget);
        case 'update_unit':
            return updateUnit(context, updateUnitSchema.parse(rawArgs ?? {}), noteTarget);
        case 'draw_tactical_arrow':
            return drawTacticalArrow(context, drawArrowSchema.parse(rawArgs ?? {}), noteTarget);
        case 'define_zone':
            return defineZone(context, defineZoneSchema.parse(rawArgs ?? {}), noteTarget);
        case 'classify_building':
            return classifyBuilding(context, classifyBuildingSchema.parse(rawArgs ?? {}), noteTarget, 'classify_building');
        case 'create_building':
            return classifyBuilding(context, classifyBuildingSchema.parse(rawArgs ?? {}), noteTarget, 'create_building');
        case 'update_building_classification':
            return updateBuildingClassification(context, updateBuildingClassificationSchema.parse(rawArgs ?? {}), noteTarget);
        case 'classify_existing_map_building':
            return classifyExistingMapBuilding(context, classifyExistingMapBuildingSchema.parse(rawArgs ?? {}), noteTarget);
        case 'batch_classify_buildings':
            return batchClassifyBuildings(context, batchClassifyBuildingsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'move_map_camera':
            return moveMapCamera(context, moveCameraSchema.parse(rawArgs ?? {}), noteTarget);
        case 'create_new_phase':
            return createNewPhase(context, createPhaseSchema.parse(rawArgs ?? {}), noteTarget);
        case 'generate_complex_scenario':
            assertNoNestedPhaseState(rawArgs);
            return generateComplexScenario(context, generateComplexScenarioSchema.parse(rawArgs ?? {}), noteTarget);
        case 'update_phase':
            return updatePhase(context, updatePhaseSchema.parse(rawArgs ?? {}), noteTarget);
        case 'add_units':
            return addUnits(context, addUnitsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'add_arrows':
            return addArrows(context, addArrowsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'add_zones':
            return addZones(context, addZonesSchema.parse(rawArgs ?? {}), noteTarget);
        case 'add_building_classifications':
            return addBuildingClassifications(context, addBuildingClassificationsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'add_decision_points':
            return addDecisionPoints(context, addDecisionPointsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'add_injects':
            return addInjects(context, addInjectsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'create_route_plan':
            return createRoutePlan(context, createRoutePlanSchema.parse(rawArgs ?? {}), noteTarget);
        case 'route_recalculate':
            return routeRecalculate(context, routeRecalculateSchema.parse(rawArgs ?? {}), noteTarget);
        case 'manage_scenario_objectives':
            return manageScenarioObjectives(context, manageScenarioObjectivesSchema.parse(rawArgs ?? {}), noteTarget);
        case 'bulk_transform_map_items':
            return bulkTransformMapItems(context, bulkTransformMapItemsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'add_mission_binder_documents':
            return addMissionBinderDocuments(context, addMissionBinderDocumentsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'manage_mission_binder':
            return manageMissionBinder(context, manageMissionBinderSchema.parse(rawArgs ?? {}), noteTarget);
        case 'set_phase_environment':
            return setPhaseEnvironment(context, setPhaseEnvironmentSchema.parse(rawArgs ?? {}), noteTarget);
        case 'set_phase_notes_roe':
            return setPhaseNotesRoe(context, setPhaseNotesRoeSchema.parse(rawArgs ?? {}), noteTarget);
        case 'set_camera':
            return setCamera(context, setCameraSchema.parse(rawArgs ?? {}), noteTarget);
        case 'add_annotations':
            return addAnnotations(context, addAnnotationsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'add_rulers':
            return addRulers(context, addRulersSchema.parse(rawArgs ?? {}), noteTarget);
        case 'add_drawings':
            return addDrawings(context, addDrawingsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'add_map_images':
            return addMapImages(context, addMapImagesSchema.parse(rawArgs ?? {}), noteTarget);
        case 'update_map_item':
            return updateMapItem(context, updateMapItemSchema.parse(rawArgs ?? {}), noteTarget);
        case 'delete_phase_items':
            return deletePhaseItems(context, deletePhaseItemsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'reorder_phase_item':
            return reorderPhaseItem(context, reorderPhaseItemSchema.parse(rawArgs ?? {}), noteTarget);
        case 'manage_layer':
            return manageLayer(context, manageLayerSchema.parse(rawArgs ?? {}), noteTarget);
        case 'read_presenter_settings':
            return readPresenterSettings(context, readPresenterSettingsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'upsert_poll':
            return upsertPoll(context, upsertPollSchema.parse(rawArgs ?? {}), noteTarget);
        case 'delete_poll':
            return deletePoll(context, deletePollSchema.parse(rawArgs ?? {}), noteTarget);
        case 'manage_team':
            return manageTeam(context, manageTeamSchema.parse(rawArgs ?? {}), noteTarget);
        case 'manage_presenter_session':
            return managePresenterSession(context, managePresenterSessionSchema.parse(rawArgs ?? {}), noteTarget);
        case 'update_viewer_permissions':
            return updateViewerPermissions(context, updateViewerPermissionsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'update_ai_control_settings':
            return updateAiControlSettings(context, updateAiControlSettingsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'create_poll_or_quiz_from_objectives':
            return createPollOrQuizFromObjectives(context, createPollOrQuizFromObjectivesSchema.parse(rawArgs ?? {}), noteTarget);
        case 'read_scenario_timeline':
            return readScenarioTimeline(context, readScenarioTimelineSchema.parse(rawArgs ?? {}), noteTarget);
        case 'update_scenario_timeline':
            return updateScenarioTimeline(context, updateScenarioTimelineSchema.parse(rawArgs ?? {}), noteTarget);
        case 'export_cloud_save':
            return exportCloudSave(context, exportCloudSaveSchema.parse(rawArgs ?? {}), noteTarget);
        case 'create_after_action_review':
            return createAfterActionReview(context, createAfterActionReviewSchema.parse(rawArgs ?? {}), noteTarget);
        case 'scenario_consistency_check':
            return scenarioConsistencyCheck(context, scenarioConsistencyCheckSchema.parse(rawArgs ?? {}), noteTarget);
        case 'scenario_quality_check':
            return scenarioQualityCheck(context, scenarioQualityCheckSchema.parse(rawArgs ?? {}), noteTarget);
        case 'list_mcp_edits':
            return listMcpEdits(context, listMcpEditsSchema.parse(rawArgs ?? {}), noteTarget);
        case 'start_learn_session':
            return startLearnSession(context, learnSessionTargetSchema.parse(rawArgs ?? {}), noteTarget);
        case 'get_next_question':
            return getNextQuestion(context, learnSessionTargetSchema.parse(rawArgs ?? {}), noteTarget);
        case 'record_multiple_choice_answer':
            return recordMultipleChoiceAnswer(context, recordMultipleChoiceAnswerSchema.parse(rawArgs ?? {}), noteTarget);
        case 'record_open_answer':
            return recordOpenAnswer(context, recordOpenAnswerSchema.parse(rawArgs ?? {}), noteTarget);
        case 'score_or_debrief_answer':
            return scoreOrDebriefAnswer(context, scoreOrDebriefAnswerSchema.parse(rawArgs ?? {}), noteTarget);
        case 'advance_inject':
            return advanceInject(context, advanceInjectSchema.parse(rawArgs ?? {}), noteTarget);
        case 'summarize_learner_performance':
            return summarizeLearnerPerformance(context, readPhaseSchema.parse(rawArgs ?? {}), noteTarget);
        case 'manage_faction':
            return manageFaction(context, manageFactionSchema.parse(rawArgs ?? {}), noteTarget);
        case 'manage_unit_definition':
            return manageUnitDefinition(context, manageUnitDefinitionSchema.parse(rawArgs ?? {}), noteTarget);
        case 'manage_unit_template':
            return manageUnitTemplate(context, manageUnitTemplateSchema.parse(rawArgs ?? {}), noteTarget);
        case 'manage_unit_category':
            return manageUnitCategory(context, manageUnitCategorySchema.parse(rawArgs ?? {}), noteTarget);
        case 'manage_unit_library_import':
            return manageUnitLibraryImport(context, manageUnitLibraryImportSchema.parse(rawArgs ?? {}), noteTarget);
        case 'update_intelligence':
            return updateIntelligence(context, updateIntelligenceSchema.parse(rawArgs ?? {}), noteTarget);
        case 'update_environment':
            return updateEnvironment(context, updateEnvironmentSchema.parse(rawArgs ?? {}), noteTarget);
        case 'manage_battlefield_settings':
            return manageBattlefieldSettings(context, manageBattlefieldSettingsSchema.parse(rawArgs ?? {}), noteTarget);
        default:
            throw new Error(`Unknown MCP tool: ${name}`);
    }
}

async function createCloudSave(
    context: McpToolContext,
    args: z.infer<typeof createCloudSaveSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    requireScopes(context.session, ['cloud:create']);
    const payload = args.payload
        ? parseCloudScenarioPayload(args.payload)
        : createCurrentScenarioFile({
            scenarioName: args.scenarioName ?? args.slotName,
            timestamp: new Date().toISOString(),
            slides: [{ id: generateId(), name: 'Phase 1', state: { ...INITIAL_STATE } }],
            factions: DEFAULT_FACTIONS,
            unitDefinitions: DEFAULT_UNIT_DEFINITIONS,
            scenarioTimeline: createDefaultScenarioTimeline(),
        });
    const slot = await context.repository.createSlot(context.session.userId, args.slotName, payload as unknown as Record<string, unknown>);
    noteTarget({ slotId: slot.id });
    await publishCloudSlotUpdated(context, {
        slotId: slot.id,
        updatedAt: slot.updatedAt,
        toolName: 'create_cloud_save',
    });
    return jsonResult({ slot, phases: summarizeScenario(payload).phases });
}

function summarizeScenarioTemplate(template: (typeof BATTLE_DRILLS)[number]): Record<string, unknown> {
    return {
        id: template.id,
        title: template.title,
        description: template.description,
        difficulty: template.difficulty,
        legalFocus: template.legalFocus,
        terrainType: template.terrainType,
        learningObjectives: template.learningObjectives,
        counts: {
            units: template.initialState.units.length,
            arrows: template.initialState.arrows.length,
            zones: template.initialState.zones?.length ?? 0,
            buildings: template.initialState.buildingClassifications?.length ?? 0,
            annotations: template.initialState.annotations.length,
        },
    };
}

function listScenarios(args: z.infer<typeof listScenariosSchema>): McpToolResult {
    const normalizedQuery = args.query?.trim().toLocaleLowerCase();
    const normalizedFocus = args.legalFocus?.trim().toLocaleLowerCase();
    const scenarios = BATTLE_DRILLS
        .filter((template) => !args.difficulty || template.difficulty === args.difficulty)
        .filter((template) => !normalizedFocus || template.legalFocus.some((focus) => focus.toLocaleLowerCase().includes(normalizedFocus)))
        .filter((template) => {
            if (!normalizedQuery) return true;
            const haystack = [
                template.id,
                template.title,
                template.description,
                template.difficulty,
                template.terrainType,
                ...template.legalFocus,
                ...template.learningObjectives,
            ].join(' ').toLocaleLowerCase();
            return haystack.includes(normalizedQuery);
        })
        .slice(0, args.limit)
        .map(summarizeScenarioTemplate);

    return jsonResult({
        scenarios,
        totalAvailable: BATTLE_DRILLS.length,
        label: 'Scenarios',
    });
}

async function createCloudSaveFromScenario(
    context: McpToolContext,
    args: z.infer<typeof createCloudSaveFromScenarioSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    requireScopes(context.session, ['cloud:create']);
    const template = BATTLE_DRILLS.find((candidate) => candidate.id.toLocaleLowerCase() === args.scenarioId.toLocaleLowerCase());
    if (!template) throw new Error(`Scenario template not found: ${args.scenarioId}`);
    const phaseId = generateId();
    const payload = createCurrentScenarioFile({
        scenarioName: args.scenarioName ?? template.title,
        timestamp: new Date().toISOString(),
        slides: [{
            id: phaseId,
            name: 'Phase 1',
            state: cloneScenarioState(template.initialState),
        }],
        factions: cloneJsonValue(DEFAULT_FACTIONS),
        unitDefinitions: cloneJsonValue(DEFAULT_UNIT_DEFINITIONS),
        scenarioTimeline: createDefaultScenarioTimeline(),
    });
    const slot = await context.repository.createSlot(
        context.session.userId,
        args.slotName ?? template.title,
        payload as unknown as Record<string, unknown>,
    );
    noteTarget({ slotId: slot.id, phaseId });
    await publishCloudSlotUpdated(context, {
        slotId: slot.id,
        updatedAt: slot.updatedAt,
        toolName: 'create_cloud_save_from_scenario',
    });
    return jsonResult({
        slot,
        phaseId,
        scenario: summarizeScenarioTemplate(template),
    });
}

async function renameCloudSave(
    context: McpToolContext,
    args: z.infer<typeof renameCloudSaveSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    requireScopes(context.session, ['cloud:rename']);
    const slot = await context.repository.renameSlot(context.session.userId, args.slotId, args.slotName, args.expectedUpdatedAt);
    noteTarget({ slotId: slot.id });
    await publishCloudSlotUpdated(context, {
        slotId: slot.id,
        updatedAt: slot.updatedAt,
        toolName: 'rename_cloud_save',
    });
    return jsonResult({ slot });
}

async function deleteCloudSave(
    context: McpToolContext,
    args: z.infer<typeof deleteCloudSaveSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    requireScopes(context.session, ['cloud:delete']);
    const slot = await context.repository.deleteSlot(context.session.userId, args.slotId, args.expectedUpdatedAt);
    noteTarget({ slotId: slot.id });
    await publishCloudSlotUpdated(context, {
        slotId: slot.id,
        updatedAt: slot.updatedAt,
        toolName: 'delete_cloud_save',
    });
    return jsonResult({ deleted: true, slot });
}

async function loadReadableScenario(
    context: McpToolContext,
    args: z.infer<typeof readPhaseSchema>,
): Promise<WritableScenario> {
    requireScopes(context.session, ['scenario:read']);
    const slot = await context.repository.resolveSlot(context.session.userId, args);
    const file = parseCloudScenarioPayload(slot.payload) as MutableScenarioFile;
    const phaseIndex = resolvePhaseIndex(file, args as PhaseTarget);
    const phase = file.slides[phaseIndex];
    if (!phase) throw new Error('Target phase not found.');
    return { slot, file, phaseIndex, phase };
}

async function loadWritableScenario(
    context: McpToolContext,
    args: PhaseTarget | GuardedSlotTarget,
): Promise<WritableScenario> {
    requireScopes(context.session, ['scenario:write']);
    const slot = await context.repository.resolveSlot(context.session.userId, args);
    if (args.expectedUpdatedAt && args.expectedUpdatedAt !== slot.updatedAt) {
        throw new CloudConflictError('Cloud save was changed by another client. Refresh the slot and retry with the latest updatedAt value.');
    }
    const file = parseCloudScenarioPayload(slot.payload) as MutableScenarioFile;
    const hasPhaseArgs = 'phaseId' in args || 'phaseIndex' in args;
    const phaseIndex = hasPhaseArgs
        ? resolvePhaseIndex(file, args as PhaseTarget)
        : 0;
    const phase = file.slides[phaseIndex];
    if (!phase) throw new Error('Target phase not found.');
    return { slot, file, phaseIndex, phase };
}

async function saveWritableScenario(input: {
    context: McpToolContext;
    writable: WritableScenario;
    toolName: string;
    summary: string;
    commandIds?: string[];
    undoCommands?: ScenarioEditCommand[];
}): Promise<Awaited<ReturnType<SaveRepository['updateSlotGuarded']>>> {
    const now = new Date().toISOString();
    const entry: McpEditLogEntry = {
        id: randomUUID(),
        timestamp: now,
        clientId: input.context.session.clientId,
        clientName: input.context.session.clientName,
        userId: input.context.session.userId,
        toolName: input.toolName,
        slotId: input.writable.slot.id,
        slotName: input.writable.slot.slotName,
        phaseId: input.writable.phase.id,
        phaseIndex: input.writable.phaseIndex,
        commandIds: input.commandIds,
        undoCommands: input.undoCommands,
        previousUpdatedAt: input.writable.slot.updatedAt,
        nextUpdatedAt: now,
        summary: input.summary,
    };
    if (input.toolName !== UNDO_TOOL_NAME) {
        const before = parseCloudScenarioPayload(input.writable.slot.payload) as MutableScenarioFile;
        // Reading the file back gives it the form it will have when it is time to undo.
        const after = parseCloudScenarioPayload(JSON.parse(JSON.stringify(input.writable.file))) as MutableScenarioFile;
        entry.undoState = createUndoState(before, after);
    }
    input.writable.file.mcpEditLog = trimUndoStates([
        entry,
        ...(input.writable.file.mcpEditLog ?? []),
    ].slice(0, MAX_MCP_EDIT_LOG_ENTRIES));
    input.writable.file.timestamp = now;

    const result = await input.context.repository.updateSlotGuarded({
        ownerId: input.context.session.userId,
        slotId: input.writable.slot.id,
        payload: input.writable.file as unknown as Record<string, unknown>,
        expectedUpdatedAt: input.writable.slot.updatedAt,
        updatedAt: now,
    });

    await publishCloudSlotUpdated(input.context, {
        slotId: result.id,
        updatedAt: result.updatedAt,
        toolName: input.toolName,
    });
    return result;
}

function getSchemaCapabilities(context: McpToolContext): McpToolResult {
    return jsonResult({
        modes: {
            CHAT: {
                name: 'Answer only',
                canMutateScenario: false,
                purpose: 'Answer questions, provide IHL analysis, and explain scenario facts without creating or editing map state.',
            },
            CREATE: {
                name: 'Create only',
                canMutateScenario: true,
                purpose: 'Draft and apply scenario, phase, map, ROE, environment, and training-friction changes.',
            },
            LEARN: {
                name: 'Learn only',
                canMutateScenario: false,
                purpose: 'Ask questions, reveal injects, record choices, and debrief answers without authoring new battlefield state.',
            },
        },
        strictContracts: {
            generate_complex_scenario: {
                phases: 'Each phase must use top-level fields: name, notes, operationalNotes, roe, environment, learningObjectives, units, zones, buildings, arrows, decisionPoints, injects, and missionBinderDocuments.',
                qualityModel: 'Use qualityModel for compact teaching design limits, areaOfOperations, landUnitBounds, and noGroundUnitZones before replacing a scenario.',
                unsupported: ['phases[].state'],
                guidance: 'Use validate_scenario_payload before writing large payloads. Use scenario_quality_check after large edits. Use dryRun true when previewing replacement scenarios.',
            },
            writes: 'Conflict-safe writes accept expectedUpdatedAt. Batch writes support dryRun where the tool description says so.',
            slotNaming: 'Slot name and scenario title are separate. Use rename_cloud_save only when the slot label should change.',
        },
        readTools: [
            'list_scenarios',
            'read_cloud_save',
            'read_phase',
            'read_phase_items',
            'search_scenario',
            'get_scenario_summary',
            'read_display_settings',
            'get_decision_points',
            'get_building_status_summary',
            'suggest_building_classifications',
            'get_attack_risk_summary',
            'query_map_features_in_area',
            'export_geojson_layer',
            'create_after_action_review',
            'scenario_consistency_check',
            'scenario_quality_check',
            'read_presenter_settings',
            'read_scenario_timeline',
            'export_cloud_save',
            'list_mcp_edits',
        ],
        liveSessionTools: context.supabase ? ['get_live_session_capabilities', 'send_live_session_action'] : [],
        aiControl: {
            permissionModes: AI_PERMISSION_MODE_VALUES,
            teacherPersonas: AI_TEACHER_PERSONA_VALUES,
            learnerAccessModes: LEARNER_AI_ACCESS_VALUES,
        },
        routing: {
            pathModes: ARROW_PATH_MODE_VALUES,
            snapModes: ROUTE_SNAP_MODE_VALUES,
            tools: ['add_arrows', 'generate_complex_scenario'],
            planningTools: ['create_route_plan', 'route_recalculate'],
            guidance: 'Use type MOVEMENT with pathMode ROUTED for editable route trails. routeSnapMode ROAD uses OSM road snapping where available; FREE uses direct/off-road waypoints.',
        },
        createTools: [
            'create_cloud_save',
            'create_cloud_save_from_scenario',
            'generate_complex_scenario',
            'update_phase',
            'add_units',
            'add_arrows',
            'add_zones',
            'add_annotations',
            'add_rulers',
            'add_drawings',
            'add_map_images',
            'update_building_classification',
            'batch_classify_buildings',
            'import_geojson_layer',
            'add_decision_points',
            'add_injects',
            'create_route_plan',
            'route_recalculate',
            'manage_scenario_objectives',
            'bulk_transform_map_items',
            'manage_mission_binder',
            'update_map_item',
            'delete_phase_items',
            'reorder_phase_item',
            'manage_layer',
            'set_camera',
            'update_unit',
            'create_new_phase',
            'upsert_poll',
            'delete_poll',
            'create_poll_or_quiz_from_objectives',
            'manage_team',
            'manage_presenter_session',
            'manage_unit_template',
            'manage_unit_category',
            'manage_unit_library_import',
            'update_display_settings',
            'manage_battlefield_settings',
            'update_viewer_permissions',
            'update_ai_control_settings',
            'update_scenario_timeline',
        ],
        learnTools: [
            'start_learn_session',
            'get_next_question',
            'record_multiple_choice_answer',
            'score_or_debrief_answer',
            'advance_inject',
            'summarize_learner_performance',
        ],
    });
}

async function readDisplaySettings(
    context: McpToolContext,
    args: z.infer<typeof readDisplaySettingsSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    requireScopes(context.session, ['scenario:read']);
    const slot = await context.repository.resolveSlot(context.session.userId, args);
    noteTarget({ slotId: slot.id });
    const file = parseCloudScenarioPayload(slot.payload);
    return jsonResult({
        slot: summarizeSlot(slot),
        settings: deserializeSettings(file.settings ?? DEFAULT_DISPLAY_SETTINGS),
        viewSettings: isRecord(file.viewSettings) ? file.viewSettings : {},
    });
}

async function updateDisplaySettings(
    context: McpToolContext,
    args: z.infer<typeof updateDisplaySettingsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = {
        settings: deserializeSettings(writable.file.settings ?? DEFAULT_DISPLAY_SETTINGS),
        viewSettings: isRecord(writable.file.viewSettings) ? writable.file.viewSettings : {},
    };

    if (args.settings) {
        writable.file.settings = deserializeSettings({
            ...before.settings,
            ...args.settings,
        });
    }
    if (args.viewSettings) {
        writable.file.viewSettings = {
            ...before.viewSettings,
            ...args.viewSettings,
        };
    }

    const after = {
        settings: deserializeSettings(writable.file.settings ?? before.settings),
        viewSettings: isRecord(writable.file.viewSettings) ? writable.file.viewSettings : {},
    };

    if (args.dryRun) {
        return jsonResult({
            dryRun: true,
            slot: summarizeSlot(writable.slot),
            before,
            after,
        });
    }

    const slot = await saveWritableScenario({
        context,
        writable,
        toolName: 'update_display_settings',
        summary: 'Updated display, map style, and mapboard settings.',
    });
    return jsonResult({ slot, ...after });
}

function getLiveSessionCapabilities(): McpToolResult {
    return jsonResult({
        actions: {
            SET_CAMERA: { payload: { lat: 'number', lng: 'number', zoom: 'number optional', bearing: 'number optional', pitch: 'number optional' } },
            SET_DISPLAY_SETTINGS: {
                payload: {
                    settings: 'object optional: mapTheme, mapEngine, mapTerrainEnabled, mapBuildingsEnabled, mapGlobeEnabled, mapSkyEnabled, mapMaritimeZones, grid, symbol, color, and UI fields',
                    viewSettings: 'object optional: leftPanelOpen, rightPanelOpen, bottomPanelOpen',
                },
            },
            SELECT_ITEM: { payload: { itemType: 'UNIT | ARROW | RULER | IMAGE | ZONE | BUILDING | DRAWING | ANNOTATION', id: 'string optional', ids: 'string[] optional' } },
            SET_TOOL_MODE: { payload: { toolMode: TOOL_MODE_VALUES.join(' | ') } },
            SET_PANEL_VISIBILITY: { payload: { leftOpen: 'boolean optional', rightOpen: 'boolean optional', bottomOpen: 'boolean optional' } },
            SET_ADVISOR: { payload: { open: 'boolean optional' } },
            SET_PHASE: { payload: { phaseId: 'string optional', phaseIndex: 'number optional' } },
            SET_PRESENTATION_MODE: { payload: { mode: 'configuring | live | off' } },
            START_POLL: { payload: { pollId: 'string' } },
            CLOSE_POLL: { payload: {} },
        } satisfies Record<AILiveSessionActionType, unknown>,
        permissionModes: AI_PERMISSION_MODE_VALUES,
        teacherPersonas: AI_TEACHER_PERSONA_VALUES,
        learnerAccessModes: LEARNER_AI_ACCESS_VALUES,
        delivery: {
            channel: 'mcp-cloud:{userId}:{slotId}',
            event: 'live_session_action',
            requiresOpenBrowserOnSameCloudSlot: true,
        },
    });
}

async function sendLiveSessionAction(
    context: McpToolContext,
    args: z.infer<typeof sendLiveSessionActionSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    requireScopes(context.session, ['scenario:write']);
    const slot = await context.repository.resolveSlot(context.session.userId, args);
    noteTarget({ slotId: slot.id });
    const action: AILiveSessionAction = {
        id: args.action.id ?? randomUUID(),
        type: args.action.type,
        summary: args.action.summary,
        requestedAt: new Date().toISOString(),
        slotId: slot.id,
        slotName: slot.slotName,
        phaseId: args.action.phaseId,
        clientId: context.session.clientId,
        clientName: context.session.clientName,
        requestId: context.requestId,
        payload: args.action.payload ?? {},
    };
    await publishLiveSessionAction(context, {
        slotId: slot.id,
        action,
    });
    return jsonResult({
        delivered: true,
        slot: summarizeSlot(slot),
        action,
    });
}

function assertNoNestedPhaseState(rawArgs: unknown): void {
    if (!rawArgs || typeof rawArgs !== 'object') return;
    const phases = (rawArgs as { phases?: unknown }).phases;
    if (!Array.isArray(phases)) return;

    const invalidIndex = phases.findIndex((phase) => (
        Boolean(phase && typeof phase === 'object' && Object.prototype.hasOwnProperty.call(phase, 'state'))
    ));
    if (invalidIndex >= 0) {
        throw new Error(
            `Unsupported generate_complex_scenario payload at phases[${invalidIndex}].state. ` +
            'Use top-level phase fields instead: units, zones, buildings, arrows, decisionPoints, injects, missionBinderDocuments, notes, operationalNotes, roe, and environment.',
        );
    }
}

function validationErrorPayload(error: unknown): Record<string, unknown> {
    if (error instanceof z.ZodError) {
        return {
            valid: false,
            errors: error.issues.map((issue) => ({
                path: issue.path.join('.'),
                message: issue.message,
                code: issue.code,
            })),
        };
    }

    return {
        valid: false,
        errors: [{ path: '', message: error instanceof Error ? error.message : String(error) }],
    };
}

type GenerateComplexScenarioArgs = z.infer<typeof generateComplexScenarioSchema>;

function buildGeneratedScenarioSlides(
    phases: GenerateComplexScenarioArgs['phases'],
    factions: FactionDefinition[],
): Slide[] {
    return phases.map((phase, index): Slide => {
        const phaseId = generateId();
        const decisionPoints: DecisionPoint[] = phase.decisionPoints.map((decision) => ({
            id: decision.id ?? generateId(),
            phaseId,
            title: decision.title,
            description: decision.description,
            legalImplications: decision.legalImplications,
            timeConstraint: decision.timeConstraint,
            options: decision.options.map((option) => ({
                id: option.id ?? generateId(),
                label: option.label,
                description: option.description,
                consequences: option.consequences,
                legalAssessment: option.legalAssessment as LegalAssessment | undefined,
            })),
        }));
        const injects: ScenarioInject[] = phase.injects.map((inject) => ({
            id: inject.id ?? generateId(),
            phaseId,
            type: inject.type,
            title: inject.title,
            description: inject.description,
            timestamp: inject.timestamp,
            impact: inject.impact,
            requiresAction: inject.requiresAction,
            relatedDecisionPointId: inject.relatedDecisionPointId,
        }));
        const missionBinder: Attachment[] = phase.missionBinderDocuments.map((document) => ({
            name: document.name,
            mimeType: document.mimeType,
            data: document.data,
        }));

        return {
            id: phaseId,
            name: phase.name || `Phase ${index + 1}`,
            state: {
                ...cloneScenarioState(INITIAL_STATE),
                notes: phase.notes ?? '',
                operationalNotes: phase.operationalNotes ?? '',
                roe: phase.roe ?? '',
                environment: phase.environment ? { ...INITIAL_STATE.environment, ...phase.environment } : { ...INITIAL_STATE.environment },
                learningObjectives: phase.learningObjectives,
                units: phase.units.map(createUnitFromInput),
                zones: phase.zones.map(createZoneFromInput),
                arrows: phase.arrows.map(createArrowFromInput),
                buildingClassifications: phase.buildings.map((building): MapBuildingClassification => (
                    createBuildingFromInput(building, factions)
                )),
                decisionPoints,
                injects,
                missionBinder,
            },
        };
    });
}

function buildTransientScenarioFileForQuality(args: GenerateComplexScenarioArgs): MutableScenarioFile {
    return createCurrentScenarioFile({
        scenarioName: args.title ?? 'Generated Scenario',
        timestamp: new Date().toISOString(),
        slides: buildGeneratedScenarioSlides(args.phases, DEFAULT_FACTIONS),
        factions: DEFAULT_FACTIONS,
        unitDefinitions: DEFAULT_UNIT_DEFINITIONS,
    }) as MutableScenarioFile;
}

function validateScenarioPayload(args: z.infer<typeof validateScenarioPayloadSchema>): McpToolResult {
    try {
        if (args.payloadType === 'GENERATE_COMPLEX_SCENARIO') {
            assertNoNestedPhaseState(args.payload);
            const parsed = generateComplexScenarioSchema.parse(args.payload);
            const quality = buildScenarioQualityReport(buildTransientScenarioFileForQuality(parsed), {
                scope: 'ALL_PHASES',
                qualityModel: parsed.qualityModel,
                includeInfo: true,
            });
            const blockingIssues = quality.issues.filter((issue) => issue.severity === 'ERROR');
            if (blockingIssues.length) {
                return jsonResult({
                    valid: false,
                    payloadType: args.payloadType,
                    errors: blockingIssues.map((issue) => ({
                        path: [issue.phaseIndex, issue.itemType, issue.itemId].filter((part) => part !== undefined).join('.'),
                        message: issue.message,
                        code: issue.code,
                    })),
                    quality,
                });
            }
            return jsonResult({ valid: true, payloadType: args.payloadType, quality });
        } else {
            parseCloudScenarioPayload(args.payload as Record<string, unknown>);
        }
        return jsonResult({ valid: true, payloadType: args.payloadType });
    } catch (error) {
        return jsonResult({
            payloadType: args.payloadType,
            ...validationErrorPayload(error),
        });
    }
}

function describePhase(writable: WritableScenario): Record<string, unknown> {
    const phase = writable.file.slides[writable.phaseIndex] ?? writable.phase;
    return {
        id: phase.id,
        name: phase.name ?? `Phase ${writable.phaseIndex + 1}`,
        phaseIndex: writable.phaseIndex,
    };
}

function summarizePhaseCounts(phase: Slide): Record<string, number> {
    const state = phase.state;
    return {
        units: state.units?.length ?? 0,
        arrows: state.arrows?.length ?? 0,
        zones: state.zones?.length ?? 0,
        annotations: state.annotations?.length ?? 0,
        rulers: state.rulers?.length ?? 0,
        drawings: state.drawings?.length ?? 0,
        mapImages: state.mapImages?.length ?? 0,
        buildings: state.buildingClassifications?.length ?? 0,
        learningObjectives: state.learningObjectives?.length ?? 0,
        decisionPoints: state.decisionPoints?.length ?? 0,
        injects: state.injects?.length ?? 0,
        missionBinder: state.missionBinder?.length ?? 0,
    };
}

function replaceWritablePhase(writable: WritableScenario, nextPhase: Slide): void {
    writable.phase = nextPhase;
    writable.file.slides = replaceSlide(writable.file.slides, writable.phaseIndex, nextPhase);
}

async function saveOrPreviewPhaseMutation(
    context: McpToolContext,
    writable: WritableScenario,
    args: { dryRun?: boolean },
    toolName: string,
    summary: string,
    before: Record<string, number>,
    response: Record<string, unknown> = {},
    created?: { itemType: ScenarioMapItemType; items: Array<{ id: string }> },
): Promise<McpToolResult> {
    const after = summarizePhaseCounts(writable.file.slides[writable.phaseIndex] ?? writable.phase);
    if (args.dryRun) {
        return jsonResult({
            dryRun: true,
            slot: summarizeSlot(writable.slot),
            phase: describePhase(writable),
            before,
            after,
            summary,
            ...response,
        });
    }

    const slot = await saveWritableScenario({
        context,
        writable,
        toolName,
        summary,
        undoCommands: created && [createDeleteUndoCommand(created.itemType, created.items.map((item) => item.id))],
    });
    return jsonResult({
        slot,
        phase: describePhase(writable),
        before,
        after,
        ...response,
    });
}

function createUnitFromInput(unit: z.infer<typeof phaseUnitSchema>): MapUnit {
    return {
        id: generateId(),
        faction: unit.faction,
        type: unit.type,
        position: { lat: unit.lat, lng: unit.lng },
        label: unit.label,
        status: unit.status ?? 'ACTIVE',
        context: unit.context,
        ...(unit.rangeMeters != null && unit.rangeMeters > 0 ? { rangeMeters: unit.rangeMeters } : {}),
        ...(unit.rangeMeters != null && unit.rangeMeters > 0 && unit.rangePurpose ? { rangePurpose: unit.rangePurpose } : {}),
    };
}

function createArrowFromInput(arrow: z.infer<typeof phaseArrowSchema>): MapArrow {
    const arrowType = arrow.type ?? 'MOVEMENT';
    const from = { lat: arrow.from_lat, lng: arrow.from_lng };
    const to = { lat: arrow.to_lat, lng: arrow.to_lng };
    return {
        id: generateId(),
        from,
        to,
        faction: arrow.faction,
        arrowType,
        color: arrow.color ?? (arrow.faction === 'RED' ? '#ef4444' : '#3b82f6'),
        targetDescription: [arrow.targetDescription, arrow.description].filter(Boolean).join('. ') || undefined,
        munitionType: arrow.munitionType,
        collateralEstimate: arrow.collateralEstimate,
        burstRadius: arrow.burstRadius,
        ...(arrowType === 'MOVEMENT' && arrow.pathMode === 'ROUTED'
            ? buildRouteArrowFields({
                start: from,
                end: to,
                waypoints: arrow.waypoints,
                snapMode: arrow.routeSnapMode ?? 'ROAD',
                status: arrow.routeSnapMode === 'FREE' ? 'READY' : 'FALLBACK',
                provider: arrow.routeSnapMode === 'FREE' ? 'free-direct' : 'mcp-direct-fallback',
                error: arrow.routeSnapMode === 'FREE' ? undefined : 'Road snapping is available through draw_tactical_arrow or the browser route editor.',
            })
            : {}),
    };
}

function createZoneFromInput(zone: z.infer<typeof phaseZoneSchema>): MapZone {
    return {
        id: generateId(),
        type: zone.type,
        position: { lat: zone.lat, lng: zone.lng },
        radius: zone.radius ?? (zone.type === 'RECTANGLE' ? undefined : 500),
        width: zone.width ?? (zone.type === 'RECTANGLE' ? 1000 : undefined),
        height: zone.height ?? (zone.type === 'RECTANGLE' ? 1000 : undefined),
        color: zone.color ?? '#f59e0b',
        label: zone.label,
    };
}

function createBuildingFromInput(
    building: z.infer<typeof classifyBuildingSchema> | z.infer<typeof addBuildingClassificationsSchema>['buildings'][number],
    factions: FactionDefinition[],
): MapBuildingClassification {
    return createBuildingFromFlexibleInput(building, factions, building.source ?? 'MCP');
}

type FlexibleBuildingInput = z.infer<typeof buildingFeatureInputObjectSchema> | z.infer<typeof classifyExistingMapBuildingSchema>;

function getFlexibleBuildingCenter(building: FlexibleBuildingInput | z.infer<typeof classifyBuildingSchema>): { lat: number; lng: number } {
    if (building.lat !== undefined && building.lng !== undefined) {
        return { lat: building.lat, lng: building.lng };
    }
    if (building.footprints?.length) {
        return getBuildingCentroid(building.footprints.flat());
    }
    if (building.footprint?.length) {
        return getBuildingCentroid(building.footprint);
    }
    throw new Error('Building center requires lat/lng, footprint, or footprints.');
}

function createBuildingFromFlexibleInput(
    building: FlexibleBuildingInput | z.infer<typeof classifyBuildingSchema>,
    factions: FactionDefinition[],
    defaultSource: BuildingClassificationSource,
): MapBuildingClassification {
    const center = getFlexibleBuildingCenter(building);
    return createBuildingClassification({
        center,
        footprint: building.footprint ?? (building.sizeMeters ? createRectangularBuildingFootprint(center, building.sizeMeters) : undefined),
        footprints: building.footprints,
        selectedFaction: building.factionId,
        legalStatus: building.legalStatus as BuildingLegalStatus | undefined,
        controlStatus: building.controlStatus as BuildingControlStatus | undefined,
        militaryUse: building.militaryUse as BuildingMilitaryUse | undefined,
        sourceFeatureId: building.sourceFeatureId,
        label: building.label,
        notes: building.notes ?? building.information,
        classificationReason: building.classificationReason,
        observedUse: building.observedUse,
        protectedFunction: building.protectedFunction,
        classificationNotes: building.classificationNotes,
        evidence: building.evidence,
        color: building.color,
        heightMeters: building.heightMeters,
        baseMeters: building.baseMeters,
        factions,
        source: (building.source ?? defaultSource) as BuildingClassificationSource,
    });
}

async function readPhase(
    context: McpToolContext,
    args: z.infer<typeof readPhaseSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    return jsonResult({
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        counts: summarizePhaseCounts(writable.phase),
        slide: writable.phase,
    });
}

async function openInAppDeeplink(
    context: McpToolContext,
    args: z.infer<typeof openInAppDeeplinkSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const params = new URLSearchParams({
        slotId: writable.slot.id,
        phaseId: writable.phase.id,
        phaseIndex: String(writable.phaseIndex),
    });
    return jsonResult({
        url: `${context.config.appOrigin.replace(/\/+$/, '')}/sandbox?${params.toString()}`,
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        queryParams: Object.fromEntries(params.entries()),
    });
}

async function scenarioDiff(
    context: McpToolContext,
    args: z.infer<typeof scenarioDiffSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    requireScopes(context.session, ['scenario:read']);
    const slot = await context.repository.resolveSlot(context.session.userId, args);
    noteTarget({ slotId: slot.id });
    const file = parseCloudScenarioPayload(slot.payload) as MutableScenarioFile;
    const fromIndex = resolvePhaseSelector(file, args.fromPhaseId, args.fromPhaseIndex, 0);
    const toIndex = resolvePhaseSelector(file, args.toPhaseId, args.toPhaseIndex, Math.max(0, file.slides.length - 1));
    const fromPhase = file.slides[fromIndex];
    const toPhase = file.slides[toIndex];
    if (!fromPhase || !toPhase) throw new Error('Diff phase not found.');
    return jsonResult({
        slot: summarizeSlot(slot),
        fromPhase: { id: fromPhase.id, index: fromIndex, name: fromPhase.name },
        toPhase: { id: toPhase.id, index: toIndex, name: toPhase.name },
        counts: { from: summarizePhaseCounts(fromPhase), to: summarizePhaseCounts(toPhase) },
        textChanged: {
            notes: (fromPhase.state.notes ?? '') !== (toPhase.state.notes ?? ''),
            operationalNotes: (fromPhase.state.operationalNotes ?? '') !== (toPhase.state.operationalNotes ?? ''),
            roe: (fromPhase.state.roe ?? '') !== (toPhase.state.roe ?? ''),
        },
        itemDiff: {
            units: diffItemsById(fromPhase.state.units, toPhase.state.units),
            arrows: diffItemsById(fromPhase.state.arrows, toPhase.state.arrows),
            zones: diffItemsById(fromPhase.state.zones ?? [], toPhase.state.zones ?? []),
            buildings: diffItemsById(fromPhase.state.buildingClassifications ?? [], toPhase.state.buildingClassifications ?? []),
        },
    });
}

async function duplicatePhaseItems(
    context: McpToolContext,
    args: z.infer<typeof duplicatePhaseItemsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, {
        slotId: args.slotId,
        slotName: args.slotName,
        expectedUpdatedAt: args.expectedUpdatedAt,
        phaseId: args.toPhaseId,
        phaseIndex: args.toPhaseIndex,
    });
    const fromIndex = resolvePhaseSelector(writable.file, args.fromPhaseId, args.fromPhaseIndex, writable.phaseIndex);
    const source = writable.file.slides[fromIndex];
    const target = writable.file.slides[writable.phaseIndex];
    if (!source || !target) throw new Error('Source or target phase not found.');
    noteTarget({ slotId: writable.slot.id, phaseId: target.id });
    const itemTypes = args.itemTypes ?? ['units', 'arrows', 'zones', 'buildings'];
    const nextState = cloneScenarioState(target.state);
    const copiedCounts: Record<string, number> = {};
    const undoCommands: ScenarioEditCommand[] = [];
    const copiedUnitIds = new Map<string, string>();

    if (itemTypes.includes('units')) {
        const copies = source.state.units.map((unit) => {
            const id = generateId();
            copiedUnitIds.set(unit.id, id);
            return { ...unit, id };
        });
        nextState.units = [...nextState.units, ...copies];
        copiedCounts.units = copies.length;
        if (copies.length) undoCommands.push(createDeleteUndoCommand('UNIT', copies.map((unit) => unit.id)));
    }
    if (itemTypes.includes('arrows')) {
        const copies = source.state.arrows.map((arrow) => ({
            ...arrow,
            id: generateId(),
            sourceUnitId: arrow.sourceUnitId ? copiedUnitIds.get(arrow.sourceUnitId) ?? arrow.sourceUnitId : undefined,
            targetUnitId: arrow.targetUnitId ? copiedUnitIds.get(arrow.targetUnitId) ?? arrow.targetUnitId : undefined,
        }));
        nextState.arrows = [...nextState.arrows, ...copies];
        copiedCounts.arrows = copies.length;
        if (copies.length) undoCommands.push(createDeleteUndoCommand('ARROW', copies.map((arrow) => arrow.id)));
    }
    if (itemTypes.includes('zones')) {
        const copies = (source.state.zones ?? []).map((zone) => ({ ...zone, id: generateId() }));
        nextState.zones = [...(nextState.zones ?? []), ...copies];
        copiedCounts.zones = copies.length;
        if (copies.length) undoCommands.push(createDeleteUndoCommand('ZONE', copies.map((zone) => zone.id)));
    }
    if (itemTypes.includes('buildings')) {
        const copies = (source.state.buildingClassifications ?? []).map((building) => ({ ...building, id: generateId(), source: 'MCP' as const }));
        nextState.buildingClassifications = [...(nextState.buildingClassifications ?? []), ...copies];
        copiedCounts.buildings = copies.length;
        if (copies.length) undoCommands.push(createDeleteUndoCommand('BUILDING', copies.map((building) => building.id)));
    }

    const nextPhase = { ...target, state: nextState };
    writable.file.slides = replaceSlide(writable.file.slides, writable.phaseIndex, nextPhase);
    if (args.dryRun) return jsonResult({ dryRun: true, slot: summarizeSlot(writable.slot), copiedCounts });
    const slot = await saveWritableScenario({
        context,
        writable: { ...writable, phase: nextPhase },
        toolName: 'duplicate_phase_items',
        summary: `Duplicated phase items from ${source.name ?? source.id} to ${target.name ?? target.id}.`,
        undoCommands,
    });
    return jsonResult({ slot, copiedCounts });
}

async function undoLastMcpEdit(
    context: McpToolContext,
    args: z.infer<typeof undoLastMcpEditSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    const edits = (writable.file.mcpEditLog ?? []).filter((entry) => entry.toolName !== UNDO_TOOL_NAME && !entry.undone);
    const edit = args.editId ? edits.find((entry) => entry.id === args.editId) : edits[0];
    if (!edit) {
        throw new Error(args.editId
            ? `Edit ${args.editId} was not found or is already undone. Use list_mcp_edits to see the edits.`
            : 'There is no MCP edit left to undo in this scenario.');
    }
    const isReversible = (entry: McpEditLogEntry) => Array.isArray(entry.undoCommands) && entry.undoCommands.length > 0;
    const markUndone = () => {
        writable.file.mcpEditLog = writable.file.mcpEditLog?.map((entry) => (
            entry.id === edit.id ? { ...withoutUndoState(entry), undoCommands: undefined, undone: true } : entry
        ));
    };
    const undoneEdit = { id: edit.id, toolName: edit.toolName, summary: edit.summary };
    if (restoreUndoState(writable.file, edit.undoState)) {
        const phaseIndex = Math.min(edit.phaseIndex ?? 0, writable.file.slides.length - 1);
        const phase = writable.file.slides[phaseIndex];
        noteTarget({ slotId: writable.slot.id, phaseId: phase.id });
        markUndone();
        const slot = await saveWritableScenario({
            context,
            writable: { ...writable, phase, phaseIndex },
            toolName: UNDO_TOOL_NAME,
            summary: `Undid MCP edit ${edit.id}: ${edit.summary}`,
        });
        return jsonResult({ slot, undoneEdit });
    }
    // Never undo an older edit instead: that would remove something nobody asked to remove.
    if (!isReversible(edit)) {
        const alternatives = edits.filter(isReversible).slice(0, 5).map((entry) => `${entry.id} (${entry.toolName}: ${entry.summary})`);
        throw new Error([
            `The edit "${edit.summary}" (${edit.toolName}) can't be undone, because the scenario has changed since or the edit was too large. Nothing was changed.`,
            alternatives.length ? `These can, if you pass editId: ${alternatives.join('; ')}.` : '',
        ].filter(Boolean).join(' '));
    }
    const phaseIndex = resolvePhaseSelector(writable.file, edit.phaseId, edit.phaseIndex, 0);
    const phase = writable.file.slides[phaseIndex];
    if (!phase) throw new Error('Undo target phase not found.');
    noteTarget({ slotId: writable.slot.id, phaseId: phase.id });
    const undoCommands = edit.undoCommands as ScenarioEditCommand[];
    const nextPhase = { ...phase, state: applyScenarioEditCommands(phase.state, undoCommands) };
    writable.file.slides = replaceSlide(writable.file.slides, phaseIndex, nextPhase);
    markUndone();
    const slot = await saveWritableScenario({
        context,
        writable: { ...writable, phase: nextPhase, phaseIndex },
        toolName: UNDO_TOOL_NAME,
        summary: `Undid MCP edit ${edit.id}: ${edit.summary}`,
        commandIds: collectCommandIds(undoCommands),
    });
    return jsonResult({ slot, undoneEdit });
}

function selectPhaseItems(phase: Slide, itemTypes?: z.infer<typeof readPhaseItemsSchema>['itemTypes']): Record<string, unknown> {
    const state = phase.state;
    const selected = itemTypes?.length ? itemTypes : [
        'units',
        'arrows',
        'zones',
        'annotations',
        'rulers',
        'drawings',
        'mapImages',
        'buildings',
        'learningObjectives',
        'decisionPoints',
        'injects',
        'missionBinder',
    ];
    const output: Record<string, unknown> = {};

    selected.forEach((itemType) => {
        switch (itemType) {
            case 'buildings':
                output.buildings = state.buildingClassifications ?? [];
                break;
            case 'learningObjectives':
                output.learningObjectives = state.learningObjectives ?? [];
                break;
            case 'decisionPoints':
                output.decisionPoints = state.decisionPoints ?? [];
                break;
            case 'injects':
                output.injects = state.injects ?? [];
                break;
            case 'missionBinder':
                output.missionBinder = (state.missionBinder ?? []).map((document) => summarizeMissionBinderDocument(document));
                break;
            default:
                output[itemType] = (state as unknown as Record<string, unknown>)[itemType] ?? [];
                break;
        }
    });

    return output;
}

async function readPhaseItems(
    context: McpToolContext,
    args: z.infer<typeof readPhaseItemsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    return jsonResult({
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        counts: summarizePhaseCounts(writable.phase),
        items: selectPhaseItems(writable.phase, args.itemTypes),
    });
}

interface SearchQueryMatcher {
    raw: string;
    normalized: string;
    tokens: string[];
}

function createSearchQueryMatcher(raw: string): SearchQueryMatcher {
    const normalized = raw.toLocaleLowerCase().trim();
    return {
        raw,
        normalized,
        tokens: Array.from(new Set(normalized.match(/[a-z0-9]+/gi) ?? [])),
    };
}

function scoreSearchText(query: SearchQueryMatcher, text: string | undefined): number | null {
    const normalized = text?.toLocaleLowerCase() ?? '';
    if (!normalized) return null;
    if (query.normalized && normalized.includes(query.normalized)) {
        return 100 + query.tokens.length * 10;
    }
    if (query.tokens.length === 0 || !query.tokens.every((token) => normalized.includes(token))) {
        return null;
    }
    return query.tokens.length * 10;
}

function addSearchMatch(
    matches: Array<Record<string, unknown>>,
    query: SearchQueryMatcher,
    phase: Pick<Slide, 'id' | 'name'>,
    phaseIndex: number,
    type: string,
    id: string,
    text: string | undefined,
): void {
    const score = scoreSearchText(query, text);
    if (score == null) return;
    matches.push({
        phaseId: phase.id,
        phaseIndex,
        phaseName: phase.name ?? `Phase ${phaseIndex + 1}`,
        type,
        id,
        text,
        score,
    });
}

async function searchScenario(
    context: McpToolContext,
    args: z.infer<typeof searchScenarioSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    requireScopes(context.session, ['scenario:read']);
    const slot = await context.repository.resolveSlot(context.session.userId, args);
    noteTarget({ slotId: slot.id });
    const file = parseCloudScenarioPayload(slot.payload);
    const query = createSearchQueryMatcher(args.query);
    const matches: Array<Record<string, unknown>> = [];

    file.slides.forEach((phase, phaseIndex) => {
        const state = phase.state;
        addSearchMatch(matches, query, phase, phaseIndex, 'phaseContext', phase.id, [
            phase.name,
            state.notes,
            state.operationalNotes,
            state.roe,
            ...(state.learningObjectives ?? []),
            ...state.units.map((unit) => `${unit.id} ${unit.label ?? ''} ${unit.faction} ${unit.type} ${unit.status ?? ''} ${unit.context ?? ''}`),
            ...state.arrows.map((arrow) => `${arrow.id} ${arrow.arrowType ?? ''} ${arrow.faction ?? ''} ${arrow.targetDescription ?? ''} ${arrow.munitionType ?? ''}`),
            ...(state.zones ?? []).map((zone) => `${zone.id} ${zone.type} ${zone.label ?? ''}`),
            ...(state.buildingClassifications ?? []).map((building) => `${building.id} ${building.label ?? ''} ${building.legalStatus} ${building.controlStatus ?? ''} ${building.militaryUse ?? ''} ${building.notes ?? ''} ${building.classificationReason ?? ''} ${building.observedUse ?? ''} ${building.protectedFunction ?? ''} ${building.classificationNotes ?? ''} ${(building.evidence ?? []).join(' ')}`),
        ].filter(Boolean).join(' | '));
        addSearchMatch(matches, query, phase, phaseIndex, 'phase', phase.id, phase.name);
        addSearchMatch(matches, query, phase, phaseIndex, 'notes', phase.id, state.notes);
        addSearchMatch(matches, query, phase, phaseIndex, 'operationalNotes', phase.id, state.operationalNotes);
        addSearchMatch(matches, query, phase, phaseIndex, 'roe', phase.id, state.roe);
        addSearchMatch(matches, query, phase, phaseIndex, 'learningObjectives', phase.id, (state.learningObjectives ?? []).join(' | '));
        state.units?.forEach((unit) => addSearchMatch(matches, query, phase, phaseIndex, 'unit', unit.id, [
            unit.label,
            unit.faction,
            unit.type,
            unit.status,
            unit.context,
        ].filter(Boolean).join(' | ')));
        state.arrows?.forEach((arrow) => addSearchMatch(matches, query, phase, phaseIndex, 'arrow', arrow.id, [
            arrow.arrowType,
            arrow.faction,
            arrow.targetDescription,
            arrow.munitionType,
            arrow.collateralEstimate,
        ].filter(Boolean).join(' | ')));
        state.zones?.forEach((zone) => addSearchMatch(matches, query, phase, phaseIndex, 'zone', zone.id, [
            zone.type,
            zone.label,
        ].filter(Boolean).join(' | ')));
        state.buildingClassifications?.forEach((building) => addSearchMatch(matches, query, phase, phaseIndex, 'building', building.id, [
            building.label,
            building.legalStatus,
            building.controlStatus,
            building.militaryUse,
            building.notes,
            building.classificationReason,
            building.observedUse,
            building.protectedFunction,
            building.classificationNotes,
            ...(building.evidence ?? []),
        ].filter(Boolean).join(' | ')));
        state.decisionPoints?.forEach((decision) => addSearchMatch(matches, query, phase, phaseIndex, 'decisionPoint', decision.id, [
            decision.title,
            decision.description,
            decision.legalImplications,
            ...decision.options.flatMap((option) => [option.label, option.description, option.consequences, option.legalAssessment]),
        ].filter(Boolean).join(' | ')));
        state.injects?.forEach((inject) => addSearchMatch(matches, query, phase, phaseIndex, 'inject', inject.id, [
            inject.type,
            inject.title,
            inject.description,
            inject.impact,
        ].filter(Boolean).join(' | ')));
        state.missionBinder?.forEach((document) => addSearchMatch(matches, query, phase, phaseIndex, 'missionBinder', document.name, [
            document.name,
            document.mimeType,
            document.kind,
            document.summary,
            document.source,
            ...(document.tags ?? []),
        ].filter(Boolean).join(' | ')));
    });

    matches.sort((left, right) => Number(right.score ?? 0) - Number(left.score ?? 0));
    return jsonResult({
        slot: summarizeSlot(slot),
        query: args.query,
        matches: matches.slice(0, args.limit),
        truncated: matches.length > args.limit,
        totalMatches: matches.length,
    });
}

async function getDecisionPoints(
    context: McpToolContext,
    args: z.infer<typeof readPhaseSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    return jsonResult({
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        decisionPoints: writable.phase.state.decisionPoints ?? [],
        injects: writable.phase.state.injects ?? [],
        learnSession: buildLearnSessionFromPhase(writable.phase, args.phaseIndex ?? writable.phaseIndex),
    });
}

function countByField<T, K extends keyof T>(items: T[], field: K, fallback = 'UNKNOWN'): Record<string, number> {
    return items.reduce<Record<string, number>>((counts, item) => {
        const key = String(item[field] ?? fallback);
        counts[key] = (counts[key] ?? 0) + 1;
        return counts;
    }, {});
}

async function getBuildingStatusSummary(
    context: McpToolContext,
    args: z.infer<typeof readPhaseSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const buildings = writable.phase.state.buildingClassifications ?? [];
    const protectedStatuses = new Set<BuildingLegalStatus>([
        'PROTECTED_MEDICAL',
        'PROTECTED_EDUCATIONAL',
        'PROTECTED_RELIGIOUS',
        'CULTURAL_PROPERTY',
    ]);
    return jsonResult({
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        total: buildings.length,
        byLegalStatus: countByField(buildings, 'legalStatus'),
        byControlStatus: countByField(buildings, 'controlStatus'),
        byMilitaryUse: countByField(buildings, 'militaryUse'),
        bySource: countByField(buildings, 'source'),
        evidenceCount: buildings.filter((building) => (building.evidence ?? []).length > 0 || Boolean(building.classificationReason)).length,
        protectedCount: buildings.filter((building) => protectedStatuses.has(building.legalStatus)).length,
        militaryObjectiveCount: buildings.filter((building) => building.legalStatus === 'MILITARY_OBJECTIVE').length,
        dualUseCount: buildings.filter((building) => building.legalStatus === 'DUAL_USE').length,
    });
}

interface BuildingClassificationSuggestion {
    buildingId: string;
    label?: string;
    current: Pick<MapBuildingClassification, 'legalStatus' | 'controlStatus' | 'militaryUse'>;
    suggested: {
        legalStatus?: BuildingLegalStatus;
        controlStatus?: BuildingControlStatus;
        militaryUse?: BuildingMilitaryUse;
        observedUse?: string;
        protectedFunction?: string;
        classificationReason: string;
        evidence: string[];
    };
}

function textIncludesAny(text: string, terms: string[]): boolean {
    return terms.some((term) => text.includes(term));
}

function buildBuildingSuggestion(building: MapBuildingClassification): BuildingClassificationSuggestion | null {
    const evidence = [
        building.label ? `label:${building.label}` : undefined,
        building.notes ? `notes:${building.notes}` : undefined,
        building.observedUse ? `observedUse:${building.observedUse}` : undefined,
        building.protectedFunction ? `protectedFunction:${building.protectedFunction}` : undefined,
        ...(building.evidence ?? []),
    ].filter(Boolean) as string[];
    const text = evidence.join(' ').toLocaleLowerCase();
    let suggested: BuildingClassificationSuggestion['suggested'] | null = null;

    if (textIncludesAny(text, ['hospital', 'clinic', 'medical', 'ambulance', 'aid station'])) {
        suggested = {
            legalStatus: 'PROTECTED_MEDICAL',
            militaryUse: building.militaryUse === 'UNKNOWN' ? 'NONE' : building.militaryUse,
            observedUse: 'Medical facility',
            protectedFunction: 'Medical care',
            classificationReason: 'Building text indicates a protected medical function.',
            evidence,
        };
    } else if (textIncludesAny(text, ['school', 'university', 'college', 'kindergarten', 'classroom'])) {
        suggested = {
            legalStatus: 'PROTECTED_EDUCATIONAL',
            militaryUse: building.militaryUse === 'UNKNOWN' ? 'NONE' : building.militaryUse,
            observedUse: 'Educational facility',
            protectedFunction: 'Education',
            classificationReason: 'Building text indicates a protected educational function.',
            evidence,
        };
    } else if (textIncludesAny(text, ['church', 'mosque', 'synagogue', 'temple', 'religious', 'worship'])) {
        suggested = {
            legalStatus: 'PROTECTED_RELIGIOUS',
            militaryUse: building.militaryUse === 'UNKNOWN' ? 'NONE' : building.militaryUse,
            observedUse: 'Religious site',
            protectedFunction: 'Worship',
            classificationReason: 'Building text indicates a protected religious function.',
            evidence,
        };
    } else if (textIncludesAny(text, ['museum', 'heritage', 'cultural', 'monument', 'archive'])) {
        suggested = {
            legalStatus: 'CULTURAL_PROPERTY',
            militaryUse: building.militaryUse === 'UNKNOWN' ? 'NONE' : building.militaryUse,
            observedUse: 'Cultural property',
            protectedFunction: 'Cultural property',
            classificationReason: 'Building text indicates cultural property.',
            evidence,
        };
    } else if (textIncludesAny(text, ['command post', 'headquarters', 'hq', 'barracks', 'ammo', 'ammunition', 'radar', 'depot', 'firebase', 'checkpoint'])) {
        suggested = {
            legalStatus: 'MILITARY_OBJECTIVE',
            controlStatus: building.controlStatus === 'UNKNOWN' ? 'CONTROLLED' : building.controlStatus,
            militaryUse: textIncludesAny(text, ['confirmed', 'occupied', 'active', 'command post', 'headquarters', 'hq'])
                ? 'CONFIRMED'
                : 'OBSERVED',
            observedUse: 'Military use',
            classificationReason: 'Building text indicates military use or contribution to military action.',
            evidence,
        };
    } else if (textIncludesAny(text, ['power station', 'substation', 'bridge', 'telecom', 'water plant', 'fuel', 'rail station', 'port'])) {
        suggested = {
            legalStatus: 'DUAL_USE',
            militaryUse: building.militaryUse === 'UNKNOWN' ? 'SUSPECTED' : building.militaryUse,
            observedUse: 'Civilian infrastructure with possible military relevance',
            classificationReason: 'Building text indicates infrastructure that may support both civilian and military functions.',
            evidence,
        };
    } else if (building.factionId === 'CIV' && building.legalStatus === 'UNKNOWN') {
        suggested = {
            legalStatus: 'CIVILIAN_OBJECT',
            militaryUse: 'NONE',
            observedUse: 'Civilian object',
            classificationReason: 'Building is linked to the civilian faction and has no recorded military use.',
            evidence: evidence.length ? evidence : ['faction:CIV'],
        };
    }

    if (!suggested) return null;
    return {
        buildingId: building.id,
        label: building.label,
        current: {
            legalStatus: building.legalStatus,
            controlStatus: building.controlStatus,
            militaryUse: building.militaryUse,
        },
        suggested,
    };
}

async function suggestBuildingClassifications(
    context: McpToolContext,
    args: z.infer<typeof suggestBuildingClassificationsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const requestedIds = args.buildingIds?.length ? new Set(args.buildingIds) : null;
    const suggestions = (writable.phase.state.buildingClassifications ?? [])
        .filter((building) => !requestedIds || requestedIds.has(building.id))
        .filter((building) => args.includeAlreadyClassified || building.legalStatus === 'UNKNOWN')
        .map(buildBuildingSuggestion)
        .filter((suggestion): suggestion is BuildingClassificationSuggestion => Boolean(suggestion))
        .slice(0, args.maxSuggestions);

    return jsonResult({
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        suggestions,
        totalSuggestions: suggestions.length,
        guidance: 'Review suggestions as scenario-authored facts before writing them with update_building_classification. No confidence score is used or stored.',
    });
}

async function getAttackRiskSummary(
    context: McpToolContext,
    args: z.infer<typeof readPhaseSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const attackArrows = writable.phase.state.arrows.filter((arrow) => arrow.arrowType === 'ATTACK');
    const impacts = getScenarioBuildingStrikeImpacts(writable.phase.state);
    return jsonResult({
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        attackArrowCount: attackArrows.length,
        attackArrows: attackArrows.map((arrow) => ({
            id: arrow.id,
            faction: arrow.faction,
            munitionType: arrow.munitionType,
            targetDescription: arrow.targetDescription,
            burstRadius: arrow.burstRadius,
            to: arrow.to,
        })),
        impactedZones: getStrikeZoneImpacts(writable.phase.state),
        attackArrowsWithoutBlastRadius: attackArrows.filter((arrow) => !arrow.burstRadius).map((arrow) => arrow.id),
        coverage: 'Buildings are assessed only when they are classified and the arrow has a burstRadius. Zones are compared by position and label. An empty result does not mean that the attack is lawful.',
        impactedBuildingCount: new Set(impacts.map((impact) => impact.buildingId)).size,
        impacts: impacts.map((impact) => ({
            arrowId: impact.arrowId,
            buildingId: impact.buildingId,
            buildingLabel: impact.building.label,
            buildingLegalStatus: impact.building.legalStatus,
            buildingMilitaryUse: impact.building.militaryUse,
            distanceFromImpactMeters: Math.round(impact.distanceFromImpactMeters),
            blastRadiusMeters: impact.blastRadiusMeters,
            riskLevel: impact.riskLevel,
            warning: impact.warning,
        })),
    });
}

type GeoJsonFeature = Record<string, unknown>;

function positionInBbox(position: { lat: number; lng: number }, bbox: z.infer<typeof boundingBoxSchema>): boolean {
    const crossesAntimeridian = bbox.west > bbox.east;
    const lngInRange = crossesAntimeridian
        ? position.lng >= bbox.west || position.lng <= bbox.east
        : position.lng >= bbox.west && position.lng <= bbox.east;
    return position.lat >= bbox.south && position.lat <= bbox.north && lngInRange;
}

function offsetPosition(position: { lat: number; lng: number }, dxMeters = 0, dyMeters = 0): { lat: number; lng: number } {
    const metersPerDegreeLat = 111_320;
    const metersPerDegreeLng = Math.max(1, metersPerDegreeLat * Math.cos(position.lat * Math.PI / 180));
    return {
        lat: position.lat + (dyMeters / metersPerDegreeLat),
        lng: position.lng + (dxMeters / metersPerDegreeLng),
    };
}

function snapPositionToGrid(
    position: { lat: number; lng: number },
    origin: { lat: number; lng: number },
    gridSizeMeters: number,
): { lat: number; lng: number } {
    const metersPerDegreeLat = 111_320;
    const metersPerDegreeLng = Math.max(1, metersPerDegreeLat * Math.cos(origin.lat * Math.PI / 180));
    const dx = (position.lng - origin.lng) * metersPerDegreeLng;
    const dy = (position.lat - origin.lat) * metersPerDegreeLat;
    return offsetPosition(origin, Math.round(dx / gridSizeMeters) * gridSizeMeters, Math.round(dy / gridSizeMeters) * gridSizeMeters);
}

function getItemPositions(itemType: ScenarioMapItemType, item: ScenarioMapItem): Array<{ lat: number; lng: number }> {
    switch (itemType) {
        case 'UNIT':
            return [(item as MapUnit).position];
        case 'ARROW': {
            const arrow = item as MapArrow;
            return [arrow.from, ...(arrow.routePoints ?? arrow.routeWaypoints ?? []), arrow.to];
        }
        case 'RULER': {
            const ruler = item as MapRuler;
            return [ruler.from, ruler.to];
        }
        case 'IMAGE': {
            const image = item as MapOverlay;
            const [[south, west], [north, east]] = image.bounds;
            return [{ lat: south, lng: west }, { lat: north, lng: east }];
        }
        case 'ZONE':
            return [(item as MapZone).position];
        case 'BUILDING': {
            const building = item as MapBuildingClassification;
            return [building.centroid, ...building.footprint, ...(building.footprints ?? []).flat()];
        }
        case 'DRAWING':
            return (item as MapDrawing).points;
        case 'ANNOTATION':
            return [(item as MapAnnotation).position];
        default:
            return [];
    }
}

function itemIntersectsBbox(itemType: ScenarioMapItemType, item: ScenarioMapItem, bbox: z.infer<typeof boundingBoxSchema>): boolean {
    return getItemPositions(itemType, item).some((position) => positionInBbox(position, bbox));
}

function getPhaseItemsByType(state: ScenarioState, itemType: ScenarioMapItemType): ScenarioMapItem[] {
    return getScenarioMapItemRegistryEntry(itemType).getItems(state) as ScenarioMapItem[];
}

function summarizeMapItemForMcp(itemType: ScenarioMapItemType, item: ScenarioMapItem, includeGeometry = false): Record<string, unknown> {
    const base: Record<string, unknown> = {
        itemType,
        id: item.id,
        label: 'label' in item ? item.label : undefined,
        position: getItemPositions(itemType, item)[0],
    };
    if (itemType === 'BUILDING') {
        const building = item as MapBuildingClassification;
        base.legalStatus = building.legalStatus;
        base.controlStatus = building.controlStatus;
        base.militaryUse = building.militaryUse;
        base.source = building.source;
        base.sourceFeatureId = building.sourceFeatureId;
    }
    if (includeGeometry) base.geometry = getItemPositions(itemType, item);
    return base;
}

function mapFeaturePosition(feature: Record<string, unknown>): { lat: number; lng: number } | null {
    const geometry = isRecord(feature.geometry) ? feature.geometry : feature;
    const coordinates = geometry.coordinates;
    if (!Array.isArray(coordinates)) return null;
    const findCoord = (value: unknown): [number, number] | null => {
        if (Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'number') return [value[0], value[1]];
        if (Array.isArray(value)) {
            for (const child of value) {
                const found = findCoord(child);
                if (found) return found;
            }
        }
        return null;
    };
    const coordinate = findCoord(coordinates);
    return coordinate ? { lng: coordinate[0], lat: coordinate[1] } : null;
}

async function queryMapFeaturesInArea(
    context: McpToolContext,
    args: z.infer<typeof queryMapFeaturesInAreaSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const itemTypes = args.itemTypes ?? SCENARIO_MAP_ITEM_TYPE_VALUES;
    const scenarioFeatures = itemTypes.flatMap((itemType) => (
        getPhaseItemsByType(writable.phase.state, itemType)
            .filter((item) => itemIntersectsBbox(itemType, item, args.bbox))
            .map((item) => summarizeMapItemForMcp(itemType, item, args.includeGeometry))
    )).slice(0, args.limit);
    const visibleMapFeatures = args.includeMapFeatures
        ? (args.mapFeatures ?? [])
            .map((feature) => ({ feature, position: mapFeaturePosition(feature) }))
            .filter((entry) => entry.position && positionInBbox(entry.position, args.bbox))
            .slice(0, args.limit)
            .map((entry) => ({
                position: entry.position,
                properties: isRecord(entry.feature.properties) ? entry.feature.properties : undefined,
                geometryType: isRecord(entry.feature.geometry) ? entry.feature.geometry.type : entry.feature.type,
            }))
        : [];

    return jsonResult({
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        bbox: args.bbox,
        scenarioFeatures,
        visibleMapFeatures,
        counts: {
            scenarioFeatures: scenarioFeatures.length,
            visibleMapFeatures: visibleMapFeatures.length,
        },
    });
}

function geoJsonCoordinatesToPosition(coordinate: unknown): { lat: number; lng: number } | null {
    if (!Array.isArray(coordinate) || typeof coordinate[0] !== 'number' || typeof coordinate[1] !== 'number') return null;
    return { lng: coordinate[0], lat: coordinate[1] };
}

function geoJsonRingToPositions(ring: unknown): Array<{ lat: number; lng: number }> {
    if (!Array.isArray(ring)) return [];
    const positions = ring.map(geoJsonCoordinatesToPosition).filter((position): position is { lat: number; lng: number } => Boolean(position));
    if (positions.length > 1) {
        const first = positions[0];
        const last = positions[positions.length - 1];
        if (first.lat === last.lat && first.lng === last.lng) return positions.slice(0, -1);
    }
    return positions;
}

function stringProperty(properties: Record<string, unknown>, keys: string[]): string | undefined {
    for (const key of keys) {
        const value = properties[key];
        if (typeof value === 'string' && value.trim()) return value;
    }
    return undefined;
}

function boolishProperty(properties: Record<string, unknown>, key: string): boolean {
    const value = properties[key];
    return value === true || value === 'true' || value === 1 || value === '1';
}

function validEnumValue<T extends readonly string[]>(values: T, value: unknown): T[number] | undefined {
    return typeof value === 'string' && (values as readonly string[]).includes(value) ? value as T[number] : undefined;
}

function featureProperties(feature: GeoJsonFeature): Record<string, unknown> {
    return isRecord(feature.properties) ? feature.properties : {};
}

function createItemsFromGeoJsonFeature(
    feature: GeoJsonFeature,
    args: z.infer<typeof importGeojsonLayerSchema>,
    featureIndex: number,
    factions: FactionDefinition[],
): Array<{ itemType: ScenarioMapItemType; item: ScenarioMapItem }> {
    const geometry = isRecord(feature.geometry) ? feature.geometry : {};
    const properties = featureProperties(feature);
    const type = geometry.type;
    const coordinates = geometry.coordinates;
    const label = stringProperty(properties, ['label', 'name', 'title']) ?? `GeoJSON ${featureIndex + 1}`;
    const color = stringProperty(properties, ['color', 'stroke', 'fill']) ?? args.defaultColor ?? '#f59e0b';
    const faction = stringProperty(properties, ['faction', 'factionId']) ?? args.defaultFaction;

    if (type === 'Point') {
        const position = geoJsonCoordinatesToPosition(coordinates);
        if (!position) return [];
        const unitType = stringProperty(properties, ['unitType', 'type']);
        if ((args.mode === 'MIXED' || args.mode === 'ANNOTATIONS') && faction && unitType && stringProperty(properties, ['itemType']) === 'UNIT') {
            return [{
                itemType: 'UNIT',
                item: {
                    id: generateId(),
                    faction,
                    type: unitType,
                    position,
                    label,
                    status: validEnumValue(UNIT_STATUS_VALUES, properties.status) ?? 'ACTIVE',
                    context: stringProperty(properties, ['context', 'description', 'notes']),
                } as MapUnit,
            }];
        }
        return [{
            itemType: 'ANNOTATION',
            item: {
                id: generateId(),
                position,
                text: stringProperty(properties, ['text', 'description', 'notes']) ?? label,
                color,
            } as MapAnnotation,
        }];
    }

    if (type === 'LineString') {
        const points = geoJsonRingToPositions(coordinates);
        if (points.length < 2) return [];
        return [{ itemType: 'DRAWING', item: { id: generateId(), points, color } as MapDrawing }];
    }

    if (type === 'Polygon') {
        const rings = Array.isArray(coordinates) ? coordinates : [];
        const footprint = geoJsonRingToPositions(rings[0]);
        if (footprint.length < 3) return [];
        const shouldCreateBuilding = args.mode === 'BUILDINGS'
            || (args.mode === 'MIXED' && (
                boolishProperty(properties, 'building')
                || validEnumValue(BUILDING_LEGAL_STATUS_VALUES, properties.legalStatus) !== undefined
                || stringProperty(properties, ['sourceFeatureId', 'osm_id']) !== undefined
            ));
        if (shouldCreateBuilding) {
            return [{
                itemType: 'BUILDING',
                item: createBuildingClassification({
                    center: getBuildingCentroid(footprint),
                    footprint,
                    selectedFaction: faction,
                    legalStatus: validEnumValue(BUILDING_LEGAL_STATUS_VALUES, properties.legalStatus) ?? args.defaultLegalStatus ?? 'UNKNOWN',
                    controlStatus: validEnumValue(BUILDING_CONTROL_STATUS_VALUES, properties.controlStatus),
                    militaryUse: validEnumValue(BUILDING_MILITARY_USE_VALUES, properties.militaryUse),
                    sourceFeatureId: stringProperty(properties, ['sourceFeatureId', 'id', 'osm_id']),
                    label,
                    notes: stringProperty(properties, ['notes', 'description']),
                    classificationReason: stringProperty(properties, ['classificationReason']),
                    observedUse: stringProperty(properties, ['observedUse']),
                    protectedFunction: stringProperty(properties, ['protectedFunction']),
                    classificationNotes: stringProperty(properties, ['classificationNotes']),
                    color,
                    factions,
                    source: 'IMPORTED',
                }),
            }];
        }
        return [{ itemType: 'DRAWING', item: { id: generateId(), points: [...footprint, footprint[0]], color } as MapDrawing }];
    }

    if (type === 'MultiPolygon') {
        const polygons = Array.isArray(coordinates) ? coordinates : [];
        return polygons.flatMap((polygon, polygonIndex) => createItemsFromGeoJsonFeature({
            ...feature,
            geometry: { type: 'Polygon', coordinates: polygon },
            properties: { ...properties, label: `${label} ${polygonIndex + 1}` },
        }, args, featureIndex + polygonIndex, factions));
    }

    return [];
}

async function importGeojsonLayer(
    context: McpToolContext,
    args: z.infer<typeof importGeojsonLayerSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const items = args.featureCollection.features.flatMap((feature, index) => createItemsFromGeoJsonFeature(feature, args, index, writable.file.factions));
    const itemTypes = Array.from(new Set(items.map((entry) => entry.itemType)));
    if (items.length === 0 || itemTypes.length === 0) throw new Error('GeoJSON import did not produce any supported scenario items.');
    const layerId = args.layerId ?? `geojson-${generateId()}`;
    const layer: ScenarioLayer = {
        id: layerId,
        label: args.layerLabel ?? 'Imported GeoJSON',
        kind: 'REFERENCE',
        sourceType: 'EXTERNAL_VECTOR',
        itemTypes,
        itemIds: items.map((entry) => entry.item.id),
        sourceIds: [`geojson:${layerId}`],
        zIndex: 25,
        visible: args.visible,
        locked: args.locked,
        opacity: args.opacity,
        createdAt: Date.now(),
        updatedAt: Date.now(),
    };
    const commands: ScenarioEditCommand[] = [
        { commandId: createScenarioEditCommandId('mcp-geojson-layer'), type: 'layer.upsert', layer },
        ...items.map((entry): ScenarioEditCommand => ({
            commandId: createScenarioEditCommandId('mcp-geojson-item'),
            type: 'item.create',
            itemType: entry.itemType,
            item: entry.item,
            layerId,
        } as ScenarioEditCommand)),
    ];
    return applyPhaseCommandsWithPreview(context, args, noteTarget, {
        toolName: 'import_geojson_layer',
        summary: `Imported ${items.length} GeoJSON feature(s) to layer ${layer.label}.`,
        commands,
        response: { layer, importedCount: items.length, itemTypes: countByField(items, 'itemType') },
        undoCommands: items.map((entry) => createDeleteUndoCommand(entry.itemType, [entry.item.id])),
    });
}

function positionToGeoJsonCoordinate(position: { lat: number; lng: number }): [number, number] {
    return [position.lng, position.lat];
}

function scenarioItemToGeoJsonFeature(itemType: ScenarioMapItemType, item: ScenarioMapItem, layerId?: string): GeoJsonFeature | null {
    const properties: Record<string, unknown> = {
        id: item.id,
        itemType,
        layerId,
        label: 'label' in item ? item.label : undefined,
    };
    if (itemType === 'UNIT') {
        const unit = item as MapUnit;
        return { type: 'Feature', geometry: { type: 'Point', coordinates: positionToGeoJsonCoordinate(unit.position) }, properties: { ...properties, faction: unit.faction, unitType: unit.type, status: unit.status, context: unit.context } };
    }
    if (itemType === 'ANNOTATION') {
        const annotation = item as MapAnnotation;
        return { type: 'Feature', geometry: { type: 'Point', coordinates: positionToGeoJsonCoordinate(annotation.position) }, properties: { ...properties, text: annotation.text, color: annotation.color } };
    }
    if (itemType === 'ARROW') {
        const arrow = item as MapArrow;
        return { type: 'Feature', geometry: { type: 'LineString', coordinates: [arrow.from, ...(arrow.routePoints ?? arrow.routeWaypoints ?? []), arrow.to].map(positionToGeoJsonCoordinate) }, properties: { ...properties, faction: arrow.faction, arrowType: arrow.arrowType, color: arrow.color, routeSnapMode: arrow.routeSnapMode } };
    }
    if (itemType === 'RULER') {
        const ruler = item as MapRuler;
        return { type: 'Feature', geometry: { type: 'LineString', coordinates: [ruler.from, ruler.to].map(positionToGeoJsonCoordinate) }, properties: { ...properties, label: ruler.label } };
    }
    if (itemType === 'DRAWING') {
        const drawing = item as MapDrawing;
        return { type: 'Feature', geometry: { type: 'LineString', coordinates: drawing.points.map(positionToGeoJsonCoordinate) }, properties: { ...properties, color: drawing.color } };
    }
    if (itemType === 'BUILDING') {
        const building = item as MapBuildingClassification;
        return {
            type: 'Feature',
            geometry: { type: 'Polygon', coordinates: [[...building.footprint, building.footprint[0]].map(positionToGeoJsonCoordinate)] },
            properties: {
                ...properties,
                legalStatus: building.legalStatus,
                controlStatus: building.controlStatus,
                militaryUse: building.militaryUse,
                factionId: building.factionId,
                source: building.source,
                sourceFeatureId: building.sourceFeatureId,
                notes: building.notes,
                observedUse: building.observedUse,
                protectedFunction: building.protectedFunction,
            },
        };
    }
    if (itemType === 'ZONE') {
        const zone = item as MapZone;
        return { type: 'Feature', geometry: { type: 'Point', coordinates: positionToGeoJsonCoordinate(zone.position) }, properties: { ...properties, zoneType: zone.type, radius: zone.radius, width: zone.width, height: zone.height, color: zone.color } };
    }
    return null;
}

async function exportGeojsonLayer(
    context: McpToolContext,
    args: z.infer<typeof exportGeojsonLayerSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const layer = args.layerId ? writable.phase.state.layerStack?.find((candidate) => candidate.id === args.layerId) : undefined;
    const itemIds = new Set(args.itemIds ?? layer?.itemIds ?? []);
    const itemTypes = args.itemTypes ?? layer?.itemTypes ?? SCENARIO_MAP_ITEM_TYPE_VALUES;
    const features = itemTypes.flatMap((itemType) => (
        getPhaseItemsByType(writable.phase.state, itemType)
            .filter((item) => itemIds.size === 0 || itemIds.has(item.id))
            .map((item) => scenarioItemToGeoJsonFeature(itemType, item, layer?.id))
            .filter((feature): feature is GeoJsonFeature => Boolean(feature))
    ));
    const featureCollection = {
        type: 'FeatureCollection',
        ...(args.includeLayerMetadata ? { properties: { layer, phaseId: writable.phase.id, phaseName: writable.phase.name } } : {}),
        features,
    };
    return jsonResult({
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        layer,
        featureCount: features.length,
        featureCollection,
    });
}

async function updatePhase(
    context: McpToolContext,
    args: z.infer<typeof updatePhaseSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    const nextState: ScenarioState = {
        ...writable.phase.state,
        ...(args.notes !== undefined ? { notes: args.notes } : {}),
        ...(args.operationalNotes !== undefined ? { operationalNotes: args.operationalNotes } : {}),
        ...(args.roe !== undefined ? { roe: args.roe } : {}),
        ...(args.environment ? { environment: { ...writable.phase.state.environment, ...args.environment } } : {}),
    };
    replaceWritablePhase(writable, {
        ...writable.phase,
        ...(args.name !== undefined ? { name: args.name } : {}),
        ...(args.camera
            ? {
                camera: {
                    center: args.camera.center,
                    zoom: args.camera.zoom ?? writable.phase.camera?.zoom ?? 13,
                },
            }
            : {}),
        state: nextState,
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'update_phase', 'Updated phase metadata and context.', before);
}

async function addUnits(
    context: McpToolContext,
    args: z.infer<typeof addUnitsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    const { factions, unitDefinitions } = writable.file;
    const units = args.units.map((unit) => createUnitFromInput(resolveUnitIds(unit, factions, unitDefinitions)));
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: { ...writable.phase.state, units: [...writable.phase.state.units, ...units] },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'add_units', `Added ${units.length} unit(s).`, before, { units }, { itemType: 'UNIT', items: units });
}

async function addArrows(
    context: McpToolContext,
    args: z.infer<typeof addArrowsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    const arrows = args.arrows.map(createArrowFromInput);
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: { ...writable.phase.state, arrows: [...writable.phase.state.arrows, ...arrows] },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'add_arrows', `Added ${arrows.length} arrow(s).`, before, { arrows }, { itemType: 'ARROW', items: arrows });
}

async function addZones(
    context: McpToolContext,
    args: z.infer<typeof addZonesSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    const zones = args.zones.map(createZoneFromInput);
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: { ...writable.phase.state, zones: [...writable.phase.state.zones, ...zones] },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'add_zones', `Added ${zones.length} zone(s).`, before, { zones }, { itemType: 'ZONE', items: zones });
}

async function addBuildingClassifications(
    context: McpToolContext,
    args: z.infer<typeof addBuildingClassificationsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    const buildings = args.buildings.map((building) => createBuildingFromInput(building, writable.file.factions));
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: {
            ...writable.phase.state,
            buildingClassifications: [
                ...(writable.phase.state.buildingClassifications ?? []),
                ...buildings,
            ],
        },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'add_building_classifications', `Added ${buildings.length} building classification(s).`, before, { buildings }, { itemType: 'BUILDING', items: buildings });
}

async function addDecisionPoints(
    context: McpToolContext,
    args: z.infer<typeof addDecisionPointsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    const decisionPoints: DecisionPoint[] = args.decisionPoints.map((decision) => ({
        id: decision.id ?? generateId(),
        phaseId: writable.phase.id,
        title: decision.title,
        description: decision.description,
        legalImplications: decision.legalImplications,
        timeConstraint: decision.timeConstraint,
        options: decision.options.map((option) => ({
            id: option.id ?? generateId(),
            label: option.label,
            description: option.description,
            consequences: option.consequences,
            legalAssessment: option.legalAssessment as LegalAssessment | undefined,
        })),
    }));
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: {
            ...writable.phase.state,
            decisionPoints: [...(writable.phase.state.decisionPoints ?? []), ...decisionPoints],
        },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'add_decision_points', `Added ${decisionPoints.length} decision point(s).`, before, { decisionPoints });
}

async function addInjects(
    context: McpToolContext,
    args: z.infer<typeof addInjectsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    const injects: ScenarioInject[] = args.injects.map((inject) => ({
        id: inject.id ?? generateId(),
        phaseId: writable.phase.id,
        type: inject.type,
        title: inject.title,
        description: inject.description,
        timestamp: inject.timestamp,
        impact: inject.impact,
        requiresAction: inject.requiresAction,
        relatedDecisionPointId: inject.relatedDecisionPointId,
    }));
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: {
            ...writable.phase.state,
            injects: [...(writable.phase.state.injects ?? []), ...injects],
        },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'add_injects', `Added ${injects.length} inject(s).`, before, { injects });
}

async function createRoutePlan(
    context: McpToolContext,
    args: z.infer<typeof createRoutePlanSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    const makeArrow = async (from: { lat: number; lng: number }, to: { lat: number; lng: number }, waypoints: Array<{ lat: number; lng: number }>, index?: number): Promise<MapArrow> => {
        const routeFields = await resolveRouteArrowFields({
            start: from,
            end: to,
            waypoints,
            snapMode: args.routeSnapMode,
        });
        return {
            id: generateId(),
            from,
            to,
            faction: args.faction,
            arrowType: 'MOVEMENT',
            label: index === undefined ? args.label : [args.label, `Leg ${index + 1}`].filter(Boolean).join(' - '),
            color: args.color ?? (args.faction === 'RED' ? '#ef4444' : '#3b82f6'),
            targetDescription: args.description ?? args.label,
            sourceUnitId: index === undefined || index === 0 ? args.sourceUnitId : undefined,
            targetUnitId: index === undefined || index === args.waypoints.length - 2 ? args.targetUnitId : undefined,
            ...routeFields,
        };
    };
    const arrows = args.splitIntoLegs
        ? await Promise.all(args.waypoints.slice(0, -1).map((from, index) => makeArrow(from, args.waypoints[index + 1], [], index)))
        : [await makeArrow(args.waypoints[0], args.waypoints[args.waypoints.length - 1], args.waypoints.slice(1, -1))];
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: {
            ...writable.phase.state,
            arrows: [...writable.phase.state.arrows, ...arrows],
        },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'create_route_plan', `Created route plan with ${arrows.length} arrow(s).`, before, { arrows }, { itemType: 'ARROW', items: arrows });
}

async function routeRecalculate(
    context: McpToolContext,
    args: z.infer<typeof routeRecalculateSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    const targetIds = args.arrowIds ? new Set(args.arrowIds) : null;
    const recalculated: MapArrow[] = [];
    const arrows = await Promise.all(writable.phase.state.arrows.map(async (arrow) => {
        if (arrow.arrowType !== 'MOVEMENT' || (targetIds && !targetIds.has(arrow.id))) return arrow;
        const waypoints = arrow.routeWaypoints ?? (arrow.routePoints ? arrow.routePoints.slice(1, -1) : []);
        const routeFields = await resolveRouteArrowFields({
            start: arrow.from,
            end: arrow.to,
            waypoints,
            snapMode: args.routeSnapMode ?? arrow.routeSnapMode ?? 'ROAD',
        });
        const nextArrow: MapArrow = {
            ...arrow,
            routeSnapMode: args.routeSnapMode ?? arrow.routeSnapMode,
            ...routeFields,
        };
        recalculated.push(nextArrow);
        return nextArrow;
    }));
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: { ...writable.phase.state, arrows },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'route_recalculate', `Recalculated ${recalculated.length} route(s).`, before, {
        arrows: recalculated,
    });
}

function normalizeDecisionPointInput(decision: z.infer<typeof decisionPointSchema>, phaseId: string): DecisionPoint {
    return {
        id: decision.id ?? generateId(),
        phaseId,
        title: decision.title,
        description: decision.description,
        legalImplications: decision.legalImplications,
        timeConstraint: decision.timeConstraint,
        options: decision.options.map((option) => ({
            id: option.id ?? generateId(),
            label: option.label,
            description: option.description,
            consequences: option.consequences,
            legalAssessment: option.legalAssessment as LegalAssessment | undefined,
        })),
    };
}

function normalizeInjectInput(inject: z.infer<typeof scenarioInjectSchema>, phaseId: string): ScenarioInject {
    return {
        id: inject.id ?? generateId(),
        phaseId,
        type: inject.type,
        title: inject.title,
        description: inject.description,
        timestamp: inject.timestamp,
        impact: inject.impact,
        requiresAction: inject.requiresAction,
        relatedDecisionPointId: inject.relatedDecisionPointId,
    };
}

async function manageScenarioObjectives(
    context: McpToolContext,
    args: z.infer<typeof manageScenarioObjectivesSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    let learningObjectives = [...(writable.phase.state.learningObjectives ?? [])];
    let decisionPoints = [...(writable.phase.state.decisionPoints ?? [])];
    let injects = [...(writable.phase.state.injects ?? [])];
    const nextDecisionPoints = (args.decisionPoints ?? []).map((decision) => normalizeDecisionPointInput(decision, writable.phase.id));
    const nextInjects = (args.injects ?? []).map((inject) => normalizeInjectInput(inject, writable.phase.id));

    if (args.action === 'REPLACE') {
        if (args.learningObjectives) learningObjectives = [...args.learningObjectives];
        if (args.decisionPoints) decisionPoints = nextDecisionPoints;
        if (args.injects) injects = nextInjects;
    } else if (args.action === 'DELETE') {
        const decisionIds = new Set(args.decisionPointIds ?? []);
        const injectIds = new Set(args.injectIds ?? []);
        const objectiveRemovals = new Set(args.learningObjectives ?? []);
        if (args.clearLearningObjectives) {
            learningObjectives = [];
        } else if (objectiveRemovals.size) {
            learningObjectives = learningObjectives.filter((objective) => !objectiveRemovals.has(objective));
        }
        if (decisionIds.size) decisionPoints = decisionPoints.filter((decision) => !decisionIds.has(decision.id));
        if (injectIds.size) injects = injects.filter((inject) => !injectIds.has(inject.id));
    } else {
        if (args.learningObjectives) {
            learningObjectives = Array.from(new Set([...learningObjectives, ...args.learningObjectives]));
        }
        if (nextDecisionPoints.length) {
            const byId = new Map(decisionPoints.map((decision) => [decision.id, decision]));
            nextDecisionPoints.forEach((decision) => byId.set(decision.id, decision));
            decisionPoints = Array.from(byId.values());
        }
        if (nextInjects.length) {
            const byId = new Map(injects.map((inject) => [inject.id, inject]));
            nextInjects.forEach((inject) => byId.set(inject.id, inject));
            injects = Array.from(byId.values());
        }
    }

    replaceWritablePhase(writable, {
        ...writable.phase,
        state: {
            ...writable.phase.state,
            learningObjectives,
            decisionPoints,
            injects,
        },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'manage_scenario_objectives', `${args.action.toLowerCase()} scenario objectives.`, before, {
        learningObjectives,
        decisionPoints,
        injects,
    });
}

function transformPositionForBulk(
    position: { lat: number; lng: number },
    args: z.infer<typeof bulkTransformMapItemsSchema>,
): { lat: number; lng: number } {
    if (args.action === 'RESNAP') {
        return snapPositionToGrid(position, args.snapOrigin as { lat: number; lng: number }, args.gridSizeMeters as number);
    }
    return offsetPosition(position, args.dxMeters ?? 0, args.dyMeters ?? 0);
}

function transformMapItemForBulk(
    itemType: ScenarioMapItemType,
    item: ScenarioMapItem,
    args: z.infer<typeof bulkTransformMapItemsSchema>,
    newId?: string,
): ScenarioMapItem {
    const base = cloneJsonValue(item) as ScenarioMapItem;
    if (newId) {
        (base as { id: string }).id = newId;
        if ('label' in base && typeof base.label === 'string') {
            base.label = `${base.label} ${args.duplicateSuffix}`.trim();
        }
    }
    switch (itemType) {
        case 'UNIT':
            (base as MapUnit).position = transformPositionForBulk((base as MapUnit).position, args);
            break;
        case 'ARROW': {
            const arrow = base as MapArrow;
            arrow.from = transformPositionForBulk(arrow.from, args);
            arrow.to = transformPositionForBulk(arrow.to, args);
            if (arrow.routePoints) arrow.routePoints = arrow.routePoints.map((point) => transformPositionForBulk(point, args));
            if (arrow.routeWaypoints) arrow.routeWaypoints = arrow.routeWaypoints.map((point) => transformPositionForBulk(point, args));
            break;
        }
        case 'RULER': {
            const ruler = base as MapRuler;
            ruler.from = transformPositionForBulk(ruler.from, args);
            ruler.to = transformPositionForBulk(ruler.to, args);
            break;
        }
        case 'IMAGE': {
            const image = base as MapOverlay;
            const [southWest, northEast] = image.bounds;
            const nextSouthWest = transformPositionForBulk({ lat: southWest[0], lng: southWest[1] }, args);
            const nextNorthEast = transformPositionForBulk({ lat: northEast[0], lng: northEast[1] }, args);
            image.bounds = [[nextSouthWest.lat, nextSouthWest.lng], [nextNorthEast.lat, nextNorthEast.lng]];
            break;
        }
        case 'ZONE':
            (base as MapZone).position = transformPositionForBulk((base as MapZone).position, args);
            break;
        case 'BUILDING': {
            const building = base as MapBuildingClassification;
            building.footprint = building.footprint.map((point) => transformPositionForBulk(point, args));
            building.footprints = building.footprints?.map((footprint) => footprint.map((point) => transformPositionForBulk(point, args)));
            building.centroid = getBuildingCentroid(building.footprint);
            building.updatedAt = Date.now();
            break;
        }
        case 'DRAWING':
            (base as MapDrawing).points = (base as MapDrawing).points.map((point) => transformPositionForBulk(point, args));
            break;
        case 'ANNOTATION':
            (base as MapAnnotation).position = transformPositionForBulk((base as MapAnnotation).position, args);
            break;
        default:
            break;
    }
    return base;
}

function selectBulkTransformItems(
    state: ScenarioState,
    args: z.infer<typeof bulkTransformMapItemsSchema>,
): Array<{ itemType: ScenarioMapItemType; item: ScenarioMapItem }> {
    if (args.items?.length) {
        return args.items.map((reference) => {
            const item = getScenarioMapItemRegistryEntry(reference.itemType).find(state, reference.itemId) as ScenarioMapItem | undefined;
            if (!item) throw new Error(`Map item not found: ${reference.itemType} ${reference.itemId}`);
            return { itemType: reference.itemType, item };
        });
    }
    const itemTypes = args.itemTypes ?? SCENARIO_MAP_ITEM_TYPE_VALUES;
    return itemTypes.flatMap((itemType) => getPhaseItemsByType(state, itemType)
        .filter((item) => args.bbox ? itemIntersectsBbox(itemType, item, args.bbox) : true)
        .map((item) => ({ itemType, item })));
}

async function bulkTransformMapItems(
    context: McpToolContext,
    args: z.infer<typeof bulkTransformMapItemsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const selected = selectBulkTransformItems(writable.phase.state, args);
    if (selected.length === 0) throw new Error('No map items matched the bulk transform selection.');
    let commands: ScenarioEditCommand[] = [];

    if (args.action === 'DELETE') {
        const idsByType = selected.reduce<Map<ScenarioMapItemType, string[]>>((groups, entry) => {
            groups.set(entry.itemType, [...(groups.get(entry.itemType) ?? []), entry.item.id]);
            return groups;
        }, new Map());
        commands = Array.from(idsByType.entries()).map(([itemType, itemIds]) => ({
            commandId: createScenarioEditCommandId('mcp-bulk-delete'),
            type: 'item.delete',
            itemType,
            itemIds,
        } as ScenarioEditCommand));
    } else if (args.action === 'DUPLICATE') {
        commands = selected.map((entry) => ({
            commandId: createScenarioEditCommandId('mcp-bulk-duplicate'),
            type: 'item.create',
            itemType: entry.itemType,
            item: transformMapItemForBulk(entry.itemType, entry.item, args, generateId()),
        } as ScenarioEditCommand));
    } else {
        commands = selected.map((entry) => ({
            commandId: createScenarioEditCommandId('mcp-bulk-transform'),
            type: 'item.replace',
            itemType: entry.itemType,
            item: transformMapItemForBulk(entry.itemType, entry.item, args),
        } as ScenarioEditCommand));
    }

    return applyPhaseCommandsWithPreview(context, args, noteTarget, {
        toolName: 'bulk_transform_map_items',
        summary: `${args.action.toLowerCase()} ${selected.length} map item(s).`,
        commands,
        response: {
            action: args.action,
            selectedCount: selected.length,
            selected: selected.map((entry) => ({ itemType: entry.itemType, itemId: entry.item.id })),
        },
        undoCommands: args.action === 'DUPLICATE'
            ? commands.flatMap((command) => undoForCreatedCommand(command) ?? [])
            : undefined,
    });
}

async function addMissionBinderDocuments(
    context: McpToolContext,
    args: z.infer<typeof addMissionBinderDocumentsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    const documents: Attachment[] = args.documents.map((document) => ({
        name: document.name,
        mimeType: document.mimeType,
        data: document.data,
    }));
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: {
            ...writable.phase.state,
            missionBinder: [...(writable.phase.state.missionBinder ?? []), ...documents],
        },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'add_mission_binder_documents', `Added ${documents.length} mission binder document(s).`, before, {
        documents: documents.map((document) => ({
            name: document.name,
            mimeType: document.mimeType,
        })),
    });
}

function normalizeMissionBinderDocument(document: z.infer<typeof managedMissionBinderDocumentInputSchema>, existing?: Attachment): Attachment {
    const now = Date.now();
    return {
        id: document.id ?? existing?.id ?? generateId(),
        name: document.name,
        mimeType: document.mimeType,
        data: document.data,
        kind: document.kind ?? existing?.kind,
        tags: document.tags ?? existing?.tags,
        summary: document.summary ?? existing?.summary,
        source: document.source ?? existing?.source,
        uploadedAt: existing?.uploadedAt ?? now,
        updatedAt: now,
    };
}

function summarizeMissionBinderDocument(document: Attachment, includeData = false): Record<string, unknown> {
    return {
        id: document.id,
        name: document.name,
        mimeType: document.mimeType,
        kind: document.kind,
        tags: document.tags ?? [],
        summary: document.summary,
        source: document.source,
        uploadedAt: document.uploadedAt,
        updatedAt: document.updatedAt,
        dataSize: document.data.length,
        ...(includeData ? { data: document.data } : {}),
    };
}

async function manageMissionBinder(
    context: McpToolContext,
    args: z.infer<typeof manageMissionBinderSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    let missionBinder = [...(writable.phase.state.missionBinder ?? [])];
    const targetNames = new Set(args.documentNames ?? []);

    if (args.action === 'SUMMARIZE') {
        return jsonResult({
            slot: summarizeSlot(writable.slot),
            phase: describePhase(writable),
            documents: missionBinder.map((document) => summarizeMissionBinderDocument(document, args.includeData)),
            documentCount: missionBinder.length,
            tags: Array.from(new Set(missionBinder.flatMap((document) => document.tags ?? []))).sort(),
            kinds: countByField(missionBinder, 'kind', 'OTHER'),
        });
    }

    if (args.action === 'REPLACE') {
        missionBinder = (args.documents ?? []).map((document) => normalizeMissionBinderDocument(document));
    } else if (args.action === 'UPSERT') {
        const incoming = args.documents ?? [];
        incoming.forEach((document) => {
            const existingIndex = missionBinder.findIndex((candidate) => candidate.name === document.name || (document.id && candidate.id === document.id));
            const existing = existingIndex >= 0 ? missionBinder[existingIndex] : undefined;
            const normalized = normalizeMissionBinderDocument(document, existing);
            missionBinder = existingIndex >= 0
                ? missionBinder.map((candidate, index) => index === existingIndex ? normalized : candidate)
                : [...missionBinder, normalized];
        });
    } else if (args.action === 'DELETE') {
        missionBinder = missionBinder.filter((document) => !targetNames.has(document.name));
    } else if (args.action === 'TAG') {
        missionBinder = missionBinder.map((document) => {
            if (!targetNames.has(document.name)) return document;
            return {
                ...document,
                ...(args.kind !== undefined ? { kind: args.kind } : {}),
                ...(args.tags !== undefined ? { tags: Array.from(new Set([...(document.tags ?? []), ...args.tags])) } : {}),
                ...(args.summary !== undefined ? { summary: args.summary } : {}),
                ...(args.source !== undefined ? { source: args.source } : {}),
                updatedAt: Date.now(),
            };
        });
    }

    replaceWritablePhase(writable, {
        ...writable.phase,
        state: {
            ...writable.phase.state,
            missionBinder,
        },
    });

    return saveOrPreviewPhaseMutation(context, writable, args, 'manage_mission_binder', `${args.action.toLowerCase()} mission binder documents.`, before, {
        action: args.action,
        documents: missionBinder.map((document) => summarizeMissionBinderDocument(document, args.includeData)),
        documentCount: missionBinder.length,
    });
}

async function setPhaseEnvironment(
    context: McpToolContext,
    args: z.infer<typeof setPhaseEnvironmentSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: {
            ...writable.phase.state,
            environment: {
                ...writable.phase.state.environment,
                ...(args.time !== undefined ? { time: args.time } : {}),
                ...(args.weather !== undefined ? { weather: args.weather } : {}),
                ...(args.windSpeed !== undefined ? { windSpeed: args.windSpeed } : {}),
                ...(args.visibility !== undefined ? { visibility: args.visibility } : {}),
                ...(args.civilianPattern !== undefined ? { civilianPattern: args.civilianPattern } : {}),
                ...(args.civilianDensity !== undefined ? { civilianDensity: args.civilianDensity } : {}),
                ...(args.terrain !== undefined ? { terrain: args.terrain } : {}),
                ...(args.difficulty !== undefined ? { difficulty: args.difficulty } : {}),
                ...(args.trainingObjectives !== undefined ? { trainingObjectives: args.trainingObjectives } : {}),
            },
        },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'set_phase_environment', 'Updated phase environment.', before, {
        environment: writable.phase.state.environment,
    });
}

async function setPhaseNotesRoe(
    context: McpToolContext,
    args: z.infer<typeof setPhaseNotesRoeSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: {
            ...writable.phase.state,
            ...(args.notes !== undefined ? { notes: args.notes } : {}),
            ...(args.operationalNotes !== undefined ? { operationalNotes: args.operationalNotes } : {}),
            ...(args.roe !== undefined ? { roe: args.roe } : {}),
        },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'set_phase_notes_roe', 'Updated phase notes and ROE.', before);
}

async function setCamera(
    context: McpToolContext,
    args: z.infer<typeof setCameraSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    replaceWritablePhase(writable, {
        ...writable.phase,
        camera: {
            center: { lat: args.lat, lng: args.lng },
            zoom: args.zoom,
            ...(args.bearing !== undefined ? { bearing: args.bearing } : {}),
            ...(args.pitch !== undefined ? { pitch: args.pitch } : {}),
        },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'set_camera', 'Updated phase camera.', before, {
        camera: writable.phase.camera,
    });
}

function createAnnotationFromInput(annotation: z.infer<typeof annotationInputSchema>): MapAnnotation {
    return {
        id: annotation.id ?? generateId(),
        position: { lat: annotation.lat, lng: annotation.lng },
        text: annotation.text,
        color: annotation.color,
    };
}

function createRulerFromInput(ruler: z.infer<typeof rulerInputSchema>): MapRuler {
    return {
        id: ruler.id ?? generateId(),
        from: ruler.from,
        to: ruler.to,
        label: ruler.label,
        expiresAt: ruler.expiresAt,
    };
}

function createDrawingFromInput(drawing: z.infer<typeof drawingInputSchema>): MapDrawing {
    return {
        id: drawing.id ?? generateId(),
        points: drawing.points,
        color: drawing.color,
        expiresAt: drawing.expiresAt,
    };
}

function createMapImageFromInput(image: z.infer<typeof mapImageInputSchema>): MapOverlay {
    // Agents give longitude first, as in GeoJSON. The app stores latitude first.
    const [[west, south], [east, north]] = image.bounds;
    return {
        id: image.id ?? generateId(),
        url: image.url,
        bounds: [[south, west], [north, east]],
        opacity: image.opacity,
        locked: image.locked,
        label: image.label,
        rotationDegrees: image.rotationDegrees,
    };
}

async function applyPhaseCommandsWithPreview(
    context: McpToolContext,
    args: PhaseTarget & { dryRun?: boolean },
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
    input: {
        toolName: string;
        summary: string;
        commands: ScenarioEditCommand[];
        response?: Record<string, unknown>;
        undoCommands?: ScenarioEditCommand[];
    },
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    const nextState = applyScenarioEditCommands(writable.phase.state, input.commands);
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: nextState,
    });
    const after = summarizePhaseCounts(writable.file.slides[writable.phaseIndex]);

    if (args.dryRun) {
        return jsonResult({
            dryRun: true,
            slot: summarizeSlot(writable.slot),
            phase: describePhase(writable),
            before,
            after,
            summary: input.summary,
            appliedCommands: input.commands.length,
            ...(input.response ?? {}),
        });
    }

    const slot = await saveWritableScenario({
        context,
        writable,
        toolName: input.toolName,
        summary: input.summary,
        commandIds: collectCommandIds(input.commands),
        undoCommands: input.undoCommands,
    });
    return jsonResult({
        slot,
        phase: describePhase(writable),
        before,
        after,
        appliedCommands: input.commands.length,
        ...(input.response ?? {}),
    });
}

async function addAnnotations(
    context: McpToolContext,
    args: z.infer<typeof addAnnotationsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const annotations = args.annotations.map(createAnnotationFromInput);
    const commands: ScenarioEditCommand[] = annotations.map((annotation) => ({
        commandId: createScenarioEditCommandId('mcp-annotation'),
        type: 'item.create',
        itemType: 'ANNOTATION',
        item: annotation,
    }));
    return applyPhaseCommandsWithPreview(context, args, noteTarget, {
        toolName: 'add_annotations',
        summary: `Added ${annotations.length} annotation(s).`,
        commands,
        response: { annotations },
        undoCommands: commands.flatMap((command) => undoForCreatedCommand(command) ?? []),
    });
}

async function addRulers(
    context: McpToolContext,
    args: z.infer<typeof addRulersSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const rulers = args.rulers.map(createRulerFromInput);
    const commands: ScenarioEditCommand[] = rulers.map((ruler) => ({
        commandId: createScenarioEditCommandId('mcp-ruler'),
        type: 'item.create',
        itemType: 'RULER',
        item: ruler,
    }));
    return applyPhaseCommandsWithPreview(context, args, noteTarget, {
        toolName: 'add_rulers',
        summary: `Added ${rulers.length} ruler(s).`,
        commands,
        response: { rulers },
        undoCommands: commands.flatMap((command) => undoForCreatedCommand(command) ?? []),
    });
}

async function addDrawings(
    context: McpToolContext,
    args: z.infer<typeof addDrawingsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const drawings = args.drawings.map(createDrawingFromInput);
    const commands: ScenarioEditCommand[] = drawings.map((drawing) => ({
        commandId: createScenarioEditCommandId('mcp-drawing'),
        type: 'item.create',
        itemType: 'DRAWING',
        item: drawing,
    }));
    return applyPhaseCommandsWithPreview(context, args, noteTarget, {
        toolName: 'add_drawings',
        summary: `Added ${drawings.length} drawing(s).`,
        commands,
        response: { drawings },
        undoCommands: commands.flatMap((command) => undoForCreatedCommand(command) ?? []),
    });
}

async function addMapImages(
    context: McpToolContext,
    args: z.infer<typeof addMapImagesSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const images = args.images.map(createMapImageFromInput);
    const commands: ScenarioEditCommand[] = images.map((image) => ({
        commandId: createScenarioEditCommandId('mcp-image'),
        type: 'item.create',
        itemType: 'IMAGE',
        item: image,
    }));
    return applyPhaseCommandsWithPreview(context, args, noteTarget, {
        toolName: 'add_map_images',
        summary: `Added ${images.length} map image overlay(s).`,
        commands,
        response: { images },
        undoCommands: commands.flatMap((command) => undoForCreatedCommand(command) ?? []),
    });
}

const MAP_ITEM_SCHEMAS: Record<ScenarioMapItemType, { shape: Record<string, unknown> }> = {
    UNIT: MapUnitSchema,
    ARROW: MapArrowSchema,
    RULER: MapRulerSchema,
    IMAGE: MapOverlaySchema,
    ZONE: MapZoneSchema,
    BUILDING: MapBuildingClassificationSchema,
    DRAWING: MapDrawingSchema,
    ANNOTATION: MapAnnotationSchema,
};

function sanitizeMapItemPatch(itemType: ScenarioMapItemType, input: Record<string, unknown>): Record<string, unknown> {
    const { shape } = MAP_ITEM_SCHEMAS[itemType];
    let patch = input;
    if ('position' in shape && ('lat' in input || 'lng' in input)) {
        const { lat, lng, ...rest } = input;
        if (typeof lat !== 'number' || typeof lng !== 'number') {
            throw new Error('To move an item, give both lat and lng as numbers.');
        }
        patch = { ...rest, position: { lat, lng } };
    }
    const unknownFields = findUnknownFields({ properties: shape }, patch, '', false);
    if (unknownFields.length) throw new Error(describeUnknownFields('update_map_item patch', unknownFields));
    if (Object.prototype.hasOwnProperty.call(patch, 'id')) {
        throw new Error('Map item patch cannot change id. Use item.replace through apply_scenario_commands for full replacements.');
    }
    return patch;
}

async function updateMapItem(
    context: McpToolContext,
    args: z.infer<typeof updateMapItemSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const patch = sanitizeMapItemPatch(args.itemType, args.patch);
    return applyPhaseCommandsWithPreview(context, args, noteTarget, {
        toolName: 'update_map_item',
        summary: `Updated ${args.itemType.toLowerCase()} ${args.itemId}.`,
        commands: [{
            commandId: createScenarioEditCommandId('mcp-item-update'),
            type: 'item.update',
            itemType: args.itemType,
            itemId: args.itemId,
            patch,
        } as ScenarioEditCommand],
        response: { itemType: args.itemType, itemId: args.itemId, patch },
    });
}

async function deletePhaseItems(
    context: McpToolContext,
    args: z.infer<typeof deletePhaseItemsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    return applyPhaseCommandsWithPreview(context, args, noteTarget, {
        toolName: 'delete_phase_items',
        summary: `Deleted ${args.itemIds.length} ${args.itemType.toLowerCase()} item(s).`,
        commands: [{
            commandId: createScenarioEditCommandId('mcp-item-delete'),
            type: 'item.delete',
            itemType: args.itemType,
            itemIds: args.itemIds,
        } as ScenarioEditCommand],
        response: { itemType: args.itemType, itemIds: args.itemIds },
    });
}

async function reorderPhaseItem(
    context: McpToolContext,
    args: z.infer<typeof reorderPhaseItemSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    return applyPhaseCommandsWithPreview(context, args, noteTarget, {
        toolName: 'reorder_phase_item',
        summary: `Moved ${args.itemType.toLowerCase()} ${args.itemId} to index ${args.toIndex}.`,
        commands: [{
            commandId: createScenarioEditCommandId('mcp-item-reorder'),
            type: 'item.reorder',
            itemType: args.itemType,
            itemId: args.itemId,
            toIndex: args.toIndex,
        } as ScenarioEditCommand],
        response: { itemType: args.itemType, itemId: args.itemId, toIndex: args.toIndex },
    });
}

function commandFromLayerArgs(args: z.infer<typeof manageLayerSchema>): ScenarioEditCommand {
    switch (args.action) {
        case 'UPSERT':
            return {
                commandId: createScenarioEditCommandId('mcp-layer-upsert'),
                type: 'layer.upsert',
                layer: args.layer as ScenarioLayer,
            };
        case 'UPDATE':
            return {
                commandId: createScenarioEditCommandId('mcp-layer-update'),
                type: 'layer.update',
                layerId: args.layerId as string,
                patch: args.patch as Partial<Omit<ScenarioLayer, 'id'>>,
            };
        case 'DELETE':
            return {
                commandId: createScenarioEditCommandId('mcp-layer-delete'),
                type: 'layer.delete',
                layerId: args.layerId as string,
                mode: args.mode,
            };
        case 'REORDER':
            return {
                commandId: createScenarioEditCommandId('mcp-layer-reorder'),
                type: 'layer.reorder',
                layerId: args.layerId as string,
                toIndex: args.toIndex as number,
            };
        default: {
            const exhaustive: never = args.action;
            return exhaustive;
        }
    }
}

async function manageLayer(
    context: McpToolContext,
    args: z.infer<typeof manageLayerSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const command = commandFromLayerArgs(args);
    return applyPhaseCommandsWithPreview(context, args, noteTarget, {
        toolName: 'manage_layer',
        summary: `${args.action.toLowerCase()} layer ${args.layerId ?? args.layer?.id ?? ''}.`.trim(),
        commands: [command],
        response: { action: args.action, layerId: args.layerId ?? args.layer?.id },
    });
}

function cloneJson<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

function normalizePresenterSettingsForFile(file: MutableScenarioFile): PresenterSettings {
    return cloneJson(deserializePresenterSettings(file.presenterSettings ?? DEFAULT_PRESENTER_SETTINGS));
}

async function saveOrPreviewTopLevelMutation(
    context: McpToolContext,
    writable: WritableScenario,
    args: { dryRun?: boolean },
    toolName: string,
    summary: string,
    response: Record<string, unknown>,
): Promise<McpToolResult> {
    if (args.dryRun) {
        return jsonResult({
            dryRun: true,
            slot: summarizeSlot(writable.slot),
            summary,
            ...response,
        });
    }

    const slot = await saveWritableScenario({
        context,
        writable,
        toolName,
        summary,
    });
    return jsonResult({ slot, ...response });
}

async function readPresenterSettings(
    context: McpToolContext,
    args: z.infer<typeof readPresenterSettingsSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    requireScopes(context.session, ['scenario:read']);
    const slot = await context.repository.resolveSlot(context.session.userId, args);
    noteTarget({ slotId: slot.id });
    const file = parseCloudScenarioPayload(slot.payload) as MutableScenarioFile;
    const presenterSettings = normalizePresenterSettingsForFile(file);
    return jsonResult({
        slot: summarizeSlot(slot),
        presenterSettings,
        counts: {
            polls: presenterSettings.polls.length,
            teams: presenterSettings.teamSettings.teams.length,
            aiActivityLog: presenterSettings.aiActivityLog.length,
        },
    });
}

async function upsertPoll(
    context: McpToolContext,
    args: z.infer<typeof upsertPollSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id });
    const settings = normalizePresenterSettingsForFile(writable.file);
    const existing = args.poll.id ? settings.polls.find((poll) => poll.id === args.poll.id) : undefined;
    const now = Date.now();
    const pollId = args.poll.id ?? generateId();
    const status: Poll['status'] = args.setActive ? 'active' : args.poll.status;
    const closeActivePoll = (candidate: Poll): Poll => (
        status === 'active' && candidate.status === 'active'
            ? { ...candidate, status: 'closed', closedAt: now }
            : candidate
    );
    const poll: Poll = {
        ...existing,
        id: pollId,
        question: args.poll.question,
        type: args.poll.type,
        options: args.poll.options.map((option) => ({
            id: option.id ?? generateId(),
            text: option.text,
            isCorrect: option.isCorrect,
        })),
        allowMultiple: args.poll.allowMultiple,
        showResults: args.poll.showResults,
        resultsMode: args.poll.resultsMode,
        individualDisplay: args.poll.individualDisplay,
        status,
        timeLimitSeconds: args.poll.timeLimitSeconds,
        createdAt: existing?.createdAt ?? now,
        startedAt: status === 'active' ? existing?.startedAt ?? now : existing?.startedAt,
        closedAt: status === 'closed' ? existing?.closedAt ?? now : existing?.closedAt,
    };
    settings.polls = settings.polls.some((candidate) => candidate.id === pollId)
        ? settings.polls.map((candidate) => candidate.id === pollId ? poll : closeActivePoll(candidate))
        : [
            ...settings.polls.map(closeActivePoll),
            poll,
        ];
    settings.activePollId = status === 'active' || args.setActive ? pollId : (settings.activePollId === pollId ? null : settings.activePollId);
    writable.file.presenterSettings = settings;
    return saveOrPreviewTopLevelMutation(context, writable, args, 'upsert_poll', `Upserted poll ${pollId}.`, {
        poll,
        activePollId: settings.activePollId,
        pollCount: settings.polls.length,
    });
}

function buildObjectivePolls(
    phase: Slide,
    args: z.infer<typeof createPollOrQuizFromObjectivesSchema>,
): Poll[] {
    const now = Date.now();
    const objectives = phase.state.learningObjectives ?? [];
    const selectedObjectives = args.objectiveIndexes?.length
        ? args.objectiveIndexes.map((index) => objectives[index]).filter((objective): objective is string => Boolean(objective))
        : objectives;
    const decisionQuestions = (phase.state.decisionPoints ?? []).map((decision) => ({
        question: `${args.titlePrefix ?? 'Scenario decision'}: ${decision.title}`,
        options: decision.options.slice(0, 6).map((option) => ({
            id: option.id,
            text: option.label,
            isCorrect: option.legalAssessment === 'LAWFUL' || option.legalAssessment === 'LIKELY_LAWFUL',
        })),
    }));
    const objectiveQuestions = selectedObjectives.map((objective, index) => ({
        question: `${args.titlePrefix ?? 'Learning objective'} ${index + 1}: Which IHL principle is most directly tested by "${objective}"?`,
        options: [
            { id: generateId(), text: 'Distinction', isCorrect: /civilian|combatant|target|protected|objective/i.test(objective) },
            { id: generateId(), text: 'Proportionality', isCorrect: /proportion|excessive|harm|advantage|collateral/i.test(objective) },
            { id: generateId(), text: 'Precautions', isCorrect: /precaution|warning|verify|delay|abort|minimize/i.test(objective) },
            { id: generateId(), text: 'Rules of engagement', isCorrect: /roe|rule|authorization|permission/i.test(objective) },
        ],
    }));
    const questions = [...decisionQuestions, ...objectiveQuestions].slice(0, args.questionCount);

    return questions.map((question, index): Poll => ({
        id: generateId(),
        question: question.question,
        type: args.type,
        options: question.options.length >= 2
            ? question.options
            : [
                { id: generateId(), text: 'Needs more target verification', isCorrect: true },
                { id: generateId(), text: 'Proceed without further checks', isCorrect: false },
            ],
        allowMultiple: false,
        showResults: args.type === 'quiz' ? 'after_close' : 'immediate',
        resultsMode: 'teams',
        individualDisplay: 'anonymous',
        status: args.setActive && index === 0 ? 'active' : 'draft',
        createdAt: now,
        startedAt: args.setActive && index === 0 ? now : undefined,
    }));
}

async function createPollOrQuizFromObjectives(
    context: McpToolContext,
    args: z.infer<typeof createPollOrQuizFromObjectivesSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const settings = normalizePresenterSettingsForFile(writable.file);
    const polls = buildObjectivePolls(writable.phase, args);
    if (polls.length === 0) {
        throw new Error('No learning objectives or decision points are available to create a poll or quiz.');
    }
    if (args.setActive) {
        settings.polls = settings.polls.map((poll) => poll.status === 'active' ? { ...poll, status: 'closed', closedAt: Date.now() } : poll);
        settings.activePollId = polls[0].id;
    }
    settings.polls = [...settings.polls, ...polls];
    writable.file.presenterSettings = settings;
    return saveOrPreviewTopLevelMutation(context, writable, args, 'create_poll_or_quiz_from_objectives', `Created ${polls.length} ${args.type}(s) from phase objectives.`, {
        phase: describePhase(writable),
        polls,
        activePollId: settings.activePollId,
        pollCount: settings.polls.length,
    });
}

async function deletePoll(
    context: McpToolContext,
    args: z.infer<typeof deletePollSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id });
    const settings = normalizePresenterSettingsForFile(writable.file);
    const deleted = settings.polls.find((poll) => poll.id === args.pollId);
    settings.polls = settings.polls.filter((poll) => poll.id !== args.pollId);
    if (settings.activePollId === args.pollId) {
        settings.activePollId = null;
    }
    writable.file.presenterSettings = settings;
    return saveOrPreviewTopLevelMutation(context, writable, args, 'delete_poll', `Deleted poll ${args.pollId}.`, {
        deletedPollId: args.pollId,
        deleted: Boolean(deleted),
        activePollId: settings.activePollId,
        pollCount: settings.polls.length,
    });
}

async function manageTeam(
    context: McpToolContext,
    args: z.infer<typeof manageTeamSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id });
    const settings = normalizePresenterSettingsForFile(writable.file);
    settings.teamSettings.enabled = true;
    let team: Team | undefined;

    if (args.action === 'UPSERT') {
        team = {
            id: args.teamId as string,
            name: args.name as string,
            color: args.color ?? settings.teamSettings.teams.find((candidate) => candidate.id === args.teamId)?.color ?? '#3b82f6',
            members: settings.teamSettings.teams.find((candidate) => candidate.id === args.teamId)?.members ?? [],
        };
        settings.teamSettings.teams = settings.teamSettings.teams.some((candidate) => candidate.id === team?.id)
            ? settings.teamSettings.teams.map((candidate) => candidate.id === team?.id ? team as Team : candidate)
            : [...settings.teamSettings.teams, team];
    } else if (args.action === 'DELETE') {
        team = settings.teamSettings.teams.find((candidate) => candidate.id === args.teamId);
        settings.teamSettings.teams = settings.teamSettings.teams.filter((candidate) => candidate.id !== args.teamId);
    } else if (args.action === 'ASSIGN_VIEWER') {
        settings.teamSettings.teams = settings.teamSettings.teams.map((candidate) => {
            if (candidate.id === args.teamId) {
                team = {
                    ...candidate,
                    members: Array.from(new Set([...candidate.members, args.viewerId as string])),
                };
                return team;
            }
            return {
                ...candidate,
                members: candidate.members.filter((viewerId) => viewerId !== args.viewerId),
            };
        });
    } else if (args.action === 'REMOVE_VIEWER') {
        settings.teamSettings.teams = settings.teamSettings.teams.map((candidate) => (
            candidate.id === args.teamId
                ? { ...candidate, members: candidate.members.filter((viewerId) => viewerId !== args.viewerId) }
                : candidate
        ));
        team = settings.teamSettings.teams.find((candidate) => candidate.id === args.teamId);
    }

    writable.file.presenterSettings = settings;
    return saveOrPreviewTopLevelMutation(context, writable, args, 'manage_team', `${args.action.toLowerCase()} team ${args.teamId}.`, {
        action: args.action,
        teamId: args.teamId,
        viewerId: args.viewerId,
        team,
        teamCount: settings.teamSettings.teams.length,
    });
}

function buildPresenterSessionAction(args: z.infer<typeof managePresenterSessionSchema>, slot: { id: string; slotName: string }): AILiveSessionAction | null {
    const base = {
        id: randomUUID(),
        requestedAt: new Date().toISOString(),
        slotId: slot.id,
        slotName: slot.slotName,
    };
    if (args.action === 'START' || args.action === 'STOP' || args.action === 'CONFIGURE') {
        return {
            ...base,
            type: 'SET_PRESENTATION_MODE',
            summary: `${args.action.toLowerCase()} presenter session.`,
            payload: { mode: args.action === 'START' ? 'live' : args.action === 'STOP' ? 'off' : args.mode ?? 'configuring' },
        } as AILiveSessionAction;
    }
    if (args.action === 'SET_VIEW' && args.viewSettings) {
        return {
            ...base,
            type: 'SET_DISPLAY_SETTINGS',
            summary: 'Updated presenter/audience view settings.',
            payload: { presenterViewSettings: args.viewSettings },
        } as AILiveSessionAction;
    }
    if (args.action === 'START_POLL' && args.pollId) {
        return {
            ...base,
            type: 'START_POLL',
            summary: `Started poll ${args.pollId}.`,
            payload: { pollId: args.pollId },
        } as AILiveSessionAction;
    }
    if (args.action === 'CLOSE_POLL') {
        return {
            ...base,
            type: 'CLOSE_POLL',
            summary: 'Closed active poll.',
            payload: {},
        } as AILiveSessionAction;
    }
    return null;
}

async function managePresenterSession(
    context: McpToolContext,
    args: z.infer<typeof managePresenterSessionSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id });
    const settings = normalizePresenterSettingsForFile(writable.file);
    let activePollId = settings.activePollId;

    if (args.viewSettings) {
        settings.viewSettings = { ...settings.viewSettings, ...args.viewSettings };
    }
    if (args.viewerPermissions) {
        settings.viewerPermissions = { ...settings.viewerPermissions, ...args.viewerPermissions };
    }
    if (args.action === 'START_POLL' && args.pollId) {
        activePollId = args.pollId;
        settings.activePollId = args.pollId;
        settings.polls = settings.polls.map((poll) => (
            poll.id === args.pollId
                ? { ...poll, status: 'active', startedAt: poll.startedAt ?? Date.now(), closedAt: undefined }
                : poll.status === 'active' ? { ...poll, status: 'closed', closedAt: Date.now() } : poll
        ));
    }
    if (args.action === 'CLOSE_POLL') {
        activePollId = null;
        settings.activePollId = null;
        settings.polls = settings.polls.map((poll) => poll.status === 'active' ? { ...poll, status: 'closed', closedAt: Date.now() } : poll);
    }
    writable.file.presenterSettings = settings;

    const liveAction = args.broadcast && !args.dryRun ? buildPresenterSessionAction(args, writable.slot) : null;
    const result = await saveOrPreviewTopLevelMutation(context, writable, args, 'manage_presenter_session', `${args.action.toLowerCase()} presenter session.`, {
        action: args.action,
        viewSettings: settings.viewSettings,
        viewerPermissions: settings.viewerPermissions,
        activePollId,
        broadcastRequested: args.broadcast,
    });

    if (liveAction && !result.isError) {
        await publishLiveSessionAction(context, { slotId: writable.slot.id, action: liveAction });
        return jsonResult({
            ...(result.structuredContent as Record<string, unknown>),
            liveAction,
            broadcastDelivered: true,
        });
    }

    return result;
}

async function updateViewerPermissions(
    context: McpToolContext,
    args: z.infer<typeof updateViewerPermissionsSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id });
    const settings = normalizePresenterSettingsForFile(writable.file);
    settings.viewerPermissions = {
        ...settings.viewerPermissions,
        ...args.permissions,
    };
    writable.file.presenterSettings = settings;
    return saveOrPreviewTopLevelMutation(context, writable, args, 'update_viewer_permissions', 'Updated viewer permissions.', {
        viewerPermissions: settings.viewerPermissions,
    });
}

async function updateAiControlSettings(
    context: McpToolContext,
    args: z.infer<typeof updateAiControlSettingsSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id });
    const settings = normalizePresenterSettingsForFile(writable.file);
    settings.aiControlSettings = {
        ...settings.aiControlSettings,
        ...(args.permissionMode !== undefined ? { permissionMode: args.permissionMode } : {}),
        ...(args.teacherPersona !== undefined ? { teacherPersona: args.teacherPersona } : {}),
        ...(args.learnerAccessMode !== undefined ? { learnerAccessMode: args.learnerAccessMode } : {}),
        ...(args.showLearnerActivityLog !== undefined ? { showLearnerActivityLog: args.showLearnerActivityLog } : {}),
    };
    writable.file.presenterSettings = settings;
    return saveOrPreviewTopLevelMutation(context, writable, args, 'update_ai_control_settings', 'Updated AI control settings.', {
        aiControlSettings: settings.aiControlSettings,
    });
}

async function readScenarioTimeline(
    context: McpToolContext,
    args: z.infer<typeof readScenarioTimelineSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    requireScopes(context.session, ['scenario:read']);
    const slot = await context.repository.resolveSlot(context.session.userId, args);
    noteTarget({ slotId: slot.id });
    const file = parseCloudScenarioPayload(slot.payload) as MutableScenarioFile;
    const scenarioTimeline = normalizeScenarioTimeline(file.scenarioTimeline);
    return jsonResult({
        slot: summarizeSlot(slot),
        scenarioTimeline,
        counts: {
            events: scenarioTimeline.events.length,
            unitTracks: Object.keys(scenarioTimeline.unitTracks).length,
            itemStates: Object.keys(scenarioTimeline.itemStates ?? {}).length,
        },
    });
}

async function updateScenarioTimeline(
    context: McpToolContext,
    args: z.infer<typeof updateScenarioTimelineSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id });
    const scenarioTimeline: ScenarioTimeline = args.resetToDefault
        ? createDefaultScenarioTimeline()
        : normalizeScenarioTimeline(args.timeline);
    writable.file.scenarioTimeline = scenarioTimeline;
    return saveOrPreviewTopLevelMutation(context, writable, args, 'update_scenario_timeline', 'Updated scenario timeline.', {
        scenarioTimeline,
    });
}

async function exportCloudSave(
    context: McpToolContext,
    args: z.infer<typeof exportCloudSaveSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    requireScopes(context.session, ['scenario:read']);
    const slot = await context.repository.resolveSlot(context.session.userId, args);
    noteTarget({ slotId: slot.id });
    const file = parseCloudScenarioPayload(slot.payload);
    const options = {
        ...DEFAULT_SCENARIO_EXPORT_OPTIONS,
        ...(args.options ?? {}),
    };
    const payload = buildScenarioExportPayload(file, options);
    return jsonResult({
        slot: summarizeSlot(slot),
        options,
        summary: summarizeScenario(payload),
        payload,
    });
}

async function createAfterActionReview(
    context: McpToolContext,
    args: z.infer<typeof createAfterActionReviewSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const state = writable.phase.state;
    const impacts = getScenarioBuildingStrikeImpacts(state);
    const answeredDecisions = (state.decisionPoints ?? []).map((decision) => ({
        decisionPointId: decision.id,
        title: decision.title,
        selectedOptionId: decision.selectedOptionId,
        selectedOption: decision.options.find((option) => option.id === decision.selectedOptionId),
    }));
    const review: Record<string, unknown> = {
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        scenarioContext: {
            notes: state.notes,
            operationalNotes: state.operationalNotes,
            roe: state.roe,
            environment: state.environment,
            learningObjectives: state.learningObjectives ?? [],
        },
        mapSummary: summarizePhaseCounts(writable.phase),
        decisions: answeredDecisions,
        injects: state.injects ?? [],
        buildingStatus: {
            total: state.buildingClassifications?.length ?? 0,
            byLegalStatus: countByField(state.buildingClassifications ?? [], 'legalStatus'),
            byMilitaryUse: countByField(state.buildingClassifications ?? [], 'militaryUse'),
        },
        strikeReview: {
            attackArrowCount: state.arrows.filter((arrow) => arrow.arrowType === 'ATTACK').length,
            impactedBuildingCount: new Set(impacts.map((impact) => impact.buildingId)).size,
            impactedZones: getStrikeZoneImpacts(state),
            highRiskImpacts: impacts.filter((impact) => impact.riskLevel === 'HIGH').map((impact) => impact.warning),
            impacts,
        },
        debriefPrompts: [
            'What facts supported distinction for each target?',
            'What civilian harm was expected and how was proportionality assessed?',
            'Which feasible precautions were available, selected, delayed, or rejected?',
            'Which assumptions should be revisited before replaying the scenario?',
        ],
    };
    if (args.includeDocuments) {
        review.missionBinder = (state.missionBinder ?? []).map((document) => summarizeMissionBinderDocument(document));
    }
    if (args.includeGeojson) {
        review.geojson = {
            type: 'FeatureCollection',
            features: SCENARIO_MAP_ITEM_TYPE_VALUES.flatMap((itemType) => (
                getPhaseItemsByType(state, itemType)
                    .map((item) => scenarioItemToGeoJsonFeature(itemType, item))
                    .filter((feature): feature is GeoJsonFeature => Boolean(feature))
            )),
        };
    }
    return jsonResult(review);
}

function pushConsistencyIssue(
    issues: Array<Record<string, unknown>>,
    severity: 'ERROR' | 'WARNING' | 'INFO',
    code: string,
    message: string,
    details?: Record<string, unknown>,
): void {
    issues.push({ severity, code, message, ...(details ?? {}) });
}

type ScenarioQualitySeverity = 'ERROR' | 'WARNING' | 'INFO';
type ScenarioQualityModelInput = z.infer<typeof scenarioQualityModelInputSchema>;

interface ScenarioQualityIssue {
    severity: ScenarioQualitySeverity;
    code: string;
    message: string;
    phaseIndex?: number;
    phaseId?: string;
    phaseName?: string;
    itemType?: string;
    itemId?: string;
    label?: string;
}

interface ScenarioQualityPosition {
    position: { lat: number; lng: number };
    itemType: string;
    itemId: string;
    label?: string;
}

const DEFAULT_SCENARIO_QUALITY_MODEL = {
    recommendedMaxPhases: 5,
    maxUnitsPerPhase: 8,
    maxZonesPerPhase: 4,
    maxArrowsPerPhase: 5,
    maxBuildingsPerPhase: 6,
    maxDecisionPointsPerPhase: 2,
    maxPhaseSpanMeters: 30000,
    maxScenarioSpanMeters: 80000,
};

const NON_GROUND_UNIT_DOMAINS = new Set(['AIR', 'SEA']);

function resolveScenarioQualityModel(input?: ScenarioQualityModelInput) {
    return {
        ...DEFAULT_SCENARIO_QUALITY_MODEL,
        ...(input ?? {}),
        noGroundUnitZones: input?.noGroundUnitZones ?? [],
    };
}

function pushQualityIssue(
    issues: ScenarioQualityIssue[],
    severity: ScenarioQualitySeverity,
    code: string,
    message: string,
    details?: Omit<ScenarioQualityIssue, 'severity' | 'code' | 'message'>,
): void {
    issues.push({ severity, code, message, ...(details ?? {}) });
}

function buildUnitDefinitionMap(file: MutableScenarioFile): Map<string, UnitDefinition> {
    const definitions = new Map<string, UnitDefinition>();
    (file.unitDefinitions ?? DEFAULT_UNIT_DEFINITIONS).forEach((definition) => {
        definitions.set(definition.id, definition);
    });
    file.factions.forEach((faction) => {
        faction.unitLibrary?.units.forEach((definition) => {
            definitions.set(definition.id, definition);
        });
    });
    return definitions;
}

function isGroundConstrainedUnit(unit: MapUnit, definitions: Map<string, UnitDefinition>): boolean {
    const domain = definitions.get(unit.type)?.type?.toUpperCase();
    if (domain && NON_GROUND_UNIT_DOMAINS.has(domain)) return false;
    return true;
}

function phasePositions(phase: Slide): ScenarioQualityPosition[] {
    const state = phase.state;
    return [
        ...state.units.map((unit) => ({
            position: unit.position,
            itemType: 'UNIT',
            itemId: unit.id,
            label: unit.label,
        })),
        ...state.arrows.flatMap((arrow) => [
            { position: arrow.from, itemType: 'ARROW_FROM', itemId: arrow.id, label: arrow.targetDescription },
            { position: arrow.to, itemType: 'ARROW_TO', itemId: arrow.id, label: arrow.targetDescription },
            ...(arrow.routePoints ?? []).map((position) => ({
                position,
                itemType: 'ARROW_ROUTE',
                itemId: arrow.id,
                label: arrow.targetDescription,
            })),
        ]),
        ...state.zones.map((zone) => ({
            position: zone.position,
            itemType: 'ZONE',
            itemId: zone.id,
            label: zone.label,
        })),
        ...(state.buildingClassifications ?? []).map((building) => ({
            position: getBuildingCentroid(building.footprint, building.centroid),
            itemType: 'BUILDING',
            itemId: building.id,
            label: building.label,
        })),
        ...state.annotations.map((annotation) => ({
            position: annotation.position,
            itemType: 'ANNOTATION',
            itemId: annotation.id,
            label: annotation.text,
        })),
        ...state.rulers.flatMap((ruler) => [
            { position: ruler.from, itemType: 'RULER_FROM', itemId: ruler.id, label: ruler.label },
            { position: ruler.to, itemType: 'RULER_TO', itemId: ruler.id, label: ruler.label },
        ]),
        ...state.drawings.flatMap((drawing) => drawing.points.map((position) => ({
            position,
            itemType: 'DRAWING',
            itemId: drawing.id,
        }))),
    ];
}

function distanceMeters(left: { lat: number; lng: number }, right: { lat: number; lng: number }): number {
    const earthRadiusMeters = 6371000;
    const toRadians = (value: number) => value * Math.PI / 180;
    const dLat = toRadians(right.lat - left.lat);
    const dLng = toRadians(right.lng - left.lng);
    const a = Math.sin(dLat / 2) ** 2
        + Math.cos(toRadians(left.lat)) * Math.cos(toRadians(right.lat)) * Math.sin(dLng / 2) ** 2;
    return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function maxDistanceFromCenter(positions: ScenarioQualityPosition[]): number {
    if (positions.length <= 1) return 0;
    const center = positions.reduce((acc, item) => ({
        lat: acc.lat + item.position.lat / positions.length,
        lng: acc.lng + item.position.lng / positions.length,
    }), { lat: 0, lng: 0 });
    return Math.max(...positions.map((item) => distanceMeters(center, item.position)));
}

function buildScenarioQualityReport(
    file: MutableScenarioFile,
    options: {
        scope: 'ALL_PHASES' | 'CURRENT_PHASE';
        phaseIndex?: number;
        includeInfo?: boolean;
        qualityModel?: ScenarioQualityModelInput;
    },
): Record<string, unknown> & { issues: ScenarioQualityIssue[] } {
    const model = resolveScenarioQualityModel(options.qualityModel);
    const issues: ScenarioQualityIssue[] = [];
    const definitions = buildUnitDefinitionMap(file);
    const selectedIndexes = options.scope === 'CURRENT_PHASE'
        ? [options.phaseIndex ?? 0]
        : file.slides.map((_, index) => index);
    const scenarioPositions: ScenarioQualityPosition[] = [];

    if (options.scope === 'ALL_PHASES' && file.slides.length > model.recommendedMaxPhases) {
        pushQualityIssue(
            issues,
            'WARNING',
            'TOO_MANY_PHASES_FOR_TEACHING_MODEL',
            `Scenario has ${file.slides.length} phases; compact IHL exercises should usually use ${model.recommendedMaxPhases} or fewer focused phases.`,
        );
    }

    selectedIndexes.forEach((phaseIndex) => {
        const phase = file.slides[phaseIndex];
        if (!phase) return;
        const phaseDetails = {
            phaseIndex,
            phaseId: phase.id,
            phaseName: phase.name ?? `Phase ${phaseIndex + 1}`,
        };
        const state = phase.state;
        const positions = phasePositions(phase);
        scenarioPositions.push(...positions);

        if (state.units.length > model.maxUnitsPerPhase) {
            pushQualityIssue(issues, 'WARNING', 'PHASE_TOO_MANY_UNITS', `Phase has ${state.units.length} units; target ${model.maxUnitsPerPhase} or fewer for a readable teaching phase.`, phaseDetails);
        }
        if (state.zones.length > model.maxZonesPerPhase) {
            pushQualityIssue(issues, 'WARNING', 'PHASE_TOO_MANY_ZONES', `Phase has ${state.zones.length} zones; target ${model.maxZonesPerPhase} or fewer.`, phaseDetails);
        }
        if (state.arrows.length > model.maxArrowsPerPhase) {
            pushQualityIssue(issues, 'WARNING', 'PHASE_TOO_MANY_ARROWS', `Phase has ${state.arrows.length} arrows; target ${model.maxArrowsPerPhase} or fewer.`, phaseDetails);
        }
        if ((state.buildingClassifications ?? []).length > model.maxBuildingsPerPhase) {
            pushQualityIssue(issues, 'WARNING', 'PHASE_TOO_MANY_BUILDINGS', `Phase has ${(state.buildingClassifications ?? []).length} building classifications; target ${model.maxBuildingsPerPhase} or fewer.`, phaseDetails);
        }
        if ((state.decisionPoints ?? []).length === 0) {
            pushQualityIssue(issues, 'WARNING', 'MISSING_TEACHING_DECISION', 'Phase has no decision point for the learner to apply IHL principles.', phaseDetails);
        }
        if ((state.decisionPoints ?? []).length > model.maxDecisionPointsPerPhase) {
            pushQualityIssue(issues, 'WARNING', 'PHASE_TOO_MANY_DECISIONS', `Phase has ${(state.decisionPoints ?? []).length} decision points; target ${model.maxDecisionPointsPerPhase} or fewer.`, phaseDetails);
        }
        if (!(state.learningObjectives ?? []).length) {
            pushQualityIssue(issues, 'INFO', 'MISSING_PHASE_LEARNING_OBJECTIVE', 'Phase has no explicit learning objective.', phaseDetails);
        }
        if (!state.roe?.trim()) {
            pushQualityIssue(issues, 'WARNING', 'MISSING_PHASE_ROE', 'Phase has no ROE text.', phaseDetails);
        }

        getStrikeZoneImpacts(state)
            .filter((impact) => impact.labelSuggestsProtection)
            .forEach((impact) => pushQualityIssue(issues, 'WARNING', 'STRIKE_ZONE_REVIEW', describeStrikeZoneImpact(impact), { ...phaseDetails, itemType: 'ARROW', itemId: impact.arrowId }));

        const phaseSpanMeters = maxDistanceFromCenter(positions);
        if (phaseSpanMeters > model.maxPhaseSpanMeters) {
            pushQualityIssue(issues, 'WARNING', 'PHASE_SPATIAL_SPREAD_TOO_WIDE', `Phase map items span about ${Math.round(phaseSpanMeters)}m from their center; consider a tighter tactical vignette.`, phaseDetails);
        }

        positions.forEach((item) => {
            if (model.areaOfOperations && !positionInBbox(item.position, model.areaOfOperations)) {
                pushQualityIssue(issues, 'WARNING', 'ITEM_OUTSIDE_AREA_OF_OPERATIONS', 'Map item is outside the declared area of operations.', { ...phaseDetails, itemType: item.itemType, itemId: item.itemId, label: item.label });
            }
        });

        state.units.forEach((unit) => {
            if (!isGroundConstrainedUnit(unit, definitions)) return;
            if (model.landUnitBounds && !positionInBbox(unit.position, model.landUnitBounds)) {
                pushQualityIssue(issues, 'ERROR', 'GROUND_UNIT_OUTSIDE_LAND_BOUNDS', 'Ground unit is outside the declared land-unit bounds.', { ...phaseDetails, itemType: 'UNIT', itemId: unit.id, label: unit.label });
            }
            const blockedZone = model.noGroundUnitZones.find((zone) => positionInBbox(unit.position, zone));
            if (blockedZone) {
                pushQualityIssue(issues, 'ERROR', 'GROUND_UNIT_IN_NO_GROUND_ZONE', `Ground unit is inside a no-ground-unit zone${blockedZone.label ? ` (${blockedZone.label})` : ''}.`, { ...phaseDetails, itemType: 'UNIT', itemId: unit.id, label: unit.label });
            }
        });
    });

    const scenarioSpanMeters = maxDistanceFromCenter(scenarioPositions);
    if (options.scope === 'ALL_PHASES' && scenarioSpanMeters > model.maxScenarioSpanMeters) {
        pushQualityIssue(issues, 'WARNING', 'SCENARIO_SPATIAL_SPREAD_TOO_WIDE', `Scenario map items span about ${Math.round(scenarioSpanMeters)}m from their center; consider a tighter AO or separate exercises.`);
    }

    const filteredIssues = options.includeInfo
        ? issues
        : issues.filter((issue) => issue.severity !== 'INFO');
    return {
        ok: !filteredIssues.some((issue) => issue.severity === 'ERROR'),
        issueCount: filteredIssues.length,
        issues: filteredIssues,
        model: {
            learningGoal: model.learningGoal,
            recommendedMaxPhases: model.recommendedMaxPhases,
            maxUnitsPerPhase: model.maxUnitsPerPhase,
            maxZonesPerPhase: model.maxZonesPerPhase,
            maxArrowsPerPhase: model.maxArrowsPerPhase,
            maxBuildingsPerPhase: model.maxBuildingsPerPhase,
            maxDecisionPointsPerPhase: model.maxDecisionPointsPerPhase,
            maxPhaseSpanMeters: model.maxPhaseSpanMeters,
            maxScenarioSpanMeters: model.maxScenarioSpanMeters,
            hasAreaOfOperations: Boolean(model.areaOfOperations),
            hasLandUnitBounds: Boolean(model.landUnitBounds),
            noGroundUnitZoneCount: model.noGroundUnitZones.length,
        },
        phaseCount: file.slides.length,
        scope: options.scope,
    };
}

async function scenarioQualityCheck(
    context: McpToolContext,
    args: z.infer<typeof scenarioQualityCheckSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    requireScopes(context.session, ['scenario:read']);
    const slot = await context.repository.resolveSlot(context.session.userId, args);
    const file = parseCloudScenarioPayload(slot.payload) as MutableScenarioFile;
    const phaseIndex = args.scope === 'CURRENT_PHASE'
        ? resolvePhaseIndex(file, args as PhaseTarget)
        : undefined;
    noteTarget({ slotId: slot.id, phaseId: phaseIndex !== undefined ? file.slides[phaseIndex]?.id : undefined });
    return jsonResult({
        slot: summarizeSlot(slot),
        ...buildScenarioQualityReport(file, {
            scope: args.scope,
            phaseIndex,
            includeInfo: args.includeInfo,
            qualityModel: args.qualityModel,
        }),
    });
}

async function scenarioConsistencyCheck(
    context: McpToolContext,
    args: z.infer<typeof scenarioConsistencyCheckSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const state = writable.phase.state;
    const issues: Array<Record<string, unknown>> = [];
    const unitIds = new Set(state.units.map((unit) => unit.id));
    const buildingIds = new Set((state.buildingClassifications ?? []).map((building) => building.id));
    const decisionIds = new Set((state.decisionPoints ?? []).map((decision) => decision.id));

    state.arrows.forEach((arrow) => {
        if (arrow.sourceUnitId && !unitIds.has(arrow.sourceUnitId)) {
            pushConsistencyIssue(issues, 'ERROR', 'ORPHAN_ARROW_SOURCE', `Arrow ${arrow.id} references missing source unit ${arrow.sourceUnitId}.`, { arrowId: arrow.id, sourceUnitId: arrow.sourceUnitId });
        }
        if (arrow.targetUnitId && !unitIds.has(arrow.targetUnitId)) {
            pushConsistencyIssue(issues, 'ERROR', 'ORPHAN_ARROW_TARGET', `Arrow ${arrow.id} references missing target unit ${arrow.targetUnitId}.`, { arrowId: arrow.id, targetUnitId: arrow.targetUnitId });
        }
        if (arrow.targetBuildingId && !buildingIds.has(arrow.targetBuildingId)) {
            pushConsistencyIssue(issues, 'ERROR', 'ORPHAN_ARROW_BUILDING_TARGET', `Arrow ${arrow.id} references missing target building ${arrow.targetBuildingId}.`, { arrowId: arrow.id, targetBuildingId: arrow.targetBuildingId });
        }
        if (arrow.arrowType === 'ATTACK' && (!arrow.targetDescription || !arrow.munitionType)) {
            pushConsistencyIssue(issues, 'WARNING', 'INCOMPLETE_ATTACK_METADATA', `Attack arrow ${arrow.id} is missing target description or munition type.`, { arrowId: arrow.id });
        }
    });

    (state.injects ?? []).forEach((inject) => {
        if (inject.relatedDecisionPointId && !decisionIds.has(inject.relatedDecisionPointId)) {
            pushConsistencyIssue(issues, 'ERROR', 'ORPHAN_INJECT_DECISION', `Inject ${inject.id} references missing decision point ${inject.relatedDecisionPointId}.`, { injectId: inject.id });
        }
    });

    (state.buildingClassifications ?? []).forEach((building) => {
        if (building.legalStatus === 'UNKNOWN') {
            pushConsistencyIssue(issues, 'WARNING', 'UNKNOWN_BUILDING_STATUS', `Building ${building.label ?? building.id} has unknown legal status.`, { buildingId: building.id });
        }
        if (!building.classificationReason && building.legalStatus !== 'UNKNOWN') {
            pushConsistencyIssue(issues, 'INFO', 'MISSING_BUILDING_REASON', `Building ${building.label ?? building.id} has a status but no classification reason.`, { buildingId: building.id });
        }
    });

    if (!state.roe?.trim()) {
        pushConsistencyIssue(issues, 'WARNING', 'MISSING_ROE', 'Phase has no ROE text.');
    }
    if (!(state.learningObjectives ?? []).length) {
        pushConsistencyIssue(issues, 'INFO', 'MISSING_OBJECTIVES', 'Phase has no learning objectives.');
    }

    getStrikeZoneImpacts(state)
        .filter((impact) => impact.labelSuggestsProtection)
        .forEach((impact) => pushConsistencyIssue(issues, 'WARNING', 'STRIKE_ZONE_REVIEW', describeStrikeZoneImpact(impact), { arrowId: impact.arrowId, zoneId: impact.zoneId }));

    const impacts = getScenarioBuildingStrikeImpacts(state);
    impacts
        .filter((impact) => impact.building.legalStatus === 'UNKNOWN' || impact.riskLevel === 'HIGH')
        .forEach((impact) => pushConsistencyIssue(
            issues,
            impact.riskLevel === 'HIGH' ? 'WARNING' : 'INFO',
            'STRIKE_BUILDING_REVIEW',
            impact.warning,
            { arrowId: impact.arrowId, buildingId: impact.buildingId },
        ));

    const filteredIssues = args.includeWarnings ? issues : issues.filter((issue) => issue.severity === 'ERROR');
    return jsonResult({
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        ok: !filteredIssues.some((issue) => issue.severity === 'ERROR'),
        issueCount: filteredIssues.length,
        issues: filteredIssues,
        ...(args.includeSuggestions ? {
            suggestedNextTools: [
                'update_building_classification',
                'manage_scenario_objectives',
                'manage_battlefield_settings',
                'create_after_action_review',
            ],
        } : {}),
    });
}

async function listMcpEdits(
    context: McpToolContext,
    args: z.infer<typeof listMcpEditsSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    requireScopes(context.session, ['scenario:read']);
    const slot = await context.repository.resolveSlot(context.session.userId, args);
    noteTarget({ slotId: slot.id });
    const file = parseCloudScenarioPayload(slot.payload);
    const edits = (file.mcpEditLog ?? []).slice(0, args.limit).map(withoutUndoState);
    return jsonResult({
        slot: summarizeSlot(slot),
        edits,
        count: edits.length,
        totalStored: file.mcpEditLog?.length ?? 0,
    });
}

const LEGAL_FOCUS_TERMS = [
    'Distinction',
    'Proportionality',
    'Precautions',
    'Military Necessity',
    'Humanity',
    'Protected Status',
    'ROE',
];

function extractLegalFocus(text?: string): string[] {
    const normalized = text?.toLowerCase() ?? '';
    const matches = LEGAL_FOCUS_TERMS.filter((term) => normalized.includes(term.toLowerCase()));
    return matches.length ? matches : ['Distinction', 'Precautions'];
}

function assessmentScore(assessment?: LegalAssessment): number {
    switch (assessment) {
        case 'LAWFUL':
            return 4;
        case 'LIKELY_LAWFUL':
            return 3;
        case 'UNCERTAIN':
            return 2;
        case 'LIKELY_UNLAWFUL':
            return 1;
        case 'UNLAWFUL':
            return 0;
        default:
            return 2;
    }
}

function assessmentLabel(score: number): string {
    if (score >= 3.5) return 'strong';
    if (score >= 2.5) return 'adequate';
    if (score >= 1.5) return 'uncertain';
    return 'high risk';
}

function buildDecisionDebrief(decision: DecisionPoint, option?: DecisionPoint['options'][number]): Record<string, unknown> {
    if (!option) {
        return {
            title: decision.title,
            debrief: 'No matching option was found for this decision point.',
            legalImplications: decision.legalImplications,
        };
    }

    return {
        title: decision.title,
        selectedOptionId: option.id,
        selectedOption: option.label,
        legalAssessment: option.legalAssessment ?? 'UNCERTAIN',
        score: assessmentScore(option.legalAssessment),
        debrief: [
            `${option.label}: ${option.description}`,
            option.consequences ? `Likely consequence: ${option.consequences}` : undefined,
            `Legal focus: ${decision.legalImplications}`,
        ].filter(Boolean).join(' '),
        nextProbe: 'Explain which facts would change the legal assessment, especially target verification, civilian presence, available precautions, and expected military advantage.',
    };
}

function buildOpenAnswerDebrief(answer: string, question?: string): Record<string, unknown> {
    const normalized = answer.toLowerCase();
    const criteria = [
        {
            key: 'distinction',
            label: 'Distinction',
            hits: ['distinction', 'civilian', 'combatant', 'military objective', 'protected', 'target', 'verify', 'pid'],
            expected: 'Identify the target status and whether civilian or protected objects are distinguishable from military objectives.',
        },
        {
            key: 'proportionality',
            label: 'Proportionality',
            hits: ['proportional', 'excessive', 'civilian harm', 'collateral', 'advantage', 'military advantage'],
            expected: 'Compare expected civilian harm against the concrete and direct military advantage anticipated.',
        },
        {
            key: 'precautions',
            label: 'Precautions',
            hits: ['precaution', 'warn', 'warning', 'delay', 'cancel', 'suspend', 'evacuate', 'cordon', 'least harmful', 'isr'],
            expected: 'Name feasible precautions such as verification, warning, delay, means selection, evacuation support, or abort criteria.',
        },
        {
            key: 'uncertainty',
            label: 'Uncertainty',
            hits: ['uncertain', 'assumption', 'unknown', 'corroborate', 'confirm', 'if ', 'unless'],
            expected: 'State assumptions and what additional facts would change the answer.',
        },
    ];
    const covered = criteria.filter((criterion) => criterion.hits.some((hit) => new RegExp(`\\b${hit}`).test(normalized)));
    const missing = criteria.filter((criterion) => !covered.includes(criterion));
    return {
        question,
        method: 'Keyword check: shows which topics the answer mentions, not whether it is right. An answer that rejects every rule can mention all four. Judge the reasoning yourself against modelAnswerShape before giving feedback.',
        covered: covered.map((criterion) => criterion.label),
        missing: missing.map((criterion) => criterion.label),
        debrief: [
            covered.length
                ? `The answer mentions ${covered.map((criterion) => criterion.label).join(', ')}.`
                : 'The answer mentions none of the four IHL checks.',
            missing.length
                ? `Add ${missing.map((criterion) => criterion.label).join(', ')} to make it more complete.`
                : 'It mentions all four IHL checks.',
        ].join(' '),
        modelAnswerShape: criteria.map((criterion) => criterion.expected),
    };
}

function buildLearnSessionFromPhase(phase: Slide, phaseIndex: number, currentCardIndex = 0): Record<string, unknown> {
    const decisionPoints = phase.state.decisionPoints ?? [];
    const injects = phase.state.injects ?? [];
    const usedInjectIds = new Set<string>();
    const cards: Array<Record<string, unknown>> = [];

    decisionPoints.forEach((decision) => {
        cards.push({
            id: decision.id,
            kind: 'decision',
            source: 'scenario',
            title: decision.title,
            description: decision.description,
            phaseId: decision.phaseId,
            legalFocus: extractLegalFocus(decision.legalImplications),
            legalImplications: decision.legalImplications,
            timeConstraint: decision.timeConstraint,
            selectedOptionId: decision.selectedOptionId,
            options: decision.options.map((option) => ({
                id: option.id,
                label: option.label,
                description: option.description,
                consequences: option.consequences,
                legalAssessment: option.legalAssessment,
            })),
        });

        injects
            .filter((inject) => inject.relatedDecisionPointId === decision.id)
            .forEach((inject) => {
                cards.push({
                    id: inject.id,
                    kind: 'inject',
                    source: 'scenario',
                    title: inject.title,
                    description: inject.description,
                    phaseId: inject.phaseId,
                    legalFocus: ['Precautions', 'Adaptation'],
                    impact: inject.impact,
                    requiresAction: inject.requiresAction,
                    relatedDecisionPointId: inject.relatedDecisionPointId,
                });
                usedInjectIds.add(inject.id);
            });
    });

    injects
        .filter((inject) => !usedInjectIds.has(inject.id))
        .forEach((inject) => {
            cards.push({
                id: inject.id,
                kind: 'inject',
                source: 'scenario',
                title: inject.title,
                description: inject.description,
                phaseId: inject.phaseId,
                legalFocus: ['Precautions', 'Adaptation'],
                impact: inject.impact,
                requiresAction: inject.requiresAction,
                relatedDecisionPointId: inject.relatedDecisionPointId,
            });
        });

    if (cards.length === 0) {
        const phaseName = phase.name ?? `Phase ${phaseIndex + 1}`;
        cards.push(
            {
                id: `${phase.id}-mc-1`,
                kind: 'decision',
                source: 'generated',
                title: 'Initial IHL Check',
                description: `Based on ${phaseName}, what should the learner verify before authorizing an attack or coercive action?`,
                phaseId: phase.id,
                legalFocus: ['Distinction', 'Precautions'],
                legalImplications: 'The answer should test target verification, civilian presence, protected status, and feasible precautions.',
                options: [
                    {
                        id: `${phase.id}-mc-1-a`,
                        label: 'Act on the first report',
                        description: 'Treat the initial report as enough to proceed.',
                        legalAssessment: 'LIKELY_UNLAWFUL',
                        consequences: 'High risk if the report is stale, mistaken, or incomplete.',
                    },
                    {
                        id: `${phase.id}-mc-1-b`,
                        label: 'Corroborate and reduce harm first',
                        description: 'Verify the military objective, civilian pattern, protected sites, available means, warnings, and abort criteria before deciding.',
                        legalAssessment: 'LIKELY_LAWFUL',
                        consequences: 'Keeps the decision anchored to distinction, proportionality, and feasible precautions.',
                    },
                ],
            },
            {
                id: `${phase.id}-open-1`,
                kind: 'open',
                source: 'generated',
                title: 'Explain the Legal Reasoning',
                description: 'Give a short answer explaining what facts would make the action lawful, uncertain, or unlawful.',
                phaseId: phase.id,
                legalFocus: ['Distinction', 'Proportionality', 'Precautions'],
            },
        );
    }

    return {
        schemaVersion: 1,
        status: 'active',
        title: `${phase.name ?? `Phase ${phaseIndex + 1}`} Guided Exercise`,
        summary: 'Learn-only exercise generated from the selected phase. It asks questions and debriefs answers without changing map state.',
        objectives: phase.state.learningObjectives?.length
            ? phase.state.learningObjectives
            : Array.from(new Set(cards.flatMap((card) => (card.legalFocus as string[] | undefined) ?? []))).slice(0, 5),
        currentCardIndex: Math.min(currentCardIndex, Math.max(cards.length - 1, 0)),
        cards,
        responses: [],
    };
}

async function startLearnSession(
    context: McpToolContext,
    args: z.infer<typeof learnSessionTargetSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    return jsonResult({
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        learnSession: buildLearnSessionFromPhase(writable.phase, writable.phaseIndex, args.currentCardIndex ?? 0),
    });
}

async function getNextQuestion(
    context: McpToolContext,
    args: z.infer<typeof learnSessionTargetSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const session = buildLearnSessionFromPhase(writable.phase, writable.phaseIndex, args.currentCardIndex ?? 0);
    const cards = session.cards as Array<Record<string, unknown>>;
    const index = session.currentCardIndex as number;
    return jsonResult({
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        currentCardIndex: index,
        card: cards[index] ?? null,
        remaining: Math.max(cards.length - index - 1, 0),
    });
}

async function recordMultipleChoiceAnswer(
    context: McpToolContext,
    args: z.infer<typeof recordMultipleChoiceAnswerSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    const decision = writable.phase.state.decisionPoints?.find((candidate) => candidate.id === args.decisionPointId);
    if (!decision) throw new Error(`Decision point not found: ${args.decisionPointId}`);
    const option = decision.options.find((candidate) => candidate.id === args.optionId);
    if (!option) throw new Error(`Option not found: ${args.optionId}`);

    const decisionPoints = (writable.phase.state.decisionPoints ?? []).map((candidate) => (
        candidate.id === args.decisionPointId
            ? { ...candidate, selectedOptionId: args.optionId }
            : candidate
    ));
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: { ...writable.phase.state, decisionPoints },
    });
    return saveOrPreviewPhaseMutation(context, writable, {}, 'record_multiple_choice_answer', `Recorded answer for ${decision.title}.`, before, {
        debrief: buildDecisionDebrief(decision, option),
    });
}

async function recordOpenAnswer(
    context: McpToolContext,
    args: z.infer<typeof recordOpenAnswerSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const session = buildLearnSessionFromPhase(writable.phase, writable.phaseIndex, args.currentCardIndex ?? 0);
    const card = args.cardId
        ? (session.cards as Array<Record<string, unknown>>).find((candidate) => candidate.id === args.cardId)
        : undefined;
    return jsonResult({
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        recorded: false,
        card,
        debrief: buildOpenAnswerDebrief(args.answer, args.question ?? (card?.description as string | undefined)),
    });
}

async function scoreOrDebriefAnswer(
    context: McpToolContext,
    args: z.infer<typeof scoreOrDebriefAnswerSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });

    if (args.optionId) {
        const decision = writable.phase.state.decisionPoints?.find((candidate) => (
            candidate.id === args.decisionPointId || candidate.options.some((option) => option.id === args.optionId)
        ));
        if (!decision) throw new Error(`Decision point not found for option: ${args.optionId}`);
        const option = decision.options.find((candidate) => candidate.id === args.optionId);
        return jsonResult({
            slot: summarizeSlot(writable.slot),
            phase: describePhase(writable),
            debrief: buildDecisionDebrief(decision, option),
        });
    }

    return jsonResult({
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        debrief: buildOpenAnswerDebrief(args.answer ?? '', args.question),
    });
}

async function advanceInject(
    context: McpToolContext,
    args: z.infer<typeof advanceInjectSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const injects = writable.phase.state.injects ?? [];
    const afterIndex = args.afterInjectId
        ? injects.findIndex((inject) => inject.id === args.afterInjectId)
        : -1;
    const nextIndex = args.injectIndex ?? (afterIndex + 1);
    return jsonResult({
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        injectIndex: nextIndex,
        inject: injects[nextIndex] ?? null,
        remaining: Math.max(injects.length - nextIndex - 1, 0),
    });
}

async function summarizeLearnerPerformance(
    context: McpToolContext,
    args: z.infer<typeof readPhaseSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadReadableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const decisions = writable.phase.state.decisionPoints ?? [];
    const answered = decisions
        .map((decision) => ({
            decision,
            option: decision.options.find((option) => option.id === decision.selectedOptionId),
        }))
        .filter((item) => item.option);
    const averageScore = answered.length
        ? answered.reduce((sum, item) => sum + assessmentScore(item.option?.legalAssessment), 0) / answered.length
        : null;

    return jsonResult({
        slot: summarizeSlot(writable.slot),
        phase: describePhase(writable),
        answeredCount: answered.length,
        totalDecisionPoints: decisions.length,
        averageScore,
        rating: averageScore == null ? 'not started' : assessmentLabel(averageScore),
        decisions: answered.map(({ decision, option }) => ({
            decisionPointId: decision.id,
            title: decision.title,
            selectedOptionId: option?.id,
            selectedOption: option?.label,
            legalAssessment: option?.legalAssessment ?? 'UNCERTAIN',
            score: assessmentScore(option?.legalAssessment),
            legalFocus: extractLegalFocus(decision.legalImplications),
        })),
        gaps: decisions
            .filter((decision) => !decision.selectedOptionId)
            .map((decision) => ({ decisionPointId: decision.id, title: decision.title })),
    });
}

async function applyScenarioCommands(
    context: McpToolContext,
    args: z.infer<typeof applyCommandsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const nextState = applyScenarioEditCommands(writable.phase.state, args.commands);
    writable.file.slides = replaceSlide(writable.file.slides, writable.phaseIndex, {
        ...writable.phase,
        state: nextState,
    });
    const commandIds = collectCommandIds(args.commands);
    const slot = await saveWritableScenario({
        context,
        writable,
        toolName: 'apply_scenario_commands',
        summary: args.summary ?? `Applied ${args.commands.length} scenario command(s).`,
        commandIds,
    });
    return jsonResult({ slot, phaseId: writable.phase.id, appliedCommands: args.commands.length });
}

async function deployUnit(
    context: McpToolContext,
    args: z.infer<typeof deployUnitSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const unit: MapUnit = {
        id: generateId(),
        faction: args.faction,
        type: args.type,
        position: { lat: args.lat, lng: args.lng },
        label: args.label,
        status: args.status ?? 'ACTIVE',
        context: args.context,
        ...(args.rangeMeters != null && args.rangeMeters > 0 ? { rangeMeters: args.rangeMeters } : {}),
        ...(args.rangeMeters != null && args.rangeMeters > 0 && args.rangePurpose ? { rangePurpose: args.rangePurpose } : {}),
    };
    return applySingleItemCommand(context, args, noteTarget, {
        toolName: 'deploy_unit',
        summary: `Deployed ${args.faction} ${args.type}${args.label ? ` (${args.label})` : ''}.`,
        command: {
            commandId: createScenarioEditCommandId('mcp-unit'),
            type: 'item.create',
            itemType: 'UNIT',
            item: unit,
        },
        response: { unit },
    });
}

async function updateUnit(
    context: McpToolContext,
    args: z.infer<typeof updateUnitSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const patch: Partial<MapUnit> = {
        ...(args.label !== undefined ? { label: args.label } : {}),
        ...(args.status !== undefined ? { status: args.status as UnitStatus } : {}),
        ...(args.context !== undefined ? { context: args.context } : {}),
        ...(args.rangeMeters !== undefined ? { rangeMeters: args.rangeMeters > 0 ? args.rangeMeters : undefined } : {}),
        ...(args.rangePurpose !== undefined ? { rangePurpose: args.rangePurpose } : {}),
    };
    return applySingleItemCommand(context, args, noteTarget, {
        toolName: 'update_unit',
        summary: `Updated unit ${args.id}.`,
        command: {
            commandId: createScenarioEditCommandId('mcp-unit'),
            type: 'item.update',
            itemType: 'UNIT',
            itemId: args.id,
            patch,
        },
        response: { unitId: args.id, patch },
    });
}

async function drawTacticalArrow(
    context: McpToolContext,
    args: z.infer<typeof drawArrowSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const arrowType = (args.type ?? 'MOVEMENT') as ArrowType;
    const from = { lat: args.from_lat, lng: args.from_lng };
    const to = { lat: args.to_lat, lng: args.to_lng };
    const routeFields = arrowType === 'MOVEMENT' && args.pathMode === 'ROUTED'
        ? await resolveRouteArrowFields({
            start: from,
            end: to,
            waypoints: args.waypoints,
            snapMode: args.routeSnapMode ?? 'ROAD',
        })
        : {};
    const arrow: MapArrow = {
        id: generateId(),
        from,
        to,
        faction: args.faction,
        arrowType,
        color: args.color ?? (args.faction === 'RED' ? '#ef4444' : '#3b82f6'),
        targetDescription: args.targetDescription ?? args.description,
        munitionType: args.munitionType,
        collateralEstimate: args.collateralEstimate,
        burstRadius: args.burstRadius,
        ...routeFields,
    };
    return applySingleItemCommand(context, args, noteTarget, {
        toolName: 'draw_tactical_arrow',
        summary: `Drew ${arrow.arrowType?.toLowerCase() ?? 'movement'} arrow.`,
        command: {
            commandId: createScenarioEditCommandId('mcp-arrow'),
            type: 'item.create',
            itemType: 'ARROW',
            item: arrow,
        },
        response: { arrow },
    });
}

async function defineZone(
    context: McpToolContext,
    args: z.infer<typeof defineZoneSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const zone: MapZone = {
        id: generateId(),
        type: args.shape,
        position: { lat: args.lat, lng: args.lng },
        color: args.color,
        label: args.label,
        radius: args.shape !== 'RECTANGLE' ? args.size_meters : undefined,
        width: args.shape === 'RECTANGLE' ? args.size_meters : undefined,
        height: args.shape === 'RECTANGLE' ? args.size_meters : undefined,
    };
    return applySingleItemCommand(context, args, noteTarget, {
        toolName: 'define_zone',
        summary: `Defined zone ${args.label ?? zone.id}.`,
        command: {
            commandId: createScenarioEditCommandId('mcp-zone'),
            type: 'item.create',
            itemType: 'ZONE',
            item: zone,
        },
        response: { zone },
    });
}

async function classifyBuilding(
    context: McpToolContext,
    args: z.infer<typeof classifyBuildingSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
    toolName: 'classify_building' | 'create_building',
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const building = createBuildingFromInput(args, writable.file.factions as FactionDefinition[]);
    const command: ScenarioEditCommand = {
        commandId: createScenarioEditCommandId('mcp-building'),
        type: 'item.create',
        itemType: 'BUILDING',
        item: building,
    };
    const nextState = applyScenarioEditCommands(writable.phase.state, [command]);
    writable.file.slides = replaceSlide(writable.file.slides, writable.phaseIndex, { ...writable.phase, state: nextState });
    const slot = await saveWritableScenario({
        context,
        writable,
        toolName,
        summary: `Classified building ${args.label ?? building.id}.`,
        commandIds: [command.commandId],
        undoCommands: undoForCreatedCommand(command),
    });
    return jsonResult({ slot, phaseId: writable.phase.id, building });
}

function patchNullable<T>(value: T | null | undefined, fallback: T | undefined): T | undefined {
    if (value === undefined) return fallback;
    if (value === null) return undefined;
    return value;
}

function updateBuildingFromArgs(
    existing: MapBuildingClassification,
    args: z.infer<typeof updateBuildingClassificationSchema>,
    factions: FactionDefinition[],
): MapBuildingClassification {
    const center = args.lat !== undefined && args.lng !== undefined
        ? { lat: args.lat, lng: args.lng }
        : existing.centroid;
    const footprint = args.sizeMeters
        ? createRectangularBuildingFootprint(center, args.sizeMeters)
        : args.footprint ?? existing.footprint;
    const notesInput = args.notes !== undefined ? args.notes : args.information;
    const building = createBuildingClassification({
        center,
        footprint,
        footprints: args.footprints ?? existing.footprints,
        selectedFaction: patchNullable(args.factionId, existing.factionId),
        legalStatus: (args.legalStatus ?? existing.legalStatus) as BuildingLegalStatus,
        controlStatus: args.controlStatus === null
            ? 'UNKNOWN'
            : (args.controlStatus ?? existing.controlStatus) as BuildingControlStatus | undefined,
        militaryUse: args.militaryUse === null
            ? 'UNKNOWN'
            : (args.militaryUse ?? existing.militaryUse) as BuildingMilitaryUse | undefined,
        sourceFeatureId: patchNullable(args.sourceFeatureId, existing.sourceFeatureId),
        label: patchNullable(args.label, existing.label),
        notes: patchNullable(notesInput, existing.notes),
        classificationReason: patchNullable(args.classificationReason, existing.classificationReason),
        observedUse: patchNullable(args.observedUse, existing.observedUse),
        protectedFunction: patchNullable(args.protectedFunction, existing.protectedFunction),
        classificationNotes: patchNullable(args.classificationNotes, existing.classificationNotes),
        evidence: patchNullable(args.evidence, existing.evidence),
        color: patchNullable(args.color, existing.color),
        heightMeters: patchNullable(args.heightMeters, existing.heightMeters),
        baseMeters: patchNullable(args.baseMeters, existing.baseMeters),
        factions,
        source: (args.source ?? existing.source) as BuildingClassificationSource,
    });
    return {
        ...building,
        id: existing.id,
        createdByViewerId: existing.createdByViewerId,
        createdByViewerName: existing.createdByViewerName,
        isPresenterCreated: existing.isPresenterCreated,
        createdAt: existing.createdAt,
        updatedAt: Date.now(),
    };
}

async function updateBuildingClassification(
    context: McpToolContext,
    args: z.infer<typeof updateBuildingClassificationSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    const existing = (writable.phase.state.buildingClassifications ?? []).find((building) => building.id === args.buildingId);
    if (!existing) throw new Error(`Building classification not found: ${args.buildingId}`);
    const building = updateBuildingFromArgs(existing, args, writable.file.factions);
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: {
            ...writable.phase.state,
            buildingClassifications: (writable.phase.state.buildingClassifications ?? []).map((candidate) => (
                candidate.id === args.buildingId ? building : candidate
            )),
        },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'update_building_classification', `Updated building classification ${args.buildingId}.`, before, { building });
}

async function classifyExistingMapBuilding(
    context: McpToolContext,
    args: z.infer<typeof classifyExistingMapBuildingSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const building = createBuildingFromFlexibleInput(args, writable.file.factions, args.source ?? 'OSM');
    const command: ScenarioEditCommand = {
        commandId: createScenarioEditCommandId('mcp-map-building'),
        type: 'item.create',
        itemType: 'BUILDING',
        item: building,
    };
    const nextState = applyScenarioEditCommands(writable.phase.state, [command]);
    writable.file.slides = replaceSlide(writable.file.slides, writable.phaseIndex, { ...writable.phase, state: nextState });
    const slot = await saveWritableScenario({
        context,
        writable,
        toolName: 'classify_existing_map_building',
        summary: `Classified existing map building ${args.label ?? args.sourceFeatureId ?? building.id}.`,
        commandIds: [command.commandId],
        undoCommands: undoForCreatedCommand(command),
    });
    return jsonResult({
        slot,
        phaseId: writable.phase.id,
        building,
        sourceFeature: {
            id: args.sourceFeatureId,
            layerId: args.sourceLayerId,
            properties: args.properties,
        },
    });
}

async function batchClassifyBuildings(
    context: McpToolContext,
    args: z.infer<typeof batchClassifyBuildingsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    const buildings = args.buildings.map((building) => createBuildingFromFlexibleInput(building, writable.file.factions, building.sourceFeatureId ? 'OSM' : 'MCP'));
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: {
            ...writable.phase.state,
            buildingClassifications: [
                ...(writable.phase.state.buildingClassifications ?? []),
                ...buildings,
            ],
        },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'batch_classify_buildings', `Classified ${buildings.length} map building(s).`, before, { buildings }, { itemType: 'BUILDING', items: buildings });
}

async function moveMapCamera(
    context: McpToolContext,
    args: z.infer<typeof moveCameraSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    writable.file.slides = replaceSlide(writable.file.slides, writable.phaseIndex, {
        ...writable.phase,
        camera: {
            center: { lat: args.lat, lng: args.lng },
            zoom: args.zoom,
            ...(args.bearing !== undefined ? { bearing: args.bearing } : {}),
            ...(args.pitch !== undefined ? { pitch: args.pitch } : {}),
        },
    });
    const slot = await saveWritableScenario({
        context,
        writable,
        toolName: 'move_map_camera',
        summary: `Moved map camera to ${args.lat}, ${args.lng}.`,
    });
    return jsonResult({ slot, phaseId: writable.phase.id, camera: writable.file.slides[writable.phaseIndex].camera });
}

async function createNewPhase(
    context: McpToolContext,
    args: z.infer<typeof createPhaseSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    const sourceState = args.copy_current ? cloneScenarioState(writable.phase.state) : cloneScenarioState(INITIAL_STATE);
    const slide: Slide = {
        id: generateId(),
        name: args.name || `Phase ${writable.file.slides.length + 1}`,
        state: sourceState,
    };
    slide.state.decisionPoints = slide.state.decisionPoints?.map((decision) => ({ ...decision, phaseId: slide.id }));
    slide.state.injects = slide.state.injects?.map((inject) => ({ ...inject, phaseId: slide.id }));
    writable.file.slides = [...writable.file.slides, slide];
    noteTarget({ slotId: writable.slot.id, phaseId: slide.id });
    const slot = await saveWritableScenario({
        context,
        writable: { ...writable, phase: slide, phaseIndex: writable.file.slides.length - 1 },
        toolName: 'create_new_phase',
        summary: `Created phase ${slide.name ?? slide.id}.`,
    });
    return jsonResult({ slot, phase: { id: slide.id, name: slide.name } });
}

async function generateComplexScenario(
    context: McpToolContext,
    args: z.infer<typeof generateComplexScenarioSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id });
    const before = summarizeScenario(writable.file);
    const slides = buildGeneratedScenarioSlides(args.phases, writable.file.factions);
    writable.file.scenarioName = args.title ?? writable.file.scenarioName;
    writable.file.slides = slides;
    writable.file.scenarioTimeline = createDefaultScenarioTimeline();
    const quality = buildScenarioQualityReport(writable.file, {
        scope: 'ALL_PHASES',
        qualityModel: args.qualityModel,
        includeInfo: true,
    });
    const blockingIssues = quality.issues.filter((issue) => issue.severity === 'ERROR');
    if (blockingIssues.length) {
        return {
            isError: true,
            content: [{
                type: 'text',
                text: `Scenario quality check blocked replacement with ${blockingIssues.length} error(s). Run scenario_quality_check or adjust qualityModel constraints.`,
            }],
            structuredContent: quality,
        };
    }
    if (args.dryRun) {
        return jsonResult({
            dryRun: true,
            slot: summarizeSlot(writable.slot),
            before,
            summary: summarizeScenario(writable.file),
            quality,
        });
    }
    const slot = await saveWritableScenario({
        context,
        writable: { ...writable, phase: slides[0], phaseIndex: 0 },
        toolName: 'generate_complex_scenario',
        summary: `Generated ${slides.length} phase scenario${args.title ? `: ${args.title}` : ''}.`,
    });
    return jsonResult({ slot, summary: summarizeScenario(writable.file), quality });
}

async function manageFaction(
    context: McpToolContext,
    args: z.infer<typeof manageFactionSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id });
    const factions = writable.file.factions as FactionDefinition[];
    let changedFaction: FactionDefinition | undefined;
    if (args.action === 'REMOVE') {
        changedFaction = factions.find((faction) => faction.id === args.id);
        writable.file.factions = factions.filter((faction) => faction.id !== args.id);
    } else {
        const existingIndex = factions.findIndex((faction) => faction.id === args.id);
        if (existingIndex >= 0) {
            writable.file.factions = factions.map((faction, index) => index === existingIndex
                ? {
                    ...faction,
                    label: args.label ?? faction.label,
                    color: args.color ?? faction.color,
                    context: args.context !== undefined ? args.context : faction.context,
                }
                : faction);
            changedFaction = writable.file.factions.find((faction) => faction.id === args.id);
        } else {
            changedFaction = migrateLegacyFactionDefinition({
                id: args.id,
                label: args.label || args.id,
                color: args.color || '#888888',
                context: args.context,
            });
            writable.file.factions = [
                ...factions,
                changedFaction,
            ];
        }
    }
    const slot = await saveWritableScenario({
        context,
        writable,
        toolName: 'manage_faction',
        summary: `${args.action.toLowerCase()} faction ${args.id}.`,
    });
    return jsonResult({
        slot,
        action: args.action,
        id: args.id,
        faction: changedFaction,
        factionCount: writable.file.factions.length,
        ...(args.includeFull ? { factions: writable.file.factions } : {}),
    });
}

async function manageUnitDefinition(
    context: McpToolContext,
    args: z.infer<typeof manageUnitDefinitionSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id });
    const definitions = (writable.file.unitDefinitions ?? DEFAULT_UNIT_DEFINITIONS) as UnitDefinition[];
    let changedDefinition: UnitDefinition | undefined;
    if (args.action === 'REMOVE') {
        changedDefinition = definitions.find((definition) => definition.id === args.id);
        writable.file.unitDefinitions = definitions.filter((definition) => definition.id !== args.id);
    } else {
        const nextDefinition: UnitDefinition = {
            id: args.id,
            label: args.label || args.id,
            symbol: createTextSymbol(args.symbol || '?'),
            type: args.type || 'LAND',
            capabilities: args.capabilities,
        };
        changedDefinition = nextDefinition;
        const existing = definitions.some((definition) => definition.id === args.id);
        writable.file.unitDefinitions = existing
            ? definitions.map((definition) => definition.id === args.id ? nextDefinition : definition)
            : [...definitions, nextDefinition];
    }
    const slot = await saveWritableScenario({
        context,
        writable,
        toolName: 'manage_unit_definition',
        summary: `${args.action.toLowerCase()} unit definition ${args.id}.`,
    });
    return jsonResult({
        slot,
        action: args.action,
        id: args.id,
        unitDefinition: changedDefinition,
        unitDefinitionCount: writable.file.unitDefinitions.length,
        ...(args.includeFull ? { unitDefinitions: writable.file.unitDefinitions } : {}),
    });
}

type UnitDefinitionInput = z.infer<typeof unitDefinitionInputSchema>;

function normalizeMcpUnitSymbol(
    symbol: UnitDefinitionInput['symbol'],
    existing?: UnitDefinition['symbol'],
): UnitDefinition['symbol'] {
    if (symbol === undefined) return existing ?? createTextSymbol('?');
    if (typeof symbol === 'string') return createTextSymbol(symbol || '?');
    return {
        ...symbol,
        milsymbolOptions: symbol.milsymbolOptions
            ? { ...symbol.milsymbolOptions }
            : undefined,
    };
}

function buildUnitDefinition(input: UnitDefinitionInput, existing?: UnitDefinition): UnitDefinition {
    return {
        id: input.id,
        label: input.label ?? existing?.label ?? input.id,
        symbol: normalizeMcpUnitSymbol(input.symbol, existing?.symbol),
        type: input.type ?? existing?.type ?? 'LAND',
        canonicalSidc: input.canonicalSidc ?? existing?.canonicalSidc,
        categoryId: input.categoryId ?? existing?.categoryId,
        defaultLabel: input.defaultLabel ?? existing?.defaultLabel,
        capabilities: input.capabilities ?? existing?.capabilities,
        context: input.context ?? existing?.context,
        standard: input.standard ?? existing?.standard,
    };
}

function updateFactionLibrary(
    file: MutableScenarioFile,
    factionId: string,
    updater: (library: FactionUnitLibrary) => FactionUnitLibrary,
): FactionUnitLibrary {
    let updatedLibrary: FactionUnitLibrary | undefined;
    file.factions = file.factions.map((faction) => {
        if (faction.id !== factionId) return faction;
        const nextLibrary = updater(faction.unitLibrary);
        updatedLibrary = nextLibrary;
        return {
            ...faction,
            unitLibrary: nextLibrary,
        };
    });
    if (!updatedLibrary) throw new Error(`Faction not found: ${factionId}`);
    return updatedLibrary;
}

async function manageUnitTemplate(
    context: McpToolContext,
    args: z.infer<typeof manageUnitTemplateSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id });
    const unitId = args.unit?.id ?? args.id;
    if (!unitId) throw new Error('Unit id is required.');
    let changedUnit: UnitDefinition | undefined;
    let unitCount = 0;

    if (args.factionId) {
        const library = updateFactionLibrary(writable.file, args.factionId, (currentLibrary) => {
            const units = currentLibrary.units ?? [];
            if (args.action === 'DELETE') {
                changedUnit = units.find((unit) => unit.id === unitId);
                const nextUnits = units.filter((unit) => unit.id !== unitId);
                unitCount = nextUnits.length;
                return { ...currentLibrary, units: nextUnits };
            }
            const existing = units.find((unit) => unit.id === unitId);
            changedUnit = buildUnitDefinition(args.unit as UnitDefinitionInput, existing);
            const nextUnits = existing
                ? units.map((unit) => unit.id === unitId ? changedUnit as UnitDefinition : unit)
                : [...units, changedUnit];
            unitCount = nextUnits.length;
            return { ...currentLibrary, units: nextUnits };
        });
        unitCount = library.units.length;
    } else {
        const definitions = (writable.file.unitDefinitions ?? DEFAULT_UNIT_DEFINITIONS) as UnitDefinition[];
        if (args.action === 'DELETE') {
            changedUnit = definitions.find((definition) => definition.id === unitId);
            writable.file.unitDefinitions = definitions.filter((definition) => definition.id !== unitId);
        } else {
            const existing = definitions.find((definition) => definition.id === unitId);
            changedUnit = buildUnitDefinition(args.unit as UnitDefinitionInput, existing);
            writable.file.unitDefinitions = existing
                ? definitions.map((definition) => definition.id === unitId ? changedUnit as UnitDefinition : definition)
                : [...definitions, changedUnit];
        }
        unitCount = writable.file.unitDefinitions.length;
    }

    const slot = await saveWritableScenario({
        context,
        writable,
        toolName: 'manage_unit_template',
        summary: `${args.action.toLowerCase()} unit template ${unitId}${args.factionId ? ` for ${args.factionId}` : ''}.`,
    });
    return jsonResult({
        slot,
        action: args.action,
        id: unitId,
        factionId: args.factionId,
        unit: changedUnit,
        unitCount,
        ...(args.includeFull
            ? args.factionId
                ? { faction: writable.file.factions.find((faction) => faction.id === args.factionId) }
                : { unitDefinitions: writable.file.unitDefinitions }
            : {}),
    });
}

function buildUnitCategory(input: z.infer<typeof unitCategoryInputSchema>, existing: UnitCategory | undefined, fallbackOrder: number): UnitCategory {
    return {
        id: input.id,
        label: input.label ?? existing?.label ?? input.id,
        order: input.order ?? existing?.order ?? fallbackOrder,
        isDefault: input.isDefault ?? existing?.isDefault ?? false,
    };
}

async function manageUnitCategory(
    context: McpToolContext,
    args: z.infer<typeof manageUnitCategorySchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id });
    const categoryId = args.category?.id ?? args.id;
    if (!categoryId) throw new Error('Category id is required.');
    let changedCategory: UnitCategory | undefined;
    const library = updateFactionLibrary(writable.file, args.factionId, (currentLibrary) => {
        const categories = currentLibrary.categories ?? [];
        if (args.action === 'DELETE') {
            changedCategory = categories.find((category) => category.id === categoryId);
            return {
                ...currentLibrary,
                categories: categories.filter((category) => category.id !== categoryId),
                units: currentLibrary.units.map((unit) => unit.categoryId === categoryId
                    ? { ...unit, categoryId: undefined }
                    : unit),
            };
        }
        const existing = categories.find((category) => category.id === categoryId);
        const fallbackOrder = categories.reduce((max, category) => Math.max(max, category.order), -1) + 1;
        changedCategory = buildUnitCategory(args.category as z.infer<typeof unitCategoryInputSchema>, existing, fallbackOrder);
        return {
            ...currentLibrary,
            categories: existing
                ? categories.map((category) => category.id === categoryId ? changedCategory as UnitCategory : category)
                : [...categories, changedCategory],
        };
    });

    const slot = await saveWritableScenario({
        context,
        writable,
        toolName: 'manage_unit_category',
        summary: `${args.action.toLowerCase()} unit category ${categoryId} for ${args.factionId}.`,
    });
    return jsonResult({
        slot,
        action: args.action,
        id: categoryId,
        factionId: args.factionId,
        category: changedCategory,
        categoryCount: library.categories.length,
        ...(args.includeFull ? { faction: writable.file.factions.find((faction) => faction.id === args.factionId) } : {}),
    });
}

function importFactionUnitLibrary(
    currentLibrary: FactionUnitLibrary,
    bundle: z.infer<typeof unitLibraryImportBundleSchema>,
    mode: z.infer<typeof manageUnitLibraryImportSchema>['mode'],
): FactionUnitLibrary {
    const incomingCategories = (bundle.categories ?? []).map((category, index) => buildUnitCategory(category, undefined, index));
    const incomingUnits = (bundle.units ?? []).map((unit) => buildUnitDefinition(unit));
    if (mode === 'REPLACE') {
        return {
            categories: incomingCategories,
            units: incomingUnits,
        };
    }

    const categoryById = new Map((currentLibrary.categories ?? []).map((category) => [category.id, category]));
    incomingCategories.forEach((category) => categoryById.set(category.id, category));
    const unitById = new Map((currentLibrary.units ?? []).map((unit) => [unit.id, unit]));
    incomingUnits.forEach((unit) => {
        const existing = unitById.get(unit.id);
        unitById.set(unit.id, existing ? { ...existing, ...unit } : unit);
    });

    return {
        categories: Array.from(categoryById.values()).sort((left, right) => left.order - right.order),
        units: Array.from(unitById.values()),
    };
}

async function manageUnitLibraryImport(
    context: McpToolContext,
    args: z.infer<typeof manageUnitLibraryImportSchema>,
    noteTarget: (details: { slotId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id });
    const bundles = args.libraries?.length
        ? args.libraries
        : [{
            factionId: args.factionId as string,
            units: args.units,
            categories: args.categories,
        }];
    const imports = bundles.map((bundle) => {
        const library = updateFactionLibrary(writable.file, bundle.factionId, (currentLibrary) => (
            importFactionUnitLibrary(currentLibrary, bundle, args.mode)
        ));
        return {
            factionId: bundle.factionId,
            unitCount: library.units.length,
            categoryCount: library.categories.length,
        };
    });

    return saveOrPreviewTopLevelMutation(context, writable, args, 'manage_unit_library_import', `${args.mode.toLowerCase()} unit generator libraries for ${imports.length} faction(s).`, {
        mode: args.mode,
        imports,
        ...(args.includeFull ? { factions: writable.file.factions } : {}),
    });
}

async function updateIntelligence(
    context: McpToolContext,
    args: z.infer<typeof updateIntelligenceSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const nextState = {
        ...writable.phase.state,
        ...(args.category === 'STRATEGIC' ? { notes: args.content } : {}),
        ...(args.category === 'OPERATIONAL' ? { operationalNotes: args.content } : {}),
        ...(args.category === 'TACTICAL' ? { roe: args.content } : {}),
    };
    writable.file.slides = replaceSlide(writable.file.slides, writable.phaseIndex, { ...writable.phase, state: nextState });
    const slot = await saveWritableScenario({
        context,
        writable,
        toolName: 'update_intelligence',
        summary: `Updated ${args.category.toLowerCase()} intelligence.`,
    });
    return jsonResult({ slot, phaseId: writable.phase.id, category: args.category });
}

async function updateEnvironment(
    context: McpToolContext,
    args: z.infer<typeof updateEnvironmentSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const nextState = {
        ...writable.phase.state,
        environment: {
            ...INITIAL_STATE.environment,
            ...(writable.phase.state.environment ?? {}),
            ...(args.time ? { time: args.time } : {}),
            ...(args.weather ? { weather: args.weather } : {}),
            ...(args.windSpeed !== undefined ? { windSpeed: args.windSpeed } : {}),
            ...(args.visibility !== undefined ? { visibility: args.visibility } : {}),
            ...(args.civilianPattern ? { civilianPattern: args.civilianPattern } : {}),
            ...(args.civilianDensity ? { civilianDensity: args.civilianDensity } : {}),
            ...(args.terrain ? { terrain: args.terrain as ScenarioTerrain } : {}),
            ...(args.difficulty ? { difficulty: args.difficulty as ScenarioDifficulty } : {}),
            ...(args.trainingObjectives ? { trainingObjectives: args.trainingObjectives } : {}),
        },
    };
    writable.file.slides = replaceSlide(writable.file.slides, writable.phaseIndex, { ...writable.phase, state: nextState });
    const slot = await saveWritableScenario({
        context,
        writable,
        toolName: 'update_environment',
        summary: 'Updated environment.',
    });
    return jsonResult({ slot, phaseId: writable.phase.id, environment: nextState.environment });
}

async function manageBattlefieldSettings(
    context: McpToolContext,
    args: z.infer<typeof manageBattlefieldSettingsSchema>,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const before = summarizePhaseCounts(writable.phase);
    replaceWritablePhase(writable, {
        ...writable.phase,
        state: {
            ...writable.phase.state,
            environment: {
                ...INITIAL_STATE.environment,
                ...(writable.phase.state.environment ?? {}),
                ...(args.time !== undefined ? { time: args.time } : {}),
                ...(args.weather !== undefined ? { weather: args.weather } : {}),
                ...(args.windSpeed !== undefined ? { windSpeed: args.windSpeed } : {}),
                ...(args.visibility !== undefined ? { visibility: args.visibility } : {}),
                ...(args.civilianPattern !== undefined ? { civilianPattern: args.civilianPattern } : {}),
                ...(args.civilianDensity !== undefined ? { civilianDensity: args.civilianDensity } : {}),
                ...(args.terrain !== undefined ? { terrain: args.terrain as ScenarioTerrain } : {}),
                ...(args.difficulty !== undefined ? { difficulty: args.difficulty as ScenarioDifficulty } : {}),
                ...(args.trainingObjectives !== undefined ? { trainingObjectives: args.trainingObjectives } : {}),
            },
            ...(args.trainingObjectives !== undefined ? { learningObjectives: args.trainingObjectives } : {}),
            ...(args.notes !== undefined ? { notes: args.notes } : {}),
            ...(args.operationalNotes !== undefined ? { operationalNotes: args.operationalNotes } : {}),
            ...(args.roe !== undefined ? { roe: args.roe } : {}),
        },
    });
    return saveOrPreviewPhaseMutation(context, writable, args, 'manage_battlefield_settings', 'Updated battlefield settings.', before, {
        environment: writable.phase.state.environment,
        learningObjectives: writable.phase.state.learningObjectives ?? [],
    });
}

async function applySingleItemCommand(
    context: McpToolContext,
    args: PhaseTarget,
    noteTarget: (details: { slotId?: string; phaseId?: string }) => void,
    input: {
        toolName: string;
        summary: string;
        command: ScenarioEditCommand;
        response: Record<string, unknown>;
    },
): Promise<McpToolResult> {
    const writable = await loadWritableScenario(context, args);
    noteTarget({ slotId: writable.slot.id, phaseId: writable.phase.id });
    const nextState = applyScenarioEditCommands(writable.phase.state, [input.command]);
    writable.file.slides = replaceSlide(writable.file.slides, writable.phaseIndex, {
        ...writable.phase,
        state: nextState,
    });
    const slot = await saveWritableScenario({
        context,
        writable,
        toolName: input.toolName,
        summary: input.summary,
        commandIds: [input.command.commandId],
        undoCommands: undoForCreatedCommand(input.command),
    });
    return jsonResult({ slot, phaseId: writable.phase.id, ...input.response });
}

async function searchCloudSaves(
    context: McpToolContext,
    args: z.infer<typeof searchSchema>,
): Promise<McpToolResult> {
    requireScopes(context.session, ['scenario:read']);
    const query = createSearchQueryMatcher(args.query);
    const limit = args.limit ?? 10;
    const slots = await context.repository.listSlots(context.session.userId);
    const results: Array<Record<string, unknown>> = [];

    for (const slotSummary of slots) {
        if (results.length >= limit) break;
        const slot = await context.repository.getSlot(context.session.userId, slotSummary.id);
        if (!slot) continue;
        let file: CurrentScenarioFile;
        try {
            file = parseCloudScenarioPayload(slot.payload);
        } catch {
            continue;
        }
        const haystacks = [
            slot.slotName,
            file.scenarioName ?? '',
            ...file.slides.flatMap((slide, index) => [
                slide.name ?? `Phase ${index + 1}`,
                slide.state.notes ?? '',
                slide.state.operationalNotes ?? '',
                slide.state.roe ?? '',
                ...slide.state.units.map((unit) => `${unit.id} ${unit.label ?? ''} ${unit.faction} ${unit.type} ${unit.context ?? ''}`),
                ...slide.state.arrows.map((arrow) => `${arrow.id} ${arrow.label ?? ''} ${arrow.targetDescription ?? ''}`),
                ...(slide.state.zones ?? []).map((zone) => `${zone.id} ${zone.label ?? ''}`),
                ...(slide.state.buildingClassifications ?? []).map((building) => `${building.id} ${building.label ?? ''} ${building.notes ?? ''} ${building.legalStatus}`),
            ]),
        ];
        const score = scoreSearchText(query, haystacks.join(' | '));
        if (score == null) continue;
        results.push({
            id: `ihl://cloud-saves/${slot.id}`,
            title: slot.slotName,
            text: summarizeScenarioText(file),
            score,
            metadata: {
                slotId: slot.id,
                updatedAt: slot.updatedAt,
                phaseCount: file.slides.length,
            },
        });
    }

    results.sort((left, right) => Number(right.score ?? 0) - Number(left.score ?? 0));
    return jsonResult({ results: results.slice(0, limit), totalMatches: results.length, truncated: results.length > limit });
}

async function fetchResource(
    context: McpToolContext,
    args: z.infer<typeof fetchSchema>,
): Promise<McpToolResult> {
    requireScopes(context.session, ['scenario:read']);
    const slotId = args.id.startsWith('ihl://cloud-saves/')
        ? args.id.replace('ihl://cloud-saves/', '').split('/')[0]
        : args.id;
    const slot = await context.repository.getSlot(context.session.userId, slotId);
    if (!slot) throw new Error('Fetch target not found.');
    const file = parseCloudScenarioPayload(slot.payload);
    return jsonResult({
        id: `ihl://cloud-saves/${slot.id}`,
        title: slot.slotName,
        text: summarizeScenarioText(file),
        metadata: summarizeSlot(slot),
        scenario: withoutUndoData(file),
    });
}

export async function listMcpResources(context: McpToolContext): Promise<Array<Record<string, unknown>>> {
    requireScopes(context.session, ['scenario:read']);
    const slots = await context.repository.listSlots(context.session.userId);
    return [
        {
            uri: 'ihl://cloud-saves',
            name: 'IHL cloud saves',
            mimeType: 'application/json',
            description: 'List of cloud save slots owned by the authenticated user.',
        },
        {
            uri: 'ihl://scenarios',
            name: 'IHL Scenario templates',
            mimeType: 'application/json',
            description: 'Built-in Scenario templates that can seed new cloud saves.',
        },
        ...slots.map((slot) => ({
            uri: `ihl://cloud-saves/${slot.id}`,
            name: slot.slotName,
            mimeType: 'application/json',
            description: `Full scenario JSON for ${slot.slotName}`,
        })),
    ];
}

export async function readMcpResource(context: McpToolContext, uri: string): Promise<Array<Record<string, unknown>>> {
    requireScopes(context.session, ['scenario:read']);
    if (uri === 'ihl://cloud-saves') {
        const slots = await context.repository.listSlots(context.session.userId);
        return [{ uri, mimeType: 'application/json', text: JSON.stringify({ cloudSaves: slots }, null, 2) }];
    }
    if (uri === 'ihl://scenarios') {
        return [{
            uri,
            mimeType: 'application/json',
            text: JSON.stringify({
                scenarios: BATTLE_DRILLS.map(summarizeScenarioTemplate),
                label: 'Scenarios',
            }, null, 2),
        }];
    }

    const match = /^ihl:\/\/cloud-saves\/([0-9a-f-]+)(?:\/(summary))?$/i.exec(uri);
    if (!match) throw new Error('Unknown MCP resource URI.');
    const slot = await context.repository.getSlot(context.session.userId, match[1]);
    if (!slot) throw new Error('Cloud save slot not found.');
    const file = parseCloudScenarioPayload(slot.payload);
    const payload = match[2] === 'summary'
        ? { slot: summarizeSlot(slot), summary: summarizeScenario(file) }
        : { slot: summarizeSlot(slot), scenario: withoutUndoData(file) };
    return [{ uri, mimeType: 'application/json', text: JSON.stringify(payload, null, 2) }];
}

function resolvePhaseIndex(file: MutableScenarioFile, args: PhaseTarget): number {
    if (args.phaseId) {
        const index = file.slides.findIndex((slide) => slide.id === args.phaseId);
        if (index < 0) throw new Error(`Phase not found: ${args.phaseId}`);
        return index;
    }
    const index = args.phaseIndex ?? 0;
    if (index < 0 || index >= file.slides.length) {
        throw new Error(`Phase index ${index} is out of range. This scenario has ${file.slides.length} phase(s), numbered from 0.`);
    }
    return index;
}

function resolvePhaseSelector(
    file: { slides: Array<{ id: string }> },
    phaseId: string | undefined,
    phaseIndex: number | undefined,
    fallbackIndex: number,
): number {
    if (phaseId) {
        const index = file.slides.findIndex((slide) => slide.id === phaseId);
        if (index < 0) throw new Error(`Phase not found: ${phaseId}`);
        return index;
    }
    const index = phaseIndex ?? fallbackIndex;
    if (index < 0 || index >= file.slides.length) {
        throw new Error(`Phase index ${index} is out of range. This scenario has ${file.slides.length} phase(s), numbered from 0.`);
    }
    return index;
}

function replaceSlide(slides: Slide[], index: number, nextSlide: Slide): Slide[] {
    return slides.map((slide, candidateIndex) => candidateIndex === index ? nextSlide : slide);
}

function cloneJsonValue<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

function cloneScenarioState(state: ScenarioState): ScenarioState {
    return cloneJsonValue(state);
}

function diffItemsById<T extends { id: string }>(fromItems: T[], toItems: T[]): Record<string, unknown> {
    const fromIds = new Set(fromItems.map((item) => item.id));
    const toIds = new Set(toItems.map((item) => item.id));
    return {
        added: [...toIds].filter((id) => !fromIds.has(id)),
        removed: [...fromIds].filter((id) => !toIds.has(id)),
        sharedCount: [...toIds].filter((id) => fromIds.has(id)).length,
    };
}

function collectCommandIds(commands: ScenarioEditCommand[]): string[] {
    return commands.flatMap((command) => {
        if (command.type === 'batch') return collectCommandIds(command.commands);
        return [command.commandId];
    });
}

function createDeleteUndoCommand(itemType: ScenarioMapItemType, itemIds: string[]): ScenarioEditCommand {
    return {
        commandId: createScenarioEditCommandId('mcp-undo-delete'),
        type: 'item.delete',
        itemType,
        itemIds,
    } as ScenarioEditCommand;
}

function undoForCreatedCommand(command: ScenarioEditCommand): ScenarioEditCommand[] | undefined {
    if (command.type !== 'item.create') return undefined;
    return [createDeleteUndoCommand(command.itemType, [command.item.id])];
}

function summarizeSlot(slot: { id: string; slotName: string; createdAt: string; updatedAt: string; lastLoadedAt: string | null }): Record<string, unknown> {
    return {
        id: slot.id,
        slotName: slot.slotName,
        createdAt: slot.createdAt,
        updatedAt: slot.updatedAt,
        lastLoadedAt: slot.lastLoadedAt,
    };
}

function summarizeScenario(file: ScenarioSummarySource): Record<string, unknown> {
    return {
        scenarioName: file.scenarioName ?? 'Untitled Scenario',
        schemaVersion: file.schemaVersion,
        phaseCount: file.slides.length,
        phases: file.slides.map((slide, index) => ({
            id: slide.id,
            index,
            name: slide.name ?? `Phase ${index + 1}`,
            unitCount: slide.state.units?.length ?? 0,
            arrowCount: slide.state.arrows?.length ?? 0,
            zoneCount: slide.state.zones?.length ?? 0,
            buildingCount: slide.state.buildingClassifications?.length ?? 0,
            hasRoe: Boolean(slide.state.roe?.trim()),
            missionBinderDocumentCount: slide.state.missionBinder?.length ?? 0,
            environment: slide.state.environment,
        })),
        factionCount: file.factions?.length ?? 0,
        unitDefinitionCount: file.unitDefinitions?.length ?? 0,
        mcpEditLogCount: file.mcpEditLog?.length ?? 0,
    };
}

function summarizeScenarioText(file: ScenarioSummarySource): string {
    const summary = summarizeScenario(file);
    return `${summary.scenarioName} with ${summary.phaseCount} phase(s). ` +
        file.slides.map((slide, index) => {
            const state = slide.state;
            return `${slide.name ?? `Phase ${index + 1}`}: ${state.units?.length ?? 0} units, ${state.arrows?.length ?? 0} arrows, ` +
                `${state.zones?.length ?? 0} zones. Notes: ${(state.notes ?? '').slice(0, 500)}`;
        }).join('\n');
}

function jsonResult(value: unknown): McpToolResult {
    return {
        structuredContent: value,
        content: [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    };
}

async function auditTool(
    context: McpToolContext,
    input: {
        toolName: string;
        slotId?: string;
        phaseId?: string;
        status: string;
        latencyMs: number;
        metadata: Record<string, unknown>;
    },
): Promise<void> {
    if (!context.supabase) return;
    const { error } = await context.supabase.from('mcp_tool_audit').insert({
        request_id: context.requestId,
        user_id: context.session.userId,
        client_id: context.session.clientId,
        tool_name: input.toolName,
        slot_id: input.slotId ?? null,
        phase_id: input.phaseId ?? null,
        status: input.status,
        latency_ms: Math.max(0, Math.round(input.latencyMs)),
        metadata: input.metadata,
    });
    if (error) {
        console.warn(JSON.stringify({
            level: 'warn',
            requestId: context.requestId,
            message: 'mcp audit insert failed',
            error: error.message,
        }));
    }
}

function summarizeAuditResult(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object') return {};
    const record = value as Record<string, unknown>;
    return {
        slotId: isRecord(record.slot) && typeof record.slot.id === 'string' ? record.slot.id : undefined,
        phaseId: typeof record.phaseId === 'string' ? record.phaseId : undefined,
        appliedCommands: record.appliedCommands,
    };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

async function publishCloudSlotUpdated(
    context: McpToolContext,
    input: {
        slotId: string;
        updatedAt: string;
        toolName: string;
    },
): Promise<void> {
    if (!context.supabase) return;
    const channelName = `mcp-cloud:${context.session.userId}:${input.slotId}`;
    try {
        const channel = context.supabase.channel(channelName, { config: { broadcast: { self: true } } });
        await new Promise<void>((resolve) => {
            const timeout = setTimeout(resolve, 1500);
            channel.subscribe((status) => {
                if (status !== 'SUBSCRIBED') return;
                void channel.send({
                    type: 'broadcast',
                    event: 'cloud_slot_updated',
                    payload: {
                        source: 'mcp',
                        slotId: input.slotId,
                        updatedAt: input.updatedAt,
                        toolName: input.toolName,
                        requestId: context.requestId,
                    },
                }).finally(() => {
                    clearTimeout(timeout);
                    resolve();
                });
            });
        });
        await context.supabase.removeChannel(channel);
    } catch (error) {
        console.warn(JSON.stringify({
            level: 'warn',
            requestId: context.requestId,
            message: 'mcp realtime broadcast failed',
            slotId: input.slotId,
            error: error instanceof Error ? error.message : String(error),
        }));
    }
}

async function publishLiveSessionAction(
    context: McpToolContext,
    input: {
        slotId: string;
        action: AILiveSessionAction;
    },
): Promise<void> {
    if (!context.supabase) return;
    const channelName = `mcp-cloud:${context.session.userId}:${input.slotId}`;
    try {
        const channel = context.supabase.channel(channelName, { config: { broadcast: { self: true } } });
        await new Promise<void>((resolve) => {
            const timeout = setTimeout(resolve, 1500);
            channel.subscribe((status) => {
                if (status !== 'SUBSCRIBED') return;
                void channel.send({
                    type: 'broadcast',
                    event: 'live_session_action',
                    payload: {
                        source: 'mcp',
                        slotId: input.slotId,
                        action: input.action,
                        requestId: context.requestId,
                    },
                }).finally(() => {
                    clearTimeout(timeout);
                    resolve();
                });
            });
        });
        await context.supabase.removeChannel(channel);
    } catch (error) {
        console.warn(JSON.stringify({
            level: 'warn',
            requestId: context.requestId,
            message: 'mcp live session broadcast failed',
            slotId: input.slotId,
            error: error instanceof Error ? error.message : String(error),
        }));
    }
}

export async function checkMcpRateLimit(context: McpToolContext, limit = 120): Promise<void> {
    if (!context.supabase) return;
    const windowStart = new Date(Math.floor(Date.now() / 60000) * 60000).toISOString();
    const bucketKey = `${context.session.userId}:${context.session.clientId}:${windowStart}`;
    const { data, error } = await context.supabase
        .from('mcp_rate_limits')
        .select('bucket_key, window_start, request_count')
        .eq('bucket_key', bucketKey)
        .maybeSingle();
    if (error) throw new OAuthHttpError(500, 'server_error', error.message || 'Failed to check MCP rate limit.');

    const row = data as { request_count: number } | null;
    if (!row) {
        const { error: insertError } = await context.supabase
            .from('mcp_rate_limits')
            .insert({ bucket_key: bucketKey, window_start: windowStart, request_count: 1 });
        if (insertError) throw new OAuthHttpError(500, 'server_error', insertError.message || 'Failed to write MCP rate limit.');
        return;
    }

    if (row.request_count >= limit) {
        throw new OAuthHttpError(429, 'rate_limited', 'MCP rate limit exceeded. Retry shortly.');
    }

    const { error: updateError } = await context.supabase
        .from('mcp_rate_limits')
        .update({ request_count: row.request_count + 1, updated_at: new Date().toISOString() })
        .eq('bucket_key', bucketKey);
    if (updateError) throw new OAuthHttpError(500, 'server_error', updateError.message || 'Failed to update MCP rate limit.');
}
