import type { SymbolOptions as UpstreamMilSymbolOptions } from 'milsymbol';

// Changed Faction from Enum to string type/const object for dynamic support
export type Faction = string;
export const Faction = {
    BLUE: 'BLUE',
    RED: 'RED',
    CIV: 'CIV',
} as const;

export interface Attachment {
    id?: string;
    name: string;
    mimeType: string;
    data: string; // Base64 encoded string (no prefix)
    kind?: 'ROE' | 'ORDER' | 'INTEL' | 'DOCTRINE' | 'MAP' | 'OTHER';
    tags?: string[];
    summary?: string;
    source?: string;
    uploadedAt?: number;
    updatedAt?: number;
}

// =============================================================================
// SYMBOL STANDARDS & TYPES
// =============================================================================

export type SymbolStandard = 'SIMPLIFIED' | 'MIL-STD-2525' | 'APP-6';
export type AppSymbolStandard = Exclude<SymbolStandard, 'SIMPLIFIED'>;
export type SymbolSourceType = 'SVG' | 'TEXT' | 'CUSTOM' | 'MILSYMBOL';
export type MilSymbolColorStrategy = 'FACTION' | 'CUSTOM';
export type MilSymbolColorMode = 'Light' | 'Medium' | 'Dark' | 'FrameColor' | 'IconColor';

export interface MilSymbolStyleOptions extends Omit<
    UpstreamMilSymbolOptions,
    'size' | 'standard' | 'colorMode' | 'frameColor' | 'iconColor' | 'infoColor' | 'infoBackground' | 'infoBackgroundFrame' | 'outlineColor'
> {
    fill?: boolean;
    frame?: boolean;
    icon?: boolean;
    civilianColor?: boolean;
    infoFields?: boolean;
    uniqueDesignation?: string;
    higherFormation?: string;
    specialHeadquarters?: string;
    additionalInformation?: string;
    direction?: number;
    staffComments?: string;
    commonIdentifier?: string;
    quantity?: string;
    reinforcedReduced?: string;
    reinforced?: string;
    combatEffectiveness?: string;
    signatureEquipment?: string;
    iffSif?: string;
    dtg?: string;
    altitudeDepth?: string;
    location?: string;
    speed?: string;
    speedLeader?: number;
    country?: string;
    country_flag?: string;
    range?: string;
    platformType?: string;
    equipmentTeardownTime?: string;
    evaluationRating?: string;
    guardedUnit?: string;
    specialDesignator?: string;
    engagementBar?: string;
    engagementType?: string;
    type?: string;
    sigint?: string;
    hostile?: string;
    auxiliaryEquipmentIndicator?: string;
    headquartersElement?: string;
    installationComposition?: string;
    alternateMedal?: boolean;
    simpleStatusModifier?: boolean;
    square?: boolean;
    strokeWidth?: number;
    outlineWidth?: number;
    infoOutlineColor?: string;
    infoOutlineWidth?: number;
    infoSize?: number;
    hqStaffLength?: number;
    fillOpacity?: number;
    stack?: number;
    generalStars?: number | string;
    colorMode?: MilSymbolColorMode;
    color?: string;
    full_frame_flag?: boolean;
    outlineColor?: string;
    infoBackground?: string;
    infoBackgroundFrame?: string;
    monoColor?: string;
    fillColor?: string;
    frameColor?: string;
    iconColor?: string;
    infoColor?: string;
}

export interface CustomSymbol {
    type: SymbolSourceType;
    text?: string;           // For TEXT: 1-3 character symbol
    svgKey?: string;         // For SVG: key from SVG_SYMBOLS constant
    customData?: string;     // For CUSTOM: sanitized raster image URL/data URI
    sidc?: string;           // For MILSYMBOL: Symbol Identification Code
    milsymbolOptions?: MilSymbolStyleOptions;
    colorStrategy?: MilSymbolColorStrategy;
    lastModified?: SymbolSourceType; // Track which was last edited ("last tweaked wins")
}

// =============================================================================
// UNIT CATEGORIES
// =============================================================================

export interface UnitCategory {
    id: string;
    label: string;
    order: number;           // For custom ordering in UI
    isDefault?: boolean;     // Marks built-in vs user-created categories
}

// =============================================================================
// FACTION UNIT LIBRARY (Per-Faction)
// =============================================================================

export interface FactionUnitLibrary {
    units: UnitDefinition[];
    categories: UnitCategory[];
}

// =============================================================================
// FACTION DEFINITION (Enhanced)
// =============================================================================

export interface FactionDefinition {
    id: string;
    label: string;
    color: string;                     // Base HEX color
    context?: string;                  // AI Context/Description of the faction
    defaultUnitLabel?: string;         // Default label applied to all units placed
    unitLibrary: FactionUnitLibrary;   // Per-faction unit library
}

// =============================================================================
// TEMPLATE LIBRARIES (Global)
// =============================================================================

export type TemplateLibraryId = 'MILITARY' | 'CIVILIAN';

export interface TemplateLibraries {
    military: FactionUnitLibrary;
    civilian: FactionUnitLibrary;
}

export type ColorMode = 'STANDARD' | 'PROTANOPIA' | 'DEUTERANOPIA' | 'TRITANOPIA' | 'HIGH_CONTRAST';
export type MapTheme =
    | 'DARK'
    | 'LIGHT'
    | 'OSM'
    | 'GRAY'
    | 'OPEN_TOPO'
    | 'SATELLITE'
    | 'TERRAIN'
    | 'POSITRON'
    | 'BRIGHT'
    | 'LIBERTY'
    | 'LIBERTY_3D';
export type TerrainDemProvider = 'MAPTERHORN' | 'AWS_MAPZEN';
export type UiTheme = 'DARK' | 'LIGHT';
export type ViewMode = 'STANDARD' | 'IHL_SEARCHER';
export type DataProviderId = 'OSM' | 'NOMINATIM';

export interface IHLSearchResult {
    id: string; // Arrow ID
    riskLevel: 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
    warning: string;
    citation: string;
    location?: Position; // Specific coordinates of the protected object found (e.g. the School's location)
}

// =============================================================================
// STRUCTURED LEGAL ANALYSIS TYPES
// =============================================================================

/** Legal assessment verdict scale */
export type LegalAssessment = 'LAWFUL' | 'LIKELY_LAWFUL' | 'UNCERTAIN' | 'LIKELY_UNLAWFUL' | 'UNLAWFUL';

export type ProtectedSiteCategory = 'SCHOOL' | 'HOSPITAL' | 'RELIGIOUS';

export interface ProtectedSite {
    id: string;
    name: string;
    category: ProtectedSiteCategory;
    location: Position;
}

// Changed from Enum to string to support dynamic custom units
export type UnitType = string;

export type UnitStatus = 'ACTIVE' | 'DAMAGED' | 'INCAPACITATED' | 'SURRENDERING' | 'MEDICAL';

export type UnitTypeCategory = 'LAND' | 'AIR' | 'SEA' | 'STRUCTURE' | 'CIVILIAN' | 'INFRASTRUCTURE' | 'VEHICLE' | 'PERSONNEL';

export type UnitRangePurpose = 'ENGAGEMENT' | 'HARM_RADIUS' | 'PROTECTED_BUFFER' | 'OBSERVATION';

export interface UnitDefinition {
    id: string;
    label: string;
    symbol: CustomSymbol | string;     // Union type for backward compatibility (string is legacy)
    type: UnitTypeCategory;
    canonicalSidc?: string;            // Standards mapping for MIL-STD-2525 / APP-6 rendering
    categoryId?: string;               // Optional custom category assignment
    defaultLabel?: string;             // Optional default label for unit instances
    capabilities?: string[];           // Capabilities (e.g., Direct Fire, Medical)
    context?: string;                  // Shared unit context inherited by placed units unless overridden
    standard?: SymbolStandard;         // Per-unit symbol standard override
}

// Legacy support - simple symbol string for migration
export interface LegacyUnitDefinition {
    id: string;
    label: string;
    symbol: string;                    // The ASCII/Text symbol (legacy)
    type: UnitTypeCategory;
    defaultLabel?: string;
    capabilities?: string[];
}

export interface WeaponSystem {
    id: string;
    name: string;
    category: 'Indirect Fire' | 'Direct Fire' | 'Air-to-Ground' | 'Explosive';
    typicalRadius: number; // meters
    description: string; // Technical context for AI
}

export interface GeoPoint {
    lat: number;
    lng: number;
    alt?: number;
}

export interface Position extends GeoPoint {}

export interface CameraState {
    center: Position;
    zoom: number;
    bearing?: number;
    pitch?: number;
    altitude?: number;
}

export type GridSnapAnchor = 'JUNCTION' | 'CENTER';

export interface GridSpec {
    type: 'RECT' | 'HEX';
    sizeMeters: number;
    snapEnabled: boolean;
    snapAnchor?: GridSnapAnchor;
}

export type MapGeometry =
    | { type: 'point'; position: Position }
    | { type: 'polyline'; points: Position[] }
    | { type: 'polygon'; points: Position[] }
    | { type: 'circle'; center: Position; radiusMeters: number }
    | { type: 'rectangle'; center: Position; widthMeters: number; heightMeters: number; rotationDegrees?: number }
    | { type: 'triangle'; center: Position; radiusMeters: number; rotationDegrees?: number }
    | { type: 'rasterFootprint'; bounds: [[number, number], [number, number]]; rotationDegrees?: number; corners?: Position[] };

export interface MapEntity<TGeometry extends MapGeometry = MapGeometry, TProps extends Record<string, unknown> = Record<string, unknown>> extends MapItemOwnership {
    id: string;
    kind: string;
    geometry: TGeometry;
    props: TProps;
}

// =============================================================================
// MAP ITEM OWNERSHIP (Multiplayer Feature)
// =============================================================================

export interface MapItemOwnership {
    createdByViewerId?: string;      // Viewer who created this
    createdByViewerName?: string;    // Display name (cached)
    isPresenterCreated?: boolean;    // True if presenter created
    createdAt?: number;              // Timestamp
}

export type BuildingLegalStatus =
    | 'CIVILIAN_OBJECT'
    | 'MILITARY_OBJECTIVE'
    | 'PROTECTED_MEDICAL'
    | 'PROTECTED_EDUCATIONAL'
    | 'PROTECTED_RELIGIOUS'
    | 'CULTURAL_PROPERTY'
    | 'DUAL_USE'
    | 'UNKNOWN';

export type BuildingControlStatus = 'CONTROLLED' | 'OCCUPIED' | 'CONTESTED' | 'ABANDONED' | 'UNKNOWN';
export type BuildingMilitaryUse = 'NONE' | 'OBSERVED' | 'SUSPECTED' | 'CONFIRMED' | 'UNKNOWN';
export type BuildingClassificationSource = 'MANUAL' | 'AI' | 'OSM' | 'PROTECTED_SITE_SEARCH' | 'IMPORTED' | 'MCP';

export interface MapBuildingClassification extends MapItemOwnership {
    id: string;
    footprint: Position[];
    footprints?: Position[][];
    centroid: Position;
    label?: string;
    legalStatus: BuildingLegalStatus;
    factionId?: Faction;
    controlStatus?: BuildingControlStatus;
    militaryUse?: BuildingMilitaryUse;
    source: BuildingClassificationSource;
    sourceFeatureId?: string;
    notes?: string;
    classificationReason?: string;
    observedUse?: string;
    protectedFunction?: string;
    classificationNotes?: string;
    evidence?: string[];
    color?: string;
    heightMeters?: number;
    baseMeters?: number;
    updatedAt?: number;
}

export interface MapUnit extends MapItemOwnership {
    id: string;
    faction: Faction;
    type: UnitType; // Now references the UnitDefinition.id
    position: Position;
    label?: string;
    capabilities?: string[]; // Instance specific overrides
    rangeMeters?: number; // Unit range ring radius in meters
    rangePurpose?: UnitRangePurpose; // Legal/tactical meaning of the range ring
    context?: string; // Instance specific context/notes
    status?: UnitStatus; // IHL Status (e.g. Surrendering)
}

export type ArrowType = 'MOVEMENT' | 'ATTACK';
export type MapArrowPathMode = 'STRAIGHT' | 'ROUTED';
export type RouteSnapMode = 'ROAD' | 'FREE' | 'MIXED';
export type RouteResolutionStatus = 'READY' | 'PENDING' | 'PARTIAL' | 'FALLBACK' | 'FAILED';
export type RouteTargetRefType = 'POINT' | 'UNIT' | 'ZONE' | 'BUILDING' | 'ANNOTATION';

export interface RouteTargetRef {
    type: RouteTargetRefType;
    id?: string;
    position?: Position;
}

export interface MapArrow extends MapItemOwnership {
    id: string;
    from: Position;
    to: Position;
    color: string;
    label?: string;
    faction?: Faction;
    arrowType?: ArrowType; // Default is MOVEMENT
    sourceUnitId?: string; // ID of unit this arrow starts from
    targetUnitId?: string; // ID of unit this arrow points to
    targetBuildingId?: string; // ID of building this arrow points to
    burstRadius?: number; // Meters (Only for ATTACK arrows)
    strokeWidth?: number; // Custom thickness for this arrow
    timelinePreview?: boolean; // Non-persistent movement line generated by the event timeline
    pathMode?: MapArrowPathMode; // STRAIGHT is default; ROUTED stores a draggable navigation line
    routeSnapMode?: RouteSnapMode; // Road snapping preference for routed movement arrows
    routeStatus?: RouteResolutionStatus;
    routeProvider?: string;
    routeError?: string;
    routePoints?: Position[]; // Resolved route geometry, including source and destination
    routeWaypoints?: Position[]; // Instructor-controlled intermediate route handles
    routeDistanceMeters?: number;
    routeDurationSeconds?: number;
    routeTargetRef?: RouteTargetRef;
    routeUpdatedAt?: number;

    // IHL Specific Targeting Data
    munitionType?: string; // e.g. "155mm HE", "Hellfire", "Small Arms"
    targetDescription?: string; // e.g. "Sniper position 2nd floor", "Ammo Cache"
    collateralEstimate?: string; // e.g. "Low", "High - Market nearby"
}

export interface MapRuler extends MapItemOwnership {
    id: string;
    from: Position;
    to: Position;
    label?: string;
    expiresAt?: number;
}

export interface MapDrawing extends MapItemOwnership {
    id: string;
    points: Position[];
    color: string;
    expiresAt?: number;
}

export interface MapAnnotation extends MapItemOwnership {
    id: string;
    position: Position;
    text: string;
    color?: string;
}

export interface MapOverlay extends MapItemOwnership {
    id: string;
    url: string; // Base64 data URL
    bounds: [[number, number], [number, number]]; // [SouthWest, NorthEast]
    opacity: number;
    locked: boolean;
    label?: string;
    rotationDegrees?: number;
}

export interface AddMapImageOptions {
    center?: Position;
    bounds?: [[number, number], [number, number]];
    fitToViewport?: boolean;
    label?: string;
    opacity?: number;
    locked?: boolean;
}

export type ZoneShape = 'CIRCLE' | 'RECTANGLE' | 'TRIANGLE';

export interface MapZone extends MapItemOwnership {
    id: string;
    type: ZoneShape;
    position: Position; // Center
    radius?: number; // Meters (Circle/Triangle)
    width?: number; // Meters (Rectangle)
    height?: number; // Meters (Rectangle)
    color: string;
    label?: string;
}

// =============================================================================
// SCENARIO ENVIRONMENT OPTIONS (for UI dropdowns)
// =============================================================================

export const ScenarioEnvironment = {
    Weather: ['CLEAR', 'CLOUDY', 'RAIN', 'FOG', 'SANDSTORM', 'SNOW'] as const,
    CivilianPattern: ['NORMAL', 'MARKET_DAY', 'RELIGIOUS_GATHERING', 'CURFEW', 'EVACUATION', 'PANIC'] as const,
    CivilianDensity: ['SPARSE', 'MODERATE', 'DENSE', 'EXTREME'] as const,
    Terrain: ['URBAN', 'SUBURBAN', 'RURAL', 'DESERT', 'MOUNTAIN', 'COASTAL', 'JUNGLE', 'ARCTIC'] as const,
    Difficulty: ['BASIC', 'INTERMEDIATE', 'ADVANCED'] as const,
} as const;

export type ScenarioWeather = typeof ScenarioEnvironment.Weather[number];
export type ScenarioCivilianPattern = typeof ScenarioEnvironment.CivilianPattern[number];
export type ScenarioCivilianDensity = typeof ScenarioEnvironment.CivilianDensity[number];
export type ScenarioTerrain = typeof ScenarioEnvironment.Terrain[number];
export type ScenarioDifficulty = typeof ScenarioEnvironment.Difficulty[number];

export interface EnvironmentState {
    time: string; // HHmm format (e.g., "1400")
    weather: ScenarioWeather;
    windSpeed: number; // km/h
    visibility: number; // meters
    civilianPattern: ScenarioCivilianPattern;
    civilianDensity: ScenarioCivilianDensity;
    terrain?: ScenarioTerrain;
    difficulty?: ScenarioDifficulty;
    trainingObjectives?: string[];
}

// =============================================================================
// DECISION POINTS & INJECTS (for scenario generation)
// =============================================================================

/** A decision point requiring user/commander input during scenario execution */
export interface DecisionPoint {
    id: string;
    phaseId: string;             // Which phase this decision occurs in
    title: string;               // Brief title, e.g., "Engage or Hold?"
    description: string;         // Full situation description
    options: DecisionOption[];   // Available choices
    legalImplications: string;   // IHL considerations
    timeConstraint?: string;     // e.g., "30 seconds", "No limit"
    triggeredAt?: number;        // Timestamp when presented to user
    selectedOptionId?: string;   // User's choice
}

export interface DecisionOption {
    id: string;
    label: string;               // e.g., "Engage", "Hold", "Request Clarification"
    description: string;         // What this option entails
    consequences?: string;       // What happens if chosen
    legalAssessment?: LegalAssessment;  // Pre-computed legal verdict for this option
}

/** An inject/event that occurs during scenario execution */
export interface ScenarioInject {
    id: string;
    phaseId: string;             // Which phase this inject appears in
    type: 'INTEL' | 'CASEVAC' | 'CIVILIAN' | 'ENEMY_ACTION' | 'COMMS' | 'ENVIRONMENTAL' | 'ROE_CHANGE';
    title: string;
    description: string;
    timestamp?: string;          // When in the phase timeline this occurs
    impact: 'HIGH' | 'MEDIUM' | 'LOW';  // How significantly it affects the scenario
    requiresAction: boolean;     // Whether user must respond
    relatedDecisionPointId?: string;  // Links to a decision point
}

// =============================================================================
// TIMELINE MODEL
// =============================================================================

export type TimelineMode = 'PHASE_DECK' | 'EVENT_TIMELINE';

export type PhaseType = 'SETUP' | 'MOVEMENT' | 'ENGAGEMENT' | 'DECISION' | 'DEBRIEF';

export interface SlideTiming {
    startsAt?: number;            // Absolute scenario timestamp in milliseconds
    durationMinutes?: number;     // Optional instructional/planning duration
    label?: string;               // Human-authored timing label when exact time is not desired
}

export interface ScenarioClock {
    mode: TimelineMode;
    startTime: number;
    currentTime: number;
    timeZone: string;
    snapMinutes: number;
    playbackSpeed: number;        // Scenario minutes advanced per real second at 1x
}

export type TimelineEventType =
    | 'PHASE'
    | 'INJECT'
    | 'DECISION'
    | 'ROE_CHANGE'
    | 'ATTACK'
    | 'MOVEMENT'
    | 'NOTE'
    | 'IHL_RISK';

export interface TimelineEvent {
    id: string;
    time: number;
    type: TimelineEventType;
    title: string;
    description?: string;
    relatedIds?: string[];
    pausePlayback?: boolean;
    audienceVisible?: boolean;
    source?: 'USER' | 'PHASE' | 'DECISION_POINT' | 'INJECT' | 'SYSTEM';
    riskLevel?: 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
}

export interface UnitTimelineEntry {
    id: string;
    unitId: string;
    time: number;
    position?: Position | null;
    status?: UnitStatus;
    label?: string;
    interpolate?: boolean;
    via?: Position[];
    pathMode?: MapArrowPathMode;
    routePoints?: Position[];
    routeDistanceMeters?: number;
}

export interface MapItemTimelineEntry {
    id: string;
    itemId: string;
    itemType: ScenarioMapItemType;
    time: number;
    visible?: boolean;
    label?: string;
}

export interface ScenarioTimelineSettings {
    visibleSpanMs?: number;
    showMovementPaths?: boolean;
    movementPathMode?: MapArrowPathMode;
}

export interface ScenarioTimeline {
    clock: ScenarioClock;
    events: TimelineEvent[];
    unitTracks: Record<string, UnitTimelineEntry[]>;
    itemStates?: Record<string, MapItemTimelineEntry[]>;
    settings?: ScenarioTimelineSettings;
}

export type ScenarioLayerKind = 'SYSTEM' | 'OVERLAY' | 'REFERENCE' | 'DATA';
export type ScenarioLayerSourceType =
    | 'SCENARIO_VECTOR'
    | 'RASTER_IMAGE'
    | 'EXTERNAL_RASTER'
    | 'EXTERNAL_VECTOR'
    | 'PROTECTED_SITES';

export interface ScenarioLayer {
    id: string;
    label: string;
    kind: ScenarioLayerKind;
    sourceType: ScenarioLayerSourceType;
    itemTypes: ScenarioMapItemType[];
    itemIds?: string[];
    sourceIds?: string[];
    zIndex: number;
    visible: boolean;
    locked: boolean;
    opacity?: number;
    createdAt?: number;
    updatedAt?: number;
}

export interface ScenarioState {
    units: MapUnit[];
    arrows: MapArrow[];
    annotations: MapAnnotation[];
    rulers: MapRuler[];
    drawings: MapDrawing[];
    mapImages: MapOverlay[];
    zones: MapZone[];
    buildingClassifications?: MapBuildingClassification[];
    environment: EnvironmentState;
    notes: string; // Strategic / Global Context
    operationalNotes?: string; // Phase Specific Context
    roe?: string; // Tactical / ROE
    missionBinder?: Attachment[]; // Persistent RAG documents (ROE, San Remo, etc.)
    learningObjectives?: string[];  // Instructor objectives for this phase
    decisionPoints?: DecisionPoint[];  // Decision points for this phase
    injects?: ScenarioInject[];        // Injects for this phase
    layerStack?: ScenarioLayer[];       // Persisted map layer/source ordering and visibility
}

export interface Slide {
    id: string;
    name?: string; // Optional: if undefined, defaults to "Phase {index}"
    state: ScenarioState;
    camera?: CameraState;
    notes?: string; // Speaker notes visible only to presenter
    timing?: SlideTiming;
    phaseType?: PhaseType;
}

export interface ScenarioTemplate {
    id: string;
    title: string;
    description: string;
    difficulty: 'BASIC' | 'INTERMEDIATE' | 'ADVANCED';
    legalFocus: string[]; // e.g., ["Distinction", "Proportionality"]
    terrainType: string; // e.g., "Urban", "Rural"
    initialState: ScenarioState;
    learningObjectives: string[];
}

// View settings that can be saved with a scenario
export interface ScenarioViewSettings {
    leftPanelOpen: boolean;   // Toolbar visibility
    rightPanelOpen: boolean;  // Info panel visibility
    bottomPanelOpen: boolean; // Timeline visibility
}

export type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface CloudSaveSlotSummary {
    id: string;
    slotName: string;
    createdAt: string;
    updatedAt: string;
    lastLoadedAt: string | null;
}

export interface CloudSaveSlot extends CloudSaveSlotSummary {
    ownerId: string;
    payload: Record<string, unknown>;
}

export interface McpEditLogEntry {
    id: string;
    timestamp: string;
    clientId?: string;
    clientName?: string;
    userId: string;
    toolName: string;
    slotId: string;
    slotName?: string;
    phaseId?: string;
    phaseIndex?: number;
    commandIds?: string[];
    undoCommands?: unknown[];
    /** What the edit replaced; written and read by the MCP server only. */
    undoState?: unknown;
    undone?: boolean;
    previousUpdatedAt?: string | null;
    nextUpdatedAt?: string | null;
    summary: string;
}

export enum ToolMode {
    SELECT = 'SELECT',
    PLACE_UNIT = 'PLACE_UNIT',
    DRAW_ARROW = 'DRAW_ARROW',
    MEASURE = 'MEASURE',
    PLACE_ZONE = 'PLACE_ZONE',
    CLASSIFY_BUILDING = 'CLASSIFY_BUILDING',
    ERASE = 'ERASE',
    PEN = 'PEN',
}

export type MarkPersistence = 'TEMPORARY' | 'PERMANENT';

export interface TempShape {
    id: string;
    points: Position[];
    type: 'FREEHAND' | 'MEASURE';
    color?: string;
}

export type ScenarioMapItemType = 'UNIT' | 'ARROW' | 'RULER' | 'IMAGE' | 'ZONE' | 'BUILDING' | 'DRAWING' | 'ANNOTATION';

export type SelectionGroups = Partial<Record<ScenarioMapItemType, string[]>>;

export type Selection = {
    groups: SelectionGroups;
} | null;

export interface BoundingBox {
    north: number;
    south: number;
    east: number;
    west: number;
}

export type AudienceAIAdvisorMode = 'MIRROR' | 'INTERACTIVE';

export type AIControlPermissionMode =
    | 'PREVIEW_FIRST'
    | 'ASK_FOR_RISKY_ACTIONS'
    | 'AUTO_APPLY_TRUSTED'
    | 'OBSERVE_ONLY';

export type AITeacherPersona =
    | 'FRIENDLY_INSTRUCTOR'
    | 'STRICT_LEGAL_INSTRUCTOR'
    | 'OPPOSING_FORCE_REVIEWER'
    | 'CIVILIAN_PROTECTION_OBSERVER'
    | 'ADVERSARIAL_EXAMINER';

export type LearnerAIAccessMode =
    | 'HIDDEN'
    | 'FRIENDLY_HELP'
    | 'SOCRATIC_HINTS'
    | 'ADVERSARIAL_CHALLENGE'
    | 'FULL_ACCESS';

export type AIActivityKind = 'ANALYSIS' | 'SCENARIO_EDIT' | 'LIVE_SESSION' | 'LEARNING' | 'MESSAGE' | 'SYSTEM';
export type AIActivitySource = 'IN_APP_AI' | 'MCP' | 'PRESENTER' | 'LEARNER' | 'SYSTEM';
export type AIActivityStatus = 'REQUESTED' | 'PREVIEWED' | 'APPLIED' | 'BLOCKED' | 'FAILED' | 'COMPLETED';
export type AIActivityVisibility = 'INSTRUCTOR_ONLY' | 'LEARNER_SUMMARY' | 'BOTH';

export interface AIControlSettings {
    permissionMode: AIControlPermissionMode;
    teacherPersona: AITeacherPersona;
    learnerAccessMode: LearnerAIAccessMode;
    showLearnerActivityLog: boolean;
}

export interface AIActivityLogEntry {
    id: string;
    timestamp: string;
    kind: AIActivityKind;
    source: AIActivitySource;
    status: AIActivityStatus;
    visibility: AIActivityVisibility;
    summary: string;
    detail?: string;
    toolName?: string;
    mode?: 'CHAT' | 'CREATE' | 'LEARN';
    persona?: AITeacherPersona;
    permissionMode?: AIControlPermissionMode;
    requestId?: string;
    clientId?: string;
    clientName?: string;
    slotId?: string;
    slotName?: string;
    phaseId?: string;
    phaseIndex?: number;
    affectedItemIds?: string[];
    input?: unknown;
    output?: unknown;
}

export type AILiveSessionActionType =
    | 'SET_CAMERA'
    | 'SET_DISPLAY_SETTINGS'
    | 'SELECT_ITEM'
    | 'SET_TOOL_MODE'
    | 'SET_PANEL_VISIBILITY'
    | 'SET_ADVISOR'
    | 'SET_PHASE'
    | 'SET_PRESENTATION_MODE'
    | 'START_POLL'
    | 'CLOSE_POLL';

export interface AILiveSessionAction {
    id: string;
    type: AILiveSessionActionType;
    summary?: string;
    requestedAt: string;
    slotId?: string;
    slotName?: string;
    phaseId?: string;
    clientId?: string;
    clientName?: string;
    requestId?: string;
    payload: Record<string, unknown>;
}

export interface LearnCardOption {
    id: string;
    label: string;
    description: string;
    legalAssessment?: LegalAssessment;
    consequences?: string;
}

export interface LearnCard {
    id: string;
    kind: 'decision' | 'inject';
    source: 'scenario' | 'ai';
    title: string;
    description: string;
    phaseId?: string;
    legalFocus: string[];
    legalImplications?: string;
    timeConstraint?: string;
    impact?: 'HIGH' | 'MEDIUM' | 'LOW';
    requiresAction?: boolean;
    options?: LearnCardOption[];
}

export type LearnRubricScore = 'EXCELLENT' | 'GOOD' | 'DEVELOPING' | 'MISSED';

export interface LearnRubricCriterion {
    id: string;
    objective: string;
    score: LearnRubricScore;
    feedback: string;
}

export interface LearnResponseChoice {
    cardId: string;
    optionId?: string;
    rationale?: string;
    submittedAt: number;
}

export interface LearnSessionState {
    schemaVersion?: 1;
    status: 'idle' | 'active' | 'completed';
    title: string;
    summary: string;
    objectives: string[];
    currentCardIndex: number;
    cards: LearnCard[];
    responses: LearnResponseChoice[];
    debrief?: string;
    finalAssessment?: string;
    rubric?: LearnRubricCriterion[];
}

/** Exercise state the presenter shares with viewers. */
export interface AIAdvisorMirrorState {
    learnSession: LearnSessionState | null;
}

// =============================================================================
// PRESENTER ENHANCEMENT TYPES
// =============================================================================

// Feature 2: UI Visibility Controls
export interface PresenterViewSettings {
    showToolbar: boolean;      // Left sidebar (tools)
    showTimeline: boolean;     // Bottom bar (phases)
    showInfoPanel: boolean;    // Right panel (selection details)
    showIHLAdvisor: boolean;   // Learn exercises and AI connection
    audienceAIAdvisorMode: AudienceAIAdvisorMode; // Viewer access to the panel
    showTopBar: boolean;       // Navigation bar
    showMapControls: boolean;  // Zoom, reset north, scale, and coordinate controls
    showMapLayerControls: boolean; // Terrain/building/globe/sky controls
    showLegend: boolean;       // Map legend (faction colors, grid toggle)
    syncViewerCamera: boolean; // Whether viewers follow presenter camera
    showAudienceTools: boolean; // Audience tools toolbar (annotations, chat, polls)
}

// Feature 3: Laser Pointer
export type PointerStyle = 'cursor' | 'dot' | 'crosshair' | 'spotlight';

export interface PointerState {
    position: Position;
    style: PointerStyle;
    color: string;
    visible: boolean;
    timestamp: number;
}

export interface PointerSettings {
    enabled: boolean;
    style: PointerStyle;
    color: string;
    size: number; // pixels
}

// Feature 4: Delta Sync
export type DeltaType = 'ADD' | 'UPDATE' | 'DELETE';
export type DeltaTarget = 'unit' | 'arrow' | 'zone' | 'annotation' | 'ruler' | 'drawing' | 'overlay' | 'building';

export interface StateDelta {
    type: DeltaType;
    target: DeltaTarget;
    id: string;
    data?: Partial<MapUnit | MapArrow | MapZone | MapAnnotation | MapRuler | MapDrawing | MapOverlay | MapBuildingClassification>;
    timestamp: number;
}

export interface SyncState {
    version: number;
    lastFullSync: number;
    deltas: StateDelta[];
}

// Feature 6: Viewer Annotations
export type ViewerAnnotationType = 'mark' | 'question';
export type AnnotationVisibility = 'presenter' | 'all' | 'team';
export type AnnotationAnswerPermission = 'presenter_only' | 'anyone' | 'presenter_and_team';

export interface AnnotationAnswer {
    id: string;
    annotationId: string;
    viewerId: string;
    viewerName: string;
    teamId?: string;
    teamColor?: string;
    message: string;
    timestamp: number;
    isPresenter?: boolean;
}

export interface ViewerAnnotation {
    id: string;
    viewerId: string;
    viewerName: string;
    teamId?: string;
    teamColor?: string;
    position: Position;
    type: ViewerAnnotationType;
    message?: string;
    timestamp: number;
    visible: AnnotationVisibility;
    isPresenter?: boolean;
    answers?: AnnotationAnswer[];
}

export interface AnnotationSettings {
    enabled: boolean;
    requireName: boolean;
    defaultVisibility: AnnotationVisibility;
    allowedTypes: ViewerAnnotationType[];
    maxPerViewer: number;
    autoExpireSeconds: number; // 0 = never
    showNotifications: boolean;
    answerPermission: AnnotationAnswerPermission;
}

// Feature 7: Teams
export interface Team {
    id: string;
    name: string;
    color: string;
    members: string[]; // Array of viewer IDs
}

export type ViewerListVisibility = 'all' | 'team' | 'none';

export interface TeamSettings {
    enabled: boolean;
    teams: Team[];
    autoAssign: boolean;
    allowTeamSwitch: boolean;
    viewerListVisibility: ViewerListVisibility;
}

// Feature 7: Polls & Quizzes
export interface PollOption {
    id: string;
    text: string;
    isCorrect?: boolean; // For quizzes (hidden from voters)
}

export type PollType = 'poll' | 'quiz';
export type PollStatus = 'draft' | 'active' | 'closed';
export type ShowResultsMode = 'immediate' | 'after_close' | 'never';
export type ResultsMode = 'teams' | 'individuals';
export type IndividualDisplayMode = 'anonymous' | 'named';

export interface Poll {
    id: string;
    question: string;
    type: PollType;
    options: PollOption[];
    allowMultiple: boolean;
    showResults: ShowResultsMode;
    resultsMode: ResultsMode;
    individualDisplay: IndividualDisplayMode;
    status: PollStatus;
    timeLimitSeconds?: number; // undefined = no limit
    createdAt: number;
    startedAt?: number;
    closedAt?: number;
}

export interface PollVote {
    id: string;
    pollId: string;
    viewerId: string;
    viewerName: string;
    teamId?: string;
    selectedOptions: string[];
    timestamp: number;
}

export interface ResultsDisplaySettings {
    mode: ResultsMode;
    individualDisplay: IndividualDisplayMode;
    showLeaderboard: boolean;
    showCorrectAnswer: boolean;
}

// Quiz Session Results (for multi-poll review)
export interface QuizSessionResults {
    totalQuestions: number;
    totalParticipants: number;
    leaderboard: LeaderboardEntry[];
    perQuestionResults: QuestionResult[];
}

export interface LeaderboardEntry {
    viewerId: string;
    viewerName: string;
    teamId?: string;
    teamColor?: string;
    correctCount: number;
    totalAnswered: number;
    score: number; // percentage (0-100)
}

export interface QuestionResult {
    pollId: string;
    question: string;
    options: PollOption[];
    correctOptionIds: string[];
    responses: QuestionResponse[];
    totalResponses: number;
    correctResponseCount: number;
}

export interface QuestionResponse {
    viewerId: string;
    viewerName: string;
    teamId?: string;
    teamColor?: string;
    selectedOptions: string[];
    isCorrect: boolean;
}

// Chat Feature
export interface ChatMessage {
    id: string;
    viewerId: string;
    viewerName: string;
    teamId?: string;
    teamColor?: string;
    teamName?: string;
    isPresenter?: boolean;
    message: string;
    timestamp: number;
    visible: AnnotationVisibility;
    targetTeamId?: string;  // For presenter to target specific team
}

export interface ChatSettings {
    enabled: boolean;
    maxMessagesPerViewer: number;
    autoExpireSeconds: number; // 0 = never
    defaultVisibility: AnnotationVisibility;
}

// Feature: Multiplayer Cursors
export interface ParticipantCursor {
    odUserId: string;
    displayName: string;
    teamId?: string;
    teamColor?: string;
    position: Position;
    timestamp: number;
    visible: boolean;
    isPresenter?: boolean;
}

export type LivePresenceVisibility =
    | 'presenter_only'
    | 'team'
    | 'team_and_presenter'
    | 'everyone'
    | 'everyone_except_presenter';

export type CursorVisibility = LivePresenceVisibility;

export interface CursorSettings {
    showCursors: boolean;
    cursorVisibility: CursorVisibility;
    showCursorNames: boolean;
    maxVisibleCursors: number;
}

export type LocationSharingStatus = 'pending' | 'sharing' | 'denied' | 'unavailable' | 'error' | 'stopped';

export interface ParticipantLocation {
    odUserId: string;
    displayName: string;
    teamId?: string;
    teamColor?: string;
    position?: Position;
    accuracyMeters?: number;
    timestamp: number;
    status: LocationSharingStatus;
    visible: boolean;
    errorMessage?: string;
}

export interface LocationSettings {
    enabled: boolean;
    requestActive: boolean;
    requestId: string | null;
    locationVisibility: LivePresenceVisibility;
    showLocationNames: boolean;
    showAccuracyRadius: boolean;
    staleAfterMs: number;
    maxVisibleLocations: number;
}

export interface LocationRequestState {
    active: boolean;
    requestId: string | null;
    requestedAt: number;
}

// Feature: Viewer Permissions (multiplayer mode)
export interface ViewerPermissions {
    canPlaceUnits: boolean;
    canDrawArrows: boolean;
    canAddZones: boolean;
    canMeasure: boolean;
    canAddAnnotations: boolean;
    canChangeView: boolean;  // grid, labels, etc.
}

export type ViewerEditType = 'ADD_UNIT' | 'ADD_ARROW' | 'ADD_ZONE' | 'ADD_RULER' | 'UPDATE_STATE';

export interface ViewerEdit {
    viewerId: string;
    viewerName: string;
    type: ViewerEditType;
    payload: unknown;
}

// Combined Presenter Settings (for broadcast)
export interface PresenterSettings {
    viewSettings: PresenterViewSettings;
    pointerSettings: PointerSettings;
    annotationSettings: AnnotationSettings;
    teamSettings: TeamSettings;
    resultsSettings: ResultsDisplaySettings;
    chatSettings: ChatSettings;
    cursorSettings: CursorSettings;
    locationSettings: LocationSettings;
    viewerPermissions: ViewerPermissions;
    aiControlSettings: AIControlSettings;
    aiActivityLog: AIActivityLogEntry[];
    // Poll management
    polls: Poll[];
    activePollId: string | null;
}

// Extended Presenter State (includes all enhancements)
export interface ExtendedPresenterState {
    state: ScenarioState;
    currentSlideIndex: number;
    slides?: Slide[];
    scenarioTimeline?: ScenarioTimeline;
    camera?: CameraState;
    tempShapes?: TempShape[];
    settings?: Record<string, unknown>;
    scenarioName?: string; // Presenter's scenario name for audience display

    // Enhancement features
    presenterSettings?: PresenterSettings;
    advisorMirrorState?: AIAdvisorMirrorState | null;
    pointer?: PointerState;
    viewerAnnotations?: ViewerAnnotation[];
    chatMessages?: ChatMessage[];
    activePoll?: Poll;
    syncState?: SyncState;
    participantCursors?: ParticipantCursor[];
}

export interface PresenterCheckpoint {
    checkpointVersion: number;
    statePayload: ExtendedPresenterState;
    createdAt: string;
}
