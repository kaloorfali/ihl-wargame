import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
    ArrowType,
    BoundingBox,
    CameraState,
    IHLSearchResult,
    MapAnnotation,
    MapArrow,
    MapArrowPathMode,
    MapBuildingClassification,
    MapDrawing,
    MapItemOwnership,
    MapOverlay,
    MapRuler,
    ScenarioMapItemType,
    MapUnit,
    MapZone,
    Position,
    ScenarioState,
    Selection,
    ToolMode,
} from '../types';
import { createOwnershipFields } from '../utils/ownership';
import { canDeleteMapItem, filterDeletableItems } from '../utils/permissions';
import { TIME_OF_DAY_CONFIG } from '../config/map.config';
import { getFactionColor, getSmartGridPosition } from '../utils/mapUtils';
import { generateId } from '../utils/id';
import { MapEngineAdapter } from '../services/map/contracts';
import {
    MAP_TILE_LAYER_URL_GRAY,
    MAP_TILE_LAYER_URL_GRAY_LABELS,
    MAP_TILE_LAYER_URL_OPEN_TOPO,
    MAP_TILE_LAYER_URL_OSM,
    MAP_TILE_LAYER_URL_SATELLITE,
    MAP_TILE_LAYER_URL_SATELLITE_LABELS,
    MAP_TILE_LAYER_URL_TERRAIN,
    MAP_TILE_LAYER_URL_TERRAIN_LABELS,
    MAP_TILE_LAYER_URL_TERRAIN_NO_LABELS,
    MAP_STYLE_URL_3D,
    MAP_STYLE_URL_BRIGHT,
    MAP_STYLE_URL_DARK,
    MAP_STYLE_URL_LIBERTY,
    MAP_STYLE_URL_POSITRON,
} from '../constants';
import {
    appendScenarioMapItem,
    findScenarioMapItem,
    getScenarioMapItemFallbackPosition,
    getScenarioMapItemRegistryEntry,
    removeScenarioMapItems,
    replaceScenarioMapItem,
    ScenarioMapItemTypeMap,
    updateScenarioMapItem,
} from '../services/map/itemRegistry';
import { MapItemContextMenuState } from '../components/map/MapItemContextMenu';
import { MapBoardProps, PendingLinkState, QuickActionMenuState } from '../components/map/mapBoardTypes';
import {
    getSelectionCount,
    getSelectionIds,
    getSelectedTypes,
    getSingleSelectedId,
    normalizeSelectionGroups,
    setSingleSelection,
    toggleSelectionItem,
} from '../utils/selection';
import { sanitizeLabel } from '../utils/sanitize';
import { TOOL_LABEL_MAX_LENGTH, findKnownFactionUnitDefinition, readUnitDragPayload, resolveKnownFactionId } from '../utils/toolGuards';
import { isSamePosition, moveGeoBounds, normalizeLongitude, scaleGeoBoundsTuple } from '../utils/spatial';
import { OverlayMotionTracker } from '../utils/overlayMotionTracker';
import { getBuildingCentroid, getBuildingClassificationColor } from '../utils/buildingClassification';
import {
    buildRouteArrowFields,
    calculateRouteDistanceMeters,
    getArrowRoutePoints,
    resolveRouteArrowFields,
    reshapeRouteForEndpoints,
} from '../services/routing';

type ClipboardAction = 'copy' | 'cut';

type ClipboardEntry<TType extends ScenarioMapItemType = ScenarioMapItemType> = {
    type: TType;
    item: ScenarioMapItemTypeMap[TType];
};

interface ClipboardSnapshot {
    sourceCenter: Position;
    entries: ClipboardEntry[];
}

export interface ClipboardDialogState {
    action: ClipboardAction;
    selection: Selection;
    selectedTypes: ScenarioMapItemType[];
}

const isEditableTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) {
        return false;
    }

    return target.isContentEditable
        || Boolean(target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]'));
};

const stripOwnership = <T extends MapItemOwnership>(item: T): T => {
    const nextItem = { ...item };
    delete nextItem.createdAt;
    delete nextItem.createdByViewerId;
    delete nextItem.createdByViewerName;
    delete nextItem.isPresenterCreated;
    return nextItem;
};

const translatePosition = (position: Position, deltaLat: number, deltaLng: number): Position => ({
    lat: position.lat + deltaLat,
    lng: normalizeLongitude(position.lng + deltaLng),
});

const getBuildingClassificationUpsertKey = (building: MapBuildingClassification): string | null => {
    if (!building.sourceFeatureId) {
        return null;
    }

    return `${building.source}:${building.sourceFeatureId}`;
};

const getLegacyBuildingClassificationUpsertKey = (building: MapBuildingClassification): string | null => {
    if (!building.sourceFeatureId) {
        return null;
    }

    const parts = building.sourceFeatureId.split(':');
    const fingerprint = parts[parts.length - 1];
    if (parts.length < 4 || !fingerprint.includes(',')) {
        return null;
    }

    return `${building.source}:${parts.slice(0, -1).join(':')}`;
};

const CAMERA_EPSILON = 0.000001;

const normalizeBearing = (bearing: number): number => ((bearing % 360) + 360) % 360;

const nearlyEqual = (left: number, right: number): boolean => Math.abs(left - right) < CAMERA_EPSILON;

const areCameraStatesEqual = (left: CameraState, right: CameraState): boolean => (
    nearlyEqual(left.center.lat, right.center.lat)
    && nearlyEqual(left.center.lng, right.center.lng)
    && nearlyEqual(left.zoom, right.zoom)
    && nearlyEqual(normalizeBearing(left.bearing ?? 0), normalizeBearing(right.bearing ?? 0))
    && nearlyEqual(left.pitch ?? 0, right.pitch ?? 0)
);

const getBuildingSelectionColor = (
    building: MapBuildingClassification,
    factions: MapBoardProps['factions'],
    colorMode: MapBoardProps['colorMode'],
    mapTheme: MapBoardProps['mapTheme'],
): string => getBuildingClassificationColor(building, factions, colorMode, mapTheme).toLowerCase();

/** Shortest time between redraws of the overlay during a zoom. */
const OVERLAY_ZOOM_REDRAW_MS = 120;
/** A redraw faster than this fits between two frames and can be done often. */
const OVERLAY_QUICK_REDRAW_MS = 12;
/** How much slowly drawn symbols may stretch or shrink before they are redrawn during a zoom. */
const OVERLAY_MAX_STRETCH = 2;

export function useMapBoardController(props: MapBoardProps) {
    const {
        state,
        toolMode,
        onSetToolMode,
        unitDefinitions,
        factions,
        selection,
        onSelect,
        onUpdateState,
        setShowUnitLabels,
        snapToGrid,
        gridType,
        gridSize,
        gridSnapAnchor,
        colorMode,
        mapTheme,
        showMapLabels = true,
        mapEngine = 'maplibre-3d',
        forcedView,
        viewerId,
        viewerName,
        isPresenter,
        onUpdateTempShapes,
        onCameraMove: onCameraMoveProp,
        onBoundsChange: onBoundsChangeProp,
        showGrid,
        activeSiteCategories = [],
        activeArrowPathMode = 'STRAIGHT',
    } = props;

    const engineAdapterRef = useRef<MapEngineAdapter | null>(null);
    const [activeEngineAdapter, setActiveEngineAdapter] = useState<MapEngineAdapter | null>(null);
    const [currentCamera, setCurrentCamera] = useState<CameraState | null>(forcedView ?? null);
    const [currentBounds, setCurrentBounds] = useState<BoundingBox | null>(null);
    const [clipboardSnapshot, setClipboardSnapshot] = useState<ClipboardSnapshot | null>(null);
    const [clipboardDialog, setClipboardDialog] = useState<ClipboardDialogState | null>(null);
    const stateRef = useRef(state);
    stateRef.current = state;
    const selectionRef = useRef(selection);
    selectionRef.current = selection;
    // The live camera; `currentCamera` lags behind it while the overlay is being moved.
    const currentCameraRef = useRef(currentCamera);
    const overlaySceneRef = useRef<HTMLDivElement | null>(null);
    const overlayMotionRef = useRef(new OverlayMotionTracker());
    const isOverlayMovedRef = useRef(false);
    const nextOverlayCommitAtRef = useRef(0);
    const overlayCommitMsRef = useRef(0);
    const clipboardSnapshotRef = useRef<ClipboardSnapshot | null>(clipboardSnapshot);
    clipboardSnapshotRef.current = clipboardSnapshot;

    const toolModeRef = useRef(toolMode);
    const onSelectRef = useRef(onSelect);
    const onUpdateStateRef = useRef(onUpdateState);
    const shiftKeyRef = useRef(false);

    const colorModeRef = useRef(colorMode);
    colorModeRef.current = colorMode;
    const mapThemeRef = useRef(mapTheme);
    mapThemeRef.current = mapTheme;

    const isPresenterRef = useRef(isPresenter ?? false);
    const viewerIdRef = useRef(viewerId);

    const [colorPickerOpen, setColorPickerOpen] = useState<string | null>(null);
    const [contextMenu, setContextMenu] = useState<MapItemContextMenuState | null>(null);
    const [quickActionMenu, setQuickActionMenu] = useState<QuickActionMenuState | null>(null);
    const [pendingLink, setPendingLink] = useState<PendingLinkState | null>(null);
    const [hiddenFactions, setHiddenFactions] = useState<string[]>([]);

    const toggleFactionVisibility = useCallback((factionId: string) => {
        setHiddenFactions(prev => prev.includes(factionId) ? prev.filter(id => id !== factionId) : [...prev, factionId]);
    }, []);

    const visibleUnits = useMemo(
        () => state.units.filter(unit => !hiddenFactions.includes(unit.faction)),
        [state.units, hiddenFactions]
    );
    const visibleArrows = useMemo(
        () => state.arrows.filter(arrow => !hiddenFactions.includes(arrow.faction || '')),
        [state.arrows, hiddenFactions]
    );
    const lintResultsById = useMemo(() => {
        const next = new Map<string, IHLSearchResult>();
        props.lintResults?.forEach(result => next.set(result.id, result));
        return next;
    }, [props.lintResults]);
    const activeSiteCategoriesSet = useMemo(() => new Set(activeSiteCategories), [activeSiteCategories]);

    const unitsById = useMemo(
        () => new Map(state.units.map(unit => [unit.id, unit])),
        [state.units]
    );

    const arrowsWithReciprocals = useMemo(() => {
        const reciprocalSet = new Set<string>();
        const arrowsByPair = new Map<string, string>();

        for (const arrow of state.arrows) {
            if (arrow.sourceUnitId && arrow.targetUnitId) {
                const key = `${arrow.sourceUnitId}-${arrow.targetUnitId}`;
                const reverseKey = `${arrow.targetUnitId}-${arrow.sourceUnitId}`;

                if (arrowsByPair.has(reverseKey)) {
                    reciprocalSet.add(arrow.id);
                    reciprocalSet.add(arrowsByPair.get(reverseKey)!);
                }

                arrowsByPair.set(key, arrow.id);
            }
        }

        return reciprocalSet;
    }, [state.arrows]);

    const withOwnership = useCallback(<T extends MapItemOwnership>(item: T): T => {
        if (item.createdByViewerId || item.createdByViewerName || item.isPresenterCreated || item.createdAt) {
            return item;
        }

        return {
            ...item,
            ...createOwnershipFields({
                isPresenter: isPresenter ?? false,
                viewerId,
                viewerName,
            }),
        };
    }, [isPresenter, viewerId, viewerName]);

    const pruneSelectionToState = useCallback((candidateSelection: Selection, candidateState: ScenarioState): Selection => {
        if (!candidateSelection) {
            return null;
        }

        return normalizeSelectionGroups(
            Object.fromEntries(
                getSelectedTypes(candidateSelection).map((type) => [
                    type,
                    getSelectionIds(candidateSelection, type).filter((id) => Boolean(findScenarioMapItem(candidateState, type, id))),
                ]),
            ),
        );
    }, []);

    const collectSelectionEntries = useCallback((
        currentState: ScenarioState,
        currentSelection: Selection,
        selectedTypes: ScenarioMapItemType[],
        options?: { deletableOnly?: boolean },
    ): ClipboardEntry[] => {
        if (!currentSelection) {
            return [];
        }

        const entries: ClipboardEntry[] = [];
        for (const type of selectedTypes) {
            const idsSet = new Set(getSelectionIds(currentSelection, type));
            if (idsSet.size === 0) {
                continue;
            }

            const registryEntry = getScenarioMapItemRegistryEntry(type);
            const selectedItems = registryEntry.getItems(currentState).filter((item) => idsSet.has(item.id));
            const items = options?.deletableOnly
                ? filterDeletableItems(
                    selectedItems,
                    viewerIdRef.current,
                    isPresenterRef.current,
                    !!forcedViewRef.current,
                )
                : selectedItems;

            items.forEach((item) => {
                entries.push({ type, item });
            });
        }

        return entries;
    }, []);

    const getClipboardSourceCenter = useCallback((currentState: ScenarioState, entries: ClipboardEntry[]): Position | null => {
        const positions = entries
            .map((entry) => getScenarioMapItemFallbackPosition(currentState, entry.type, entry.item))
            .filter((position): position is Position => Boolean(position));

        if (positions.length === 0) {
            return null;
        }

        const bounds = positions.reduce((acc, position) => ({
            north: Math.max(acc.north, position.lat),
            south: Math.min(acc.south, position.lat),
            east: Math.max(acc.east, position.lng),
            west: Math.min(acc.west, position.lng),
        }), {
            north: positions[0].lat,
            south: positions[0].lat,
            east: positions[0].lng,
            west: positions[0].lng,
        });

        return {
            lat: (bounds.north + bounds.south) / 2,
            lng: (bounds.east + bounds.west) / 2,
        };
    }, []);

    const buildClipboardSnapshot = useCallback((
        currentState: ScenarioState,
        currentSelection: Selection,
        selectedTypes: ScenarioMapItemType[],
        options?: { deletableOnly?: boolean },
    ): ClipboardSnapshot | null => {
        const entries = collectSelectionEntries(currentState, currentSelection, selectedTypes, options);
        if (entries.length === 0) {
            return null;
        }

        const sourceCenter = getClipboardSourceCenter(currentState, entries);
        if (!sourceCenter) {
            return null;
        }

        return { sourceCenter, entries };
    }, [collectSelectionEntries, getClipboardSourceCenter]);

    const getPasteCenter = useCallback((): Position | null => {
        const adapterCenter = engineAdapterRef.current?.getCamera().center;
        if (adapterCenter) {
            return adapterCenter;
        }

        return currentCameraRef.current?.center ?? forcedViewRef.current?.center ?? null;
    }, []);

    const deleteSelectionItems = useCallback((currentState: ScenarioState, currentSelection: NonNullable<Selection>) => {
        let nextState = currentState;
        let deletedCount = 0;

        for (const type of getSelectedTypes(currentSelection)) {
            const idsSet = new Set(getSelectionIds(currentSelection, type));
            if (idsSet.size === 0) {
                continue;
            }

            const registryEntry = getScenarioMapItemRegistryEntry(type);
            const deletableItems = filterDeletableItems(
                registryEntry.getItems(nextState).filter((item) => idsSet.has(item.id)),
                viewerIdRef.current,
                isPresenterRef.current,
                !!forcedViewRef.current,
            );

            if (deletableItems.length === 0) {
                continue;
            }

            deletedCount += deletableItems.length;
            nextState = removeScenarioMapItems(nextState, type, deletableItems.map((item) => item.id));
        }

        return deletedCount > 0 ? nextState : null;
    }, []);

    const applyClipboardAction = useCallback((
        action: ClipboardAction,
        currentSelection: Selection,
        selectedTypes: ScenarioMapItemType[],
    ) => {
        if (!currentSelection || selectedTypes.length === 0) {
            return;
        }

        const currentState = stateRef.current;
        const clipboard = buildClipboardSnapshot(
            currentState,
            currentSelection,
            selectedTypes,
            action === 'cut' ? { deletableOnly: true } : undefined,
        );

        if (!clipboard) {
            return;
        }

        clipboardSnapshotRef.current = clipboard;
        setClipboardSnapshot(clipboard);

        if (action !== 'cut' || forcedViewRef.current) {
            return;
        }

        const selectionToCut = normalizeSelectionGroups(
            Object.fromEntries(
                selectedTypes.map((type) => [type, getSelectionIds(currentSelection, type)]),
            ),
        );

        if (!selectionToCut) {
            return;
        }

        const nextState = deleteSelectionItems(currentState, selectionToCut);
        if (!nextState) {
            return;
        }

        onUpdateStateRef.current(nextState);
        onSelectRef.current(pruneSelectionToState(currentSelection, nextState));
    }, [buildClipboardSnapshot, deleteSelectionItems, pruneSelectionToState]);

    useEffect(() => {
        toolModeRef.current = toolMode;
        onSelectRef.current = onSelect;
        onUpdateStateRef.current = onUpdateState;
        isPresenterRef.current = isPresenter ?? false;
        viewerIdRef.current = viewerId;
    }, [toolMode, onSelect, onUpdateState, isPresenter, viewerId]);

    const handleCloseContextMenu = useCallback(() => {
        setContextMenu(null);
        setQuickActionMenu(null);
    }, []);

    const handleEngineReady = useCallback((adapter: MapEngineAdapter | null) => {
        engineAdapterRef.current = adapter;
        overlayMotionRef.current.reset();
        setActiveEngineAdapter(adapter);
    }, []);

    // Projects every overlay item again for the live camera.
    const commitCamera = useCallback(() => {
        const scene = overlaySceneRef.current;
        if (scene && isOverlayMovedRef.current) {
            // Projection is relative to the scene, so put it back first.
            scene.style.transform = '';
        }
        isOverlayMovedRef.current = false;

        // The map canvas has already moved to this camera; flush synchronously so
        // overlay items reposition in the same frame instead of trailing the basemap.
        const startedAt = performance.now();
        flushSync(() => {
            setCurrentCamera(currentCameraRef.current);
        });
        // Large scenarios take longer to draw, so give the map more frames in between.
        const finishedAt = performance.now();
        overlayCommitMsRef.current = finishedAt - startedAt;
        nextOverlayCommitAtRef.current = finishedAt + Math.max(OVERLAY_ZOOM_REDRAW_MS, overlayCommitMsRef.current * 6);

        const adapter = engineAdapterRef.current;
        if (scene && adapter) {
            overlayMotionRef.current.anchor(adapter, scene.getBoundingClientRect());
        }
    }, []);

    const moveOverlay = useCallback((): boolean => {
        const scene = overlaySceneRef.current;
        const adapter = engineAdapterRef.current;
        // The grid is only drawn for the visible area, so it has to be rebuilt as the map moves.
        if (!scene || !adapter || showGrid) {
            return false;
        }

        const motion = overlayMotionRef.current.measure(adapter);
        if (!motion) {
            return false;
        }
        // A zoom also stretches the symbols, so redraw them at their right size now and then.
        if (motion.scale !== 1 && performance.now() >= nextOverlayCommitAtRef.current) {
            const isQuick = overlayCommitMsRef.current < OVERLAY_QUICK_REDRAW_MS;
            if (isQuick || motion.scale > OVERLAY_MAX_STRETCH || motion.scale < 1 / OVERLAY_MAX_STRETCH) {
                return false;
            }
        }

        scene.style.transform = `translate3d(${motion.x}px, ${motion.y}px, 0) scale(${motion.scale})`;
        isOverlayMovedRef.current = true;
        return true;
    }, [showGrid]);

    const handleCameraChange = useCallback((camera: CameraState) => {
        const nextCamera = {
            ...camera,
            center: camera.center,
            zoom: camera.zoom,
        };

        if (currentCameraRef.current && areCameraStatesEqual(currentCameraRef.current, nextCamera)) {
            return;
        }

        currentCameraRef.current = nextCamera;
        if (!moveOverlay()) {
            commitCamera();
        }
    }, [commitCamera, moveOverlay]);

    const handleCameraMove = useCallback((center: Position, zoom: number, camera?: CameraState) => {
        const nextCamera = camera ?? { center, zoom };
        handleCameraChange(nextCamera);
        onCameraMoveProp?.(center, zoom, nextCamera);
    }, [handleCameraChange, onCameraMoveProp]);

    // Reported when a movement has ended.
    const handleBoundsChange = useCallback((bounds: BoundingBox) => {
        if (isOverlayMovedRef.current) {
            commitCamera();
        }
        setCurrentBounds(bounds);
        onBoundsChangeProp?.(bounds);
    }, [commitCamera, onBoundsChangeProp]);

    let tileUrl = MAP_TILE_LAYER_URL_OSM;
    let labelTileUrl: string | undefined;
    let styleUrl: string | undefined;
    let bgColor = '#111827';
    let showTiles = mapEngine !== 'blank';
    switch (mapTheme) {
        case 'LIGHT':
            styleUrl = MAP_STYLE_URL_POSITRON;
            bgColor = '#e5e7eb';
            break;
        case 'OSM':
            tileUrl = MAP_TILE_LAYER_URL_OSM;
            bgColor = '#e5e7eb';
            break;
        case 'GRAY':
            tileUrl = MAP_TILE_LAYER_URL_GRAY;
            labelTileUrl = showMapLabels ? MAP_TILE_LAYER_URL_GRAY_LABELS : undefined;
            bgColor = '#f3f4f6';
            break;
        case 'OPEN_TOPO':
            tileUrl = MAP_TILE_LAYER_URL_OPEN_TOPO;
            bgColor = '#e5e7eb';
            break;
        case 'SATELLITE':
            tileUrl = MAP_TILE_LAYER_URL_SATELLITE;
            labelTileUrl = showMapLabels ? MAP_TILE_LAYER_URL_SATELLITE_LABELS : undefined;
            bgColor = '#111827';
            break;
        case 'TERRAIN':
            tileUrl = showMapLabels ? MAP_TILE_LAYER_URL_TERRAIN : MAP_TILE_LAYER_URL_TERRAIN_NO_LABELS;
            labelTileUrl = showMapLabels ? MAP_TILE_LAYER_URL_TERRAIN_LABELS : undefined;
            bgColor = '#e5e7eb';
            break;
        case 'POSITRON':
            styleUrl = MAP_STYLE_URL_POSITRON;
            bgColor = '#f8fafc';
            break;
        case 'BRIGHT':
            styleUrl = MAP_STYLE_URL_BRIGHT;
            bgColor = '#e5e7eb';
            break;
        case 'LIBERTY':
            styleUrl = MAP_STYLE_URL_LIBERTY;
            bgColor = '#e5e7eb';
            break;
        case 'LIBERTY_3D':
            styleUrl = MAP_STYLE_URL_3D;
            tileUrl = MAP_TILE_LAYER_URL_OSM;
            bgColor = '#dbeafe';
            break;
        case 'DARK':
        default:
            styleUrl = MAP_STYLE_URL_DARK;
            bgColor = '#111827';
            break;
    }

    const mapFilter = useMemo(() => {
        if (mapTheme === 'DARK') return 'none';
        if (!state.environment?.time) return 'none';
        const t = parseInt(state.environment.time, 10);
        if (Number.isNaN(t)) return 'none';
        const nightStartHour = TIME_OF_DAY_CONFIG.nightStartHour * 100;
        const nightEndHour = TIME_OF_DAY_CONFIG.nightEndHour * 100;
        if (t >= nightStartHour || t <= nightEndHour) {
            return TIME_OF_DAY_CONFIG.nightFilter;
        }
        return 'none';
    }, [mapTheme, state.environment?.time]);

    const onSetToolModeRef = useRef(onSetToolMode);
    const onUpdateTempShapesRef = useRef(onUpdateTempShapes);
    const forcedViewRef = useRef(forcedView);
    const contextMenuRef = useRef(contextMenu);
    const quickActionMenuRef = useRef(quickActionMenu);
    const pendingLinkRef = useRef(pendingLink);
    const routeRefreshVersionsRef = useRef<Map<string, number>>(new Map());

    useEffect(() => {
        onSetToolModeRef.current = onSetToolMode;
        onUpdateTempShapesRef.current = onUpdateTempShapes;
        forcedViewRef.current = forcedView;
        contextMenuRef.current = contextMenu;
        quickActionMenuRef.current = quickActionMenu;
        pendingLinkRef.current = pendingLink;
    }, [onSetToolMode, onUpdateTempShapes, forcedView, contextMenu, quickActionMenu, pendingLink]);

    const resolveArrowEndpoints = useCallback((sourceState: ScenarioState, arrow: MapArrow): { start: Position; end: Position } => {
        const sourceUnit = arrow.sourceUnitId
            ? sourceState.units.find(unit => unit.id === arrow.sourceUnitId)
            : undefined;
        const targetUnit = arrow.targetUnitId
            ? sourceState.units.find(unit => unit.id === arrow.targetUnitId)
            : undefined;
        const targetBuilding = arrow.targetBuildingId
            ? sourceState.buildingClassifications?.find(building => building.id === arrow.targetBuildingId)
            : undefined;
        const routeTargetPosition = (() => {
            if (!arrow.routeTargetRef) return undefined;
            if (arrow.routeTargetRef.type === 'UNIT' && arrow.routeTargetRef.id) {
                return sourceState.units.find(unit => unit.id === arrow.routeTargetRef?.id)?.position ?? arrow.routeTargetRef.position;
            }
            if (arrow.routeTargetRef.type === 'BUILDING' && arrow.routeTargetRef.id) {
                return sourceState.buildingClassifications?.find(building => building.id === arrow.routeTargetRef?.id)?.centroid ?? arrow.routeTargetRef.position;
            }
            if (arrow.routeTargetRef.type === 'ZONE' && arrow.routeTargetRef.id) {
                return sourceState.zones.find(zone => zone.id === arrow.routeTargetRef?.id)?.position ?? arrow.routeTargetRef.position;
            }
            if (arrow.routeTargetRef.type === 'ANNOTATION' && arrow.routeTargetRef.id) {
                return sourceState.annotations.find(annotation => annotation.id === arrow.routeTargetRef?.id)?.position ?? arrow.routeTargetRef.position;
            }
            if (arrow.routeTargetRef.type === 'POINT') {
                return arrow.routeTargetRef.position;
            }
            return arrow.routeTargetRef.position;
        })();

        const buildingPosition = targetBuilding?.centroid ?? (
            targetBuilding ? getBuildingCentroid(targetBuilding.footprint, arrow.to) : undefined
        );

        return {
            start: sourceUnit?.position ?? arrow.from,
            end: targetUnit?.position ?? buildingPosition ?? routeTargetPosition ?? arrow.to,
        };
    }, []);

    const requestRoutedArrowRefresh = useCallback((arrow: MapArrow, sourceState: ScenarioState = stateRef.current) => {
        if (forcedViewRef.current || arrow.pathMode !== 'ROUTED' || arrow.arrowType === 'ATTACK') {
            return;
        }

        const { start, end } = resolveArrowEndpoints(sourceState, arrow);
        const requestVersion = (routeRefreshVersionsRef.current.get(arrow.id) ?? 0) + 1;
        routeRefreshVersionsRef.current.set(arrow.id, requestVersion);

        void resolveRouteArrowFields({
            start,
            end,
            waypoints: arrow.routeWaypoints,
            snapMode: arrow.routeSnapMode ?? 'ROAD',
        }).then((fields) => {
            if (routeRefreshVersionsRef.current.get(arrow.id) !== requestVersion) {
                return;
            }
            const currentState = stateRef.current;
            const currentArrow = currentState.arrows.find(item => item.id === arrow.id);
            if (!currentArrow || currentArrow.pathMode !== 'ROUTED') {
                return;
            }
            onUpdateStateRef.current(updateScenarioMapItem(currentState, 'ARROW', arrow.id, fields));
        });
    }, [resolveArrowEndpoints]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Shift' || e.key === 'Control') shiftKeyRef.current = true;
            if (isEditableTarget(e.target)) return;

            const hasPlatformModifier = e.ctrlKey || e.metaKey;
            const key = e.key.toLowerCase();

            if (hasPlatformModifier && !e.altKey) {
                const currentSelection = selectionRef.current;

                if (key === 'c' || key === 'x') {
                    if (!currentSelection || getSelectionCount(currentSelection) === 0) {
                        return;
                    }

                    if (key === 'x' && forcedViewRef.current) {
                        return;
                    }

                    e.preventDefault();
                    const selectedTypes = getSelectedTypes(currentSelection);
                    if (selectedTypes.length > 1) {
                        setClipboardDialog({
                            action: key === 'x' ? 'cut' : 'copy',
                            selection: currentSelection,
                            selectedTypes,
                        });
                        return;
                    }

                    applyClipboardAction(key === 'x' ? 'cut' : 'copy', currentSelection, selectedTypes);
                    return;
                }

                if (key === 'v') {
                    const currentClipboardSnapshot = clipboardSnapshotRef.current;
                    if (forcedViewRef.current || !currentClipboardSnapshot) {
                        return;
                    }

                    const pasteCenter = getPasteCenter();
                    if (!pasteCenter) {
                        return;
                    }

                    e.preventDefault();
                    const deltaLat = pasteCenter.lat - currentClipboardSnapshot.sourceCenter.lat;
                    const deltaLng = pasteCenter.lng - currentClipboardSnapshot.sourceCenter.lng;
                    const unitIdMap = new Map<string, string>();
                    const buildingIdMap = new Map<string, string>();
                    const zoneIdMap = new Map<string, string>();
                    const annotationIdMap = new Map<string, string>();
                    let nextState = stateRef.current;
                    const pastedGroups: Partial<Record<ScenarioMapItemType, string[]>> = {};

                    currentClipboardSnapshot.entries.forEach((entry) => {
                        if (entry.type === 'UNIT') {
                            const originalUnit = entry.item as MapUnit;
                            const nextUnit: MapUnit = withOwnership<MapUnit>({
                                ...stripOwnership(originalUnit),
                                id: generateId(),
                                position: translatePosition(originalUnit.position, deltaLat, deltaLng),
                            });
                            unitIdMap.set(originalUnit.id, nextUnit.id);
                            pastedGroups.UNIT = [...(pastedGroups.UNIT ?? []), nextUnit.id];
                            nextState = appendScenarioMapItem(nextState, 'UNIT', nextUnit);
                            return;
                        }

                        if (entry.type === 'BUILDING') {
                            const originalBuilding = entry.item as MapBuildingClassification;
                            const footprint = originalBuilding.footprint.map((point) => translatePosition(point, deltaLat, deltaLng));
                            const nextBuilding: MapBuildingClassification = withOwnership<MapBuildingClassification>({
                                ...stripOwnership(originalBuilding),
                                id: generateId(),
                                footprint,
                                centroid: getBuildingCentroid(footprint, translatePosition(originalBuilding.centroid, deltaLat, deltaLng)),
                                updatedAt: Date.now(),
                            });
                            buildingIdMap.set(originalBuilding.id, nextBuilding.id);
                            pastedGroups.BUILDING = [...(pastedGroups.BUILDING ?? []), nextBuilding.id];
                            nextState = appendScenarioMapItem(nextState, 'BUILDING', nextBuilding);
                        }
                    });

                    currentClipboardSnapshot.entries.forEach((entry) => {
                        if (entry.type === 'UNIT' || entry.type === 'BUILDING') {
                            return;
                        }

                        switch (entry.type) {
                            case 'ARROW': {
                                const originalArrow = entry.item as MapArrow;
                                const nextArrow: MapArrow = withOwnership<MapArrow>({
                                    ...stripOwnership(originalArrow),
                                    id: generateId(),
                                    from: translatePosition(originalArrow.from, deltaLat, deltaLng),
                                    to: translatePosition(originalArrow.to, deltaLat, deltaLng),
                                    routePoints: originalArrow.routePoints?.map(point => translatePosition(point, deltaLat, deltaLng)),
                                    routeWaypoints: originalArrow.routeWaypoints?.map(point => translatePosition(point, deltaLat, deltaLng)),
                                    routeTargetRef: originalArrow.routeTargetRef
                                        ? {
                                            ...originalArrow.routeTargetRef,
                                            id: originalArrow.routeTargetRef.type === 'UNIT' && originalArrow.routeTargetRef.id
                                                ? unitIdMap.get(originalArrow.routeTargetRef.id)
                                                : originalArrow.routeTargetRef.type === 'BUILDING' && originalArrow.routeTargetRef.id
                                                    ? buildingIdMap.get(originalArrow.routeTargetRef.id)
                                                    : originalArrow.routeTargetRef.type === 'ZONE' && originalArrow.routeTargetRef.id
                                                        ? zoneIdMap.get(originalArrow.routeTargetRef.id)
                                                        : originalArrow.routeTargetRef.type === 'ANNOTATION' && originalArrow.routeTargetRef.id
                                                            ? annotationIdMap.get(originalArrow.routeTargetRef.id)
                                                            : originalArrow.routeTargetRef.id,
                                            position: originalArrow.routeTargetRef.position
                                                ? translatePosition(originalArrow.routeTargetRef.position, deltaLat, deltaLng)
                                                : undefined,
                                        }
                                        : undefined,
                                    sourceUnitId: originalArrow.sourceUnitId
                                        ? unitIdMap.get(originalArrow.sourceUnitId)
                                        : undefined,
                                    targetUnitId: originalArrow.targetUnitId
                                        ? unitIdMap.get(originalArrow.targetUnitId)
                                        : undefined,
                                    targetBuildingId: originalArrow.targetBuildingId
                                        ? buildingIdMap.get(originalArrow.targetBuildingId)
                                        : undefined,
                                });
                                pastedGroups.ARROW = [...(pastedGroups.ARROW ?? []), nextArrow.id];
                                nextState = appendScenarioMapItem(nextState, 'ARROW', nextArrow);
                                break;
                            }
                            case 'RULER': {
                                const originalRuler = entry.item as MapRuler;
                                const nextRuler: MapRuler = withOwnership<MapRuler>({
                                    ...stripOwnership(originalRuler),
                                    id: generateId(),
                                    from: translatePosition(originalRuler.from, deltaLat, deltaLng),
                                    to: translatePosition(originalRuler.to, deltaLat, deltaLng),
                                });
                                pastedGroups.RULER = [...(pastedGroups.RULER ?? []), nextRuler.id];
                                nextState = appendScenarioMapItem(nextState, 'RULER', nextRuler);
                                break;
                            }
                            case 'IMAGE': {
                                const originalImage = entry.item as MapOverlay;
                                const nextImage: MapOverlay = withOwnership<MapOverlay>({
                                    ...stripOwnership(originalImage),
                                    id: generateId(),
                                    bounds: moveGeoBounds(originalImage.bounds, deltaLat, deltaLng),
                                });
                                pastedGroups.IMAGE = [...(pastedGroups.IMAGE ?? []), nextImage.id];
                                nextState = appendScenarioMapItem(nextState, 'IMAGE', nextImage);
                                break;
                            }
                            case 'ZONE': {
                                const originalZone = entry.item as MapZone;
                                const nextZone: MapZone = withOwnership<MapZone>({
                                    ...stripOwnership(originalZone),
                                    id: generateId(),
                                    position: translatePosition(originalZone.position, deltaLat, deltaLng),
                                });
                                zoneIdMap.set(originalZone.id, nextZone.id);
                                pastedGroups.ZONE = [...(pastedGroups.ZONE ?? []), nextZone.id];
                                nextState = appendScenarioMapItem(nextState, 'ZONE', nextZone);
                                break;
                            }
                            case 'DRAWING': {
                                const originalDrawing = entry.item as MapDrawing;
                                const nextDrawing: MapDrawing = withOwnership<MapDrawing>({
                                    ...stripOwnership(originalDrawing),
                                    id: generateId(),
                                    points: originalDrawing.points.map((point) => translatePosition(point, deltaLat, deltaLng)),
                                });
                                pastedGroups.DRAWING = [...(pastedGroups.DRAWING ?? []), nextDrawing.id];
                                nextState = appendScenarioMapItem(nextState, 'DRAWING', nextDrawing);
                                break;
                            }
                            case 'ANNOTATION': {
                                const originalAnnotation = entry.item as MapAnnotation;
                                const nextAnnotation: MapAnnotation = withOwnership<MapAnnotation>({
                                    ...stripOwnership(originalAnnotation),
                                    id: generateId(),
                                    position: translatePosition(originalAnnotation.position, deltaLat, deltaLng),
                                });
                                annotationIdMap.set(originalAnnotation.id, nextAnnotation.id);
                                pastedGroups.ANNOTATION = [...(pastedGroups.ANNOTATION ?? []), nextAnnotation.id];
                                nextState = appendScenarioMapItem(nextState, 'ANNOTATION', nextAnnotation);
                                break;
                            }
                        }
                    });

                    onUpdateStateRef.current(nextState);
                    onSelectRef.current(normalizeSelectionGroups(pastedGroups));
                    return;
                }
            }

            if (e.metaKey || e.ctrlKey || e.altKey) return;

            if (key === 'v') { onSetToolModeRef.current(ToolMode.SELECT); return; }
            if (key === 'u') { onSetToolModeRef.current(ToolMode.PLACE_UNIT); return; }
            if (key === 'r') { onSetToolModeRef.current(ToolMode.DRAW_ARROW); return; }
            if (key === 'x') { onSetToolModeRef.current(ToolMode.MEASURE); return; }
            if (key === 'z') { onSetToolModeRef.current(ToolMode.PLACE_ZONE); return; }
            if (key === 'g') { onSetToolModeRef.current(ToolMode.CLASSIFY_BUILDING); return; }
            if (key === 'c') { onSetToolModeRef.current(ToolMode.ERASE); return; }
            if (key === 'p') { onSetToolModeRef.current(ToolMode.PEN); return; }

            if (e.key === 'Backspace' || e.key === 'Delete') {
                if (forcedViewRef.current) return;
                const currentSelection = selectionRef.current;
                const currentState = stateRef.current;
                if (currentSelection) {
                    const newState = deleteSelectionItems(currentState, currentSelection);
                    if (newState) {
                        onUpdateStateRef.current(newState);
                        onSelectRef.current(pruneSelectionToState(currentSelection, newState));
                    }
                }
            } else if (e.key === 'Escape') {
                if (clipboardDialog) {
                    setClipboardDialog(null);
                    return;
                }

                if (pendingLinkRef.current) {
                    setPendingLink(null);
                    return;
                }

                if (contextMenuRef.current || quickActionMenuRef.current) {
                    setContextMenu(null);
                    setQuickActionMenu(null);
                }

                if (toolModeRef.current !== ToolMode.SELECT) {
                    onSetToolModeRef.current(ToolMode.SELECT);
                    if (onUpdateTempShapesRef.current) onUpdateTempShapesRef.current([]);
                    return;
                }

                if (selectionRef.current) {
                    onSelectRef.current(null);
                    return;
                }

                if (onUpdateTempShapesRef.current) onUpdateTempShapesRef.current([]);
            }
        };

        const handleKeyUp = (e: KeyboardEvent) => {
            if (e.key === 'Shift' || e.key === 'Control') shiftKeyRef.current = false;
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
        };
    }, [applyClipboardAction, clipboardDialog, clipboardSnapshot, deleteSelectionItems, getPasteCenter, pruneSelectionToState, withOwnership]);

    const handleItemSelection = useCallback((
        type: ScenarioMapItemType,
        id: string,
        originalEvent: Pick<MouseEvent, 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey' | 'stopPropagation'> | null,
    ) => {
        if (forcedView) return;
        originalEvent?.stopPropagation?.();
        const mode = toolModeRef.current;
        const currentState = stateRef.current;
        const currentSelection = selectionRef.current;
        const currentPendingLink = pendingLinkRef.current;

        if (currentPendingLink && (type === 'UNIT' || type === 'BUILDING' || type === 'ZONE' || type === 'ANNOTATION')) {
            const { sourceUnitId, arrowType } = currentPendingLink;
            if (type === 'UNIT' && sourceUnitId === id) {
                setPendingLink(null);
                return;
            }

            const sourceUnit = currentState.units.find(unit => unit.id === sourceUnitId);
            const targetUnit = type === 'UNIT'
                ? currentState.units.find(unit => unit.id === id)
                : undefined;
            const targetBuilding = type === 'BUILDING'
                ? currentState.buildingClassifications?.find(building => building.id === id)
                : undefined;
            const targetZone = type === 'ZONE'
                ? currentState.zones.find(zone => zone.id === id)
                : undefined;
            const targetAnnotation = type === 'ANNOTATION'
                ? currentState.annotations.find(annotation => annotation.id === id)
                : undefined;
            const targetPosition = targetUnit?.position ?? targetBuilding?.centroid ?? targetZone?.position ?? targetAnnotation?.position;

            if (sourceUnit && targetPosition) {
                const paletteColor = getFactionColor(sourceUnit.faction, factions, colorModeRef.current, mapThemeRef.current);
                const newArrow: MapArrow = withOwnership<MapArrow>({
                    id: generateId(),
                    from: sourceUnit.position,
                    to: targetPosition,
                    color: paletteColor,
                    faction: sourceUnit.faction,
                    arrowType,
                    sourceUnitId,
                    targetUnitId: targetUnit ? id : undefined,
                    targetBuildingId: targetBuilding ? id : undefined,
                    routeTargetRef: targetZone
                        ? { type: 'ZONE', id, position: targetZone.position }
                        : targetAnnotation
                            ? { type: 'ANNOTATION', id, position: targetAnnotation.position }
                            : targetBuilding
                                ? { type: 'BUILDING', id, position: targetBuilding.centroid }
                                : targetUnit
                                    ? { type: 'UNIT', id, position: targetUnit.position }
                                    : undefined,
                    ...(arrowType === 'MOVEMENT' && currentPendingLink.pathMode === 'ROUTED'
                        ? buildRouteArrowFields({
                            start: sourceUnit.position,
                            end: targetPosition,
                            snapMode: 'ROAD',
                            status: 'PENDING',
                            provider: 'osm-overpass',
                        })
                        : {}),
                });
                const nextState = appendScenarioMapItem(currentState, 'ARROW', newArrow);
                onUpdateStateRef.current(nextState);
                requestRoutedArrowRefresh(newArrow, nextState);
            }

            setPendingLink(null);
            return;
        }

        if (mode === ToolMode.ERASE) {
            const item = findScenarioMapItem(currentState, type, id);
            if (item && !canDeleteMapItem(item, viewerIdRef.current, isPresenterRef.current, !!forcedViewRef.current).canDelete) {
                return;
            }
            if (!item) return;
            onUpdateStateRef.current(removeScenarioMapItems(currentState, type, [id]));
            onSelectRef.current(null);
            return;
        }

        const isAttackLinkShortcut = !!(originalEvent?.ctrlKey || originalEvent?.metaKey);
        const isMovementLinkShortcut = !!originalEvent?.altKey && !isAttackLinkShortcut;
        const isAdditiveSelection = !!(originalEvent?.shiftKey || originalEvent?.ctrlKey || originalEvent?.metaKey);
        const sourceId = getSelectionCount(currentSelection) === 1
            ? getSingleSelectedId(currentSelection, 'UNIT')
            : null;
        if ((isMovementLinkShortcut || isAttackLinkShortcut) && sourceId && (type === 'UNIT' || type === 'BUILDING' || type === 'ZONE' || type === 'ANNOTATION') && sourceId !== id) {
            const targetId = id;
            const sourceUnit = currentState.units.find(unit => unit.id === sourceId);
            const targetUnit = type === 'UNIT'
                ? currentState.units.find(unit => unit.id === targetId)
                : undefined;
            const targetBuilding = type === 'BUILDING'
                ? currentState.buildingClassifications?.find(building => building.id === targetId)
                : undefined;
            const targetZone = type === 'ZONE'
                ? currentState.zones.find(zone => zone.id === targetId)
                : undefined;
            const targetAnnotation = type === 'ANNOTATION'
                ? currentState.annotations.find(annotation => annotation.id === targetId)
                : undefined;
            const targetPosition = targetUnit?.position ?? targetBuilding?.centroid ?? targetZone?.position ?? targetAnnotation?.position;
            if (sourceUnit && targetPosition) {
                const arrowType = isAttackLinkShortcut ? 'ATTACK' : 'MOVEMENT';
                const paletteColor = getFactionColor(sourceUnit.faction, factions, colorModeRef.current, mapThemeRef.current);
                const newArrow: MapArrow = withOwnership<MapArrow>({
                    id: generateId(),
                    from: sourceUnit.position,
                    to: targetPosition,
                    color: paletteColor,
                    faction: sourceUnit.faction,
                    arrowType,
                    sourceUnitId: sourceId,
                    targetUnitId: targetUnit ? targetId : undefined,
                    targetBuildingId: targetBuilding ? targetId : undefined,
                    routeTargetRef: targetZone
                        ? { type: 'ZONE', id: targetId, position: targetZone.position }
                        : targetAnnotation
                            ? { type: 'ANNOTATION', id: targetId, position: targetAnnotation.position }
                            : targetBuilding
                                ? { type: 'BUILDING', id: targetId, position: targetBuilding.centroid }
                                : targetUnit
                                    ? { type: 'UNIT', id: targetId, position: targetUnit.position }
                                    : undefined,
                    ...(arrowType === 'MOVEMENT' && activeArrowPathMode === 'ROUTED'
                        ? buildRouteArrowFields({
                            start: sourceUnit.position,
                            end: targetPosition,
                            snapMode: 'ROAD',
                            status: 'PENDING',
                            provider: 'osm-overpass',
                        })
                        : {}),
                });
                const nextState = appendScenarioMapItem(currentState, 'ARROW', newArrow);
                onUpdateStateRef.current(nextState);
                requestRoutedArrowRefresh(newArrow, nextState);
                return;
            }
        }

        if (isAdditiveSelection && type === 'BUILDING') {
            const clickedBuilding = currentState.buildingClassifications?.find((building) => building.id === id);
            if (!clickedBuilding) {
                onSelectRef.current(setSingleSelection('BUILDING', [id]));
                return;
            }

            const selectedBuildingIds = getSelectionIds(currentSelection, 'BUILDING');
            if (selectedBuildingIds.includes(id)) {
                onSelectRef.current(toggleSelectionItem(setSingleSelection('BUILDING', selectedBuildingIds), 'BUILDING', id));
                return;
            }

            if (selectedBuildingIds.length === 0) {
                onSelectRef.current(setSingleSelection('BUILDING', [id]));
                return;
            }

            const buildingsById = new Map((currentState.buildingClassifications ?? []).map((building) => [building.id, building]));
            const clickedColor = getBuildingSelectionColor(clickedBuilding, factions, colorModeRef.current, mapThemeRef.current);
            const selectedBuildings = selectedBuildingIds
                .map((buildingId) => buildingsById.get(buildingId))
                .filter((building): building is MapBuildingClassification => Boolean(building));
            const isSameColorSelection = selectedBuildings.length === selectedBuildingIds.length
                && selectedBuildings.every((building) => (
                    getBuildingSelectionColor(building, factions, colorModeRef.current, mapThemeRef.current) === clickedColor
                ));

            onSelectRef.current(
                isSameColorSelection
                    ? setSingleSelection('BUILDING', [...selectedBuildingIds, id])
                    : setSingleSelection('BUILDING', [id])
            );
            return;
        }

        if (isAdditiveSelection) {
            onSelectRef.current(toggleSelectionItem(currentSelection, type, id));
            return;
        }

        onSelectRef.current(setSingleSelection(type, [id]));
    }, [activeArrowPathMode, forcedView, factions, requestRoutedArrowRefresh, withOwnership]);

    const handleSceneItemClick = useCallback((
        type: ScenarioMapItemType,
        id: string,
        originalEvent: MouseEvent,
    ) => {
        handleItemSelection(type, id, originalEvent);
    }, [handleItemSelection]);

    const handleSaveLabel = useCallback((newLabel: string) => {
        if (!contextMenu) return;
        const { targetId, targetType } = contextMenu;
        const currentState = stateRef.current;
        if (targetType === 'UNIT') {
            onUpdateStateRef.current(updateScenarioMapItem(currentState, 'UNIT', targetId, { label: newLabel }));
            if (newLabel) setShowUnitLabels(true);
        } else if (targetType === 'ZONE') {
            const zone = findScenarioMapItem(currentState, 'ZONE', targetId);
            if (zone) {
                onUpdateStateRef.current(replaceScenarioMapItem(currentState, 'ZONE', { ...zone, label: newLabel }));
            }
        } else if (targetType === 'ANNOTATION') {
            onUpdateStateRef.current(updateScenarioMapItem(currentState, 'ANNOTATION', targetId, { text: newLabel }));
        } else if (targetType === 'BUILDING') {
            onUpdateStateRef.current(updateScenarioMapItem(currentState, 'BUILDING', targetId, { label: newLabel || undefined }));
        }
        setContextMenu(null);
    }, [contextMenu, setShowUnitLabels]);

    const handleDeleteContextMenuTarget = useCallback((type: ScenarioMapItemType, id: string) => {
        const currentState = stateRef.current;
        const item = findScenarioMapItem(currentState, type, id);
        if (!item || !canDeleteMapItem(item, viewerIdRef.current, isPresenterRef.current, !!forcedViewRef.current).canDelete) {
            return;
        }
        const nextState = removeScenarioMapItems(currentState, type, [id]);
        onUpdateStateRef.current(nextState);
        onSelectRef.current(pruneSelectionToState(selectionRef.current, nextState));
        setContextMenu(null);
    }, [pruneSelectionToState]);

    const handleUpdateZoneColor = useCallback((zoneId: string, color: string) => {
        const currentState = stateRef.current;
        const zone = findScenarioMapItem(currentState, 'ZONE', zoneId);
        if (!zone) return;
        onUpdateStateRef.current(replaceScenarioMapItem(currentState, 'ZONE', { ...zone, color }));
    }, []);

    const handleToggleImageLock = useCallback((imageId: string) => {
        const currentState = stateRef.current;
        const image = findScenarioMapItem(currentState, 'IMAGE', imageId);
        if (!image) return;
        onUpdateStateRef.current(updateScenarioMapItem(currentState, 'IMAGE', imageId, { locked: !image.locked }));
    }, []);

    const handleUpdateImageOpacity = useCallback((imageId: string, opacity: number) => {
        onUpdateStateRef.current(updateScenarioMapItem(stateRef.current, 'IMAGE', imageId, { opacity }));
    }, []);

    const handleResizeImage = useCallback((imageId: string, scale: number) => {
        if (forcedView) return;
        const currentState = stateRef.current;
        const image = findScenarioMapItem(currentState, 'IMAGE', imageId);
        if (!image) return;
        onUpdateStateRef.current(updateScenarioMapItem(currentState, 'IMAGE', imageId, {
            bounds: scaleGeoBoundsTuple(image.bounds, scale),
        }));
    }, [forcedView]);

    const handleEnterPendingLink = useCallback((sourceUnitId: string, arrowType: 'MOVEMENT' | 'ATTACK', pathMode?: MapArrowPathMode) => {
        setPendingLink({
            sourceUnitId,
            arrowType,
            pathMode: arrowType === 'MOVEMENT' ? pathMode ?? activeArrowPathMode : 'STRAIGHT',
        });
        setContextMenu(null);
    }, [activeArrowPathMode]);

    const handleAddText = useCallback((text: string) => {
        if (!contextMenu || !contextMenu.position) return;
        const newAnnotation: MapAnnotation = withOwnership<MapAnnotation>({
            id: generateId(),
            position: contextMenu.position,
            text,
            color: '#ffffff',
        });
        onUpdateStateRef.current(appendScenarioMapItem(stateRef.current, 'ANNOTATION', newAnnotation));
        setContextMenu(null);
    }, [contextMenu, withOwnership]);

    const handleUpdateZone = useCallback((updatedZone: MapZone) => {
        if (forcedView) return;
        const currentState = stateRef.current;
        let nextState = replaceScenarioMapItem(currentState, 'ZONE', updatedZone);
        const refreshedArrows: MapArrow[] = [];
        nextState = {
            ...nextState,
            arrows: nextState.arrows.map((arrow) => {
                if (arrow.pathMode !== 'ROUTED' || arrow.routeTargetRef?.type !== 'ZONE' || arrow.routeTargetRef.id !== updatedZone.id) {
                    return arrow;
                }
                const { start, end } = resolveArrowEndpoints(nextState, arrow);
                const routePoints = reshapeRouteForEndpoints(arrow.routePoints ?? getArrowRoutePoints(arrow, start, end), start, end);
                const updatedArrow: MapArrow = {
                    ...arrow,
                    routeStatus: 'PENDING',
                    routeTargetRef: { ...arrow.routeTargetRef, position: updatedZone.position },
                    routePoints,
                    routeDistanceMeters: calculateRouteDistanceMeters(routePoints),
                    routeUpdatedAt: Date.now(),
                };
                refreshedArrows.push(updatedArrow);
                return updatedArrow;
            }),
        };
        onUpdateStateRef.current(nextState);
        refreshedArrows.forEach(arrow => requestRoutedArrowRefresh(arrow, nextState));
    }, [forcedView, requestRoutedArrowRefresh, resolveArrowEndpoints]);

    const handleUpdateArrow = useCallback((id: string, updates: Partial<MapArrow>) => {
        if (forcedView) return;
        const currentState = stateRef.current;
        const currentArrow = currentState.arrows.find(arrow => arrow.id === id);
        const normalizedUpdates: Partial<MapArrow> = updates.to
            ? {
                ...updates,
                targetUnitId: undefined,
                targetBuildingId: undefined,
                routeTargetRef: { type: 'POINT', position: updates.to },
            }
            : updates;
        const nextArrow = currentArrow ? { ...currentArrow, ...normalizedUpdates } : null;
        const nextState = updateScenarioMapItem(currentState, 'ARROW', id, normalizedUpdates);
        onUpdateStateRef.current(nextState);
        if (nextArrow?.pathMode === 'ROUTED') {
            const { start, end } = resolveArrowEndpoints(nextState, nextArrow);
            const previewRoutePoints = updates.routeWaypoints
                ? buildRouteArrowFields({
                    start,
                    end,
                    waypoints: updates.routeWaypoints,
                    snapMode: nextArrow.routeSnapMode ?? 'ROAD',
                    status: 'PENDING',
                    provider: nextArrow.routeProvider ?? 'osm-overpass',
                }).routePoints ?? []
                : reshapeRouteForEndpoints(nextArrow.routePoints ?? getArrowRoutePoints(nextArrow, start, end), start, end);
            onUpdateStateRef.current(updateScenarioMapItem(nextState, 'ARROW', id, {
                routeStatus: 'PENDING',
                routeError: undefined,
                routePoints: previewRoutePoints,
                routeDistanceMeters: calculateRouteDistanceMeters(previewRoutePoints),
                routeUpdatedAt: Date.now(),
            }));
            requestRoutedArrowRefresh(nextArrow, nextState);
        }
    }, [forcedView, requestRoutedArrowRefresh, resolveArrowEndpoints]);

    const handleUpdateImage = useCallback((id: string, updates: Partial<MapOverlay>) => {
        if (forcedView) return;
        onUpdateStateRef.current(updateScenarioMapItem(stateRef.current, 'IMAGE', id, updates));
    }, [forcedView]);

    const handleUpdateAnnotation = useCallback((id: string, updates: Partial<MapAnnotation>) => {
        if (forcedView) return;
        const currentState = stateRef.current;
        let nextState = updateScenarioMapItem(currentState, 'ANNOTATION', id, updates);
        const updatedAnnotation = nextState.annotations.find(annotation => annotation.id === id);
        const refreshedArrows: MapArrow[] = [];
        if (updatedAnnotation?.position) {
            nextState = {
                ...nextState,
                arrows: nextState.arrows.map((arrow) => {
                    if (arrow.pathMode !== 'ROUTED' || arrow.routeTargetRef?.type !== 'ANNOTATION' || arrow.routeTargetRef.id !== id) {
                        return arrow;
                    }
                    const { start, end } = resolveArrowEndpoints(nextState, arrow);
                    const routePoints = reshapeRouteForEndpoints(arrow.routePoints ?? getArrowRoutePoints(arrow, start, end), start, end);
                    const updatedArrow: MapArrow = {
                        ...arrow,
                        routeStatus: 'PENDING',
                        routeTargetRef: { ...arrow.routeTargetRef, position: updatedAnnotation.position },
                        routePoints,
                        routeDistanceMeters: calculateRouteDistanceMeters(routePoints),
                        routeUpdatedAt: Date.now(),
                    };
                    refreshedArrows.push(updatedArrow);
                    return updatedArrow;
                }),
            };
        }
        onUpdateStateRef.current(nextState);
        refreshedArrows.forEach(arrow => requestRoutedArrowRefresh(arrow, nextState));
    }, [forcedView, requestRoutedArrowRefresh, resolveArrowEndpoints]);

    const buildStateWithMovedUnitRoutes = useCallback((
        currentState: ScenarioState,
        updatedUnits: MapUnit[],
        movedUnitIds: Set<string>,
    ): { nextState: ScenarioState; refreshedArrows: MapArrow[] } => {
        const baseState = { ...currentState, units: updatedUnits };
        const refreshedArrows: MapArrow[] = [];
        const arrows = currentState.arrows.map((arrow) => {
            if (
                arrow.pathMode !== 'ROUTED'
                || arrow.arrowType === 'ATTACK'
                || (!movedUnitIds.has(arrow.sourceUnitId ?? '') && !movedUnitIds.has(arrow.targetUnitId ?? ''))
            ) {
                return arrow;
            }

            const { start, end } = resolveArrowEndpoints(baseState, arrow);
            const routePoints = reshapeRouteForEndpoints(arrow.routePoints ?? getArrowRoutePoints(arrow, start, end), start, end);
            const updatedArrow: MapArrow = {
                ...arrow,
                routeStatus: 'PENDING',
                routeError: undefined,
                routePoints,
                routeDistanceMeters: calculateRouteDistanceMeters(routePoints),
                routeUpdatedAt: Date.now(),
            };
            refreshedArrows.push(updatedArrow);
            return updatedArrow;
        });

        return {
            nextState: { ...baseState, arrows },
            refreshedArrows,
        };
    }, [resolveArrowEndpoints]);

    const handleUpdateUnitPosition = useCallback((id: string, newPos: Position) => {
        const currentState = stateRef.current;
        const currentSelection = selectionRef.current;
        const unit = currentState.units.find(existingUnit => existingUnit.id === id);
        if (!unit) return;
        const selectedUnitIds = getSelectionIds(currentSelection, 'UNIT');

        if (selectedUnitIds.includes(id) && selectedUnitIds.length > 1) {
            const nextPosition = { lat: newPos.lat, lng: newPos.lng };
            const dLat = nextPosition.lat - unit.position.lat;
            const dLng = nextPosition.lng - unit.position.lng;
            const updatedUnits = currentState.units.map(existingUnit => (
                selectedUnitIds.includes(existingUnit.id)
                    ? { ...existingUnit, position: translatePosition(existingUnit.position, dLat, dLng) }
                    : existingUnit
            ));
            const { nextState, refreshedArrows } = buildStateWithMovedUnitRoutes(currentState, updatedUnits, new Set(selectedUnitIds));
            onUpdateStateRef.current(nextState);
            refreshedArrows.forEach(arrow => requestRoutedArrowRefresh(arrow, nextState));
            return;
        }

        const nextPosition = snapToGrid
            ? getSmartGridPosition(
                { lat: newPos.lat, lng: newPos.lng },
                currentState.units,
                gridType,
                gridSize,
                gridSnapAnchor,
            )
            : { lat: newPos.lat, lng: newPos.lng };

        const updatedUnits = currentState.units.map(existingUnit => (
            existingUnit.id === id
                ? { ...existingUnit, position: nextPosition }
                : existingUnit
        ));
        const { nextState, refreshedArrows } = buildStateWithMovedUnitRoutes(currentState, updatedUnits, new Set([id]));
        onUpdateStateRef.current(nextState);
        refreshedArrows.forEach(arrow => requestRoutedArrowRefresh(arrow, nextState));
    }, [buildStateWithMovedUnitRoutes, gridSize, gridSnapAnchor, gridType, requestRoutedArrowRefresh, snapToGrid]);

    const handleUpdateUnitPositionAt = handleUpdateUnitPosition;

    const handleUpdateRuler = useCallback((id: string, newTo: Position) => {
        const ruler = stateRef.current.rulers.find((existing) => existing.id === id);
        if (ruler && isSamePosition(ruler.from, newTo)) return;
        onUpdateStateRef.current(updateScenarioMapItem(stateRef.current, 'RULER', id, {
            to: { lat: newTo.lat, lng: newTo.lng },
        }));
    }, []);

    const handleUpdateRulerAt = handleUpdateRuler;

    const openSceneContextMenu = useCallback((
        x: number,
        y: number,
        targetType: Exclude<MapItemContextMenuState['targetType'], 'MAP'>,
        targetId: string,
        position?: Position,
    ) => {
        if (forcedView) {
            return;
        }
        setContextMenu({ x, y, targetId, targetType, view: 'MENU', position });
    }, [forcedView]);

    const openMapContextMenu = useCallback((x: number, y: number, position: Position) => {
        if (forcedView) {
            return;
        }
        setContextMenu({ x, y, targetId: 'map', targetType: 'MAP', view: 'MENU', position });
    }, [forcedView]);

    const handleDeleteSelection = useCallback(() => {
        const currentSelection = selectionRef.current;
        if (!currentSelection) return;
        const newState = deleteSelectionItems(stateRef.current, currentSelection);
        if (!newState) return;
        onUpdateStateRef.current(newState);
        onSelectRef.current(pruneSelectionToState(currentSelection, newState));
        setContextMenu(null);
    }, [deleteSelectionItems, pruneSelectionToState]);

    const handleClipboardDialogToggleType = useCallback((type: ScenarioMapItemType) => {
        setClipboardDialog((current) => {
            if (!current) {
                return null;
            }

            return {
                ...current,
                selectedTypes: current.selectedTypes.includes(type)
                    ? current.selectedTypes.filter((selectedType) => selectedType !== type)
                    : [...current.selectedTypes, type],
            };
        });
    }, []);

    const handleClipboardDialogSelectAll = useCallback(() => {
        setClipboardDialog((current) => (
            current
                ? {
                    ...current,
                    selectedTypes: getSelectedTypes(current.selection),
                }
                : null
        ));
    }, []);

    const handleClipboardDialogClearAll = useCallback(() => {
        setClipboardDialog((current) => (current ? { ...current, selectedTypes: [] } : null));
    }, []);

    const handleClipboardDialogCancel = useCallback(() => {
        setClipboardDialog(null);
    }, []);

    const handleClipboardDialogConfirm = useCallback(() => {
        if (!clipboardDialog) {
            return;
        }

        applyClipboardAction(clipboardDialog.action, clipboardDialog.selection, clipboardDialog.selectedTypes);
        setClipboardDialog(null);
    }, [applyClipboardAction, clipboardDialog]);

    /** Where an arrow from the unit to the clicked place ends, or null when it would have no length. */
    const getLinkTarget = useCallback((clicked: Position, sourceUnit: MapUnit): Position | null => {
        const snapped = snapToGrid
            ? getSmartGridPosition(clicked, stateRef.current.units, gridType, gridSize, gridSnapAnchor)
            : clicked;
        // A click in the unit's own grid cell snaps to the unit itself. Point at the click then.
        const target = isSamePosition(snapped, sourceUnit.position) ? clicked : snapped;
        return isSamePosition(target, sourceUnit.position) ? null : target;
    }, [snapToGrid, gridType, gridSize, gridSnapAnchor]);

    const handleQuickAction = useCallback((type: ArrowType) => {
        if (!quickActionMenu) return;
        const currentState = stateRef.current;
        const { latlng, sourceUnitId } = quickActionMenu;
        const sourceUnit = currentState.units.find(unit => unit.id === sourceUnitId);
        if (!sourceUnit) return;

        const targetPos = getLinkTarget(latlng, sourceUnit);
        if (!targetPos) return;
        const unitColor = getFactionColor(sourceUnit.faction, factions, colorMode, mapTheme);

        const newArrow = withOwnership<MapArrow>({
            id: generateId(),
            from: sourceUnit.position,
            to: targetPos,
            color: unitColor,
            faction: sourceUnit.faction,
            arrowType: type,
            sourceUnitId,
            routeTargetRef: { type: 'POINT', position: targetPos },
            ...(type === 'MOVEMENT' && activeArrowPathMode === 'ROUTED'
                ? buildRouteArrowFields({
                    start: sourceUnit.position,
                    end: targetPos,
                    snapMode: 'ROAD',
                    status: 'PENDING',
                    provider: 'osm-overpass',
                })
                : {}),
        });
        const nextState = appendScenarioMapItem(currentState, 'ARROW', newArrow);
        onUpdateStateRef.current(nextState);
        requestRoutedArrowRefresh(newArrow, nextState);

        setQuickActionMenu(null);
    }, [activeArrowPathMode, quickActionMenu, getLinkTarget, factions, colorMode, mapTheme, requestRoutedArrowRefresh, withOwnership]);

    const handleCompletePendingLinkToLocation = useCallback((latlng: Position) => {
        if (!pendingLink) return;
        const currentState = stateRef.current;
        const sourceUnit = currentState.units.find(unit => unit.id === pendingLink.sourceUnitId);
        if (!sourceUnit) {
            setPendingLink(null);
            return;
        }

        const targetPos = getLinkTarget(latlng, sourceUnit);
        if (!targetPos) return;
        const unitColor = getFactionColor(sourceUnit.faction, factions, colorMode, mapTheme);

        const newArrow = withOwnership<MapArrow>({
            id: generateId(),
            from: sourceUnit.position,
            to: targetPos,
            color: unitColor,
            faction: sourceUnit.faction,
            arrowType: pendingLink.arrowType,
            sourceUnitId: pendingLink.sourceUnitId,
            routeTargetRef: { type: 'POINT', position: targetPos },
            ...(pendingLink.arrowType === 'MOVEMENT' && pendingLink.pathMode === 'ROUTED'
                ? buildRouteArrowFields({
                    start: sourceUnit.position,
                    end: targetPos,
                    snapMode: 'ROAD',
                    status: 'PENDING',
                    provider: 'osm-overpass',
                })
                : {}),
        });
        const nextState = appendScenarioMapItem(currentState, 'ARROW', newArrow);
        onUpdateStateRef.current(nextState);
        requestRoutedArrowRefresh(newArrow, nextState);
        setPendingLink(null);
    }, [pendingLink, getLinkTarget, factions, colorMode, mapTheme, requestRoutedArrowRefresh, withOwnership]);

    const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
        if (forcedView) return;
        e.preventDefault();
        handleCloseContextMenu();
        if (!engineAdapterRef.current) return;

        try {
            const data = readUnitDragPayload(e.dataTransfer);
            if (!data) return;

            const def = findKnownFactionUnitDefinition(data.typeId, data.faction, factions, unitDefinitions);
            const faction = resolveKnownFactionId(data.faction, factions);
            if (!def || !faction) return;

            const worldPosition = engineAdapterRef.current?.screenToWorld(e.clientX, e.clientY);
            if (!worldPosition) return;

            let position = { lat: worldPosition.lat, lng: worldPosition.lng };
            if (snapToGrid) {
                position = getSmartGridPosition(position, state.units, gridType, gridSize, gridSnapAnchor);
            }

            const defaultLabel = def?.defaultLabel;
            const newUnit: MapUnit = {
                id: generateId(),
                faction,
                type: def.id,
                position,
                label: defaultLabel ? sanitizeLabel(defaultLabel, TOOL_LABEL_MAX_LENGTH) : undefined,
                ...createOwnershipFields({
                    isPresenter: isPresenter ?? false,
                    viewerId,
                    viewerName,
                }),
            };

            onUpdateStateRef.current(appendScenarioMapItem(stateRef.current, 'UNIT', newUnit));
            if (defaultLabel) setShowUnitLabels(true);
        } catch (error) {
            console.error(error);
        }
    }, [forcedView, handleCloseContextMenu, snapToGrid, state.units, gridType, gridSize, gridSnapAnchor, unitDefinitions, factions, isPresenter, viewerId, viewerName, setShowUnitLabels]);

    const handleAddUnit = useCallback((unit: MapUnit) => {
        const currentState = stateRef.current;
        const nextUnit = snapToGrid
            ? {
                ...unit,
                position: getSmartGridPosition(unit.position, currentState.units, gridType, gridSize, gridSnapAnchor),
            }
            : unit;

        onUpdateStateRef.current(appendScenarioMapItem(stateRef.current, 'UNIT', withOwnership<MapUnit>(nextUnit)));
    }, [gridSize, gridSnapAnchor, gridType, snapToGrid, withOwnership]);
    const handleAddArrow = useCallback((arrow: MapArrow) => {
        const currentState = stateRef.current;
        const { start, end } = resolveArrowEndpoints(currentState, arrow);
        const ownedArrow = withOwnership<MapArrow>({
            ...arrow,
            ...(arrow.pathMode === 'ROUTED' && arrow.arrowType !== 'ATTACK'
                ? buildRouteArrowFields({
                    start,
                    end,
                    waypoints: arrow.routeWaypoints,
                    routePoints: arrow.routePoints,
                    snapMode: arrow.routeSnapMode ?? 'ROAD',
                    status: arrow.routeStatus ?? 'PENDING',
                    provider: arrow.routeProvider ?? 'osm-overpass',
                    error: arrow.routeError,
                })
                : {}),
        });
        const nextState = appendScenarioMapItem(currentState, 'ARROW', ownedArrow);
        onUpdateStateRef.current(nextState);
        requestRoutedArrowRefresh(ownedArrow, nextState);
    }, [requestRoutedArrowRefresh, resolveArrowEndpoints, withOwnership]);
    const handleAddRuler = useCallback((ruler: MapRuler) => {
        onUpdateStateRef.current(appendScenarioMapItem(stateRef.current, 'RULER', withOwnership<MapRuler>(ruler)));
    }, [withOwnership]);
    const handleAddZone = useCallback((zone: MapZone) => {
        onUpdateStateRef.current(appendScenarioMapItem(stateRef.current, 'ZONE', withOwnership<MapZone>(zone)));
    }, [withOwnership]);
    const handleAddBuildingClassification = useCallback((building: MapBuildingClassification) => {
        onUpdateStateRef.current(appendScenarioMapItem(stateRef.current, 'BUILDING', withOwnership<MapBuildingClassification>(building)));
    }, [withOwnership]);
    const handleUpsertBuildingClassifications = useCallback((buildings: MapBuildingClassification[]) => {
        if (buildings.length === 0) {
            return;
        }

        const currentState = stateRef.current;
        const existingBuildings = currentState.buildingClassifications ?? [];
        const nextBuildings = [...existingBuildings];
        const keyedIndexes = new Map<string, number>();

        nextBuildings.forEach((building, index) => {
            const key = getBuildingClassificationUpsertKey(building);
            if (key) {
                keyedIndexes.set(key, index);
            }
        });

        buildings.forEach((building) => {
            const ownedBuilding = withOwnership<MapBuildingClassification>({
                ...building,
                updatedAt: Date.now(),
            });
            const key = getBuildingClassificationUpsertKey(ownedBuilding);
            const existingIndex = key ? keyedIndexes.get(key) : undefined;
            const legacyKey = getLegacyBuildingClassificationUpsertKey(ownedBuilding);
            const legacyIndex = existingIndex === undefined && legacyKey
                ? keyedIndexes.get(legacyKey)
                : undefined;
            const targetIndex = existingIndex ?? legacyIndex;

            if (targetIndex === undefined) {
                if (key) {
                    keyedIndexes.set(key, nextBuildings.length);
                }
                nextBuildings.push(ownedBuilding);
                return;
            }

            if (legacyKey && key) {
                keyedIndexes.delete(legacyKey);
                keyedIndexes.set(key, targetIndex);
            }

            const existing = nextBuildings[targetIndex];
            nextBuildings[targetIndex] = {
                ...existing,
                ...ownedBuilding,
                id: existing.id,
                createdAt: existing.createdAt,
                createdByViewerId: existing.createdByViewerId,
                createdByViewerName: existing.createdByViewerName,
                isPresenterCreated: existing.isPresenterCreated,
                updatedAt: Date.now(),
            };
        });

        onUpdateStateRef.current({
            ...currentState,
            buildingClassifications: nextBuildings,
        });
    }, [withOwnership]);
    const handleAddDrawing = useCallback((drawing: MapDrawing) => {
        onUpdateStateRef.current(appendScenarioMapItem(stateRef.current, 'DRAWING', withOwnership<MapDrawing>(drawing)));
    }, [withOwnership]);
    const handleAddAnnotation = useCallback((annotation: MapAnnotation) => {
        onUpdateStateRef.current(appendScenarioMapItem(stateRef.current, 'ANNOTATION', withOwnership<MapAnnotation>(annotation)));
    }, [withOwnership]);

    return {
        engineAdapterRef,
        activeEngineAdapter,
        currentCamera,
        currentBounds,
        colorPickerOpen,
        setColorPickerOpen,
        contextMenu,
        setContextMenu,
        quickActionMenu,
        setQuickActionMenu,
        pendingLink,
        setPendingLink,
        clipboardDialog,
        hiddenFactions,
        toggleFactionVisibility,
        visibleUnits,
        visibleArrows,
        lintResultsById,
        activeSiteCategoriesSet,
        unitsById,
        arrowsWithReciprocals,
        handleCloseContextMenu,
        handleEngineReady,
        handleCameraMove,
        overlaySceneRef,
        handleCameraChange,
        handleBoundsChange,
        tileUrl,
        labelTileUrl,
        styleUrl,
        bgColor,
        showTiles,
        mapFilter,
        handleSceneItemClick,
        handleSaveLabel,
        handleDeleteContextMenuTarget,
        handleUpdateZoneColor,
        handleToggleImageLock,
        handleUpdateImageOpacity,
        handleResizeImage,
        handleEnterPendingLink,
        handleAddText,
        handleUpdateZone,
        handleUpdateArrow,
        handleUpdateImage,
        handleUpdateAnnotation,
        handleUpdateUnitPosition,
        handleUpdateUnitPositionAt,
        handleUpdateRuler,
        handleUpdateRulerAt,
        handleDeleteSelection,
        handleClipboardDialogToggleType,
        handleClipboardDialogSelectAll,
        handleClipboardDialogClearAll,
        handleClipboardDialogCancel,
        handleClipboardDialogConfirm,
        openMapContextMenu,
        openSceneContextMenu,
        handleQuickAction,
        handleCompletePendingLinkToLocation,
        handleDrop,
        handleAddUnit,
        handleAddArrow,
        handleAddRuler,
        handleAddZone,
        handleAddBuildingClassification,
        handleUpsertBuildingClassifications,
        handleAddDrawing,
        handleAddAnnotation,
        measureDistanceMeters: (from: Position, to: Position) => engineAdapterRef.current?.distance(from, to) ?? 0,
    };
}
