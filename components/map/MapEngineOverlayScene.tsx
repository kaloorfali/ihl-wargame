import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    AppSymbolStandard,
    ArrowType,
    ColorMode,
    CursorSettings,
    FactionDefinition,
    IHLSearchResult,
    LocationSettings,
    MapArrowPathMode,
    MapAnnotation,
    MapArrow,
    MapBuildingClassification,
    MapDrawing,
    MapOverlay,
    MapRuler,
    MapTheme,
    MapUnit,
    MapZone,
    ParticipantCursor,
    ParticipantLocation,
    PointerState,
    Position,
    ProtectedSite,
    ProtectedSiteCategory,
    Selection,
    TempShape,
    ToolMode,
    UnitDefinition,
    ViewerAnnotation,
} from '../../types';
import { MapEngineAdapter } from '../../services/map/contracts';
import { getTrianglePoints } from '../../utils/geometry';
import { createCustomIcon, getFactionColor } from '../../utils/mapUtils';
import { resolvePenColor } from '../../utils/penColor';
import { escapeHtml, sanitizeColor } from '../../utils/sanitize';
import {
    generateGroundCirclePolygon,
    generateOverlayHexGridPolygons,
    generateOverlayRectGridLines,
} from '../../utils/mapOverlayGeometry';
import {
    getGeoBoundsCenter,
    latitudeDegreesToMeters,
    metersToLatitudeDegrees,
    metersToLongitudeDegrees,
    moveGeoBounds,
    normalizeGeoBoundsTuple,
    interpolatePosition,
    longitudeDegreesToMeters,
    normalizeLongitude,
    scaleGeoBoundsTuple,
} from '../../utils/spatial';
import { getSemanticColor, transformColor } from '../../utils/accessibleColors';
import { getSelectionIds } from '../../utils/selection';
import { limitLivePresenceSubjects, shouldShowLivePresenceSubject } from '../../utils/livePresenceVisibility';
import { findKnownFactionUnitDefinition } from '../../utils/toolGuards';
import { getEffectiveUnitRangePurpose, getUnitRangeMapStyle } from '../../utils/unitRange';
import { isTemporaryMapMark, TEMPORARY_MAP_MARK_CLASS_NAME } from '../../utils/temporaryMarks';
import {
    getBuildingClassificationColor,
    getBuildingClassificationSubtitle,
    getBuildingClassificationTitle,
    isRenderableMapFeatureBuildingClassification,
} from '../../utils/buildingClassification';
import {
    MAP_ITEM_LONG_PRESS_DURATION_MS,
    beginMapItemPointerDrag,
    hasMapItemLongPressMovedPastThreshold,
    isTouchLikeMapItemPointerEvent,
    suppressMapItemPointerDragEvent,
    type MapItemPointerDragLock,
} from '../../utils/mapItemPointerDrag';
import {
    buildArrowHeadPoints,
    buildChevronPoints,
    trimPolylineEnd,
    trimPolylineStart,
    type ScreenPoint,
} from './arrowOverlayGeometry';
import { buildDirectRoutePoints, getArrowRoutePoints } from '../../services/routing';
import type { MapContextMenuTargetType } from './MapItemContextMenu';
import type { MapInteractionPreviewState, MapInteractionsProps } from './mapInteractionsTypes';
import type { MapDocumentV2, SceneGraphV2 } from '../../services/map/v2';
import { PointerVisual } from './LaserPointer';
import { useCountryFlagsLoaded } from '../../services/milsymbol/countryFlags';

interface CachedUnitVisual {
    unit: MapUnit;
    html: string;
    anchorX: number;
    anchorY: number;
    rangeMeters: number;
    rangeColor: string;
    rangeDashArray: string;
}

// A unit's icon markup does not depend on its position, so timeline playback
// (which only moves units) can reuse the previous visual instead of rebuilding
// icon HTML for every unit on every frame.
const unitVisualSourceEqual = (left: MapUnit, right: MapUnit): boolean => {
    if (left === right) return true;
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    const leftRecord = left as unknown as Record<string, unknown>;
    const rightRecord = right as unknown as Record<string, unknown>;
    for (const key of leftKeys) {
        if (key === 'position') continue;
        if (leftRecord[key] !== rightRecord[key]) return false;
    }
    return true;
};

interface MapEngineOverlaySceneProps {
    /** Receives the scene element, so a pan can move the whole overlay at once. */
    rootRef?: React.MutableRefObject<HTMLDivElement | null>;
    adapter: MapEngineAdapter | null;
    documentV2: MapDocumentV2;
    sceneGraphV2: SceneGraphV2;
    state: { units: MapUnit[]; arrows: MapArrow[]; annotations: MapAnnotation[]; rulers: MapRuler[]; drawings: MapDrawing[]; mapImages: MapOverlay[]; zones: MapZone[]; buildingClassifications?: MapBuildingClassification[] };
    toolMode: ToolMode;
    selection: Selection;
    tempShapes: TempShape[];
    lintResults: IHLSearchResult[];
    protectedSites: ProtectedSite[];
    activeSiteCategoriesSet: Set<ProtectedSiteCategory>;
    visibleArrows: MapArrow[];
    visibleUnits: MapUnit[];
    unitsById: Map<string, MapUnit>;
    symbolSize: number;
    arrowThickness: number;
    showLabels: boolean;
    showUnitLabels: boolean;
    showStatus?: boolean;
    symbolStandard: AppSymbolStandard;
    colorMode: ColorMode;
    mapTheme: MapTheme;
    gridType: 'RECT' | 'HEX';
    gridSize: number;
    showGrid: boolean;
    factions: FactionDefinition[];
    unitDefinitions: UnitDefinition[];
    pendingLink: { sourceUnitId: string; arrowType: ArrowType; pathMode?: MapArrowPathMode } | null;
    laserPointer?: PointerState | null;
    participantCursors: ParticipantCursor[];
    cursorSettings?: CursorSettings;
    participantLocations?: ParticipantLocation[];
    locationSettings?: LocationSettings;
    myUserId?: string;
    myTeamId?: string;
    viewerAnnotations: ViewerAnnotation[];
    viewerId?: string;
    isPresenting?: boolean;
    isPresenter?: boolean;
    forcedView?: boolean;
    onAnnotationRemove?: (annotationId: string) => void;
    onAnnotationAnswer?: (annotationId: string, message: string) => void;
    onAnnotationAnswerRemove?: (annotationId: string, answerId: string) => void;
    canAnswerQuestion?: (annotation: ViewerAnnotation) => boolean;
    interactionProps: MapInteractionsProps;
    previewState: MapInteractionPreviewState;
    measureDistanceMeters: (from: Position, to: Position) => number;
    onItemClick: (
        type: Exclude<MapContextMenuTargetType, 'MAP'>,
        id: string,
        originalEvent: MouseEvent,
    ) => void;
    onOpenItemContextMenu: (x: number, y: number, type: Exclude<MapContextMenuTargetType, 'MAP'>, id: string, position?: Position) => void;
    onUpdateZone: (zone: MapZone) => void;
    onUpdateArrow: (id: string, updates: Partial<MapArrow>) => void;
    onUpdateImage: (id: string, updates: Partial<MapOverlay>) => void;
    onUpdateAnnotation: (id: string, updates: Partial<MapAnnotation>) => void;
    onUpdateUnitPosition: (id: string, position: Position) => void;
    onUpdateRuler: (id: string, position: Position) => void;
    onPointerMove?: (position: Position | null) => void;
    onDeleteRuler?: (id: string) => void;
}

type DragPreviewState =
    | { kind: 'unit'; id: string; position: Position }
    | { kind: 'annotation'; id: string; position: Position }
    | { kind: 'ruler'; id: string; position: Position }
    | { kind: 'arrow-start'; id: string; position: Position }
    | { kind: 'arrow-end'; id: string; position: Position }
    | { kind: 'arrow-waypoint'; id: string; index: number; position: Position };
type ZoneDragPreviewState =
    | { id: string; kind: 'move'; position: Position }
    | { id: string; kind: 'radius'; radius: number }
    | { id: string; kind: 'rect'; width: number; height: number };
type ImageDragPreviewState =
    | { id: string; kind: 'move'; bounds: [[number, number], [number, number]] }
    | { id: string; kind: 'resize'; bounds: [[number, number], [number, number]] };
type DirectDragVisual = {
    startClientX: number;
    startClientY: number;
    elements: Array<HTMLElement | SVGElement>;
};

const POLYLINE_TYPES = new Set<TempShape['type']>(['FREEHAND', 'MEASURE']);
const IMAGE_RESIZE_GROW_SCALE = 1.15;
const IMAGE_RESIZE_SHRINK_SCALE = 1 / IMAGE_RESIZE_GROW_SCALE;
const OVERLAY_WHEEL_MIN_ZOOM = 0;
const OVERLAY_WHEEL_MAX_ZOOM = 22;
const GROUND_CIRCLE_SEGMENTS = 40;
const MAX_RENDERED_ROUTE_POINTS = 320;
const resolveOverlayWheelZoomDelta = (deltaY: number): number | null => {
    const rawDelta = -deltaY / 300;
    if (!Number.isFinite(rawDelta) || rawDelta === 0) {
        return null;
    }

    return Math.sign(rawDelta) * Math.max(0.08, Math.min(1.2, Math.abs(rawDelta)));
};
const MAP_ITEM_DRAG_TOUCH_STYLE: React.CSSProperties = {
    touchAction: 'none',
    userSelect: 'none',
    WebkitUserSelect: 'none',
    WebkitTouchCallout: 'none',
};

const formatDistanceLabel = (distanceMeters: number): string => (
    distanceMeters < 1000
        ? `${Math.round(distanceMeters)} m`
        : `${(distanceMeters / 1000).toFixed(2)} km`
);

const toPolylinePoints = (points: ScreenPoint[]): string =>
    points.map(point => `${point.x},${point.y}`).join(' ');

const getPolylineMidpoint = (points: ScreenPoint[]): ScreenPoint => {
    if (points.length === 0) return { x: 0, y: 0 };
    if (points.length === 1) return points[0];
    const distances: number[] = [];
    let totalDistance = 0;
    for (let index = 1; index < points.length; index += 1) {
        const dx = points[index].x - points[index - 1].x;
        const dy = points[index].y - points[index - 1].y;
        const distance = Math.hypot(dx, dy);
        distances.push(distance);
        totalDistance += distance;
    }
    if (totalDistance <= 0) return points[Math.floor(points.length / 2)];
    let remaining = totalDistance / 2;
    for (let index = 1; index < points.length; index += 1) {
        const segmentDistance = distances[index - 1];
        if (remaining <= segmentDistance) {
            const ratio = segmentDistance > 0 ? remaining / segmentDistance : 0;
            return {
                x: points[index - 1].x + (points[index].x - points[index - 1].x) * ratio,
                y: points[index - 1].y + (points[index].y - points[index - 1].y) * ratio,
            };
        }
        remaining -= segmentDistance;
    }
    return points[points.length - 1];
};

const getPolylineLength = (points: ScreenPoint[]): number => {
    let total = 0;
    for (let index = 1; index < points.length; index += 1) {
        total += Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y);
    }
    return total;
};

const trimRouteScreenPoints = (
    points: ScreenPoint[],
    options: { sourceAttached: boolean; targetAttached: boolean; symbolSize: number; strokeWidth: number },
): ScreenPoint[] => {
    if (points.length < 2) return points;
    const padding = 5;
    const trimAmount = (options.symbolSize / 2) + padding + options.strokeWidth;
    const trimStart = options.sourceAttached ? trimAmount : 0;
    const trimEnd = options.targetAttached ? trimAmount : 0;
    if (trimStart + trimEnd === 0) return points;
    // Match the previous behaviour of leaving very short arrows untrimmed.
    if (getPolylineLength(points) <= trimStart + trimEnd + 1) return points;

    let nextPoints = points;
    if (trimStart > 0) nextPoints = trimPolylineStart(nextPoints, trimStart);
    if (trimEnd > 0) nextPoints = trimPolylineEnd(nextPoints, trimEnd);
    return nextPoints;
};

const getUnitAnchor = (icon: ReturnType<typeof createCustomIcon>): [number, number] => {
    const anchor = icon.options?.iconAnchor;
    if (Array.isArray(anchor)) {
        return [anchor[0] ?? 0, anchor[1] ?? 0];
    }
    return [0, 0];
};

const toSvgPath = (points: ScreenPoint[]): string =>
    points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');

const toClosedSvgPath = (points: ScreenPoint[]): string => `${toSvgPath(points)} Z`;

// In pitched 3D views, positions behind the camera project to absurd screen
// coordinates. Dropping them clips ground shapes near the camera instead of
// letting a single bad vertex slingshot the geometry across the screen. The
// bound is generous so legitimately off-screen vertices still shape the
// visible part of large polygons correctly.
const createUsableScreenPointFilter = (sceneRect: DOMRect | null) => {
    const limit = Math.max(sceneRect?.width ?? 0, sceneRect?.height ?? 0, 512) * 8;
    return (point: ScreenPoint | null | undefined): point is ScreenPoint => Boolean(
        point
        && Number.isFinite(point.x)
        && Number.isFinite(point.y)
        && Math.abs(point.x) <= limit
        && Math.abs(point.y) <= limit
    );
};
type UsableScreenPointFilter = ReturnType<typeof createUsableScreenPointFilter>;

const projectGroundCirclePath = (
    center: Position,
    radiusMeters: number | null | undefined,
    project: (position: Position) => ScreenPoint | null,
    isUsable: UsableScreenPointFilter,
): string | null => {
    if (typeof radiusMeters !== 'number' || !Number.isFinite(radiusMeters) || radiusMeters <= 0) {
        return null;
    }

    const points = generateGroundCirclePolygon(center, radiusMeters, GROUND_CIRCLE_SEGMENTS)
        .map(project)
        .filter(isUsable);

    return points.length >= 3 ? toClosedSvgPath(points) : null;
};

// Sample polygon edges so straight ground edges stay glued to the ground in
// pitched 3D views (and can be partially clipped near the camera).
const POLYGON_EDGE_SAMPLES = 8;

const buildPolygonPerimeterPositions = (vertices: Position[]): Position[] => {
    const perimeter: Position[] = [];
    for (let index = 0; index < vertices.length; index += 1) {
        const from = vertices[index];
        const to = vertices[(index + 1) % vertices.length];
        for (let step = 0; step < POLYGON_EDGE_SAMPLES; step += 1) {
            const ratio = step / POLYGON_EDGE_SAMPLES;
            perimeter.push({
                lat: from.lat + (to.lat - from.lat) * ratio,
                lng: from.lng + (to.lng - from.lng) * ratio,
            });
        }
    }
    return perimeter;
};

const projectGroundPolygonPath = (
    vertices: Position[],
    project: (position: Position) => ScreenPoint | null,
    isUsable: UsableScreenPointFilter,
): string | null => {
    const points = buildPolygonPerimeterPositions(vertices)
        .map(project)
        .filter(isUsable);

    return points.length >= 3 ? toClosedSvgPath(points) : null;
};

// Subdivide sparse routes so arrows follow the ground and clip cleanly when an
// endpoint projects behind the camera in 3D.
const ARROW_MIN_DISPLAY_POINTS = 33;

const densifyRoutePositionsForDisplay = (positions: Position[]): Position[] => {
    if (positions.length < 2 || positions.length >= ARROW_MIN_DISPLAY_POINTS) {
        return positions;
    }

    const perSegment = Math.ceil((ARROW_MIN_DISPLAY_POINTS - 1) / (positions.length - 1));
    if (perSegment <= 1) {
        return positions;
    }

    const densified: Position[] = [positions[0]];
    for (let index = 1; index < positions.length; index += 1) {
        for (let step = 1; step <= perSegment; step += 1) {
            densified.push(interpolatePosition(positions[index - 1], positions[index], step / perSegment));
        }
    }
    return densified;
};

const sampleRoutePositionsForDisplay = (positions: Position[]): Position[] => {
    if (positions.length <= MAX_RENDERED_ROUTE_POINTS) {
        return positions;
    }

    const sampled: Position[] = [];
    const step = (positions.length - 1) / (MAX_RENDERED_ROUTE_POINTS - 1);
    let lastIndex = -1;

    for (let index = 0; index < MAX_RENDERED_ROUTE_POINTS; index += 1) {
        const sourceIndex = index === MAX_RENDERED_ROUTE_POINTS - 1
            ? positions.length - 1
            : Math.round(index * step);
        if (sourceIndex !== lastIndex) {
            sampled.push(positions[sourceIndex]);
            lastIndex = sourceIndex;
        }
    }

    return sampled;
};

const MapEngineOverlayScene: React.FC<MapEngineOverlaySceneProps> = ({
    rootRef,
    adapter,
    documentV2,
    sceneGraphV2,
    state,
    selection,
    tempShapes,
    lintResults,
    protectedSites,
    activeSiteCategoriesSet,
    visibleArrows,
    visibleUnits,
    unitsById,
    symbolSize,
    arrowThickness,
    showLabels,
    showUnitLabels,
    showStatus,
    symbolStandard,
    colorMode,
    mapTheme,
    gridType,
    gridSize,
    showGrid,
    factions,
    unitDefinitions,
    pendingLink,
    laserPointer,
    participantCursors,
    cursorSettings,
    participantLocations = [],
    locationSettings,
    myUserId,
    myTeamId,
    viewerAnnotations,
    viewerId,
    isPresenting,
    isPresenter,
    forcedView,
    onAnnotationRemove,
    onAnnotationAnswer,
    onAnnotationAnswerRemove,
    canAnswerQuestion,
    interactionProps,
    previewState,
    measureDistanceMeters,
    onItemClick,
    onOpenItemContextMenu,
    onUpdateZone,
    onUpdateArrow,
    onUpdateImage,
    onUpdateAnnotation,
    onUpdateUnitPosition,
    onUpdateRuler,
    onPointerMove,
    onDeleteRuler,
}) => {
    const sceneRef = useRef<HTMLDivElement | null>(null);
    const setSceneElement = useCallback((element: HTMLDivElement | null) => {
        sceneRef.current = element;
        if (rootRef) {
            rootRef.current = element;
        }
    }, [rootRef]);
    const [sceneRect, setSceneRect] = useState<DOMRect | null>(null);
    const [dragPreview, setDragPreviewState] = useState<DragPreviewState | null>(null);
    const [zoneDragPreview, setZoneDragPreview] = useState<ZoneDragPreviewState | null>(null);
    const [imageDragPreview, setImageDragPreviewState] = useState<ImageDragPreviewState | null>(null);
    const [activeViewerAnnotationId, setActiveViewerAnnotationId] = useState<string | null>(null);
    const [answerDraft, setAnswerDraft] = useState('');
    const dragPreviewRef = useRef<DragPreviewState | null>(null);
    const imageDragPreviewRef = useRef<ImageDragPreviewState | null>(null);
    const dragLockRef = useRef<MapItemPointerDragLock | null>(null);
    // The preview that a drag began with. While it is still the current one nothing has moved,
    // and a plain click must not become a change to undo.
    const dragStartPreviewRef = useRef<unknown>(null);
    /** From the middle of the item to where it was grabbed, so that it does not jump when it is let go. */
    const grabOffsetRef = useRef({ x: 0, y: 0 });
    const directDragVisualRef = useRef<DirectDragVisual | null>(null);
    const unitLongPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const unitLongPressCleanupRef = useRef<(() => void) | null>(null);
    const setDragPreview = useCallback((nextPreview: DragPreviewState | null) => {
        dragPreviewRef.current = nextPreview;
        setDragPreviewState(nextPreview);
    }, []);
    const setImageDragPreview = useCallback((nextPreview: ImageDragPreviewState | null) => {
        imageDragPreviewRef.current = nextPreview;
        setImageDragPreviewState(nextPreview);
    }, []);
    const clearDirectDragVisual = useCallback(() => {
        const visual = directDragVisualRef.current;
        directDragVisualRef.current = null;
        visual?.elements.forEach((element) => {
            element.style.translate = '';
            element.style.willChange = '';
        });
    }, []);
    const updateDirectDragVisual = useCallback((clientX: number, clientY: number) => {
        const visual = directDragVisualRef.current;
        if (!visual) {
            return false;
        }
        const translate = `${clientX - visual.startClientX}px ${clientY - visual.startClientY}px`;
        visual.elements.forEach((element) => {
            element.style.translate = translate;
        });
        return true;
    }, []);
    const releaseDragLock = useCallback(() => {
        dragLockRef.current?.release();
        dragLockRef.current = null;
    }, []);
    const clearUnitLongPress = useCallback(() => {
        if (unitLongPressTimerRef.current) {
            clearTimeout(unitLongPressTimerRef.current);
            unitLongPressTimerRef.current = null;
        }
        unitLongPressCleanupRef.current?.();
        unitLongPressCleanupRef.current = null;
    }, []);
    const selectedUnitIds = useMemo(() => getSelectionIds(selection, 'UNIT'), [selection]);
    const selectedArrowIds = useMemo(() => getSelectionIds(selection, 'ARROW'), [selection]);
    const selectedZoneIds = useMemo(() => getSelectionIds(selection, 'ZONE'), [selection]);
    const selectedBuildingIds = useMemo(() => getSelectionIds(selection, 'BUILDING'), [selection]);
    const selectedRulerIds = useMemo(() => getSelectionIds(selection, 'RULER'), [selection]);
    const selectedImageIds = useMemo(() => getSelectionIds(selection, 'IMAGE'), [selection]);
    const selectedDrawingIds = useMemo(() => getSelectionIds(selection, 'DRAWING'), [selection]);
    const selectedAnnotationIds = useMemo(() => getSelectionIds(selection, 'ANNOTATION'), [selection]);
    const selectedUnitIdSet = useMemo(() => new Set(selectedUnitIds), [selectedUnitIds]);
    const selectedArrowIdSet = useMemo(() => new Set(selectedArrowIds), [selectedArrowIds]);
    const selectedZoneIdSet = useMemo(() => new Set(selectedZoneIds), [selectedZoneIds]);
    const selectedBuildingIdSet = useMemo(() => new Set(selectedBuildingIds), [selectedBuildingIds]);
    const selectedRulerIdSet = useMemo(() => new Set(selectedRulerIds), [selectedRulerIds]);
    const selectedImageIdSet = useMemo(() => new Set(selectedImageIds), [selectedImageIds]);
    const selectedDrawingIdSet = useMemo(() => new Set(selectedDrawingIds), [selectedDrawingIds]);
    const selectedAnnotationIdSet = useMemo(() => new Set(selectedAnnotationIds), [selectedAnnotationIds]);
    const allSceneUnits = useMemo(() => (
        sceneGraphV2.nodesByKind.UNIT.length > 0
            ? sceneGraphV2.collections.UNIT
            : state.units
    ), [sceneGraphV2.collections.UNIT, sceneGraphV2.nodesByKind.UNIT.length, state.units]);
    const allSceneUnitsById = useMemo(
        () => new Map(allSceneUnits.map((unit) => [unit.id, unit])),
        [allSceneUnits],
    );
    const visibleSceneUnits = useMemo(() => (
        sceneGraphV2.nodesByKind.UNIT.length > 0
            ? sceneGraphV2.nodesByKind.UNIT.filter((node) => node.visible).map((node) => node.data)
            : visibleUnits
    ), [sceneGraphV2.nodesByKind.UNIT, visibleUnits]);
    const visibleSceneArrows = useMemo(() => (
        sceneGraphV2.nodesByKind.ARROW.length > 0
            ? sceneGraphV2.nodesByKind.ARROW.filter((node) => node.visible).map((node) => node.data)
            : visibleArrows
    ), [sceneGraphV2.nodesByKind.ARROW, visibleArrows]);
    const annotationsForScene = useMemo(() => (
        sceneGraphV2.nodesByKind.ANNOTATION.length > 0
            ? sceneGraphV2.collections.ANNOTATION
            : state.annotations
    ), [sceneGraphV2.collections.ANNOTATION, sceneGraphV2.nodesByKind.ANNOTATION.length, state.annotations]);
    const imagesForScene = useMemo(() => (
        sceneGraphV2.nodesByKind.IMAGE.length > 0
            ? sceneGraphV2.collections.IMAGE
            : state.mapImages
    ), [sceneGraphV2.collections.IMAGE, sceneGraphV2.nodesByKind.IMAGE.length, state.mapImages]);
    const rulersForScene = useMemo(() => (
        sceneGraphV2.nodesByKind.RULER.length > 0
            ? sceneGraphV2.collections.RULER
            : state.rulers
    ), [sceneGraphV2.collections.RULER, sceneGraphV2.nodesByKind.RULER.length, state.rulers]);
    const drawingsForScene = useMemo(() => (
        sceneGraphV2.nodesByKind.DRAWING.length > 0
            ? sceneGraphV2.collections.DRAWING
            : state.drawings
    ), [sceneGraphV2.collections.DRAWING, sceneGraphV2.nodesByKind.DRAWING.length, state.drawings]);
    const zonesForScene = useMemo(() => (
        sceneGraphV2.nodesByKind.ZONE.length > 0
            ? sceneGraphV2.collections.ZONE
            : state.zones
    ), [sceneGraphV2.collections.ZONE, sceneGraphV2.nodesByKind.ZONE.length, state.zones]);
    const buildingsForScene = useMemo(() => (
        (sceneGraphV2.nodesByKind.BUILDING.length > 0
            ? sceneGraphV2.collections.BUILDING
            : state.buildingClassifications ?? [])
            .filter((building) => (
                building.source === 'MANUAL'
                || !building.sourceFeatureId
                || isRenderableMapFeatureBuildingClassification(building)
            ))
    ), [sceneGraphV2.collections.BUILDING, sceneGraphV2.nodesByKind.BUILDING.length, state.buildingClassifications]);
    const buildingsById = useMemo(
        () => new Map((state.buildingClassifications ?? []).map((building) => [building.id, building])),
        [state.buildingClassifications]
    );
    const zonesById = useMemo(
        () => new Map(zonesForScene.map((zone) => [zone.id, zone])),
        [zonesForScene]
    );
    const annotationsById = useMemo(
        () => new Map(annotationsForScene.map((annotation) => [annotation.id, annotation])),
        [annotationsForScene]
    );

    useEffect(() => {
        const updateRect = () => {
            // The parent never moves, while the scene itself is translated during a pan.
            const frame = sceneRef.current?.parentElement ?? sceneRef.current;
            setSceneRect(frame?.getBoundingClientRect() ?? null);
        };

        updateRect();

        const resizeObserver = typeof ResizeObserver !== 'undefined' && sceneRef.current
            ? new ResizeObserver(updateRect)
            : null;
        if (resizeObserver && sceneRef.current) {
            resizeObserver.observe(sceneRef.current);
        }
        window.addEventListener('resize', updateRect);

        return () => {
            resizeObserver?.disconnect();
            window.removeEventListener('resize', updateRect);
        };
    }, []);

    useEffect(() => () => {
        releaseDragLock();
        clearDirectDragVisual();
    }, [clearDirectDragVisual, releaseDragLock]);
    useEffect(() => clearUnitLongPress, [clearUnitLongPress]);

    // Reading an element's position is slow when it is done for every point of
    // every item, so it is read once per render.
    const renderProjectorRef = useRef<((position: Position) => ScreenPoint | null) | null>(null);
    renderProjectorRef.current = null;

    const project = useMemo(() => {
        // Adapter projection changes with the map camera even when the adapter object is stable.
        // Keep this callback camera-keyed so memoized overlay markers stay anchored during pan/zoom.
        const cameraIsProjectable = Number.isFinite(documentV2.camera.center.lat)
            && Number.isFinite(documentV2.camera.center.lng)
            && Number.isFinite(documentV2.camera.zoom)
            && Number.isFinite(documentV2.camera.bearing ?? 0)
            && Number.isFinite(documentV2.camera.pitch ?? 0);

        if (!adapter || !sceneRect || !cameraIsProjectable) {
            return null;
        }

        const createProjector = () => {
            const scene = sceneRef.current;
            const { left, top, width } = scene?.getBoundingClientRect() ?? sceneRect;
            // The scene itself is stretched for a moment while the map zooms.
            const scale = scene?.offsetWidth && width ? width / scene.offsetWidth : 1;
            const toScreen = adapter.createProjector?.() ?? adapter.worldToScreen.bind(adapter);
            return (position: Position): ScreenPoint | null => {
                const screen = toScreen(position);
                return screen && { x: (screen.x - left) / scale, y: (screen.y - top) / scale };
            };
        };

        return (position: Position): ScreenPoint | null => {
            renderProjectorRef.current ??= createProjector();
            return renderProjectorRef.current(position);
        };
    }, [
        adapter,
        documentV2.camera.bearing,
        documentV2.camera.center.lat,
        documentV2.camera.center.lng,
        documentV2.camera.pitch,
        documentV2.camera.zoom,
        sceneRect,
    ]);

    const usableScreenPoint = useMemo(() => createUsableScreenPointFilter(sceneRect), [sceneRect]);

    const unproject = useCallback((clientX: number, clientY: number): Position | null => {
        if (!adapter) {
            return null;
        }
        return adapter.screenToWorld(clientX, clientY);
    }, [adapter]);

    const handleOverlayPointerMoveCapture = useCallback((event: React.PointerEvent) => {
        if (!onPointerMove) {
            return;
        }
        onPointerMove(unproject(event.clientX, event.clientY));
    }, [onPointerMove, unproject]);

    useEffect(() => {
        if (!dragPreview) {
            return;
        }

        const handlePointerMove = (event: PointerEvent) => {
            if (!suppressMapItemPointerDragEvent(event, dragLockRef.current)) {
                return;
            }

            const nextPosition = unproject(
                event.clientX - grabOffsetRef.current.x,
                event.clientY - grabOffsetRef.current.y,
            );
            if (!nextPosition) {
                return;
            }

            const current = dragPreviewRef.current;
            if (!current) {
                return;
            }
            const nextPreview = { ...current, position: nextPosition };
            dragPreviewRef.current = nextPreview;
            if (
                (current.kind === 'unit' || current.kind === 'annotation')
                && updateDirectDragVisual(event.clientX, event.clientY)
            ) {
                return;
            }
            setDragPreview(nextPreview);
        };

        const handlePointerUp = (event: PointerEvent) => {
            if (!suppressMapItemPointerDragEvent(event, dragLockRef.current)) {
                return;
            }

            const current = dragPreviewRef.current;
            if (!current) {
                clearDirectDragVisual();
                releaseDragLock();
                return;
            }

            if (current === dragStartPreviewRef.current) {
                // A click.
            } else if (current.kind === 'unit') {
                onUpdateUnitPosition(current.id, current.position);
            } else if (current.kind === 'annotation') {
                onUpdateAnnotation(current.id, { position: current.position });
            } else if (current.kind === 'ruler') {
                onUpdateRuler(current.id, current.position);
            } else if (current.kind === 'arrow-start') {
                onUpdateArrow(current.id, { from: current.position });
            } else if (current.kind === 'arrow-end') {
                onUpdateArrow(current.id, { to: current.position });
            } else if (current.kind === 'arrow-waypoint') {
                const arrow = visibleSceneArrows.find(item => item.id === current.id);
                const routeWaypoints = [...(arrow?.routeWaypoints ?? [])];
                routeWaypoints[current.index] = current.position;
                onUpdateArrow(current.id, { routeWaypoints });
            }

            setDragPreview(null);
            clearDirectDragVisual();
            releaseDragLock();
        };

        window.addEventListener('pointermove', handlePointerMove, { passive: false });
        window.addEventListener('pointerup', handlePointerUp);
        window.addEventListener('pointercancel', handlePointerUp);

        return () => {
            window.removeEventListener('pointermove', handlePointerMove);
            window.removeEventListener('pointerup', handlePointerUp);
            window.removeEventListener('pointercancel', handlePointerUp);
        };
    }, [clearDirectDragVisual, dragPreview, onUpdateAnnotation, onUpdateArrow, onUpdateRuler, onUpdateUnitPosition, releaseDragLock, setDragPreview, unproject, updateDirectDragVisual, visibleSceneArrows]);

    useEffect(() => {
        if (!zoneDragPreview) {
            return;
        }

        const handlePointerMove = (event: PointerEvent) => {
            if (!suppressMapItemPointerDragEvent(event, dragLockRef.current)) {
                return;
            }

            const nextPosition = unproject(event.clientX, event.clientY);
            const zone = zonesForScene.find((item) => item.id === zoneDragPreview.id);
            if (!nextPosition || !zone) {
                return;
            }

            if (zoneDragPreview.kind === 'move') {
                setZoneDragPreview({ ...zoneDragPreview, position: nextPosition });
                return;
            }

            if (zoneDragPreview.kind === 'radius') {
                setZoneDragPreview({
                    ...zoneDragPreview,
                    radius: Math.max(1, adapter?.distance(zone.position, nextPosition) ?? zone.radius ?? 1),
                });
                return;
            }

            setZoneDragPreview({
                ...zoneDragPreview,
                width: Math.max(1, longitudeDegreesToMeters(
                    Math.abs(normalizeLongitude(nextPosition.lng - zone.position.lng)),
                    zone.position.lat,
                ) * 2),
                height: Math.max(1, latitudeDegreesToMeters(Math.abs(nextPosition.lat - zone.position.lat)) * 2),
            });
        };

        const handlePointerUp = (event: PointerEvent) => {
            if (!suppressMapItemPointerDragEvent(event, dragLockRef.current)) {
                return;
            }

            const zone = zonesForScene.find((item) => item.id === zoneDragPreview.id);
            if (!zone) {
                setZoneDragPreview(null);
                releaseDragLock();
                return;
            }

            if (zoneDragPreview === dragStartPreviewRef.current) {
                // A click.
            } else if (zoneDragPreview.kind === 'move') {
                onUpdateZone({ ...zone, position: zoneDragPreview.position });
            } else if (zoneDragPreview.kind === 'radius') {
                onUpdateZone({ ...zone, radius: zoneDragPreview.radius });
            } else {
                onUpdateZone({ ...zone, width: zoneDragPreview.width, height: zoneDragPreview.height });
            }

            setZoneDragPreview(null);
            releaseDragLock();
        };

        window.addEventListener('pointermove', handlePointerMove, { passive: false });
        window.addEventListener('pointerup', handlePointerUp);
        window.addEventListener('pointercancel', handlePointerUp);

        return () => {
            window.removeEventListener('pointermove', handlePointerMove);
            window.removeEventListener('pointerup', handlePointerUp);
            window.removeEventListener('pointercancel', handlePointerUp);
        };
    }, [adapter, onUpdateZone, releaseDragLock, unproject, zoneDragPreview, zonesForScene]);

    useEffect(() => {
        if (!imageDragPreview) {
            return;
        }

        const handlePointerMove = (event: PointerEvent) => {
            if (!suppressMapItemPointerDragEvent(event, dragLockRef.current)) {
                return;
            }

            const nextPosition = unproject(event.clientX, event.clientY);
            if (!nextPosition) {
                return;
            }

            const current = imageDragPreviewRef.current;
            if (!current) {
                return;
            }

            const sourceBounds = normalizeGeoBoundsTuple(current.bounds);

            if (current.kind === 'move') {
                const center = getGeoBoundsCenter(sourceBounds);
                setImageDragPreview({
                    ...current,
                    bounds: moveGeoBounds(
                        sourceBounds,
                        nextPosition.lat - center.lat,
                        nextPosition.lng - center.lng,
                    ),
                });
                return;
            }

            const southWestLat = sourceBounds[0][0];
            const southWestLng = sourceBounds[0][1];
            const northEastLat = Math.max(nextPosition.lat, southWestLat + 1e-6);
            const northEastLng = Math.max(
                Math.min(180, southWestLng + normalizeLongitude(nextPosition.lng - southWestLng)),
                southWestLng + 1e-6,
            );

            setImageDragPreview({
                ...current,
                bounds: normalizeGeoBoundsTuple([
                    [southWestLat, southWestLng],
                    [northEastLat, northEastLng],
                ]),
            });
        };

        const handlePointerUp = (event: PointerEvent) => {
            if (!suppressMapItemPointerDragEvent(event, dragLockRef.current)) {
                return;
            }

            const current = imageDragPreviewRef.current;
            if (!current) {
                releaseDragLock();
                return;
            }

            if (current !== dragStartPreviewRef.current) {
                onUpdateImage(current.id, { bounds: normalizeGeoBoundsTuple(current.bounds) });
            }
            setImageDragPreview(null);
            releaseDragLock();
        };

        window.addEventListener('pointermove', handlePointerMove, { passive: false });
        window.addEventListener('pointerup', handlePointerUp);
        window.addEventListener('pointercancel', handlePointerUp);

        return () => {
            window.removeEventListener('pointermove', handlePointerMove);
            window.removeEventListener('pointerup', handlePointerUp);
            window.removeEventListener('pointercancel', handlePointerUp);
        };
    }, [imageDragPreview, onUpdateImage, releaseDragLock, setImageDragPreview, unproject]);

    const beginDrag = useCallback((
        event: React.PointerEvent,
        nextPreview: DragPreviewState,
    ) => {
        if (forcedView) {
            return;
        }
        releaseDragLock();
        clearDirectDragVisual();
        const lock = beginMapItemPointerDrag(event);
        if (!lock) {
            return;
        }
        dragLockRef.current = lock;
        const currentTarget = event.currentTarget;
        const directElements = nextPreview.kind === 'unit'
            ? Array.from(sceneRef.current?.querySelectorAll<HTMLElement | SVGElement>('[data-drag-unit-id]') ?? [])
                .filter((element) => element.getAttribute('data-drag-unit-id') === nextPreview.id)
            : nextPreview.kind === 'annotation' && currentTarget instanceof HTMLElement
                ? [currentTarget]
                : [];
        if (directElements.length > 0) {
            directElements.forEach((element) => {
                element.style.willChange = 'translate';
            });
            directDragVisualRef.current = {
                startClientX: event.clientX,
                startClientY: event.clientY,
                elements: directElements,
            };
        }
        const middle = adapter?.worldToScreen(nextPreview.position);
        grabOffsetRef.current = middle
            ? { x: event.clientX - middle.x, y: event.clientY - middle.y }
            : { x: 0, y: 0 };
        dragStartPreviewRef.current = nextPreview;
        setDragPreview(nextPreview);
    }, [adapter, clearDirectDragVisual, forcedView, releaseDragLock, setDragPreview]);

    const startItemLongPress = useCallback((
        event: React.PointerEvent,
        type: Exclude<MapContextMenuTargetType, 'MAP'>,
        itemId: string,
        position: Position,
    ) => {
        if (forcedView || !sceneRect || !isTouchLikeMapItemPointerEvent(event)) {
            return;
        }

        clearUnitLongPress();

        const pointerId = event.pointerId;
        const startPoint = { clientX: event.clientX, clientY: event.clientY };
        const menuX = event.clientX - sceneRect.left;
        const menuY = event.clientY - sceneRect.top;

        const handlePointerMove = (moveEvent: PointerEvent) => {
            if (moveEvent.pointerId !== pointerId) {
                return;
            }

            if (hasMapItemLongPressMovedPastThreshold(startPoint, moveEvent)) {
                clearUnitLongPress();
            }
        };

        const handlePointerEnd = (endEvent: PointerEvent) => {
            if (endEvent.pointerId === pointerId) {
                clearUnitLongPress();
            }
        };

        window.addEventListener('pointermove', handlePointerMove);
        window.addEventListener('pointerup', handlePointerEnd);
        window.addEventListener('pointercancel', handlePointerEnd);
        unitLongPressCleanupRef.current = () => {
            window.removeEventListener('pointermove', handlePointerMove);
            window.removeEventListener('pointerup', handlePointerEnd);
            window.removeEventListener('pointercancel', handlePointerEnd);
        };

        unitLongPressTimerRef.current = setTimeout(() => {
            unitLongPressTimerRef.current = null;
            unitLongPressCleanupRef.current?.();
            unitLongPressCleanupRef.current = null;
            releaseDragLock();
            setDragPreview(null);
            onOpenItemContextMenu(menuX, menuY, type, itemId, position);
        }, MAP_ITEM_LONG_PRESS_DURATION_MS);
    }, [
        clearUnitLongPress,
        forcedView,
        onOpenItemContextMenu,
        releaseDragLock,
        sceneRect,
        setDragPreview,
    ]);

    const beginZoneDrag = useCallback((
        event: React.PointerEvent,
        nextPreview: ZoneDragPreviewState,
    ) => {
        if (forcedView) {
            return;
        }
        releaseDragLock();
        const lock = beginMapItemPointerDrag(event);
        if (!lock) {
            return;
        }
        dragLockRef.current = lock;
        dragStartPreviewRef.current = nextPreview;
        setZoneDragPreview(nextPreview);
    }, [forcedView, releaseDragLock]);

    const beginImageDrag = useCallback((
        event: React.PointerEvent,
        nextPreview: ImageDragPreviewState,
    ) => {
        if (forcedView) {
            return;
        }
        releaseDragLock();
        const lock = beginMapItemPointerDrag(event);
        if (!lock) {
            return;
        }
        dragLockRef.current = lock;
        dragStartPreviewRef.current = nextPreview;
        setImageDragPreview(nextPreview);
    }, [forcedView, releaseDragLock, setImageDragPreview]);

    const resizeImageByScale = useCallback((imageId: string, bounds: MapOverlay['bounds'], scale: number) => {
        if (forcedView) {
            return;
        }

        onUpdateImage(imageId, { bounds: scaleGeoBoundsTuple(bounds, scale) });
    }, [forcedView, onUpdateImage]);

    const getPreviewPosition = useCallback((kind: DragPreviewState['kind'], id: string, fallback: Position) => (
        dragPreview?.kind === kind && dragPreview.id === id ? dragPreview.position : fallback
    ), [dragPreview]);

    const getZonePreview = useCallback((zone: MapZone) => {
        if (!zoneDragPreview || zoneDragPreview.id !== zone.id) {
            return {
                position: zone.position,
                radius: zone.radius || 0,
                width: zone.width || 0,
                height: zone.height || 0,
            };
        }

        if (zoneDragPreview.kind === 'move') {
            return {
                position: zoneDragPreview.position,
                radius: zone.radius || 0,
                width: zone.width || 0,
                height: zone.height || 0,
            };
        }

        if (zoneDragPreview.kind === 'radius') {
            return {
                position: zone.position,
                radius: zoneDragPreview.radius,
                width: zone.width || 0,
                height: zone.height || 0,
            };
        }

        return {
            position: zone.position,
            radius: zone.radius || 0,
            width: zoneDragPreview.width,
            height: zoneDragPreview.height,
        };
    }, [zoneDragPreview]);

    const getImagePreviewBounds = useCallback((image: MapOverlay) => (
        imageDragPreview?.id === image.id
            ? normalizeGeoBoundsTuple(imageDragPreview.bounds)
            : normalizeGeoBoundsTuple(image.bounds)
    ), [imageDragPreview]);

    const getArrowEndpoints = useCallback((arrow: MapArrow) => {
        let start = arrow.from;
        let end = arrow.to;

        if (arrow.sourceUnitId) {
            const sourceUnit = unitsById.get(arrow.sourceUnitId);
            if (sourceUnit) {
                start = sourceUnit.position;
            }
        }
        if (arrow.targetUnitId) {
            const targetUnit = unitsById.get(arrow.targetUnitId);
            if (targetUnit) {
                end = targetUnit.position;
            }
        } else if (arrow.targetBuildingId) {
            const targetBuilding = buildingsById.get(arrow.targetBuildingId);
            if (targetBuilding) {
                end = targetBuilding.centroid;
            }
        } else if (arrow.routeTargetRef?.type === 'UNIT' && arrow.routeTargetRef.id) {
            end = unitsById.get(arrow.routeTargetRef.id)?.position ?? arrow.routeTargetRef.position ?? end;
        } else if (arrow.routeTargetRef?.type === 'BUILDING' && arrow.routeTargetRef.id) {
            end = buildingsById.get(arrow.routeTargetRef.id)?.centroid ?? arrow.routeTargetRef.position ?? end;
        } else if (arrow.routeTargetRef?.type === 'ZONE' && arrow.routeTargetRef.id) {
            end = zonesById.get(arrow.routeTargetRef.id)?.position ?? arrow.routeTargetRef.position ?? end;
        } else if (arrow.routeTargetRef?.type === 'ANNOTATION' && arrow.routeTargetRef.id) {
            end = annotationsById.get(arrow.routeTargetRef.id)?.position ?? arrow.routeTargetRef.position ?? end;
        } else if (arrow.routeTargetRef?.type === 'POINT' && arrow.routeTargetRef.position) {
            end = arrow.routeTargetRef.position;
        }

        return { start, end };
    }, [annotationsById, buildingsById, unitsById, zonesById]);

    const handleItemMouseEvent = (
        event: React.MouseEvent,
        type: Exclude<MapContextMenuTargetType, 'MAP'>,
        id: string,
    ) => {
        if (forcedView) {
            return;
        }

        event.stopPropagation();
        onItemClick(type, id, event.nativeEvent);
    };

    const handleItemContextMenu = (
        event: React.MouseEvent,
        type: Exclude<MapContextMenuTargetType, 'MAP'>,
        id: string,
        position: Position,
    ) => {
        if (forcedView || !sceneRect) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        clearUnitLongPress();
        onOpenItemContextMenu(
            event.clientX - sceneRect.left,
            event.clientY - sceneRect.top,
            type,
            id,
            position,
        );
    };

    const applyOverlayWheelZoom = useCallback((deltaY: number) => {
        if (forcedView || !adapter) {
            return;
        }

        const camera = adapter.getCamera();
        const zoomDelta = resolveOverlayWheelZoomDelta(deltaY);
        if (zoomDelta === null) {
            return;
        }

        const nextZoom = Math.max(
            OVERLAY_WHEEL_MIN_ZOOM,
            Math.min(OVERLAY_WHEEL_MAX_ZOOM, camera.zoom + zoomDelta),
        );

        adapter.setCamera({ ...camera, zoom: nextZoom }, { animate: false });
    }, [adapter, forcedView]);

    useEffect(() => {
        const scene = sceneRef.current;
        if (!scene) {
            return undefined;
        }

        const handleNativeOverlayWheel = (event: WheelEvent) => {
            if (forcedView || !adapter) {
                return;
            }

            event.preventDefault();
            event.stopImmediatePropagation();
            applyOverlayWheelZoom(event.deltaY);
        };

        scene.addEventListener('wheel', handleNativeOverlayWheel, { passive: false, capture: true });
        return () => {
            scene.removeEventListener('wheel', handleNativeOverlayWheel, { capture: true });
        };
    }, [adapter, applyOverlayWheelZoom, forcedView]);

    const countryFlagsLoaded = useCountryFlagsLoaded();

    // Reset the per-unit visual cache only when symbology settings change.
    const unitVisualCache = useMemo(
        () => new Map<string, { unit: MapUnit; selected: boolean; visual: CachedUnitVisual }>(),
        // eslint-disable-next-line react-hooks/exhaustive-deps -- deps exist to invalidate the cache
        [colorMode, countryFlagsLoaded, factions, mapTheme, showLabels, showStatus, showUnitLabels, symbolSize, symbolStandard, unitDefinitions],
    );

    const unitVisuals = useMemo(() => visibleSceneUnits.map((unit): CachedUnitVisual => {
        const isSelected = selectedUnitIdSet.has(unit.id);
        const cachedEntry = unitVisualCache.get(unit.id);
        if (cachedEntry && cachedEntry.selected === isSelected && unitVisualSourceEqual(cachedEntry.unit, unit)) {
            if (cachedEntry.unit === unit) {
                return cachedEntry.visual;
            }
            const refreshed: CachedUnitVisual = { ...cachedEntry.visual, unit };
            unitVisualCache.set(unit.id, { unit, selected: isSelected, visual: refreshed });
            return refreshed;
        }

        const definition = findKnownFactionUnitDefinition(unit.type, unit.faction, factions, unitDefinitions);
        const icon = createCustomIcon(
            unit.faction,
            unit.type,
            unitDefinitions,
            isSelected,
            symbolSize,
            false,
            false,
            showLabels,
            definition?.label || unit.type,
            showUnitLabels || !!unit.label,
            unit.label || definition?.defaultLabel || '',
            symbolStandard,
            colorMode,
            mapTheme,
            unit.status,
            showStatus,
            factions,
        );
        const [anchorX, anchorY] = getUnitAnchor(icon);
        const rangeMeters = unit.rangeMeters ?? 0;
        const rangePurpose = getEffectiveUnitRangePurpose(unit, definition);
        const rangeStyle = getUnitRangeMapStyle(
            rangePurpose,
            getFactionColor(unit.faction, factions, colorMode, mapTheme),
        );
        const rangeColor = sanitizeColor(transformColor(rangeStyle.color, colorMode));

        const visual: CachedUnitVisual = {
            unit,
            html: String(icon.options?.html ?? ''),
            anchorX,
            anchorY,
            rangeMeters,
            rangeColor,
            rangeDashArray: rangeStyle.dashArray,
        };
        unitVisualCache.set(unit.id, { unit, selected: isSelected, visual });
        return visual;
    }), [colorMode, factions, mapTheme, selectedUnitIdSet, showLabels, showStatus, showUnitLabels, symbolSize, symbolStandard, unitDefinitions, unitVisualCache, visibleSceneUnits]);

    const renderedUnits = useMemo(() => unitVisuals.map((visual) => {
        if (!project) {
            return null;
        }

        const position = getPreviewPosition('unit', visual.unit.id, visual.unit.position);
        const point = project(position);
        if (!point) {
            return null;
        }

        return {
            ...visual,
            position,
            point,
            rangePath: projectGroundCirclePath(position, visual.rangeMeters, project, usableScreenPoint),
        };
    }), [getPreviewPosition, project, unitVisuals, usableScreenPoint]);

    const renderedAnnotations = useMemo(() => annotationsForScene.map((annotation) => {
        if (!project) {
            return null;
        }

        const position = getPreviewPosition('annotation', annotation.id, annotation.position);
        const point = project(position);
        if (!point) {
            return null;
        }

        return {
            annotation,
            position,
            point,
            color: sanitizeColor(transformColor(annotation.color || '#ffffff', colorMode)),
            text: escapeHtml(annotation.text),
        };
    }), [annotationsForScene, colorMode, getPreviewPosition, project]);

    const renderedImages = useMemo(() => imagesForScene.map((image) => {
        if (!project) {
            return null;
        }

        const normalizedBounds = getImagePreviewBounds(image);
        const northWest = project({ lat: normalizedBounds[1][0], lng: normalizedBounds[0][1] });
        const southEast = project({ lat: normalizedBounds[0][0], lng: normalizedBounds[1][1] });
        if (!northWest || !southEast) {
            return null;
        }

        const left = Math.min(northWest.x, southEast.x);
        const top = Math.min(northWest.y, southEast.y);
        const width = Math.abs(southEast.x - northWest.x);
        const height = Math.abs(southEast.y - northWest.y);

        return {
            image,
            bounds: normalizedBounds,
            left,
            top,
            width,
            height,
            center: {
                x: left + width / 2,
                y: top + height / 2,
            },
            topCenter: {
                x: left + width / 2,
                y: top,
            },
            northEast: {
                x: left + width,
                y: top,
            },
        };
    }), [getImagePreviewBounds, imagesForScene, project]);

    const renderedArrows = useMemo(() => visibleSceneArrows.map((arrow) => {
        if (!project) {
            return null;
        }

        const { start, end } = getArrowEndpoints(arrow);
        const resolvedStart = getPreviewPosition('arrow-start', arrow.id, start);
        const resolvedEnd = getPreviewPosition('arrow-end', arrow.id, end);
        const previewWaypoints = (arrow.routeWaypoints ?? []).map((waypoint, index) => (
            dragPreview?.kind === 'arrow-waypoint' && dragPreview.id === arrow.id && dragPreview.index === index
                ? dragPreview.position
                : waypoint
        ));
        const isRoutedMovement = arrow.arrowType !== 'ATTACK' && arrow.pathMode === 'ROUTED';
        const routePositions = isRoutedMovement
            ? (dragPreview?.kind === 'arrow-waypoint' && dragPreview.id === arrow.id
                ? buildDirectRoutePoints(resolvedStart, resolvedEnd, previewWaypoints)
                : getArrowRoutePoints({ ...arrow, routeWaypoints: previewWaypoints }, resolvedStart, resolvedEnd))
            : buildDirectRoutePoints(resolvedStart, resolvedEnd);
        const projectedRoutePoints = sampleRoutePositionsForDisplay(densifyRoutePositionsForDisplay(routePositions))
            .map(project)
            .filter(usableScreenPoint);
        if (projectedRoutePoints.length < 2) {
            return null;
        }

        const isTimelinePreview = arrow.timelinePreview === true;
        const strokeWidth = arrow.strokeWidth || (isTimelinePreview ? Math.max(2, arrowThickness * 0.75) : arrowThickness);
        const pathPoints = trimRouteScreenPoints(projectedRoutePoints, {
            sourceAttached: Boolean(arrow.sourceUnitId),
            targetAttached: Boolean(arrow.targetUnitId || arrow.targetBuildingId),
            symbolSize,
            strokeWidth,
        });
        if (pathPoints.length < 2) {
            return null;
        }
        const startPoint = pathPoints[0];
        const endPoint = pathPoints[pathPoints.length - 1];
        const penultimatePoint = pathPoints[pathPoints.length - 2];
        const dx = endPoint.x - penultimatePoint.x;
        const dy = endPoint.y - penultimatePoint.y;
        const angle = Math.atan2(dy, dx);
        const headSize = Math.max(10, symbolSize * 0.4 + strokeWidth * 1.5);
        const showArrowHead = arrow.arrowType !== 'ATTACK' && !isRoutedMovement;
        const visiblePathPoints = showArrowHead
            ? trimPolylineEnd(pathPoints, headSize)
            : pathPoints;

        const burstPath = arrow.arrowType === 'ATTACK'
            ? projectGroundCirclePath(resolvedEnd, arrow.burstRadius, project, usableScreenPoint)
            : null;
        const labelPoint = getPolylineMidpoint(pathPoints);
        const waypointPoints = previewWaypoints
            .map((position, index) => {
                const point = project(position);
                return usableScreenPoint(point) ? { index, position, point } : null;
            })
            .filter((item): item is { index: number; position: Position; point: ScreenPoint } => item !== null);
        const insertWaypointPosition = arrow.pathMode === 'ROUTED' && previewWaypoints.length === 0
            ? routePositions[Math.floor(routePositions.length / 2)]
            : null;
        const rawInsertWaypointPoint = insertWaypointPosition ? project(insertWaypointPosition) : null;
        const insertWaypointPoint = usableScreenPoint(rawInsertWaypointPoint) ? rawInsertWaypointPoint : null;

        return {
            arrow,
            start: resolvedStart,
            end: resolvedEnd,
            startPoint,
            endPoint,
            pathPoints,
            polylinePoints: toPolylinePoints(visiblePathPoints),
            hitPolylinePoints: toPolylinePoints(pathPoints),
            stroke: transformColor(arrow.color, colorMode),
            strokeWidth,
            isAttack: arrow.arrowType === 'ATTACK',
            isRoutedMovement,
            isTimelinePreview,
            hitWidth: Math.max(20, strokeWidth * 3),
            strokeDasharray: isTimelinePreview ? '7 7' : undefined,
            strokeOpacity: isTimelinePreview ? 0.85 : 1,
            showArrowHead,
            head: buildArrowHeadPoints(endPoint, angle, headSize),
            labelPoint,
            chevrons: arrow.arrowType === 'ATTACK'
                ? buildChevronPoints(startPoint, endPoint, Math.max(9, strokeWidth * 2.2))
                : [],
            burstPath,
            waypointPoints,
            insertWaypoint: insertWaypointPosition && insertWaypointPoint
                ? { index: 0, position: insertWaypointPosition, point: insertWaypointPoint }
                : null,
        };
    }), [arrowThickness, colorMode, dragPreview, getArrowEndpoints, getPreviewPosition, project, symbolSize, usableScreenPoint, visibleSceneArrows]);

    const renderedRulers = useMemo(() => rulersForScene.map((ruler) => {
        if (!project) {
            return null;
        }

        const from = project(ruler.from);
        const toPosition = getPreviewPosition('ruler', ruler.id, ruler.to);
        const to = project(toPosition);
        if (!usableScreenPoint(from) || !usableScreenPoint(to)) {
            return null;
        }

        return {
            ruler,
            from,
            to,
            toPosition,
            label: formatDistanceLabel(measureDistanceMeters(ruler.from, toPosition)),
            labelPoint: {
                x: (from.x + to.x) / 2,
                y: (from.y + to.y) / 2,
            },
        };
    }), [getPreviewPosition, measureDistanceMeters, project, rulersForScene, usableScreenPoint]);

    const renderedDrawings = useMemo(() => drawingsForScene.map((drawing) => {
        if (!project) {
            return null;
        }

        const points = drawing.points.map(project).filter(usableScreenPoint);
        if (points.length < 2) {
            return null;
        }

        return { drawing, points };
    }), [drawingsForScene, project, usableScreenPoint]);

    const renderedTempShapes = useMemo(() => tempShapes.map((shape) => {
        if (!project || !POLYLINE_TYPES.has(shape.type)) {
            return null;
        }

        const points = shape.points.map(project).filter(usableScreenPoint);
        if (points.length < 2) {
            return null;
        }

        return { shape, points };
    }), [project, tempShapes, usableScreenPoint]);

    // Zones are drawn as ground-projected polygon paths (like unit range
    // rings) so they stay glued to the terrain in pitched 3D views instead of
    // being approximated with screen-space circles and axis-aligned rects.
    const renderedZones = useMemo(() => zonesForScene.map((zone) => {
        if (!project) {
            return null;
        }

        const preview = getZonePreview(zone);
        const rawCenter = project(preview.position);
        const center = usableScreenPoint(rawCenter) ? rawCenter : null;

        if (zone.type === 'CIRCLE') {
            const rawEdge = project({
                lat: preview.position.lat,
                lng: preview.position.lng + metersToLongitudeDegrees(preview.radius || 0, preview.position.lat),
            });
            const path = projectGroundCirclePath(preview.position, preview.radius || 0, project, usableScreenPoint);
            if (!path && !center) {
                return null;
            }

            return {
                zone,
                preview,
                kind: 'circle' as const,
                center,
                corners: [] as ScreenPoint[],
                path,
                resizeHandle: usableScreenPoint(rawEdge) ? rawEdge : null,
                labelPoint: center,
            };
        }

        if (zone.type === 'RECTANGLE') {
            const halfWidth = (preview.width || 0) / 2;
            const halfHeight = (preview.height || 0) / 2;
            const north = preview.position.lat + metersToLatitudeDegrees(halfHeight);
            const south = preview.position.lat - metersToLatitudeDegrees(halfHeight);
            const west = preview.position.lng - metersToLongitudeDegrees(halfWidth, preview.position.lat);
            const east = preview.position.lng + metersToLongitudeDegrees(halfWidth, preview.position.lat);
            const cornerPositions: Position[] = [
                { lat: north, lng: west },
                { lat: north, lng: east },
                { lat: south, lng: east },
                { lat: south, lng: west },
            ];
            const corners = cornerPositions.map(project).filter(usableScreenPoint);
            const path = projectGroundPolygonPath(cornerPositions, project, usableScreenPoint);
            if (!path && !center) {
                return null;
            }

            return {
                zone,
                preview,
                kind: 'rect' as const,
                center,
                corners,
                path,
                resizeHandle: null as ScreenPoint | null,
                labelPoint: center,
            };
        }

        const triangleVertices = getTrianglePoints(preview.position, preview.radius || 0)
            .map((point) => (Array.isArray(point) ? { lat: point[0], lng: point[1] } : point as Position));
        const path = projectGroundPolygonPath(triangleVertices, project, usableScreenPoint);
        if (!path && !center) {
            return null;
        }

        const rawTriangleHandle = triangleVertices.length > 0 ? project(triangleVertices[0]) : null;

        return {
            zone,
            preview,
            kind: 'triangle' as const,
            center,
            corners: [] as ScreenPoint[],
            path,
            resizeHandle: usableScreenPoint(rawTriangleHandle) ? rawTriangleHandle : null,
            labelPoint: center,
        };
    }), [getZonePreview, project, usableScreenPoint, zonesForScene]);

    const renderedBuildings = useMemo(() => buildingsForScene.map((building) => {
        if (!project || building.footprint.length < 3) {
            return null;
        }

        const pointSets = (building.footprints?.length ? building.footprints : [building.footprint])
            .map((footprint) => footprint.map(project).filter(usableScreenPoint))
            .filter((points) => points.length >= 3);
        const rawLabelPoint = project(building.centroid);
        const labelPoint = usableScreenPoint(rawLabelPoint) ? rawLabelPoint : null;
        if (pointSets.length === 0) {
            return null;
        }

        const color = sanitizeColor(transformColor(
            getBuildingClassificationColor(building, factions, colorMode, mapTheme),
            colorMode,
        ));

        return {
            building,
            pointSets,
            labelPoint,
            color,
            isMapFeature: building.source !== 'MANUAL' || Boolean(building.sourceFeatureId),
            title: getBuildingClassificationTitle(building, factions),
            subtitle: getBuildingClassificationSubtitle(building, factions),
        };
    }), [buildingsForScene, colorMode, factions, mapTheme, project, usableScreenPoint]);

    const renderedSelectionUnits = useMemo(() => {
        if (!project || selectedUnitIds.length === 0) {
            return [];
        }

        return selectedUnitIds
            .map((id) => allSceneUnitsById.get(id))
            .filter(Boolean)
            .map((unit) => {
                const position = getPreviewPosition('unit', (unit as MapUnit).id, (unit as MapUnit).position);
                const point = project(position);
                if (!point) {
                    return null;
                }
                return { id: (unit as MapUnit).id, point };
            })
            .filter(Boolean) as { id: string; point: ScreenPoint }[];
    }, [allSceneUnitsById, getPreviewPosition, project, selectedUnitIds]);

    const renderedPendingLink = useMemo(() => {
        if (!pendingLink || !project) {
            return null;
        }

        const sourceUnit = allSceneUnits.find((unit) => unit.id === pendingLink.sourceUnitId);
        if (!sourceUnit) {
            return null;
        }

        const point = project(sourceUnit.position);
        if (!point) {
            return null;
        }
        const previewEnd = previewState.mousePos;
        const routePoints = pendingLink.arrowType === 'MOVEMENT' && pendingLink.pathMode === 'ROUTED' && previewEnd
            ? (previewState.arrowRoutePreviewPoints && previewState.arrowRoutePreviewPoints.length >= 2
                ? previewState.arrowRoutePreviewPoints
                : buildDirectRoutePoints(sourceUnit.position, previewEnd))
            : [];
        const projectedRoutePoints = sampleRoutePositionsForDisplay(routePoints)
            .map(project)
            .filter(Boolean) as ScreenPoint[];

        return {
            point,
            color: pendingLink.arrowType === 'MOVEMENT' ? '#3b82f6' : '#ef4444',
            routePoints: projectedRoutePoints,
            routePolylinePoints: toPolylinePoints(projectedRoutePoints),
            endPoint: projectedRoutePoints.length >= 2 ? projectedRoutePoints[projectedRoutePoints.length - 1] : null,
            isRoutedMovement: pendingLink.arrowType === 'MOVEMENT' && pendingLink.pathMode === 'ROUTED',
        };
    }, [allSceneUnits, pendingLink, previewState.arrowRoutePreviewPoints, previewState.mousePos, project]);

    const renderedPointer = useMemo(() => {
        if (!laserPointer?.visible || !project) {
            return null;
        }

        const point = project(laserPointer.position);
        if (!point) {
            return null;
        }

        return { pointer: laserPointer, point };
    }, [laserPointer, project]);

    const renderedParticipantCursors = useMemo(() => {
        if (!cursorSettings?.showCursors || !project) {
            return [];
        }

        const visibleCursors = participantCursors.filter((cursor) => {
            return shouldShowLivePresenceSubject(cursor, cursorSettings.cursorVisibility, {
                myUserId,
                myTeamId,
                isPresenter,
                staleAfterMs: 3000,
            });
        });

        return limitLivePresenceSubjects(visibleCursors, cursorSettings.maxVisibleCursors, { myUserId })
            .map((cursor) => {
                const point = project(cursor.position);
                if (!point) {
                    return null;
                }
                return { cursor, point };
            })
            .filter(Boolean) as { cursor: ParticipantCursor; point: ScreenPoint }[];
    }, [cursorSettings, isPresenter, myTeamId, myUserId, participantCursors, project]);

    const renderedParticipantLocations = useMemo(() => {
        if (!locationSettings?.enabled || !project) {
            return [];
        }

        const visibleLocations = participantLocations
            .filter((location) => location.status === 'sharing' && Boolean(location.position))
            .filter((location) => shouldShowLivePresenceSubject(location, locationSettings.locationVisibility, {
                myUserId,
                myTeamId,
                isPresenter,
                includeSelf: true,
                staleAfterMs: locationSettings.staleAfterMs,
            }));

        return limitLivePresenceSubjects(visibleLocations, locationSettings.maxVisibleLocations, { myUserId })
            .map((location) => {
                if (!location.position) return null;
                const point = project(location.position);
                if (!point) return null;

                let accuracyRadiusPx = 0;
                if (locationSettings.showAccuracyRadius && typeof location.accuracyMeters === 'number' && location.accuracyMeters > 0) {
                    const edge = project({
                        lat: location.position.lat,
                        lng: location.position.lng + metersToLongitudeDegrees(location.accuracyMeters, location.position.lat),
                    });
                    accuracyRadiusPx = edge ? Math.min(240, Math.abs(edge.x - point.x)) : 0;
                }

                return { location, point, accuracyRadiusPx };
            })
            .filter(Boolean) as { location: ParticipantLocation; point: ScreenPoint; accuracyRadiusPx: number }[];
    }, [isPresenter, locationSettings, myTeamId, myUserId, participantLocations, project]);

    const renderedProtectedSites = useMemo(() => protectedSites
        .filter((site) => activeSiteCategoriesSet.has(site.category))
        .map((site) => {
            if (!project) {
                return null;
            }

            const point = project(site.location);
            if (!point) {
                return null;
            }

            return { site, point };
        })
        .filter(Boolean) as { site: ProtectedSite; point: ScreenPoint }[], [activeSiteCategoriesSet, project, protectedSites]);

    const renderedLintResults = useMemo(() => lintResults.map((result) => {
        if (!project || !result.location) {
            return null;
        }

        const point = project(result.location);
        if (!point) {
            return null;
        }

        return { result, point };
    }).filter(Boolean) as { result: IHLSearchResult; point: ScreenPoint }[], [lintResults, project]);

    const renderedViewerAnnotations = useMemo(() => viewerAnnotations.map((annotation) => {
        if (!project) {
            return null;
        }

        const point = project(annotation.position);
        if (!point) {
            return null;
        }

        return { annotation, point };
    }).filter(Boolean) as { annotation: ViewerAnnotation; point: ScreenPoint }[], [project, viewerAnnotations]);

    useEffect(() => {
        if (activeViewerAnnotationId && !viewerAnnotations.some((annotation) => annotation.id === activeViewerAnnotationId)) {
            setActiveViewerAnnotationId(null);
            setAnswerDraft('');
        }
    }, [activeViewerAnnotationId, viewerAnnotations]);

    const activeViewerAnnotation = useMemo(() => (
        renderedViewerAnnotations.find(({ annotation }) => annotation.id === activeViewerAnnotationId) ?? null
    ), [activeViewerAnnotationId, renderedViewerAnnotations]);

    const renderedGridPaths = useMemo(() => {
        if (!adapter || !project || !showGrid) {
            return [];
        }

        const bounds = adapter.getViewportBounds();
        if (gridType === 'HEX') {
            return generateOverlayHexGridPolygons(bounds, gridSize)
                .map((polygon) => polygon.map(project).filter(Boolean) as ScreenPoint[])
                .filter((polygon) => polygon.length === 6);
        }

        return generateOverlayRectGridLines(bounds, gridSize)
            .map((line) => line.map(project).filter(Boolean) as ScreenPoint[])
            .filter((line) => line.length === 2);
    }, [adapter, gridSize, gridType, project, showGrid]);

    const renderedPreviewBox = useMemo(() => {
        if (!project || !previewState.boxStart || !previewState.boxEnd) {
            return null;
        }

        const start = project(previewState.boxStart);
        const end = project(previewState.boxEnd);
        if (!start || !end) {
            return null;
        }

        const color = interactionProps.toolMode === ToolMode.CLASSIFY_BUILDING
                ? getFactionColor(
                    interactionProps.selectedFaction,
                    interactionProps.factions,
                    colorMode,
                    interactionProps.mapTheme || mapTheme,
                )
                : getSemanticColor('TOOL_BOX_SELECT', colorMode).color;

        return {
            x: Math.min(start.x, end.x),
            y: Math.min(start.y, end.y),
            width: Math.abs(end.x - start.x),
            height: Math.abs(end.y - start.y),
            color: transformColor(color, colorMode),
            fillOpacity: interactionProps.toolMode === ToolMode.CLASSIFY_BUILDING ? 0.18 : 0.2,
        };
    }, [colorMode, interactionProps.factions, interactionProps.mapTheme, interactionProps.selectedFaction, interactionProps.toolMode, mapTheme, previewState.boxEnd, previewState.boxStart, project]);

    const renderedPreviewSelection = useMemo(() => {
        if (!project || interactionProps.toolMode !== 'SELECT') {
            return [];
        }

        return previewState.dragSelectedIds
            .map((id) => allSceneUnits.find((unit) => unit.id === id))
            .filter(Boolean)
            .map((unit) => {
                const point = project((unit as MapUnit).position);
                if (!point) {
                    return null;
                }
                return { id: (unit as MapUnit).id, point };
            })
            .filter(Boolean) as { id: string; point: ScreenPoint }[];
    }, [allSceneUnits, interactionProps.toolMode, previewState.dragSelectedIds, project]);

    const renderedMeasurePreview = useMemo(() => {
        if (interactionProps.toolMode !== 'MEASURE' || !previewState.measureStart || !previewState.mousePos || !project) {
            return null;
        }

        const from = project(previewState.measureStart);
        const to = project(previewState.mousePos);
        if (!from || !to) {
            return null;
        }

        const distMeters = measureDistanceMeters(previewState.measureStart, previewState.mousePos);
        const label = distMeters < 1000
            ? `${Math.round(distMeters)} m`
            : `${(distMeters / 1000).toFixed(2)} km`;

        return {
            from,
            to,
            label,
            midX: (from.x + to.x) / 2,
            midY: (from.y + to.y) / 2,
        };
    }, [interactionProps.toolMode, measureDistanceMeters, previewState.measureStart, previewState.mousePos, project]);

    const renderedArrowPreview = useMemo(() => {
        if (interactionProps.toolMode !== 'DRAW_ARROW' || !previewState.drawStart || !previewState.mousePos || !project) {
            return null;
        }

        const isAttack = interactionProps.activeArrowType === 'ATTACK';
        const isRoutedMovement = !isAttack && interactionProps.activeArrowPathMode === 'ROUTED';
        const routePositions = isRoutedMovement && previewState.arrowRoutePreviewPoints && previewState.arrowRoutePreviewPoints.length >= 2
            ? previewState.arrowRoutePreviewPoints
            : buildDirectRoutePoints(previewState.drawStart, previewState.mousePos);
        const routePoints = sampleRoutePositionsForDisplay(routePositions)
            .map(project)
            .filter(Boolean) as ScreenPoint[];
        if (routePoints.length < 2) {
            return null;
        }
        const start = routePoints[0];
        const end = routePoints[routePoints.length - 1];

        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const angle = Math.atan2(dy, dx);
        const color = interactionProps.selectedArrowColor?.trim()
            ? interactionProps.selectedArrowColor
            : getFactionColor(
                interactionProps.selectedFaction,
                interactionProps.factions,
                interactionProps.colorMode,
                interactionProps.mapTheme || 'DARK',
            );
        const headSize = Math.max(10, (interactionProps.symbolSize * 0.5) + interactionProps.arrowThickness * 2);
        const chevronSize = Math.max(9, interactionProps.arrowThickness * 2.2);
        const visibleRoutePoints = !isAttack && !isRoutedMovement
            ? trimPolylineEnd(routePoints, headSize)
            : routePoints;

        return {
            start,
            end,
            color,
            isAttack,
            isRoutedMovement,
            polylinePoints: toPolylinePoints(visibleRoutePoints),
            head: buildArrowHeadPoints(end, angle, headSize),
            chevrons: isAttack ? buildChevronPoints(start, end, chevronSize) : [],
        };
    }, [interactionProps, previewState.arrowRoutePreviewPoints, previewState.drawStart, previewState.mousePos, project]);

    const renderedPenPreview = useMemo(() => {
        if (interactionProps.toolMode !== 'PEN' || !previewState.isPenDrawing || !project) {
            return null;
        }

        const points = previewState.penPoints.map(project).filter(Boolean) as ScreenPoint[];
        if (points.length < 2) {
            return null;
        }

        return {
            points,
            color: resolvePenColor(interactionProps.selectedPenColor),
        };
    }, [interactionProps.selectedPenColor, interactionProps.toolMode, previewState.isPenDrawing, previewState.penPoints, project]);

    const renderedUnitPreview = useMemo(() => {
        if (interactionProps.toolMode !== 'PLACE_UNIT' || !previewState.mousePos || !project) {
            return null;
        }

        const point = project(previewState.mousePos);
        if (!point) {
            return null;
        }

        const unitDefinition = findKnownFactionUnitDefinition(
            interactionProps.selectedUnitType,
            interactionProps.selectedFaction,
            interactionProps.factions,
            interactionProps.unitDefinitions,
        );
        const labelText = unitDefinition ? unitDefinition.label : interactionProps.selectedUnitType;
        const defaultLabel = unitDefinition?.defaultLabel;
        const icon = createCustomIcon(
            interactionProps.selectedFaction,
            interactionProps.selectedUnitType,
            interactionProps.unitDefinitions,
            false,
            interactionProps.symbolSize,
            true,
            false,
            interactionProps.showLabels,
            labelText,
            !!defaultLabel || interactionProps.showUnitLabels,
            defaultLabel || '',
            interactionProps.symbolStandard,
            interactionProps.colorMode,
            interactionProps.mapTheme || 'DARK',
            undefined,
            interactionProps.showStatus,
            interactionProps.factions,
        );
        const [anchorX, anchorY] = getUnitAnchor(icon);

        return {
            point,
            html: String(icon.options.html ?? ''),
            anchorX,
            anchorY,
        };
    }, [interactionProps, previewState.mousePos, project]);

    return (
        // Avoid backdrop-blur, filter and transform on items there can be many of: the browser
        // sorts everything that has one into layers in every frame. See utils/markerImage.ts.
        <div
            ref={setSceneElement}
            className="pointer-events-none absolute inset-0 z-[250] origin-top-left will-change-transform"
            data-map-document-version={documentV2.version}
            data-map-engine={documentV2.engineId}
            onPointerMoveCapture={handleOverlayPointerMoveCapture}
        >
            <svg className="absolute inset-0 h-full w-full pointer-events-none">
                {showGrid && gridType === 'RECT' && renderedGridPaths.map((line, index) => (
                    <line
                        key={`grid-line-${index}`}
                        x1={line[0].x}
                        y1={line[0].y}
                        x2={line[1].x}
                        y2={line[1].y}
                        stroke="#ffffff"
                        strokeWidth={1}
                        strokeOpacity={0.1}
                    />
                ))}

                {showGrid && gridType === 'HEX' && renderedGridPaths.map((polygon, index) => (
                    <polygon
                        key={`grid-hex-${index}`}
                        points={polygon.map((point) => `${point.x},${point.y}`).join(' ')}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth={1}
                        strokeOpacity={0.1}
                    />
                ))}

                {renderedPreviewBox && (
                    <rect
                        x={renderedPreviewBox.x}
                        y={renderedPreviewBox.y}
                        width={renderedPreviewBox.width}
                        height={renderedPreviewBox.height}
                        fill={renderedPreviewBox.color}
                        fillOpacity={renderedPreviewBox.fillOpacity}
                        stroke={renderedPreviewBox.color}
                        strokeDasharray="4 4"
                        strokeWidth={1}
                    />
                )}

                {renderedPreviewSelection.map((entry) => (
                    <circle
                        key={`drag-highlight-${entry.id}`}
                        cx={entry.point.x}
                        cy={entry.point.y}
                        r={22}
                        fill="none"
                        stroke="white"
                        strokeWidth={2}
                        strokeDasharray="4 6"
                        strokeOpacity={0.8}
                    />
                ))}

                {renderedTempShapes.map((entry) => entry && (
                    <path
                        key={entry.shape.id}
                        d={toSvgPath(entry.points)}
                        fill="none"
                        stroke={entry.shape.type === 'MEASURE'
                            ? getSemanticColor('TOOL_MEASURE', colorMode).color
                            : entry.shape.color || '#ef4444'}
                        strokeOpacity={0.8}
                        strokeWidth={3}
                        strokeDasharray={entry.shape.type === 'MEASURE' ? '8 8' : undefined}
                    />
                ))}

                {renderedPenPreview && (
                    <path
                        d={toSvgPath(renderedPenPreview.points)}
                        fill="none"
                        stroke={renderedPenPreview.color}
                        strokeWidth={3}
                        strokeOpacity={0.8}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                )}

                {renderedDrawings.map((entry) => entry && (
                    <path
                        key={entry.drawing.id}
                        d={toSvgPath(entry.points)}
                        fill="none"
                        stroke={transformColor(entry.drawing.color, colorMode)}
                        strokeWidth={3}
                        strokeOpacity={selectedDrawingIdSet.has(entry.drawing.id) ? 1 : 0.8}
                        strokeDasharray={selectedDrawingIdSet.has(entry.drawing.id) ? '10 10' : undefined}
                        className={`pointer-events-auto cursor-pointer ${isTemporaryMapMark(entry.drawing) ? TEMPORARY_MAP_MARK_CLASS_NAME : ''}`}
                        onClick={(event) => handleItemMouseEvent(event as unknown as React.MouseEvent, 'DRAWING', entry.drawing.id)}
                        onContextMenu={(event) => handleItemContextMenu(event as unknown as React.MouseEvent, 'DRAWING', entry.drawing.id, entry.drawing.points[0])}
                    />
                ))}

                {renderedZones.map((entry) => {
                    if (!entry) {
                        return null;
                    }

                    const commonProps = {
                        fill: transformColor(entry.zone.color, colorMode),
                        fillOpacity: 0.12,
                        stroke: transformColor(entry.zone.color, colorMode),
                        strokeWidth: selectedZoneIdSet.has(entry.zone.id) ? 3 : 2,
                        className: 'pointer-events-auto cursor-pointer',
                        onClick: (event: React.MouseEvent) => handleItemMouseEvent(event, 'ZONE', entry.zone.id),
                        onContextMenu: (event: React.MouseEvent) => handleItemContextMenu(event, 'ZONE', entry.zone.id, entry.preview.position),
                    };

                    return entry.path
                        ? <path key={entry.zone.id} d={entry.path} {...commonProps} />
                        : null;
                })}

                {renderedBuildings.map((entry) => {
                    if (!entry) {
                        return null;
                    }

                    const isSelected = selectedBuildingIdSet.has(entry.building.id);
                    const fillOpacity = entry.isMapFeature
                        ? isSelected ? 0.06 : 0
                        : isSelected ? 0.48 : 0.32;
                    const strokeOpacity = entry.isMapFeature && !isSelected ? 0 : 1;
                    // Building labels follow the global "Show labels" setting
                    // (on by default) so classifications like SCHOOL are
                    // visible without selecting the building.
                    const renderLabel = (showLabels || isSelected) && entry.labelPoint !== null;
                    return (
                        <g key={entry.building.id} className="pointer-events-auto cursor-pointer">
                            {entry.pointSets.map((points, index) => (
                                <polygon
                                    key={`${entry.building.id}-${index}`}
                                    points={points.map((point) => `${point.x},${point.y}`).join(' ')}
                                    fill={entry.color}
                                    fillOpacity={fillOpacity}
                                    stroke={entry.color}
                                    strokeOpacity={strokeOpacity}
                                    strokeWidth={entry.isMapFeature && !isSelected ? 10 : isSelected ? 3 : 2}
                                    strokeDasharray={entry.building.legalStatus === 'UNKNOWN' ? '6 5' : undefined}
                                    onClick={(event) => handleItemMouseEvent(event, 'BUILDING', entry.building.id)}
                                    onContextMenu={(event) => handleItemContextMenu(event, 'BUILDING', entry.building.id, entry.building.centroid)}
                                >
                                    <title>{`${entry.title} - ${entry.subtitle}`}</title>
                                </polygon>
                            ))}
                            {renderLabel && entry.labelPoint && (
                                <text
                                    x={entry.labelPoint.x}
                                    y={entry.labelPoint.y}
                                    textAnchor="middle"
                                    dominantBaseline="middle"
                                    fill="#ffffff"
                                    stroke="rgba(0,0,0,0.75)"
                                    strokeWidth={3}
                                    paintOrder="stroke"
                                    className="pointer-events-none select-none"
                                    fontSize={11}
                                    fontWeight={700}
                                >
                                    {entry.title}
                                </text>
                            )}
                        </g>
                    );
                })}

                {renderedZones.map((entry) => {
                    if (!entry || !entry.center || !selectedZoneIdSet.has(entry.zone.id) || forcedView) {
                        return null;
                    }

                    return (
                        <g key={`zone-handles-${entry.zone.id}`}>
                            <circle
                                cx={entry.center.x}
                                cy={entry.center.y}
                                r={7}
                                fill="#60a5fa"
                                fillOpacity={0.95}
                                stroke="white"
                                strokeWidth={2}
                                className="pointer-events-auto cursor-grab"
                                style={MAP_ITEM_DRAG_TOUCH_STYLE}
                                onPointerDown={(event) => beginZoneDrag(event, {
                                    id: entry.zone.id,
                                    kind: 'move',
                                    position: entry.preview.position,
                                })}
                            />
                            {entry.kind === 'rect'
                                ? entry.corners.map((point, index) => (
                                    <circle
                                        key={`zone-handle-${entry.zone.id}-${index}`}
                                        cx={point.x}
                                        cy={point.y}
                                        r={6}
                                        fill="#facc15"
                                        fillOpacity={0.95}
                                        stroke="white"
                                        strokeWidth={2}
                                        className="pointer-events-auto cursor-se-resize"
                                        style={MAP_ITEM_DRAG_TOUCH_STYLE}
                                        onPointerDown={(event) => beginZoneDrag(event, {
                                            id: entry.zone.id,
                                            kind: 'rect',
                                            width: entry.preview.width,
                                            height: entry.preview.height,
                                        })}
                                    />
                                ))
                                : entry.resizeHandle && (
                                    <circle
                                        cx={entry.resizeHandle.x}
                                        cy={entry.resizeHandle.y}
                                        r={6}
                                        fill="#facc15"
                                        fillOpacity={0.95}
                                        stroke="white"
                                        strokeWidth={2}
                                        className="pointer-events-auto cursor-se-resize"
                                        style={MAP_ITEM_DRAG_TOUCH_STYLE}
                                        onPointerDown={(event) => beginZoneDrag(event, {
                                            id: entry.zone.id,
                                            kind: 'radius',
                                            radius: entry.preview.radius,
                                        })}
                                    />
                                )}
                        </g>
                    );
                })}

                {renderedUnits.map((entry) => entry?.rangePath ? (
                    <path
                        key={`unit-range-${entry.unit.id}`}
                        d={entry.rangePath}
                        fill={entry.rangeColor}
                        fillOpacity={selectedUnitIdSet.has(entry.unit.id) ? 0.08 : 0.04}
                        stroke={entry.rangeColor}
                        strokeWidth={selectedUnitIdSet.has(entry.unit.id) ? 2 : 1.5}
                        strokeDasharray={entry.rangeDashArray}
                        strokeOpacity={selectedUnitIdSet.has(entry.unit.id) ? 0.75 : 0.45}
                        pointerEvents="none"
                        data-drag-unit-id={entry.unit.id}
                    />
                ) : null)}

                {renderedArrows.map((entry) => entry && (
                    <g key={entry.arrow.id} className={entry.isTimelinePreview ? 'pointer-events-none' : 'pointer-events-auto cursor-pointer'}>
                        {!entry.isTimelinePreview && (
                            <polyline
                                points={entry.hitPolylinePoints}
                                fill="none"
                                stroke={selectedArrowIdSet.has(entry.arrow.id) ? 'white' : 'transparent'}
                                strokeWidth={entry.hitWidth}
                                strokeOpacity={selectedArrowIdSet.has(entry.arrow.id) ? 0.16 : 0}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                pointerEvents="stroke"
                                onClick={(event) => handleItemMouseEvent(event as unknown as React.MouseEvent, 'ARROW', entry.arrow.id)}
                                onContextMenu={(event) => handleItemContextMenu(event as unknown as React.MouseEvent, 'ARROW', entry.arrow.id, entry.start)}
                            />
                        )}
                        {!entry.isAttack && (
                            <polyline
                                points={entry.polylinePoints}
                                fill="none"
                                stroke={entry.stroke}
                                strokeWidth={entry.strokeWidth}
                                strokeDasharray={entry.strokeDasharray}
                                strokeOpacity={entry.strokeOpacity}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                pointerEvents="none"
                            />
                        )}
                        {entry.isRoutedMovement && !entry.isTimelinePreview && (
                            <>
                                <circle
                                    cx={entry.startPoint.x}
                                    cy={entry.startPoint.y}
                                    r={4}
                                    fill={entry.stroke}
                                    fillOpacity={0.92}
                                    stroke="white"
                                    strokeWidth={1.5}
                                    pointerEvents="none"
                                />
                                <circle
                                    cx={entry.endPoint.x}
                                    cy={entry.endPoint.y}
                                    r={5}
                                    fill="#111827"
                                    fillOpacity={0.92}
                                    stroke={entry.stroke}
                                    strokeWidth={2}
                                    pointerEvents="none"
                                />
                            </>
                        )}
                        {entry.chevrons.map((points, index) => (
                            <polyline
                                key={`arrow-chevron-${entry.arrow.id}-${index}`}
                                points={points}
                                fill="none"
                                stroke={entry.stroke}
                                strokeWidth={Math.max(2, entry.strokeWidth * 0.8)}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                pointerEvents="none"
                            />
                        ))}
                        {entry.showArrowHead && (
                            <polygon
                                points={entry.head}
                                fill={entry.stroke}
                                fillOpacity={entry.strokeOpacity}
                                pointerEvents="none"
                            />
                        )}
                        {entry.isAttack && entry.burstPath && (
                            <path
                                d={entry.burstPath}
                                fill={entry.stroke}
                                fillOpacity={0.2}
                                stroke={entry.stroke}
                                strokeWidth={2}
                                strokeDasharray="4 4"
                                pointerEvents="none"
                            />
                        )}
                    </g>
                ))}

                {renderedRulers.map((entry) => entry && (
                    <g key={entry.ruler.id}>
                        <line
                            x1={entry.from.x}
                            y1={entry.from.y}
                            x2={entry.to.x}
                            y2={entry.to.y}
                            stroke={getSemanticColor('TOOL_MEASURE', colorMode).color}
                            strokeDasharray="8 8"
                            strokeWidth={2}
                            className={`pointer-events-auto cursor-pointer ${isTemporaryMapMark(entry.ruler) ? TEMPORARY_MAP_MARK_CLASS_NAME : ''}`}
                            onClick={(event) => handleItemMouseEvent(event as unknown as React.MouseEvent, 'RULER', entry.ruler.id)}
                            onContextMenu={(event) => handleItemContextMenu(event as unknown as React.MouseEvent, 'RULER', entry.ruler.id, entry.ruler.from)}
                        />
                        {selectedRulerIdSet.has(entry.ruler.id) && !forcedView && (
                            <circle
                                cx={entry.to.x}
                                cy={entry.to.y}
                                r={7}
                                fill="#facc15"
                                fillOpacity={0.95}
                                stroke="white"
                                strokeWidth={2}
                                className="pointer-events-auto cursor-grab"
                                style={MAP_ITEM_DRAG_TOUCH_STYLE}
                                onPointerDown={(event) => beginDrag(event, {
                                    kind: 'ruler',
                                    id: entry.ruler.id,
                                    position: entry.toPosition,
                                })}
                            />
                        )}
                    </g>
                ))}

                {renderedMeasurePreview && (
                    <>
                        <line
                            x1={renderedMeasurePreview.from.x}
                            y1={renderedMeasurePreview.from.y}
                            x2={renderedMeasurePreview.to.x}
                            y2={renderedMeasurePreview.to.y}
                            stroke={getSemanticColor('TOOL_MEASURE', colorMode).color}
                            strokeDasharray="8 8"
                            strokeWidth={3}
                            strokeOpacity={0.8}
                        />
                        <circle
                            cx={renderedMeasurePreview.from.x}
                            cy={renderedMeasurePreview.from.y}
                            r={3}
                            fill={getSemanticColor('TOOL_MEASURE', colorMode).color}
                        />
                        <circle
                            cx={renderedMeasurePreview.to.x}
                            cy={renderedMeasurePreview.to.y}
                            r={3}
                            fill={getSemanticColor('TOOL_MEASURE', colorMode).color}
                        />
                    </>
                )}

                {renderedArrowPreview && (
                    <>
                        <circle
                            cx={renderedArrowPreview.start.x}
                            cy={renderedArrowPreview.start.y}
                            r={4}
                            fill={renderedArrowPreview.color}
                        />
                        {!renderedArrowPreview.isAttack || renderedArrowPreview.chevrons.length === 0 ? (
                            <polyline
                                points={renderedArrowPreview.polylinePoints}
                                fill="none"
                                stroke={renderedArrowPreview.color}
                                strokeDasharray={renderedArrowPreview.isRoutedMovement ? '8 6' : '5 10'}
                                strokeWidth={arrowThickness}
                                strokeOpacity={renderedArrowPreview.isAttack ? 0.25 : 0.6}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        ) : null}
                        {renderedArrowPreview.chevrons.map((points, index) => (
                            <polyline
                                key={`arrow-preview-chevron-${index}`}
                                points={points}
                                fill="none"
                                stroke={renderedArrowPreview.color}
                                strokeWidth={Math.max(2, arrowThickness * 0.8)}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        ))}
                        {renderedArrowPreview.isRoutedMovement && (
                            <circle
                                cx={renderedArrowPreview.end.x}
                                cy={renderedArrowPreview.end.y}
                                r={5}
                                fill="#111827"
                                fillOpacity={0.9}
                                stroke={renderedArrowPreview.color}
                                strokeWidth={2}
                            />
                        )}
                        {!renderedArrowPreview.isAttack && !renderedArrowPreview.isRoutedMovement && (
                            <polygon
                                points={renderedArrowPreview.head}
                                fill={renderedArrowPreview.color}
                                fillOpacity={0.8}
                            />
                        )}
                    </>
                )}

                {renderedSelectionUnits.map((entry) => (
                    <circle
                        key={`selection-${entry.id}`}
                        cx={entry.point.x}
                        cy={entry.point.y}
                        r={22}
                        fill="none"
                        stroke="white"
                        strokeWidth={2}
                        strokeDasharray="4 6"
                        strokeOpacity={0.8}
                        data-drag-unit-id={entry.id}
                    />
                ))}

                {renderedPendingLink && (
                    <>
                        {renderedPendingLink.isRoutedMovement && renderedPendingLink.routePoints.length >= 2 && (
                            <>
                                <polyline
                                    points={renderedPendingLink.routePolylinePoints}
                                    fill="none"
                                    stroke={renderedPendingLink.color}
                                    strokeWidth={Math.max(3, arrowThickness)}
                                    strokeDasharray="8 6"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeOpacity={0.72}
                                />
                                {renderedPendingLink.endPoint && (
                                    <circle
                                        cx={renderedPendingLink.endPoint.x}
                                        cy={renderedPendingLink.endPoint.y}
                                        r={5}
                                        fill="#111827"
                                        fillOpacity={0.9}
                                        stroke={renderedPendingLink.color}
                                        strokeWidth={2}
                                    />
                                )}
                            </>
                        )}
                        <circle
                            cx={renderedPendingLink.point.x}
                            cy={renderedPendingLink.point.y}
                            r={renderedPendingLink.isRoutedMovement ? 5 : symbolSize * 0.7}
                            fill={renderedPendingLink.isRoutedMovement ? renderedPendingLink.color : 'none'}
                            fillOpacity={renderedPendingLink.isRoutedMovement ? 0.9 : undefined}
                            stroke={renderedPendingLink.color}
                            strokeWidth={renderedPendingLink.isRoutedMovement ? 1.5 : 3}
                            strokeDasharray={renderedPendingLink.isRoutedMovement ? undefined : '8 4'}
                            strokeOpacity={0.9}
                        />
                    </>
                )}

                {renderedArrows.map((entry) => {
                    if (!entry || entry.isTimelinePreview || !selectedArrowIdSet.has(entry.arrow.id) || forcedView) {
                        return null;
                    }

                    return (
                        <g key={`arrow-handles-${entry.arrow.id}`}>
                            {!entry.arrow.sourceUnitId && (
                                <circle
                                    cx={entry.startPoint.x}
                                    cy={entry.startPoint.y}
                                    r={entry.isRoutedMovement ? 6 : 7}
                                    fill={entry.isRoutedMovement ? entry.stroke : '#60a5fa'}
                                    fillOpacity={0.95}
                                    stroke="white"
                                    strokeWidth={2}
                                    className="pointer-events-auto cursor-grab"
                                    style={MAP_ITEM_DRAG_TOUCH_STYLE}
                                    onPointerDown={(event) => beginDrag(event, {
                                        kind: 'arrow-start',
                                        id: entry.arrow.id,
                                        position: entry.start,
                                    })}
                                />
                            )}
                            {!entry.arrow.targetUnitId && !entry.arrow.targetBuildingId && (
                                <circle
                                    cx={entry.endPoint.x}
                                    cy={entry.endPoint.y}
                                    r={entry.isRoutedMovement ? 7 : 7}
                                    fill={entry.isRoutedMovement ? '#111827' : '#60a5fa'}
                                    fillOpacity={0.95}
                                    stroke={entry.isRoutedMovement ? entry.stroke : 'white'}
                                    strokeWidth={2}
                                    className="pointer-events-auto cursor-grab"
                                    style={MAP_ITEM_DRAG_TOUCH_STYLE}
                                    onPointerDown={(event) => beginDrag(event, {
                                        kind: 'arrow-end',
                                        id: entry.arrow.id,
                                        position: entry.end,
                                    })}
                                />
                            )}
                            {entry.arrow.pathMode === 'ROUTED' && entry.waypointPoints.map((waypoint) => (
                                <circle
                                    key={`arrow-waypoint-${entry.arrow.id}-${waypoint.index}`}
                                    cx={waypoint.point.x}
                                    cy={waypoint.point.y}
                                    r={6}
                                    fill="#facc15"
                                    fillOpacity={0.96}
                                    stroke="white"
                                    strokeWidth={2}
                                    className="pointer-events-auto cursor-grab"
                                    style={MAP_ITEM_DRAG_TOUCH_STYLE}
                                    onPointerDown={(event) => beginDrag(event, {
                                        kind: 'arrow-waypoint',
                                        id: entry.arrow.id,
                                        index: waypoint.index,
                                        position: waypoint.position,
                                    })}
                                />
                            ))}
                            {entry.arrow.pathMode === 'ROUTED' && entry.insertWaypoint ? (
                                (() => {
                                    const insertWaypoint = entry.insertWaypoint;
                                    return (
                                        <circle
                                            cx={insertWaypoint.point.x}
                                            cy={insertWaypoint.point.y}
                                            r={5}
                                            fill="#111827"
                                            fillOpacity={0.9}
                                            stroke="#facc15"
                                            strokeWidth={2}
                                            strokeDasharray="3 2"
                                            className="pointer-events-auto cursor-grab"
                                            style={MAP_ITEM_DRAG_TOUCH_STYLE}
                                            onPointerDown={(event) => beginDrag(event, {
                                                kind: 'arrow-waypoint',
                                                id: entry.arrow.id,
                                                index: insertWaypoint.index,
                                                position: insertWaypoint.position,
                                            })}
                                        />
                                    );
                                })()
                            ) : null}
                        </g>
                    );
                })}

                {renderedProtectedSites.map(({ site, point }) => (
                    <circle key={site.id} cx={point.x} cy={point.y} r={5} fill="#22c55e" fillOpacity={0.9} />
                ))}

                {renderedLintResults.map(({ result, point }) => (
                    <circle key={`lint-${result.id}`} cx={point.x} cy={point.y} r={5} fill={getSemanticColor('RISK_MEDIUM', colorMode).color} fillOpacity={0.9} />
                ))}
            </svg>

            {renderedImages.map((entry) => entry && (
                // Raster overlays are map assets, not content images, so `next/image` is the wrong primitive here.
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                    key={entry.image.id}
                    src={entry.image.url}
                    alt=""
                    draggable={false}
                    className="absolute pointer-events-auto select-none"
                    style={{
                        left: entry.left,
                        top: entry.top,
                        width: entry.width,
                        height: entry.height,
                        opacity: entry.image.opacity,
                        outline: selectedImageIdSet.has(entry.image.id) ? '1px solid rgba(255,255,255,0.6)' : 'none',
                        cursor: selectedImageIdSet.has(entry.image.id) && !entry.image.locked && !forcedView ? 'move' : 'pointer',
                    }}
                    onClick={(event) => handleItemMouseEvent(event, 'IMAGE', entry.image.id)}
                    onContextMenu={(event) => handleItemContextMenu(event, 'IMAGE', entry.image.id, {
                        lat: (entry.bounds[0][0] + entry.bounds[1][0]) / 2,
                        lng: (entry.bounds[0][1] + entry.bounds[1][1]) / 2,
                    })}
                    onPointerDown={(event) => {
                        if (forcedView || event.button !== 0) {
                            return;
                        }
                        startItemLongPress(event, 'IMAGE', entry.image.id, {
                            lat: (entry.bounds[0][0] + entry.bounds[1][0]) / 2,
                            lng: (entry.bounds[0][1] + entry.bounds[1][1]) / 2,
                        });
                    }}
                />
            ))}

            {renderedImages.map((entry) => {
                if (!entry || !selectedImageIdSet.has(entry.image.id) || forcedView) {
                    return null;
                }

                return (
                    <React.Fragment key={`image-controls-${entry.image.id}`}>
                        <div
                            className="pointer-events-auto absolute z-[265] flex items-center gap-2 rounded-full border border-white/15 bg-black/80 px-2 py-1 text-[10px] text-white shadow-lg"
                            style={{
                                left: entry.topCenter.x,
                                top: entry.topCenter.y,
                                transform: 'translate(-50%, calc(-100% - 10px))',
                            }}
                            onMouseDown={(event) => event.stopPropagation()}
                            onClick={(event) => event.stopPropagation()}
                        >
                            <button
                                type="button"
                                className="min-h-7 rounded border border-white/10 px-2 py-0.5 text-[10px] font-semibold hover:bg-white/10"
                                onClick={() => onUpdateImage(entry.image.id, { locked: !entry.image.locked })}
                            >
                                {entry.image.locked ? 'Unlock' : 'Lock'}
                            </button>
                            <button
                                type="button"
                                aria-label="Make image smaller"
                                title="Make image smaller"
                                className="flex h-7 w-7 items-center justify-center rounded border border-white/10 text-sm font-semibold hover:bg-white/10"
                                onClick={() => resizeImageByScale(entry.image.id, entry.bounds, IMAGE_RESIZE_SHRINK_SCALE)}
                            >
                                -
                            </button>
                            <button
                                type="button"
                                aria-label="Make image bigger"
                                title="Make image bigger"
                                className="flex h-7 w-7 items-center justify-center rounded border border-white/10 text-sm font-semibold hover:bg-white/10"
                                onClick={() => resizeImageByScale(entry.image.id, entry.bounds, IMAGE_RESIZE_GROW_SCALE)}
                            >
                                +
                            </button>
                            <span className="min-w-[36px] text-right font-mono text-white/70">
                                {Math.round(entry.image.opacity * 100)}%
                            </span>
                            <input
                                type="range"
                                min="0"
                                max="1"
                                step="0.05"
                                value={entry.image.opacity}
                                onChange={(event) => onUpdateImage(entry.image.id, { opacity: parseFloat(event.target.value) })}
                                className="w-24 accent-blue-500"
                            />
                        </div>

                        {!entry.image.locked && (
                            <>
                                <div
                                    role="button"
                                    aria-label="Move image overlay"
                                    className="pointer-events-auto absolute z-[266] h-4 w-4 cursor-move rounded-full border-2 border-white bg-blue-400 shadow"
                                    style={{
                                        left: entry.center.x,
                                        top: entry.center.y,
                                        transform: 'translate(-50%, -50%)',
                                        ...MAP_ITEM_DRAG_TOUCH_STYLE,
                                    }}
                                    onPointerDown={(event) => beginImageDrag(event, {
                                        id: entry.image.id,
                                        kind: 'move',
                                        bounds: entry.bounds,
                                    })}
                                />
                            </>
                        )}
                        <div
                            role="button"
                            aria-label="Resize image overlay"
                            className="pointer-events-auto absolute z-[266] h-5 w-5 cursor-se-resize rounded-full border-2 border-white bg-yellow-400 shadow"
                            style={{
                                left: entry.northEast.x,
                                top: entry.northEast.y,
                                transform: 'translate(50%, -50%)',
                                ...MAP_ITEM_DRAG_TOUCH_STYLE,
                            }}
                            onPointerDown={(event) => beginImageDrag(event, {
                                id: entry.image.id,
                                kind: 'resize',
                                bounds: entry.bounds,
                            })}
                        />
                    </React.Fragment>
                );
            })}

            {renderedMeasurePreview && (
                <div
                    className="absolute pointer-events-none rounded border border-yellow-500/50 bg-yellow-900/80 px-2 py-0.5 text-[10px] font-bold font-mono text-yellow-400"
                    style={{
                        left: renderedMeasurePreview.midX,
                        top: renderedMeasurePreview.midY,
                        transform: 'translate(-50%, -50%)',
                    }}
                >
                    {renderedMeasurePreview.label}
                </div>
            )}

            {renderedZones.map((entry) => entry?.zone.label && entry.labelPoint ? (
                <div
                    key={`zone-label-${entry.zone.id}`}
                    className="absolute flex h-0 w-0 items-end justify-center pointer-events-none"
                    style={{ left: entry.labelPoint.x, top: entry.labelPoint.y - 10 }}
                >
                    <span
                        className="flex-none whitespace-nowrap rounded border border-white/20 bg-black/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide shadow-sm"
                        style={{ color: sanitizeColor(transformColor(entry.zone.color, colorMode)) }}
                    >
                        {entry.zone.label}
                    </span>
                </div>
            ) : null)}

            {renderedArrows.map((entry) => entry?.arrow.label ? (
                <div
                    key={`arrow-label-${entry.arrow.id}`}
                    className="absolute flex h-0 w-0 items-center justify-center pointer-events-none"
                    style={{ left: entry.labelPoint.x, top: entry.labelPoint.y }}
                >
                    <span
                        className="flex-none whitespace-nowrap rounded border border-white/20 bg-black/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide shadow-sm"
                        style={{ color: entry.stroke }}
                    >
                        {entry.arrow.label}
                    </span>
                </div>
            ) : null)}

            {renderedRulers.map((entry) => entry && (
                <button
                    type="button"
                    key={`ruler-label-${entry.ruler.id}`}
                    aria-label={`Remove ruler ${entry.label}`}
                    title="Remove ruler"
                    disabled={!!forcedView || !onDeleteRuler}
                    className={`absolute whitespace-nowrap rounded border border-white/30 bg-black/80 px-2 py-0.5 text-[10px] font-bold font-mono shadow-sm ${isTemporaryMapMark(entry.ruler) ? TEMPORARY_MAP_MARK_CLASS_NAME : ''} ${forcedView || !onDeleteRuler ? 'pointer-events-none cursor-default' : 'pointer-events-auto cursor-pointer'}`}
                    style={{
                        left: entry.labelPoint.x,
                        top: entry.labelPoint.y,
                        transform: 'translate(-50%, -50%)',
                        color: getSemanticColor('TOOL_MEASURE', colorMode).color,
                        touchAction: 'manipulation',
                    }}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                        event.stopPropagation();
                        onDeleteRuler?.(entry.ruler.id);
                    }}
                >
                    {entry.label}
                </button>
            ))}

            {renderedUnits.map((entry) => entry && (
                <div
                    key={entry.unit.id}
                    data-drag-unit-id={entry.unit.id}
                    className={`absolute pointer-events-auto select-none ${!forcedView ? 'cursor-move' : ''}`}
                    style={{
                        left: entry.point.x - entry.anchorX,
                        top: entry.point.y - entry.anchorY,
                        width: symbolSize,
                        height: symbolSize,
                        ...MAP_ITEM_DRAG_TOUCH_STYLE,
                    }}
                    onClick={(event) => handleItemMouseEvent(event, 'UNIT', entry.unit.id)}
                    onContextMenu={(event) => handleItemContextMenu(event, 'UNIT', entry.unit.id, entry.position)}
                    onPointerDown={(event) => {
                        if (forcedView || event.button !== 0) {
                            return;
                        }
                        startItemLongPress(event, 'UNIT', entry.unit.id, entry.position);
                        if (!selectedUnitIdSet.has(entry.unit.id)) {
                            onItemClick('UNIT', entry.unit.id, event.nativeEvent);
                        }
                        beginDrag(event, {
                            kind: 'unit',
                            id: entry.unit.id,
                            position: entry.position,
                        });
                    }}
                    dangerouslySetInnerHTML={{ __html: entry.html }}
                />
            ))}

            {renderedUnitPreview && (
                <div
                    className="absolute pointer-events-none select-none opacity-80"
                    style={{
                        left: renderedUnitPreview.point.x - renderedUnitPreview.anchorX,
                        top: renderedUnitPreview.point.y - renderedUnitPreview.anchorY,
                        width: symbolSize,
                        height: symbolSize,
                    }}
                    dangerouslySetInnerHTML={{ __html: renderedUnitPreview.html }}
                />
            )}

            {renderedAnnotations.map((entry) => entry && (
                <div
                    key={entry.annotation.id}
                    className={`absolute pointer-events-auto whitespace-nowrap rounded px-2 py-1 font-bold shadow-md ${(selectedAnnotationIdSet.has(entry.annotation.id) && !forcedView) ? 'cursor-move' : 'cursor-pointer'}`}
                    style={{
                        left: entry.point.x,
                        top: entry.point.y,
                        color: entry.color,
                        transform: 'translate(-50%, -100%)',
                        border: selectedAnnotationIdSet.has(entry.annotation.id) ? '1px solid #3b82f6' : '1px solid transparent',
                        background: 'rgba(0,0,0,0.45)',
                        fontSize: `${Math.max(10, Math.round(symbolSize * 0.45))}px`,
                        ...MAP_ITEM_DRAG_TOUCH_STYLE,
                    }}
                    onClick={(event) => handleItemMouseEvent(event, 'ANNOTATION', entry.annotation.id)}
                    onContextMenu={(event) => handleItemContextMenu(event, 'ANNOTATION', entry.annotation.id, entry.position)}
                    onPointerDown={(event) => {
                        if (selectedAnnotationIdSet.has(entry.annotation.id) && !forcedView) {
                            beginDrag(event, {
                                kind: 'annotation',
                                id: entry.annotation.id,
                                position: entry.position,
                            });
                        }
                    }}
                    dangerouslySetInnerHTML={{ __html: entry.text }}
                />
            ))}

            {renderedPointer && (
                <div
                    className="absolute pointer-events-none z-[310]"
                    data-presenter-pointer-style={renderedPointer.pointer.style}
                    style={{
                        left: renderedPointer.point.x,
                        top: renderedPointer.point.y,
                        transform: 'translate(-50%, -50%)',
                    }}
                >
                    <PointerVisual
                        style={renderedPointer.pointer.style}
                        color={renderedPointer.pointer.color}
                        size={16}
                    />
                </div>
            )}

            {locationSettings?.enabled && renderedParticipantLocations.map(({ location, point, accuracyRadiusPx }) => {
                const isSelf = location.odUserId === myUserId;
                const color = location.teamColor || '#3b82f6';
                const label = isSelf ? 'You' : location.displayName || 'Viewer';

                return (
                    <div
                        key={location.odUserId}
                        data-participant-location={location.odUserId}
                        className="absolute pointer-events-none"
                        style={{
                            left: point.x,
                            top: point.y,
                            transform: 'translate(-50%, -50%)',
                        }}
                    >
                        {accuracyRadiusPx > 0 && (
                            <div
                                className="absolute rounded-full border"
                                style={{
                                    width: accuracyRadiusPx * 2,
                                    height: accuracyRadiusPx * 2,
                                    left: -accuracyRadiusPx,
                                    top: -accuracyRadiusPx,
                                    borderColor: color,
                                    background: `${color}14`,
                                    opacity: 0.45,
                                }}
                            />
                        )}
                        <div
                            className="relative h-4 w-4 rounded-full border-2 border-white shadow-lg"
                            style={{ background: color }}
                        />
                        {locationSettings.showLocationNames && (
                            <div className="absolute left-5 top-1 whitespace-nowrap rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white/90">
                                {label}
                            </div>
                        )}
                    </div>
                );
            })}

            {cursorSettings?.showCursors && renderedParticipantCursors.map(({ cursor, point }) => (
                <div
                    key={cursor.odUserId}
                    data-participant-cursor={cursor.odUserId}
                    className="absolute pointer-events-none"
                    style={{
                        left: point.x,
                        top: point.y,
                        transform: 'translate(-50%, -50%)',
                    }}
                >
                    <div
                        className="h-3 w-3 rounded-full border border-white/70"
                        style={{ background: cursor.teamColor || '#60a5fa' }}
                    />
                    {cursorSettings.showCursorNames && (
                        <div className="mt-1 whitespace-nowrap rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-white/80">
                            {cursor.displayName || cursor.odUserId}
                        </div>
                    )}
                </div>
            ))}

            {renderedViewerAnnotations.map(({ annotation, point }) => (
                <div
                    key={annotation.id}
                    className="absolute pointer-events-auto cursor-pointer rounded-full border border-white/20 bg-black/60 px-2 py-1 text-[11px] text-white/80"
                    style={{
                        left: point.x,
                        top: point.y,
                        transform: 'translate(-50%, -120%)',
                    }}
                    onClick={(event) => {
                        event.stopPropagation();
                        // An answer that was begun belongs to the question it was begun under.
                        if (annotation.id !== activeViewerAnnotationId) setAnswerDraft('');
                        setActiveViewerAnnotationId(annotation.id);
                    }}
                >
                    {annotation.type === 'question' ? '?' : 'M'}
                </div>
            ))}

            {activeViewerAnnotation && (
                <div
                    className="pointer-events-auto absolute z-[320] w-[280px] max-w-[calc(100vw-24px)] rounded-xl border border-white/10 bg-[#1c1c1e]/95 p-3 text-white shadow-2xl"
                    style={{
                        left: activeViewerAnnotation.point.x,
                        top: activeViewerAnnotation.point.y,
                        transform: 'translate(-50%, calc(-100% - 18px))',
                    }}
                    onMouseDown={(event) => event.stopPropagation()}
                    onClick={(event) => event.stopPropagation()}
                >
                    <div className="mb-2 flex items-start justify-between gap-3">
                        <div>
                            <div className="text-sm font-semibold">{activeViewerAnnotation.annotation.viewerName}</div>
                            <div className="text-[10px] uppercase tracking-[0.2em] text-white/45">
                                {activeViewerAnnotation.annotation.type === 'question' ? 'Question' : 'Marked Point'}
                            </div>
                        </div>
                        <button
                            type="button"
                            className="rounded px-1.5 py-0.5 text-xs text-white/50 hover:bg-white/5 hover:text-white"
                            onClick={() => {
                                setActiveViewerAnnotationId(null);
                                setAnswerDraft('');
                            }}
                        >
                            Close
                        </button>
                    </div>

                    {activeViewerAnnotation.annotation.message && (
                        <div className="rounded-lg bg-white/5 px-3 py-2 text-sm text-white/85">
                            {activeViewerAnnotation.annotation.message}
                        </div>
                    )}

                    {activeViewerAnnotation.annotation.answers && activeViewerAnnotation.annotation.answers.length > 0 && (
                        <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
                            {activeViewerAnnotation.annotation.answers.map((answer) => (
                                <div key={answer.id} className="rounded-lg bg-blue-500/10 px-3 py-2 text-xs text-white/85">
                                    <div className="mb-1 flex items-center justify-between gap-2">
                                        <span className="font-semibold">{answer.viewerName}</span>
                                        {(isPresenter || viewerId === answer.viewerId) && onAnnotationAnswerRemove && (
                                            <button
                                                type="button"
                                                className="text-[10px] uppercase tracking-[0.15em] text-red-300 hover:text-red-200"
                                                onClick={() => onAnnotationAnswerRemove(activeViewerAnnotation.annotation.id, answer.id)}
                                            >
                                                Remove
                                            </button>
                                        )}
                                    </div>
                                    <div>{answer.message}</div>
                                </div>
                            ))}
                        </div>
                    )}

                    {activeViewerAnnotation.annotation.type === 'question' && onAnnotationAnswer && (isPresenter || (canAnswerQuestion ? canAnswerQuestion(activeViewerAnnotation.annotation) : false)) && (
                        <div className="mt-3 border-t border-white/10 pt-3">
                            <textarea
                                value={answerDraft}
                                onChange={(event) => setAnswerDraft(event.target.value)}
                                placeholder="Type your answer..."
                                className="min-h-[64px] w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs text-white outline-none focus:border-blue-400"
                            />
                            <div className="mt-2 flex justify-end gap-2">
                                <button
                                    type="button"
                                    className="rounded-lg px-2 py-1 text-xs text-white/60 hover:bg-white/5 hover:text-white"
                                    onClick={() => setAnswerDraft('')}
                                >
                                    Clear
                                </button>
                                <button
                                    type="button"
                                    disabled={!answerDraft.trim()}
                                    className="rounded-lg bg-blue-600 px-2 py-1 text-xs font-semibold text-white disabled:opacity-40"
                                    onClick={() => {
                                        const value = answerDraft.trim();
                                        if (!value) {
                                            return;
                                        }
                                        onAnnotationAnswer(activeViewerAnnotation.annotation.id, value);
                                        setAnswerDraft('');
                                    }}
                                >
                                    Submit
                                </button>
                            </div>
                        </div>
                    )}

                    {(onAnnotationRemove && (activeViewerAnnotation.annotation.viewerId === viewerId || isPresenting || isPresenter)) && (
                        <button
                            type="button"
                            className="mt-3 w-full rounded-lg border border-red-500/30 px-3 py-2 text-xs font-semibold uppercase tracking-[0.15em] text-red-300 hover:bg-red-500/10"
                            onClick={() => {
                                onAnnotationRemove(activeViewerAnnotation.annotation.id);
                                setActiveViewerAnnotationId(null);
                                setAnswerDraft('');
                            }}
                        >
                            Remove Annotation
                        </button>
                    )}
                </div>
            )}
        </div>
    );
};

export default MapEngineOverlayScene;
