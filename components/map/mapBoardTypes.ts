import {
    ArrowType,
    BoundingBox,
    CameraState,
    ColorMode,
    CursorSettings,
    Faction,
    FactionDefinition,
    GridSnapAnchor,
    IHLSearchResult,
    LocationSettings,
    MarkPersistence,
    MapArrowPathMode,
    MapTheme,
    ParticipantCursor,
    ParticipantLocation,
    PointerState,
    Position,
    ProtectedSite,
    ProtectedSiteCategory,
    ScenarioState,
    Selection,
    TempShape,
    TerrainDemProvider,
    ToolMode,
    UiTheme,
    UnitDefinition,
    ViewerAnnotation,
    ZoneShape,
    AppSymbolStandard,
} from '../../types';
import type { MapEngineId } from '../../services/map/contracts';
import type { MaritimeZoneKey } from './maritimeZones';

export interface MapBoardRef {
    screenToLatLng: (screenX: number, screenY: number) => Position | null;
    setView: (center: Position, zoom: number, camera?: CameraState) => void;
    getEngineAdapter: () => import('../../services/map/contracts').MapEngineAdapter | null;
    getMapDocumentV2: () => import('../../services/map/v2').MapDocumentV2 | null;
    getSceneGraphV2: () => import('../../services/map/v2').SceneGraphV2 | null;
    getEngineCapabilities: () => import('../../services/map/v2').MapEngineCapabilityMatrix;
}

export interface QuickActionMenuState {
    x: number;
    y: number;
    latlng: Position;
    sourceUnitId: string;
}

export interface PendingLinkState {
    sourceUnitId: string;
    arrowType: 'MOVEMENT' | 'ATTACK';
    pathMode?: MapArrowPathMode;
}

export interface MapBoardProps {
    state: ScenarioState;
    toolMode: ToolMode;
    onSetToolMode: (mode: ToolMode) => void;
    selectedFaction: Faction;
    selectedUnitType: string;
    unitDefinitions: UnitDefinition[];
    factions: FactionDefinition[];
    selection: Selection;
    onSelect: (selection: Selection) => void;
    onUpdateState: (newState: ScenarioState) => void;
    symbolSize: number;
    arrowThickness: number;
    showLabels: boolean;
    showMapLabels?: boolean;
    showUnitLabels: boolean;
    setShowUnitLabels: (show: boolean) => void;
    showStatus?: boolean;
    showGrid: boolean;
    snapToGrid: boolean;
    gridType: 'RECT' | 'HEX';
    gridSize: number;
    gridSnapAnchor?: GridSnapAnchor;
    symbolStandard?: AppSymbolStandard;
    onNavigateSlide?: (direction: -1 | 1) => void;
    canPrevPhase?: boolean;
    canNextPhase?: boolean;
    currentPhaseIndex?: number;
    phaseCount?: number;
    colorMode: ColorMode;
    mapTheme: MapTheme;
    uiTheme?: UiTheme;
    selectedZoneShape?: ZoneShape;
    selectedZoneColor?: string;
    selectedZoneLabel?: string;
    selectedPenColor?: string;
    markPersistence?: MarkPersistence;
    selectedArrowColor?: string;
    selectedArrowLabel?: string;
    leftPanelOpen?: boolean;
    rightPanelOpen?: boolean;
    bottomPanelOpen?: boolean;
    scaledLeftWidth?: number;
    scaledRightWidth?: number;
    scaledBottomHeight?: number;
    onCameraMove?: (center: Position, zoom: number, camera?: CameraState) => void;
    forcedView?: CameraState;
    onPointerMove?: (position: { lat: number; lng: number } | null) => void;
    isPresenting?: boolean;
    laserPointer?: PointerState | null;
    viewerAnnotations?: ViewerAnnotation[];
    viewerId?: string;
    viewerName?: string;
    onAnnotationRemove?: (annotationId: string) => void;
    onAnnotationAnswer?: (annotationId: string, message: string) => void;
    onAnnotationAnswerRemove?: (annotationId: string, answerId: string) => void;
    canAnswerQuestion?: (annotation: ViewerAnnotation) => boolean;
    isPresenter?: boolean;
    onMapClick?: (position: Position) => void;
    participantCursors?: ParticipantCursor[];
    cursorSettings?: CursorSettings;
    participantLocations?: ParticipantLocation[];
    locationSettings?: LocationSettings;
    myUserId?: string;
    myTeamId?: string;
    onViewerCursorMove?: (position: { lat: number; lng: number } | null) => void;
    tempShapes?: TempShape[];
    onUpdateTempShapes?: (shapes: TempShape[]) => void;
    onBoundsChange?: (bounds: BoundingBox) => void;
    lintResults?: IHLSearchResult[];
    protectedSites?: ProtectedSite[];
    activeSiteCategories?: ProtectedSiteCategory[];
    onToggleSiteCategory?: (category: ProtectedSiteCategory) => void;
    activeArrowType?: ArrowType;
    activeArrowPathMode?: MapArrowPathMode;
    showMapControls?: boolean;
    showMapLayerControls?: boolean;
    showLegend?: boolean;
    mapEngine?: MapEngineId;
    mapTerrainEnabled?: boolean;
    mapTerrainDemProvider?: TerrainDemProvider;
    onSetMapTerrainEnabled?: (enabled: boolean) => void;
    mapBuildingsEnabled?: boolean;
    onSetMapBuildingsEnabled?: (enabled: boolean) => void;
    mapGlobeEnabled?: boolean;
    onSetMapGlobeEnabled?: (enabled: boolean) => void;
    mapSkyEnabled?: boolean;
    onSetMapSkyEnabled?: (enabled: boolean) => void;
    mapMaritimeZones?: readonly MaritimeZoneKey[];
    onToggleMaritimeZone?: (zone: MaritimeZoneKey) => void;
}
