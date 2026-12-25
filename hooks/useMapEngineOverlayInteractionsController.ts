import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ToolMode, Position } from '../types';
import { generateId } from '../utils/id';
import { getFactionColor, getSmartGridPosition } from '../utils/mapUtils';
import { resolvePenColor } from '../utils/penColor';
import { sanitizeColor, sanitizeLabel } from '../utils/sanitize';
import { addSelectionIds, getSelectionCount, getSingleSelectedId, hasSelectionType } from '../utils/selection';
import { getTemporaryMarkExpiresAt } from '../utils/temporaryMarks';
import {
    TOOL_LABEL_MAX_LENGTH,
    findKnownFactionUnitDefinition,
    normalizeArrowType,
    normalizeZoneShape,
    resolveKnownFactionId,
} from '../utils/toolGuards';
import { MapEngineAdapter } from '../services/map/contracts';
import type { MapBuildingFeatureCandidate } from '../services/map/contracts';
import type { WorldPointerDetail } from '../components/map/mapViewportTypes';
import type { MapInteractionPreviewState, MapInteractionsProps } from '../components/map/mapInteractionsTypes';
import { createBuildingClassification } from '../utils/buildingClassification';
import { buildDirectRoutePoints, buildRouteArrowFields, canResolveOsmRoadRoute, resolveRoute } from '../services/routing';
import { isSamePosition } from '../utils/spatial';

const CLICK_DISTANCE_THRESHOLD = 5;
const TOUCH_BUILDING_HIT_TOLERANCE_PX = 18;
const POINTER_POSITION_EPSILON = 1e-9;

const pointerPositionsEqual = (left: Position | null, right: Position | null): boolean => {
    if (left === right) {
        return true;
    }

    if (!left || !right) {
        return false;
    }

    return Math.abs(left.lat - right.lat) < POINTER_POSITION_EPSILON
        && Math.abs(left.lng - right.lng) < POINTER_POSITION_EPSILON;
};

const stringArraysEqual = (left: string[], right: string[]): boolean => (
    left.length === right.length && left.every((value, index) => value === right[index])
);

const getSnappedPosition = (
    position: Position,
    props: Pick<MapInteractionsProps, 'snapToGrid' | 'toolMode' | 'units' | 'gridType' | 'gridSize' | 'gridSnapAnchor'>,
): Position => {
    if (
        props.snapToGrid
        && props.toolMode !== ToolMode.PEN
        && props.toolMode !== ToolMode.CLASSIFY_BUILDING
    ) {
        return getSmartGridPosition(position, props.units, props.gridType, props.gridSize, props.gridSnapAnchor);
    }

    return position;
};

const buildBounds = (from: Position, to: Position) => ({
    north: Math.max(from.lat, to.lat),
    south: Math.min(from.lat, to.lat),
    east: Math.max(from.lng, to.lng),
    west: Math.min(from.lng, to.lng),
});

const containsPosition = (
    bounds: ReturnType<typeof buildBounds>,
    position: Position,
) => position.lat <= bounds.north
    && position.lat >= bounds.south
    && position.lng <= bounds.east
    && position.lng >= bounds.west;

const shouldTrackPointerPreview = (
    props: MapInteractionsProps,
    drawStart: Position | null,
    measureStart: Position | null,
): boolean => {
    if (props.pendingLink) {
        return true;
    }

    if (props.toolMode === ToolMode.PLACE_UNIT) {
        return true;
    }

    if (props.toolMode === ToolMode.DRAW_ARROW) {
        return Boolean(drawStart);
    }

    if (props.toolMode === ToolMode.MEASURE) {
        return Boolean(measureStart);
    }

    return false;
};

const getPointerClientPoint = (event: MouseEvent | TouchEvent): { clientX: number; clientY: number } | null => {
    if ('clientX' in event) {
        return { clientX: event.clientX, clientY: event.clientY };
    }

    const touch = event.changedTouches.item(0) ?? event.touches.item(0);
    return touch ? { clientX: touch.clientX, clientY: touch.clientY } : null;
};

const hasShiftKey = (event: MouseEvent | TouchEvent): boolean => (
    'shiftKey' in event && Boolean(event.shiftKey)
);

const isTouchEvent = (event: MouseEvent | TouchEvent): event is TouchEvent => (
    'touches' in event || 'changedTouches' in event
);

const getBuildingHitQueryOptions = (event: MouseEvent | TouchEvent) => (
    isTouchEvent(event) ? { hitTolerancePx: TOUCH_BUILDING_HIT_TOLERANCE_PX } : undefined
);

const queryRenderedBuildingAtPointer = (
    adapter: MapEngineAdapter | null,
    pointer: { clientX: number; clientY: number },
    event: MouseEvent | TouchEvent,
) => {
    const options = getBuildingHitQueryOptions(event);
    return options
        ? adapter?.queryRenderedBuildingAtScreenPoint?.(pointer.clientX, pointer.clientY, options)
        : adapter?.queryRenderedBuildingAtScreenPoint?.(pointer.clientX, pointer.clientY);
};

const getBoundsCenter = (bounds: ReturnType<typeof buildBounds>): Position => ({
    lat: (bounds.north + bounds.south) / 2,
    lng: (bounds.east + bounds.west) / 2,
});

const getBoundsFootprint = (bounds: ReturnType<typeof buildBounds>): Position[] => [
    { lat: bounds.north, lng: bounds.west },
    { lat: bounds.north, lng: bounds.east },
    { lat: bounds.south, lng: bounds.east },
    { lat: bounds.south, lng: bounds.west },
];

const createClassificationFromFeature = (
    feature: MapBuildingFeatureCandidate,
    currentProps: MapInteractionsProps,
): ReturnType<typeof createBuildingClassification> => (
    createBuildingClassification({
        center: feature.footprint[0],
        footprint: feature.footprint,
        footprints: feature.footprints,
        selectedFaction: currentProps.selectedFaction,
        factions: currentProps.factions,
        source: 'OSM',
        sourceFeatureId: feature.sourceFeatureId,
        heightMeters: feature.heightMeters,
        baseMeters: feature.baseMeters,
    })
);

const commitBuildingClassifications = (
    currentProps: MapInteractionsProps,
    buildings: ReturnType<typeof createBuildingClassification>[],
) => {
    if (buildings.length === 0) {
        return;
    }

    if (currentProps.onUpsertBuildingClassifications) {
        currentProps.onUpsertBuildingClassifications(buildings);
        return;
    }

    buildings.forEach((building) => currentProps.onAddBuildingClassification?.(building));
};

interface MapEngineOverlayInteractionsControllerResult {
    previewState: MapInteractionPreviewState;
    handlePointerDown(position: Position, detail: WorldPointerDetail): boolean;
    handlePointerMove(position: Position | null): void;
    handlePointerUp(position: Position | null, detail?: WorldPointerDetail): void;
    handleClick(position: Position, detail: WorldPointerDetail): void;
}

type PendingPointerPreview =
    | { kind: 'mouse'; position: Position | null }
    | { kind: 'box'; position: Position }
    | { kind: 'pen' };

export function useMapEngineOverlayInteractionsController(
    adapter: MapEngineAdapter | null,
    props: MapInteractionsProps,
): MapEngineOverlayInteractionsControllerResult {
    const propsRef = useRef(props);
    propsRef.current = props;

    const [drawStart, setDrawStart] = useState<Position | null>(null);
    const [mousePos, setMousePos] = useState<Position | null>(null);
    const [boxStart, setBoxStart] = useState<Position | null>(null);
    const [boxEnd, setBoxEnd] = useState<Position | null>(null);
    const [dragSelectedIds, setDragSelectedIds] = useState<string[]>([]);
    const [measureStart, setMeasureStart] = useState<Position | null>(null);
    const [isPenDrawing, setIsPenDrawing] = useState(false);
    const [penPoints, setPenPoints] = useState<Position[]>([]);
    const [arrowRoutePreviewPoints, setArrowRoutePreviewPoints] = useState<Position[] | null>(null);

    const boxStartRef = useRef<Position | null>(null);
    const boxStartDetailRef = useRef<WorldPointerDetail | null>(null);
    const drawStartRef = useRef<Position | null>(null);
    const measureStartRef = useRef<Position | null>(null);
    const mousePosRef = useRef<Position | null>(null);
    const isPenDrawingRef = useRef(false);
    const penPointsRef = useRef<Position[]>([]);
    const hasMovedRef = useRef(false);
    const prevToolModeRef = useRef(props.toolMode);
    const routePreviewRequestRef = useRef(0);
    const pointerPreviewFrameRef = useRef<number | null>(null);
    const pendingPointerPreviewRef = useRef<PendingPointerPreview | null>(null);

    const commitMousePosition = useCallback((nextPosition: Position | null) => {
        if (pointerPositionsEqual(mousePosRef.current, nextPosition)) {
            return;
        }

        mousePosRef.current = nextPosition;
        setMousePos(nextPosition);
    }, []);

    const flushPointerPreview = useCallback(() => {
        pointerPreviewFrameRef.current = null;
        const pending = pendingPointerPreviewRef.current;
        pendingPointerPreviewRef.current = null;
        if (!pending) {
            return;
        }

        if (pending.kind === 'mouse') {
            commitMousePosition(pending.position);
            return;
        }

        if (pending.kind === 'pen') {
            setPenPoints([...penPointsRef.current]);
            return;
        }

        setBoxEnd((current) => pointerPositionsEqual(current, pending.position) ? current : pending.position);
        const boxStartPosition = boxStartRef.current;
        const currentProps = propsRef.current;
        if (boxStartPosition && currentProps.toolMode === ToolMode.SELECT) {
            const bounds = buildBounds(boxStartPosition, pending.position);
            const inBoxIds = currentProps.units
                .filter((unit) => containsPosition(bounds, unit.position))
                .map((unit) => unit.id);
            setDragSelectedIds((current) => stringArraysEqual(current, inBoxIds) ? current : inBoxIds);
        }
    }, [commitMousePosition]);

    const schedulePointerPreview = useCallback((pending: PendingPointerPreview) => {
        pendingPointerPreviewRef.current = pending;
        if (pointerPreviewFrameRef.current !== null) {
            return;
        }
        pointerPreviewFrameRef.current = window.requestAnimationFrame(flushPointerPreview);
    }, [flushPointerPreview]);

    const cancelPointerPreview = useCallback(() => {
        pendingPointerPreviewRef.current = null;
        if (pointerPreviewFrameRef.current !== null) {
            window.cancelAnimationFrame(pointerPreviewFrameRef.current);
            pointerPreviewFrameRef.current = null;
        }
    }, []);

    const setMousePosition = useCallback((nextPosition: Position | null) => {
        schedulePointerPreview({ kind: 'mouse', position: nextPosition });
    }, [schedulePointerPreview]);

    useEffect(() => {
        boxStartRef.current = boxStart;
    }, [boxStart]);

    useEffect(() => {
        drawStartRef.current = drawStart;
    }, [drawStart]);

    useEffect(() => {
        measureStartRef.current = measureStart;
    }, [measureStart]);

    useEffect(() => {
        const prevMode = prevToolModeRef.current;
        const currentMode = props.toolMode;

        cancelPointerPreview();
        setMeasureStart(null);
        setDrawStart(null);
        setBoxStart(null);
        setBoxEnd(null);
        setDragSelectedIds([]);
        setIsPenDrawing(false);
        setPenPoints([]);
        isPenDrawingRef.current = false;
        penPointsRef.current = [];
        boxStartRef.current = null;
        boxStartDetailRef.current = null;
        commitMousePosition(null);
        setArrowRoutePreviewPoints(null);

        if (prevMode === ToolMode.MEASURE && currentMode !== ToolMode.MEASURE) {
            const { onUpdateTempShapes, tempShapes } = propsRef.current;
            if (onUpdateTempShapes && tempShapes) {
                onUpdateTempShapes(tempShapes.filter((shape) => shape.type !== 'MEASURE'));
            }
        }

        prevToolModeRef.current = currentMode;
    }, [cancelPointerPreview, commitMousePosition, props.toolMode]);

    useEffect(() => cancelPointerPreview, [cancelPointerPreview]);

    useEffect(() => {
        const currentProps = propsRef.current;
        const activeType = normalizeArrowType(currentProps.activeArrowType);
        const drawRouteSource = currentProps.toolMode === ToolMode.DRAW_ARROW
            && activeType === 'MOVEMENT'
            && currentProps.activeArrowPathMode === 'ROUTED'
            && drawStart
            && mousePos
            ? drawStart
            : null;
        const pendingRouteSource = currentProps.pendingLink?.arrowType === 'MOVEMENT'
            && currentProps.pendingLink.pathMode === 'ROUTED'
            && mousePos
            ? currentProps.units.find(unit => unit.id === currentProps.pendingLink?.sourceUnitId)?.position
            : null;
        const start = drawRouteSource ?? pendingRouteSource;
        const end = start ? mousePos : null;

        routePreviewRequestRef.current += 1;
        const requestId = routePreviewRequestRef.current;

        if (!start || !end) {
            setArrowRoutePreviewPoints(null);
            return undefined;
        }

        setArrowRoutePreviewPoints(buildDirectRoutePoints(start, end));
        if (!canResolveOsmRoadRoute([start, end])) {
            return undefined;
        }

        const timeoutId = window.setTimeout(() => {
            void resolveRoute({
                start,
                end,
                snapMode: 'ROAD',
            }).then((route) => {
                if (routePreviewRequestRef.current === requestId) {
                    setArrowRoutePreviewPoints(route.points);
                }
            }).catch(() => {
                if (routePreviewRequestRef.current === requestId) {
                    setArrowRoutePreviewPoints(buildDirectRoutePoints(start, end));
                }
            });
        }, 350);

        return () => window.clearTimeout(timeoutId);
    }, [
        drawStart,
        mousePos,
        props.activeArrowPathMode,
        props.activeArrowType,
        props.pendingLink,
        props.toolMode,
        props.units,
    ]);

    const handlePointerDown = useCallback((position: Position, detail: WorldPointerDetail) => {
        const currentProps = propsRef.current;
        hasMovedRef.current = false;

        if (
            (currentProps.toolMode === ToolMode.SELECT && detail.originalEvent.shiftKey)
            || currentProps.toolMode === ToolMode.CLASSIFY_BUILDING
        ) {
            boxStartRef.current = position;
            boxStartDetailRef.current = detail;
            setBoxStart(position);
            setBoxEnd(position);
            setDragSelectedIds([]);
            return true;
        }

        if (currentProps.toolMode === ToolMode.PEN) {
            currentProps.onUpdateTempShapes?.([]);
            isPenDrawingRef.current = true;
            penPointsRef.current = [position];
            setIsPenDrawing(true);
            setPenPoints([position]);
            return true;
        }

        return false;
    }, []);

    const handlePointerMove = useCallback((position: Position | null) => {
        if (!position) {
            setMousePosition(null);
            return;
        }

        const currentProps = propsRef.current;

        if (boxStartRef.current) {
            hasMovedRef.current = true;
            schedulePointerPreview({ kind: 'box', position });
            return;
        }

        if (isPenDrawingRef.current) {
            hasMovedRef.current = true;
            const snapped = getSnappedPosition(position, currentProps);
            penPointsRef.current.push(snapped);
            schedulePointerPreview({ kind: 'pen' });
            return;
        }

        if (!shouldTrackPointerPreview(currentProps, drawStartRef.current, measureStartRef.current)) {
            setMousePosition(null);
            return;
        }

        setMousePosition(getSnappedPosition(position, currentProps));
    }, [schedulePointerPreview, setMousePosition]);

    const handlePointerUp = useCallback((position: Position | null, detail?: WorldPointerDetail) => {
        const currentProps = propsRef.current;

        if (boxStartRef.current && !position) {
            cancelPointerPreview();
            boxStartRef.current = null;
            boxStartDetailRef.current = null;
            setBoxStart(null);
            setBoxEnd(null);
            setDragSelectedIds([]);
            hasMovedRef.current = false;
            return;
        }

        if (isPenDrawingRef.current && !position) {
            cancelPointerPreview();
            setIsPenDrawing(false);
            isPenDrawingRef.current = false;
            penPointsRef.current = [];
            setPenPoints([]);
            hasMovedRef.current = false;
            return;
        }

        if (boxStartRef.current && position) {
            cancelPointerPreview();
            const bounds = buildBounds(boxStartRef.current, position);
            const startDetail = boxStartDetailRef.current;
            const pointerDistance = startDetail && detail
                ? Math.hypot(detail.localX - startDetail.localX, detail.localY - startDetail.localY)
                : CLICK_DISTANCE_THRESHOLD;

            if (currentProps.toolMode === ToolMode.CLASSIFY_BUILDING) {
                const startPointer = startDetail ? getPointerClientPoint(startDetail.originalEvent) : null;
                const endPointer = detail ? getPointerClientPoint(detail.originalEvent) : null;
                const isShiftDrag = Boolean(startDetail && hasShiftKey(startDetail.originalEvent))
                    || Boolean(detail && hasShiftKey(detail.originalEvent));

                if (pointerDistance < CLICK_DISTANCE_THRESHOLD) {
                    const feature = endPointer && detail?.originalEvent
                        ? queryRenderedBuildingAtPointer(adapter, endPointer, detail.originalEvent)
                        : null;
                    const building = feature
                        ? createClassificationFromFeature(feature, currentProps)
                        : createBuildingClassification({
                            center: position,
                            selectedFaction: currentProps.selectedFaction,
                            factions: currentProps.factions,
                            source: 'MANUAL',
                        });

                    commitBuildingClassifications(currentProps, [building]);
                } else if (isShiftDrag && startPointer && endPointer) {
                    const features = adapter?.queryRenderedBuildingsInScreenBox?.(
                        startPointer.clientX,
                        startPointer.clientY,
                        endPointer.clientX,
                        endPointer.clientY,
                    ) ?? [];

                    commitBuildingClassifications(
                        currentProps,
                        features.map((feature) => createClassificationFromFeature(feature, currentProps)),
                    );
                } else {
                    commitBuildingClassifications(currentProps, [
                        createBuildingClassification({
                            center: getBoundsCenter(bounds),
                            footprint: getBoundsFootprint(bounds),
                            selectedFaction: currentProps.selectedFaction,
                            factions: currentProps.factions,
                            source: 'MANUAL',
                        }),
                    ]);
                }
            } else if (currentProps.toolMode === ToolMode.SELECT && pointerDistance >= CLICK_DISTANCE_THRESHOLD) {
                const inBoxIds = currentProps.units
                    .filter((unit) => containsPosition(bounds, unit.position))
                    .map((unit) => unit.id);

                currentProps.onSetSelectionIds(
                    'UNIT',
                    hasSelectionType(currentProps.selection, 'UNIT')
                        ? Array.from(new Set(addSelectionIds(currentProps.selection, 'UNIT', inBoxIds)?.groups.UNIT ?? []))
                        : inBoxIds,
                );
            }

            boxStartRef.current = null;
            boxStartDetailRef.current = null;
            setBoxStart(null);
            setBoxEnd(null);
            setDragSelectedIds([]);
            return;
        }

        if (isPenDrawingRef.current) {
            cancelPointerPreview();
            const finalPoints = penPointsRef.current;
            if (finalPoints.length > 1) {
                const expiresAt = getTemporaryMarkExpiresAt(currentProps.markPersistence);
                currentProps.onAddDrawing({
                    id: generateId(),
                    points: finalPoints,
                    color: resolvePenColor(currentProps.selectedPenColor),
                    ...(expiresAt ? { expiresAt } : {}),
                });
            }
            setIsPenDrawing(false);
            isPenDrawingRef.current = false;
            penPointsRef.current = [];
        }
        hasMovedRef.current = false;
    }, [adapter, cancelPointerPreview]);

    const handleClick = useCallback((position: Position, detail: WorldPointerDetail) => {
        const currentProps = propsRef.current;
        const {
            toolMode,
            selection,
            onOpenQuickMenu,
            onAddUnit,
            onAddArrow,
            onAddRuler,
            onAddZone,
            selectedFaction,
            selectedUnitType,
            onClearSelection,
            onCloseContextMenu,
            unitDefinitions,
            setShowUnitLabels,
            colorMode,
            selectedZoneShape,
            selectedZoneColor,
            selectedZoneLabel,
            onUpdateTempShapes,
            mapTheme = 'DARK',
            factions,
            activeArrowType,
            activeArrowPathMode,
            selectedArrowColor,
            selectedArrowLabel,
        } = currentProps;

        onCloseContextMenu();

        const snapped = getSnappedPosition(position, currentProps);

        if (toolMode === ToolMode.PEN) {
            if (!hasMovedRef.current && onUpdateTempShapes) {
                onUpdateTempShapes([]);
            }
            hasMovedRef.current = false;
            return;
        }

        if (toolMode === ToolMode.CLASSIFY_BUILDING) {
            const pointer = getPointerClientPoint(detail.originalEvent);
            const feature = pointer
                ? queryRenderedBuildingAtPointer(adapter, pointer, detail.originalEvent)
                : null;
            commitBuildingClassifications(currentProps, [
                feature
                    ? createClassificationFromFeature(feature, currentProps)
                    : createBuildingClassification({
                        center: snapped,
                        selectedFaction,
                        factions,
                        source: 'MANUAL',
                    }),
            ]);
            return;
        }

        if (toolMode === ToolMode.PLACE_UNIT) {
            const unitDefinition = findKnownFactionUnitDefinition(selectedUnitType, selectedFaction, factions, unitDefinitions);
            const faction = resolveKnownFactionId(selectedFaction, factions);
            if (!unitDefinition || !faction) {
                return;
            }

            const defaultLabel = unitDefinition?.defaultLabel;

            onAddUnit({
                id: generateId(),
                faction,
                type: unitDefinition.id,
                position: snapped,
                label: defaultLabel ? sanitizeLabel(defaultLabel, TOOL_LABEL_MAX_LENGTH) : undefined,
            });

            if (defaultLabel) {
                setShowUnitLabels(true);
            }
            return;
        }

        if (toolMode === ToolMode.DRAW_ARROW) {
            if (!drawStartRef.current) {
                setDrawStart(snapped);
                return;
            }
            // A second click in the same place, or grid cell, is not an arrow yet.
            if (isSamePosition(drawStartRef.current, snapped)) {
                return;
            }

            const faction = resolveKnownFactionId(selectedFaction, factions);
            if (!faction) {
                setDrawStart(null);
                return;
            }

            const defaultArrowColor = getFactionColor(faction, factions, colorMode, mapTheme);
            const arrowColor = selectedArrowColor?.trim()
                ? sanitizeColor(selectedArrowColor, defaultArrowColor)
                : defaultArrowColor;
            const label = selectedArrowLabel
                ? sanitizeLabel(selectedArrowLabel, TOOL_LABEL_MAX_LENGTH)
                : '';

            onAddArrow({
                id: generateId(),
                from: drawStartRef.current,
                to: snapped,
                color: arrowColor,
                label: label || undefined,
                faction,
                arrowType: normalizeArrowType(activeArrowType),
                routeTargetRef: { type: 'POINT', position: snapped },
                ...(normalizeArrowType(activeArrowType) === 'MOVEMENT' && activeArrowPathMode === 'ROUTED'
                    ? buildRouteArrowFields({
                        start: drawStartRef.current,
                        end: snapped,
                        snapMode: 'ROAD',
                        status: 'PENDING',
                        provider: 'osm-overpass',
                    })
                    : {}),
            });
            setDrawStart(null);
            return;
        }

        if (toolMode === ToolMode.MEASURE) {
            if (!measureStartRef.current) {
                measureStartRef.current = snapped;
                setMeasureStart(snapped);
                if (onUpdateTempShapes) {
                    const currentShapes = currentProps.tempShapes || [];
                    onUpdateTempShapes(currentShapes.filter((shape) => shape.type !== 'MEASURE'));
                }
                return;
            }

            if (!isSamePosition(measureStartRef.current, snapped)) {
                const expiresAt = getTemporaryMarkExpiresAt(currentProps.markPersistence);
                onAddRuler({
                    id: generateId(),
                    from: measureStartRef.current,
                    to: snapped,
                    ...(expiresAt ? { expiresAt } : {}),
                });
            }
            measureStartRef.current = null;
            setMeasureStart(null);
            if (onUpdateTempShapes) {
                const currentShapes = currentProps.tempShapes || [];
                onUpdateTempShapes(currentShapes.filter((shape) => shape.type !== 'MEASURE'));
            }
            return;
        }

        if (toolMode === ToolMode.PLACE_ZONE) {
            const bounds = adapter?.getViewportBounds();
            const viewHeightMeters = bounds
                ? adapter?.distance(
                    { lat: bounds.north, lng: bounds.west },
                    { lat: bounds.south, lng: bounds.west },
                ) ?? 1000
                : 1000;
            const defaultSize = Math.max(100, Math.round(viewHeightMeters * 0.15));

            onAddZone({
                id: generateId(),
                type: normalizeZoneShape(selectedZoneShape),
                position: snapped,
                radius: defaultSize,
                width: defaultSize * 2,
                height: defaultSize * 2,
                color: sanitizeColor(selectedZoneColor || '#ef4444', '#ef4444'),
                label: selectedZoneLabel ? sanitizeLabel(selectedZoneLabel, TOOL_LABEL_MAX_LENGTH) : undefined,
            });
            return;
        }

        if (toolMode === ToolMode.SELECT) {
            if (currentProps.pendingLink && currentProps.onCompletePendingLinkToLocation) {
                currentProps.onCompletePendingLinkToLocation(snapped);
                return;
            }

            if (detail.originalEvent.altKey) {
                const selectedUnitId = getSelectionCount(selection) === 1
                    ? getSingleSelectedId(selection, 'UNIT')
                    : null;
                if (selectedUnitId && onOpenQuickMenu) {
                    onOpenQuickMenu(
                        detail.localX,
                        detail.localY,
                        snapped,
                        selectedUnitId,
                    );
                }
                return;
            }

            if (detail.originalEvent.shiftKey || detail.originalEvent.ctrlKey || detail.originalEvent.metaKey) {
                return;
            }

            onClearSelection();
        }
    }, [adapter]);

    const previewState = useMemo<MapInteractionPreviewState>(() => ({
        boxStart,
        boxEnd,
        dragSelectedIds,
        measureStart,
        drawStart,
        mousePos,
        isPenDrawing,
        penPoints,
        arrowRoutePreviewPoints,
    }), [
        arrowRoutePreviewPoints,
        boxEnd,
        boxStart,
        dragSelectedIds,
        drawStart,
        isPenDrawing,
        measureStart,
        mousePos,
        penPoints,
    ]);

    return {
        previewState,
        handlePointerDown,
        handlePointerMove,
        handlePointerUp,
        handleClick,
    };
}
