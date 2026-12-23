import {
    AppSymbolStandard,
    ArrowType,
    ColorMode,
    Faction,
    FactionDefinition,
    MapAnnotation,
    MapArrow,
    MapArrowPathMode,
    MapBuildingClassification,
    MapDrawing,
    MarkPersistence,
    MapRuler,
    MapTheme,
    MapUnit,
    MapZone,
    Position,
    ScenarioMapItemType,
    Selection,
    TempShape,
    ToolMode,
    UnitDefinition,
    GridSnapAnchor,
    ZoneShape,
} from '../../types';

export interface MapInteractionsProps {
    toolMode: ToolMode;
    onSetToolMode: (mode: ToolMode) => void;
    selectedFaction: Faction;
    selectedUnitType: string;
    unitDefinitions: UnitDefinition[];
    factions: FactionDefinition[];
    units: MapUnit[];
    selection: Selection;
    onAddUnit: (u: MapUnit) => void;
    onAddArrow: (a: MapArrow) => void;
    onAddRuler: (r: MapRuler) => void;
    onAddZone: (z: MapZone) => void;
    onAddBuildingClassification?: (b: MapBuildingClassification) => void;
    onUpsertBuildingClassifications?: (buildings: MapBuildingClassification[]) => void;
    onAddDrawing: (d: MapDrawing) => void;
    onAddAnnotation: (a: MapAnnotation) => void;
    onUpdateTempShapes?: (s: TempShape[]) => void;
    tempShapes?: TempShape[];
    onClearSelection: () => void;
    onSetSelectionIds: (type: ScenarioMapItemType, ids: string[]) => void;
    snapToGrid: boolean;
    gridType: 'RECT' | 'HEX';
    gridSize: number;
    gridSnapAnchor?: GridSnapAnchor;
    symbolSize: number;
    arrowThickness: number;
    showLabels: boolean;
    showUnitLabels: boolean;
    showStatus?: boolean;
    onCloseContextMenu: () => void;
    onMapRightClick?: (event: unknown) => void;
    isContextMenuOpen: boolean;
    symbolStandard: AppSymbolStandard;
    setShowUnitLabels: (show: boolean) => void;
    colorMode: ColorMode;
    mapTheme?: MapTheme;
    selectedZoneShape?: ZoneShape;
    selectedZoneColor?: string;
    selectedZoneLabel?: string;
    onOpenQuickMenu?: (x: number, y: number, latlng: Position, sourceUnitId: string) => void;
    activeArrowType?: ArrowType;
    activeArrowPathMode?: MapArrowPathMode;
    pendingLink?: { sourceUnitId: string; arrowType: 'MOVEMENT' | 'ATTACK'; pathMode?: MapArrowPathMode } | null;
    onCancelPendingLink?: () => void;
    onCompletePendingLinkToLocation?: (latlng: Position) => void;
    selectedArrowColor?: string;
    selectedArrowLabel?: string;
    selectedPenColor?: string;
    markPersistence?: MarkPersistence;
}

export interface MapInteractionPreviewState {
    boxStart: Position | null;
    boxEnd: Position | null;
    dragSelectedIds: string[];
    measureStart: Position | null;
    drawStart: Position | null;
    mousePos: Position | null;
    isPenDrawing: boolean;
    penPoints: Position[];
    arrowRoutePreviewPoints?: Position[] | null;
}
