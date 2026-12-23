import { z } from 'zod';
import { normalizeGeoBoundsTuple, normalizeGridSizeMeters } from './spatial';
import { sanitizeImageSourceUrl } from './sanitize';

// Position schema
const LatitudeSchema = z.number().finite().min(-90).max(90);
const LongitudeSchema = z.number().finite().min(-180).max(180);
const LatLngTupleSchema = z.tuple([LatitudeSchema, LongitudeSchema]);
const ImageSourceUrlSchema = z.string()
    .transform(value => sanitizeImageSourceUrl(value))
    .refine(value => value.length > 0, {
        message: 'Image URL must use https, a relative path, or a raster image data URI',
    });

export const PositionSchema = z.object({
    lat: LatitudeSchema,
    lng: LongitudeSchema,
    alt: z.number().finite().optional(),
});

export const MapArrowPathModeSchema = z.enum(['STRAIGHT', 'ROUTED']);
export const RouteSnapModeSchema = z.enum(['ROAD', 'FREE', 'MIXED']);
export const RouteResolutionStatusSchema = z.enum(['READY', 'PENDING', 'PARTIAL', 'FALLBACK', 'FAILED']);
export const RouteTargetRefSchema = z.object({
    type: z.enum(['POINT', 'UNIT', 'ZONE', 'BUILDING', 'ANNOTATION']),
    id: z.string().optional(),
    position: PositionSchema.optional(),
}).optional();

// Unit status schema
export const UnitStatusSchema = z.enum(['ACTIVE', 'DAMAGED', 'INCAPACITATED', 'SURRENDERING', 'MEDICAL']).optional();

// ===== V2 Schema Types =====

// Symbol standard schema
export const SymbolStandardSchema = z.enum(['SIMPLIFIED', 'MIL-STD-2525', 'APP-6']);

// Symbol source type schema
export const SymbolSourceTypeSchema = z.enum(['SVG', 'TEXT', 'CUSTOM', 'MILSYMBOL']);
export const MilSymbolColorStrategySchema = z.enum(['FACTION', 'CUSTOM']);
export const MilSymbolColorModeSchema = z.enum(['Light', 'Medium', 'Dark', 'FrameColor', 'IconColor']);

export const MilSymbolStyleOptionsSchema = z.object({
    fill: z.boolean().optional(),
    frame: z.boolean().optional(),
    icon: z.boolean().optional(),
    civilianColor: z.boolean().optional(),
    infoFields: z.boolean().optional(),
    uniqueDesignation: z.string().optional(),
    higherFormation: z.string().optional(),
    specialHeadquarters: z.string().optional(),
    additionalInformation: z.string().optional(),
    direction: z.number().finite().optional(),
    staffComments: z.string().optional(),
    commonIdentifier: z.string().optional(),
    quantity: z.string().optional(),
    reinforcedReduced: z.string().optional(),
    combatEffectiveness: z.string().optional(),
    signatureEquipment: z.string().optional(),
    iffSif: z.string().optional(),
    dtg: z.string().optional(),
    altitudeDepth: z.string().optional(),
    location: z.string().optional(),
    speed: z.string().optional(),
    speedLeader: z.number().finite().optional(),
    country: z.string().optional(),
    platformType: z.string().optional(),
    equipmentTeardownTime: z.string().optional(),
    evaluationRating: z.string().optional(),
    guardedUnit: z.string().optional(),
    specialDesignator: z.string().optional(),
    engagementBar: z.string().optional(),
    engagementType: z.string().optional(),
    type: z.string().optional(),
    sigint: z.string().optional(),
    hostile: z.string().optional(),
    auxiliaryEquipmentIndicator: z.string().optional(),
    headquartersElement: z.string().optional(),
    installationComposition: z.string().optional(),
    alternateMedal: z.boolean().optional(),
    square: z.boolean().optional(),
    simpleStatusModifier: z.boolean().optional(),
    strokeWidth: z.number().finite().optional(),
    outlineWidth: z.number().finite().optional(),
    infoSize: z.number().finite().optional(),
    hqStaffLength: z.number().finite().optional(),
    fillOpacity: z.number().finite().optional(),
    outlineColor: z.string().optional(),
    infoOutlineColor: z.string().optional(),
    infoOutlineWidth: z.number().finite().optional(),
    infoBackground: z.string().optional(),
    infoBackgroundFrame: z.string().optional(),
    colorMode: MilSymbolColorModeSchema.optional(),
    monoColor: z.string().optional(),
    fillColor: z.string().optional(),
    frameColor: z.string().optional(),
    iconColor: z.string().optional(),
    infoColor: z.string().optional(),
    stack: z.number().int().min(0).max(6).optional(),
});

// Custom symbol schema (V2)
export const CustomSymbolSchema = z.object({
    type: SymbolSourceTypeSchema,
    text: z.string().max(3).optional(),
    svgKey: z.string().optional(),
    customData: ImageSourceUrlSchema.optional(),  // Sanitized raster image URL/data URI
    sidc: z.string().optional(),        // MIL symbol code
    milsymbolOptions: MilSymbolStyleOptionsSchema.optional(),
    colorStrategy: MilSymbolColorStrategySchema.optional(),
    lastModified: SymbolSourceTypeSchema.optional(),
});

// Symbol schema (union for backward compatibility with string)
export const SymbolSchema = z.union([z.string(), CustomSymbolSchema]);

// Unit category schema (V2)
export const UnitCategorySchema = z.object({
    id: z.string(),
    label: z.string(),
    order: z.number(),
    isDefault: z.boolean().optional().default(false),
});

// Unit type category schema
export const UnitTypeCategorySchema = z.enum([
    'LAND', 'AIR', 'SEA', 'STRUCTURE',           // Military
    'CIVILIAN', 'INFRASTRUCTURE', 'VEHICLE', 'PERSONNEL'  // Civilian
]);

export const UnitRangePurposeSchema = z.enum(['ENGAGEMENT', 'HARM_RADIUS', 'PROTECTED_BUFFER', 'OBSERVATION']);

const MapItemOwnershipSchema = {
    createdByViewerId: z.string().optional(),
    createdByViewerName: z.string().optional(),
    isPresenterCreated: z.boolean().optional(),
    createdAt: z.number().optional(),
};

// Map Unit schema
export const MapUnitSchema = z.object({
    id: z.string(),
    faction: z.string(),
    type: z.string(),
    position: PositionSchema,
    label: z.string().optional(),
    capabilities: z.array(z.string()).optional(),
    rangeMeters: z.number().nonnegative().optional(),
    rangePurpose: UnitRangePurposeSchema.optional(),
    status: UnitStatusSchema,
    context: z.string().optional(),
    ...MapItemOwnershipSchema,
});

// Map Arrow schema
export const MapArrowSchema = z.object({
    id: z.string(),
    from: PositionSchema,
    to: PositionSchema,
    color: z.string(),
    faction: z.string().optional(),
    arrowType: z.enum(['MOVEMENT', 'ATTACK']).optional(),
    sourceUnitId: z.string().optional(),
    targetUnitId: z.string().optional(),
    targetBuildingId: z.string().optional(),
    label: z.string().optional(),
    burstRadius: z.number().optional(),
    munitionType: z.string().optional(),
    targetDescription: z.string().optional(),
    collateralEstimate: z.string().optional(),
    strokeWidth: z.number().optional(),
    timelinePreview: z.boolean().optional(),
    pathMode: MapArrowPathModeSchema.optional(),
    routeSnapMode: RouteSnapModeSchema.optional(),
    routeStatus: RouteResolutionStatusSchema.optional(),
    routeProvider: z.string().max(120).optional(),
    routeError: z.string().max(1000).optional(),
    routePoints: z.array(PositionSchema).min(2).max(4096).optional(),
    routeWaypoints: z.array(PositionSchema).max(128).optional(),
    routeDistanceMeters: z.number().finite().nonnegative().optional(),
    routeDurationSeconds: z.number().finite().nonnegative().optional(),
    routeTargetRef: RouteTargetRefSchema,
    routeUpdatedAt: z.number().finite().optional(),
    ...MapItemOwnershipSchema,
}).superRefine((arrow, ctx) => {
    if (arrow.from.lat === arrow.to.lat && arrow.from.lng === arrow.to.lng) {
        ctx.addIssue({
            code: 'custom',
            path: ['to'],
            message: 'Arrow end point must differ from its start point',
        });
    }
    if (arrow.burstRadius !== undefined && arrow.burstRadius <= 0) {
        ctx.addIssue({
            code: 'custom',
            path: ['burstRadius'],
            message: 'Blast radius must be greater than 0',
        });
    }
    if (arrow.strokeWidth !== undefined && arrow.strokeWidth <= 0) {
        ctx.addIssue({
            code: 'custom',
            path: ['strokeWidth'],
            message: 'Stroke width must be greater than 0',
        });
    }
});

// Map Ruler schema
export const MapRulerSchema = z.object({
    id: z.string(),
    from: PositionSchema,
    to: PositionSchema,
    label: z.string().optional(),
    expiresAt: z.number().finite().optional(),
    ...MapItemOwnershipSchema,
}).superRefine((ruler, ctx) => {
    if (ruler.from.lat === ruler.to.lat && ruler.from.lng === ruler.to.lng) {
        ctx.addIssue({
            code: 'custom',
            path: ['to'],
            message: 'Ruler end point must differ from its start point',
        });
    }
});

// Map Zone schema
export const MapZoneSchema = z.object({
    id: z.string(),
    type: z.enum(['CIRCLE', 'RECTANGLE', 'TRIANGLE']),
    position: PositionSchema,
    radius: z.number().optional(),
    width: z.number().optional(),
    height: z.number().optional(),
    color: z.string(),
    label: z.string().optional(),
    ...MapItemOwnershipSchema,
}).superRefine((zone, ctx) => {
    if ((zone.type === 'CIRCLE' || zone.type === 'TRIANGLE') && (!zone.radius || zone.radius <= 0)) {
        ctx.addIssue({
            code: 'custom',
            path: ['radius'],
            message: 'Radius must be greater than 0',
        });
    }

    if (zone.type === 'RECTANGLE') {
        if (!zone.width || zone.width <= 0) {
            ctx.addIssue({
                code: 'custom',
                path: ['width'],
                message: 'Width must be greater than 0',
            });
        }

        if (!zone.height || zone.height <= 0) {
            ctx.addIssue({
                code: 'custom',
                path: ['height'],
                message: 'Height must be greater than 0',
            });
        }
    }
});

// Map Annotation schema
export const MapAnnotationSchema = z.object({
    id: z.string(),
    position: PositionSchema,
    text: z.string(),
    color: z.string().optional(),
    ...MapItemOwnershipSchema,
});

// Map Drawing schema
export const MapDrawingSchema = z.object({
    id: z.string(),
    points: z.array(PositionSchema).min(2),
    color: z.string(),
    expiresAt: z.number().finite().optional(),
    ...MapItemOwnershipSchema,
});

// Map Overlay schema
export const MapOverlaySchema = z.object({
    id: z.string(),
    url: ImageSourceUrlSchema,
    bounds: z.tuple([
        LatLngTupleSchema,
        LatLngTupleSchema,
    ]).transform(bounds => normalizeGeoBoundsTuple(bounds)),
    opacity: z.number().optional(),
    locked: z.boolean().optional(),
    label: z.string().optional(),
    rotationDegrees: z.number().finite().optional(),
    ...MapItemOwnershipSchema,
});

export const BuildingLegalStatusSchema = z.enum([
    'CIVILIAN_OBJECT',
    'MILITARY_OBJECTIVE',
    'PROTECTED_MEDICAL',
    'PROTECTED_EDUCATIONAL',
    'PROTECTED_RELIGIOUS',
    'CULTURAL_PROPERTY',
    'DUAL_USE',
    'UNKNOWN',
]);

export const BuildingControlStatusSchema = z.enum(['CONTROLLED', 'OCCUPIED', 'CONTESTED', 'ABANDONED', 'UNKNOWN']);
export const BuildingMilitaryUseSchema = z.enum(['NONE', 'OBSERVED', 'SUSPECTED', 'CONFIRMED', 'UNKNOWN']);
export const BuildingClassificationSourceSchema = z.enum(['MANUAL', 'AI', 'OSM', 'PROTECTED_SITE_SEARCH', 'IMPORTED', 'MCP']);

export const MapBuildingClassificationSchema = z.object({
    id: z.string(),
    footprint: z.array(PositionSchema).min(3),
    footprints: z.array(z.array(PositionSchema).min(3)).optional(),
    centroid: PositionSchema,
    label: z.string().optional(),
    legalStatus: BuildingLegalStatusSchema,
    factionId: z.string().optional(),
    controlStatus: BuildingControlStatusSchema.optional(),
    militaryUse: BuildingMilitaryUseSchema.optional(),
    source: BuildingClassificationSourceSchema,
    sourceFeatureId: z.string().optional(),
    notes: z.string().optional(),
    classificationReason: z.string().optional(),
    observedUse: z.string().optional(),
    protectedFunction: z.string().optional(),
    classificationNotes: z.string().optional(),
    evidence: z.array(z.string()).optional(),
    color: z.string().optional(),
    heightMeters: z.number().finite().nonnegative().optional(),
    baseMeters: z.number().finite().nonnegative().optional(),
    updatedAt: z.number().finite().optional(),
    ...MapItemOwnershipSchema,
});

// Environment enum schemas for validation
export const EnvironmentWeatherSchema = z.enum([
    'CLEAR', 'OVERCAST', 'RAIN', 'STORM', 'FOG', 'SNOW'
]);

export const EnvironmentVisibilitySchema = z.enum([
    'EXCELLENT', 'GOOD', 'MODERATE', 'POOR', 'VERY_POOR'
]);

export const EnvironmentCivilianPatternSchema = z.enum([
    'NONE', 'SPARSE', 'NORMAL', 'DENSE', 'MASS_GATHERING'
]);

export const EnvironmentCivilianDensitySchema = z.enum([
    'SPARSE', 'MODERATE', 'DENSE', 'EXTREME'
]);

// Environment schema - uses string for time (HHMM format) and enums for other fields
// For backward compatibility, also accepts any string value
export const EnvironmentSchema = z.object({
    time: z.string().optional(), // HHMM format (e.g., "0600", "1430", "2200")
    weather: z.union([EnvironmentWeatherSchema, z.string()]).optional(),
    visibility: z.union([EnvironmentVisibilitySchema, z.string(), z.number().finite().nonnegative()]).optional(),
    civilianPattern: z.union([EnvironmentCivilianPatternSchema, z.string()]).optional(),
    windSpeed: z.number().optional(),
    civilianDensity: z.union([EnvironmentCivilianDensitySchema, z.string()]).optional(),
    terrain: z.string().optional(),
    difficulty: z.string().optional(),
    trainingObjectives: z.array(z.string()).optional(),
}).optional();

const AttachmentSchema = z.object({
    id: z.string().optional(),
    name: z.string(),
    mimeType: z.string(),
    data: z.string(),
    kind: z.enum(['ROE', 'ORDER', 'INTEL', 'DOCTRINE', 'MAP', 'OTHER']).optional(),
    tags: z.array(z.string()).optional(),
    summary: z.string().optional(),
    source: z.string().optional(),
    uploadedAt: z.number().optional(),
    updatedAt: z.number().optional(),
});

const LegalAssessmentSchema = z.enum([
    'LAWFUL',
    'LIKELY_LAWFUL',
    'UNCERTAIN',
    'LIKELY_UNLAWFUL',
    'UNLAWFUL',
]);

const DecisionOptionSchema = z.object({
    id: z.string(),
    label: z.string(),
    description: z.string(),
    consequences: z.string().optional(),
    legalAssessment: LegalAssessmentSchema.optional(),
});

const DecisionPointSchema = z.object({
    id: z.string(),
    phaseId: z.string(),
    title: z.string(),
    description: z.string(),
    options: z.array(DecisionOptionSchema),
    legalImplications: z.string(),
    timeConstraint: z.string().optional(),
    triggeredAt: z.number().optional(),
    selectedOptionId: z.string().optional(),
});

const ScenarioInjectSchema = z.object({
    id: z.string(),
    phaseId: z.string(),
    type: z.enum(['INTEL', 'CASEVAC', 'CIVILIAN', 'ENEMY_ACTION', 'COMMS', 'ENVIRONMENTAL', 'ROE_CHANGE']),
    title: z.string(),
    description: z.string(),
    timestamp: z.string().optional(),
    impact: z.enum(['HIGH', 'MEDIUM', 'LOW']),
    requiresAction: z.boolean(),
    relatedDecisionPointId: z.string().optional(),
});

export const ScenarioMapItemTypeSchema = z.enum(['UNIT', 'ARROW', 'RULER', 'IMAGE', 'ZONE', 'BUILDING', 'DRAWING', 'ANNOTATION']);
export const ScenarioLayerKindSchema = z.enum(['SYSTEM', 'OVERLAY', 'REFERENCE', 'DATA']);
export const ScenarioLayerSourceTypeSchema = z.enum([
    'SCENARIO_VECTOR',
    'RASTER_IMAGE',
    'EXTERNAL_RASTER',
    'EXTERNAL_VECTOR',
    'PROTECTED_SITES',
]);

export const ScenarioLayerSchema = z.object({
    id: z.string(),
    label: z.string(),
    kind: ScenarioLayerKindSchema,
    sourceType: ScenarioLayerSourceTypeSchema,
    itemTypes: z.array(ScenarioMapItemTypeSchema),
    itemIds: z.array(z.string()).optional(),
    sourceIds: z.array(z.string()).optional(),
    zIndex: z.number().finite(),
    visible: z.boolean(),
    locked: z.boolean(),
    opacity: z.number().finite().min(0).max(1).optional(),
    createdAt: z.number().finite().optional(),
    updatedAt: z.number().finite().optional(),
});

const PhaseTypeSchema = z.enum(['SETUP', 'MOVEMENT', 'ENGAGEMENT', 'DECISION', 'DEBRIEF']);

const SlideTimingSchema = z.object({
    startsAt: z.number().finite().optional(),
    durationMinutes: z.number().finite().positive().max(24 * 60).optional(),
    label: z.string().max(80).optional(),
}).optional();

const TimelineModeSchema = z.enum(['PHASE_DECK', 'EVENT_TIMELINE']);

const ScenarioClockSchema = z.object({
    mode: TimelineModeSchema,
    startTime: z.number().finite(),
    currentTime: z.number().finite(),
    timeZone: z.string(),
    snapMinutes: z.number().finite().positive(),
    playbackSpeed: z.number().finite().positive(),
});

const TimelineEventSchema = z.object({
    id: z.string(),
    time: z.number().finite(),
    type: z.enum(['PHASE', 'INJECT', 'DECISION', 'ROE_CHANGE', 'ATTACK', 'MOVEMENT', 'NOTE', 'IHL_RISK']),
    title: z.string(),
    description: z.string().optional(),
    relatedIds: z.array(z.string()).optional(),
    pausePlayback: z.boolean().optional(),
    audienceVisible: z.boolean().optional(),
    source: z.enum(['USER', 'PHASE', 'DECISION_POINT', 'INJECT', 'SYSTEM']).optional(),
    riskLevel: z.enum(['HIGH', 'MEDIUM', 'LOW', 'INFO']).optional(),
});

const UnitTimelineEntrySchema = z.object({
    id: z.string(),
    unitId: z.string(),
    time: z.number().finite(),
    position: z.union([PositionSchema, z.null()]).optional(),
    status: z.string().optional(),
    label: z.string().optional(),
    interpolate: z.boolean().optional(),
    via: z.array(PositionSchema).optional(),
    pathMode: MapArrowPathModeSchema.optional(),
    routePoints: z.array(PositionSchema).min(2).max(4096).optional(),
    routeDistanceMeters: z.number().finite().nonnegative().optional(),
});

const MapItemTimelineEntrySchema = z.object({
    id: z.string(),
    itemId: z.string(),
    itemType: ScenarioMapItemTypeSchema,
    time: z.number().finite(),
    visible: z.boolean().optional(),
    label: z.string().optional(),
});

const ScenarioTimelineSettingsSchema = z.object({
    visibleSpanMs: z.number().finite().positive().optional(),
    showMovementPaths: z.boolean().optional(),
    movementPathMode: MapArrowPathModeSchema.optional(),
}).optional();

export const ScenarioTimelineSchema = z.object({
    clock: ScenarioClockSchema,
    events: z.array(TimelineEventSchema),
    unitTracks: z.record(z.string(), z.array(UnitTimelineEntrySchema)),
    itemStates: z.record(z.string(), z.array(MapItemTimelineEntrySchema)).optional(),
    settings: ScenarioTimelineSettingsSchema,
}).optional();

// Scenario State schema
export const ScenarioStateSchema = z.object({
    units: z.array(MapUnitSchema),
    arrows: z.array(MapArrowSchema),
    rulers: z.array(MapRulerSchema),
    zones: z.array(MapZoneSchema).optional(),
    buildingClassifications: z.array(MapBuildingClassificationSchema).optional(),
    annotations: z.array(MapAnnotationSchema).optional(),
    drawings: z.array(MapDrawingSchema).optional(),
    mapImages: z.array(MapOverlaySchema).optional(),
    environment: EnvironmentSchema,
    notes: z.string().optional(),
    operationalNotes: z.string().optional(),
    roe: z.string().optional(),
    missionBinder: z.array(AttachmentSchema).optional(),
    learningObjectives: z.array(z.string()).optional(),
    decisionPoints: z.array(DecisionPointSchema).optional(),
    injects: z.array(ScenarioInjectSchema).optional(),
    layerStack: z.array(ScenarioLayerSchema).optional(),
});

// Slide schema
export const SlideSchema = z.object({
    id: z.string(),
    name: z.string().optional(),
    state: ScenarioStateSchema,
    camera: z.object({
        center: PositionSchema,
        zoom: z.number(),
        bearing: z.number().optional(),
        pitch: z.number().optional(),
        altitude: z.number().optional(),
    }).optional(),
    notes: z.string().optional(),
    timing: SlideTimingSchema,
    phaseType: PhaseTypeSchema.optional(),
});

// Unit Definition schema (V1 - backward compatible)
export const UnitDefinitionSchemaV1 = z.object({
    id: z.string(),
    label: z.string(),
    symbol: z.string(),
    type: z.enum(['LAND', 'AIR', 'SEA', 'STRUCTURE']),
    defaultLabel: z.string().optional(),
});

// Unit Definition schema (V2 - enhanced)
export const UnitDefinitionSchemaV2 = z.object({
    id: z.string(),
    label: z.string(),
    symbol: SymbolSchema,  // Union of string | CustomSymbol
    type: UnitTypeCategorySchema,
    canonicalSidc: z.string().optional(),
    categoryId: z.string().optional(),
    defaultLabel: z.string().optional(),
    capabilities: z.array(z.string()).optional(),
    context: z.string().optional(),
    standard: SymbolStandardSchema.optional(),
});

// Combined Unit Definition schema (accepts both V1 and V2)
export const UnitDefinitionSchema = z.union([UnitDefinitionSchemaV1, UnitDefinitionSchemaV2]);

// Faction Unit Library schema (V2)
export const FactionUnitLibrarySchema = z.object({
    units: z.array(UnitDefinitionSchemaV2),
    categories: z.array(UnitCategorySchema),
});

// Faction Definition schema (V1 - backward compatible)
export const FactionDefinitionSchemaV1 = z.object({
    id: z.string(),
    label: z.string(),
    color: z.string(),
    context: z.string().optional(),
});

// Faction Definition schema (V2 - enhanced with unit library)
export const FactionDefinitionSchemaV2 = z.object({
    id: z.string(),
    label: z.string(),
    color: z.string(),
    context: z.string().optional(),
    defaultUnitLabel: z.string().optional(),
    unitLibrary: FactionUnitLibrarySchema,
});

// Display Settings schema
export const DisplaySettingsSchema = z.object({
    symbolSize: z.number().finite().optional(),
    arrowThickness: z.number().finite().optional(),
    showLabels: z.boolean().optional(),
    showMapLabels: z.boolean().optional(),
    showUnitLabels: z.boolean().optional(),
    showStatus: z.boolean().optional(),
    gridType: z.enum(['RECT', 'HEX']).optional(),
    gridSize: z.number().finite().positive().optional(),
    gridSizeUnit: z.enum(['meters', 'kilometers']).optional(),
    gridSnapAnchor: z.enum(['JUNCTION', 'CENTER']).optional(),
    symbolStandard: z.enum(['MIL-STD-2525', 'APP-6', 'SIMPLIFIED']).optional(),
    colorMode: z.enum(['STANDARD', 'PROTANOPIA', 'DEUTERANOPIA', 'TRITANOPIA', 'HIGH_CONTRAST']).optional(),
    uiTheme: z.enum(['DARK', 'LIGHT']).optional(),
    mapTheme: z.enum([
        'DARK',
        'LIGHT',
        'OSM',
        'OSM_DE',
        'GRAY',
        'OPEN_TOPO',
        'SATELLITE',
        'TERRAIN',
        'NORWAY_TOPO',
        'POSITRON',
        'BRIGHT',
        'LIBERTY',
        'LIBERTY_3D',
    ]).optional(),
    mapEngine: z.enum(['auto', 'maplibre', 'maplibre-3d', 'blank']).optional(),
    mapTerrainEnabled: z.boolean().optional(),
    mapTerrainDemProvider: z.enum(['AUTO', 'MAPTERHORN', 'AWS_MAPZEN']).optional(),
    mapBuildingsEnabled: z.boolean().optional(),
    mapMaritimeZones: z.array(z.string()).optional(),
    uiScale: z.number().finite().optional(),
    selectedZoneShape: z.enum(['CIRCLE', 'RECTANGLE', 'TRIANGLE']).optional(),
    selectedZoneColor: z.string().optional(),
    selectedZoneLabel: z.string().optional(),
    selectedPenColor: z.string().optional(),
    selectedArrowColor: z.string().optional(),
    selectedArrowLabel: z.string().optional(),
}).optional();

// View Settings schema (for panel visibility persistence)
const ViewSettingsSchema = z.object({
    leftPanelOpen: z.boolean().optional(),
    rightPanelOpen: z.boolean().optional(),
    bottomPanelOpen: z.boolean().optional(),
}).optional();

// Presenter Settings schema (for presentation mode configuration)
const PresenterViewSettingsSchema = z.object({
    showToolbar: z.boolean().optional(),
    showTimeline: z.boolean().optional(),
    showInfoPanel: z.boolean().optional(),
    showIHLAdvisor: z.boolean().optional(),
    audienceAIAdvisorMode: z.enum(['MIRROR', 'INTERACTIVE']).optional(),
    showTopBar: z.boolean().optional(),
    showMapControls: z.boolean().optional(),
    showMapLayerControls: z.boolean().optional(),
    showLegend: z.boolean().optional(),
    syncViewerCamera: z.boolean().optional(),
    showAudienceTools: z.boolean().optional(),
}).optional();

const PointerSettingsSchema = z.object({
    enabled: z.boolean().optional(),
    // Keep "cursor" for backward compatibility with existing saved presenter settings.
    style: z.enum(['cursor', 'dot', 'crosshair', 'spotlight']).optional(),
    color: z.string().optional(),
    size: z.number().optional(),
}).optional();

const PollOptionSchema = z.object({
    id: z.string(),
    text: z.string(),
    isCorrect: z.boolean().optional(),
});

const PollSchema = z.object({
    id: z.string(),
    question: z.string(),
    type: z.enum(['poll', 'quiz']),
    options: z.array(PollOptionSchema),
    allowMultiple: z.boolean(),
    showResults: z.enum(['immediate', 'after_close', 'never']),
    resultsMode: z.enum(['teams', 'individuals']),
    individualDisplay: z.enum(['anonymous', 'named']),
    status: z.enum(['draft', 'active', 'closed']),
    timeLimitSeconds: z.number().optional(),
    createdAt: z.number(),
    startedAt: z.number().optional(),
    closedAt: z.number().optional(),
});

export const PresenterSettingsSchema = z.object({
    viewSettings: PresenterViewSettingsSchema,
    pointerSettings: PointerSettingsSchema,
    annotationSettings: z.object({}).passthrough().optional(),
    teamSettings: z.object({}).passthrough().optional(),
    resultsSettings: z.object({}).passthrough().optional(),
    chatSettings: z.object({}).passthrough().optional(),
    cursorSettings: z.object({}).passthrough().optional(),
    locationSettings: z.object({}).passthrough().optional(),
    viewerPermissions: z.object({}).passthrough().optional(),
    polls: z.array(PollSchema).optional(),
    activePollId: z.string().nullable().optional(),
}).passthrough().optional();

// Full Scenario File schema V1 (for backward compatibility)
export const ScenarioFileSchemaV1 = z.object({
    scenarioName: z.string().optional(),
    timestamp: z.string().optional(),
    version: z.string().optional(),
    slides: z.array(SlideSchema),
    unitDefinitions: z.array(UnitDefinitionSchema).optional(),
    factions: z.array(FactionDefinitionSchemaV1).optional(),
    settings: DisplaySettingsSchema,
    viewSettings: ViewSettingsSchema,
    presenterSettings: PresenterSettingsSchema,
});

// Full Scenario File schema V2 (with per-faction libraries)
export const ScenarioFileSchemaV2 = z.object({
    scenarioName: z.string().optional(),
    timestamp: z.string().optional(),
    version: z.literal('2.0'),  // V2 requires this
    slides: z.array(SlideSchema),
    factions: z.array(FactionDefinitionSchemaV2),  // Required with unit libraries
    unitDefinitions: z.array(UnitDefinitionSchema).optional(), // Legacy/global fallback library
    settings: DisplaySettingsSchema,
    viewSettings: ViewSettingsSchema,
    presenterSettings: PresenterSettingsSchema,
});

export const ScenarioMigrationHistorySchema = z.object({
    from: z.string(),
    to: z.string(),
    migratedAt: z.string(),
    note: z.string().optional(),
});

export const McpEditLogEntrySchema = z.object({
    id: z.string(),
    timestamp: z.string(),
    clientId: z.string().optional(),
    clientName: z.string().optional(),
    userId: z.string(),
    toolName: z.string(),
    slotId: z.string(),
    slotName: z.string().optional(),
    phaseId: z.string().optional(),
    phaseIndex: z.number().int().nonnegative().optional(),
    commandIds: z.array(z.string()).optional(),
    undoCommands: z.array(z.unknown()).optional(),
    undoState: z.unknown().optional(),
    undone: z.boolean().optional(),
    previousUpdatedAt: z.string().nullable().optional(),
    nextUpdatedAt: z.string().nullable().optional(),
    summary: z.string(),
});

// Full Scenario File schema V3 (adds schema versioning and persisted layer stacks)
export const ScenarioFileSchemaV3 = z.object({
    scenarioName: z.string().optional(),
    timestamp: z.string().optional(),
    schemaVersion: z.literal('3.0'),
    version: z.literal('3.0').optional().default('3.0'),
    slides: z.array(SlideSchema),
    factions: z.array(FactionDefinitionSchemaV2),
    unitDefinitions: z.array(UnitDefinitionSchema).optional(), // Legacy/global fallback library
    settings: DisplaySettingsSchema,
    viewSettings: ViewSettingsSchema,
    presenterSettings: PresenterSettingsSchema,
    scenarioTimeline: ScenarioTimelineSchema,
    migrationHistory: z.array(ScenarioMigrationHistorySchema).optional(),
    mcpEditLog: z.array(McpEditLogEntrySchema).optional(),
});

// Combined Scenario File schema (accepts V1, V2, and V3)
export const ScenarioFileSchema = z.union([ScenarioFileSchemaV3, ScenarioFileSchemaV2, ScenarioFileSchemaV1]);

export type ValidatedScenarioState = z.infer<typeof ScenarioStateSchema>;
export type ValidatedScenarioFile = z.infer<typeof ScenarioFileSchema>;

export type ValidatedScenarioFileV3 = z.infer<typeof ScenarioFileSchemaV3>;

/**
 * Converts Zod error paths to user-friendly descriptions
 */
function formatZodPath(path: readonly PropertyKey[]): string {
    if (path.length === 0) return 'file';

    const parts: string[] = [];
    for (let i = 0; i < path.length; i++) {
        const segment = path[i];
        const prevSegment = i > 0 ? path[i - 1] : null;

        if (typeof segment === 'number') {
            // Convert array indices to human-readable form
            if (prevSegment === 'slides') {
                parts.push(`Phase ${segment + 1}`);
            } else if (prevSegment === 'units') {
                parts.push(`Unit #${segment + 1}`);
            } else if (prevSegment === 'arrows') {
                parts.push(`Arrow #${segment + 1}`);
            } else if (prevSegment === 'zones') {
                parts.push(`Zone #${segment + 1}`);
            } else if (prevSegment === 'factions') {
                parts.push(`Faction #${segment + 1}`);
            } else {
                parts.push(`Item #${segment + 1}`);
            }
        } else {
            // Convert technical field names to user-friendly names
            const friendlyNames: Record<string, string> = {
                'state': 'scenario data',
                'position': 'location',
                'lat': 'latitude',
                'lng': 'longitude',
                'from': 'start point',
                'to': 'end point',
                'unitLibrary': 'unit library',
                'unitDefinitions': 'unit definitions',
                'rangePurpose': 'range purpose',
                'burstRadius': 'blast radius',
                'arrowType': 'arrow type',
                'munitionType': 'munition type',
                'layerStack': 'map layers',
                'schemaVersion': 'schema version',
                'buildingClassifications': 'building classifications',
                'legalStatus': 'legal status',
                'militaryUse': 'military use',
            };
            // Skip repetitive path segments that are already represented
            if (segment !== 'slides' && segment !== 'units' && segment !== 'arrows' &&
                segment !== 'zones' && segment !== 'factions' && segment !== 'annotations' &&
                segment !== 'rulers' && segment !== 'drawings' && segment !== 'buildingClassifications') {
                parts.push(friendlyNames[String(segment)] || String(segment));
            }
        }
    }

    return parts.join(' > ') || 'unknown field';
}

/** Replaces "none of the alternatives matched" with what was wrong in each alternative. */
function flattenZodIssues(issues: readonly z.core.$ZodIssue[], parentPath: PropertyKey[] = []): z.core.$ZodIssue[] {
    return issues.flatMap((issue): z.core.$ZodIssue[] => {
        const path = [...parentPath, ...issue.path];
        const alternatives = issue.code === 'invalid_union' ? issue.errors.flat() : [];
        return alternatives.length > 0
            ? flattenZodIssues(alternatives, path)
            : [{ ...issue, path }];
    });
}

function normalizeScenarioStateSpatialData(data: ValidatedScenarioState): ValidatedScenarioState {
    return {
        ...data,
        mapImages: (data.mapImages || []).map(image => ({
            ...image,
            bounds: normalizeGeoBoundsTuple(image.bounds),
        })),
    };
}

function normalizeScenarioFileSpatialData(data: ValidatedScenarioFile): ValidatedScenarioFile {
    return {
        ...data,
        slides: data.slides.map(slide => ({
            ...slide,
            state: normalizeScenarioStateSpatialData(slide.state),
        })),
        settings: data.settings
            ? {
                ...data.settings,
                gridSize: normalizeGridSizeMeters(
                    data.settings.gridSize,
                    data.settings.gridSizeUnit ?? null
                ),
                gridSizeUnit: 'meters',
            }
            : data.settings,
    };
}

/**
 * Validates scenario file data with helpful error messages
 */
export function validateScenarioFile(data: unknown): ValidatedScenarioFile {
    const result = ScenarioFileSchema.safeParse(data);
    if (!result.success) {
        const flatIssues = flattenZodIssues(result.error.issues);
        const filteredIssues = flatIssues.filter(issue =>
            !(issue.path.length === 0 && issue.message === 'Invalid input')
        );
        const issuesToFormat = filteredIssues.length > 0 ? filteredIssues : flatIssues;

        const maxErrors = 3;
        const issues = issuesToFormat.slice(0, maxErrors).map(issue => {
            const path = formatZodPath(issue.path);
            return `- ${path}: ${issue.message}`;
        });

        const additionalCount = issuesToFormat.length - maxErrors;
        if (additionalCount > 0) {
            issues.push(`...and ${additionalCount} more issue${additionalCount > 1 ? 's' : ''}`);
        }

        throw new Error(`Could not load scenario file:\n${issues.join('\n')}`);
    }
    return normalizeScenarioFileSpatialData(result.data);
}

/**
 * Validates scenario state data
 */
export function validateScenarioState(data: unknown): ValidatedScenarioState {
    const result = ScenarioStateSchema.safeParse(data);
    if (!result.success) {
        const flatIssues = flattenZodIssues(result.error.issues);

        const maxErrors = 3;
        const issues = flatIssues.slice(0, maxErrors).map(issue => {
            const path = formatZodPath(issue.path);
            return `- ${path}: ${issue.message}`;
        });

        const additionalCount = flatIssues.length - maxErrors;
        if (additionalCount > 0) {
            issues.push(`...and ${additionalCount} more issue${additionalCount > 1 ? 's' : ''}`);
        }

        throw new Error(`Invalid scenario state:\n${issues.join('\n')}`);
    }
    return normalizeScenarioStateSpatialData(result.data);
}

/**
 * Checks if data is a valid scenario file (returns boolean instead of throwing)
 */
export function isValidScenarioFile(data: unknown): data is ValidatedScenarioFile {
    return ScenarioFileSchema.safeParse(data).success;
}

/**
 * Safely parses JSON and validates as scenario file
 */
export function parseAndValidateScenario(jsonString: string): ValidatedScenarioFile {
    let data: unknown;
    try {
        data = JSON.parse(jsonString);
    } catch {
        throw new Error('Invalid JSON format');
    }
    return validateScenarioFile(data);
}

/**
 * Detects scenario file version
 * V3 has schemaVersion/version: '3.0'
 * V2 has version: '2.0' and factions with unitLibrary
 * V1 has unitDefinitions array and factions without unitLibrary
 */
export function detectScenarioVersion(data: unknown): '1.0' | '2.0' | '3.0' {
    if (typeof data !== 'object' || data === null) return '1.0';
    const obj = data as Record<string, unknown>;

    if (obj.schemaVersion === '3.0' || obj.version === '3.0') return '3.0';

    // V2 has explicit version field
    if (obj.version === '2.0') return '2.0';

    // V2 has factions with unitLibrary
    if (Array.isArray(obj.factions) && obj.factions.length > 0) {
        const firstFaction = obj.factions[0] as Record<string, unknown>;
        if (firstFaction && typeof firstFaction.unitLibrary === 'object') {
            return '2.0';
        }
    }

    return '1.0';
}
