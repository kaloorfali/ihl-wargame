import {
    Faction,
    MapAnnotation,
    MapArrow,
    MapDrawing,
    MapOverlay,
    MapRuler,
    MapUnit,
    MapZone,
    Position,
    ScenarioState,
    ScenarioTimeline,
    Slide,
    UnitTimelineEntry,
} from '../../types';
import {
    buildDirectRoutePoints,
    calculateRouteDistanceMeters,
    interpolateAlongRoute,
    reshapeRouteForEndpoints,
} from '../routing';

export const TIMELINE_MOVEMENT_ARROW_PREFIX = 'timeline-movement:';

const cloneValue = <T,>(state: T): T => {
    if (typeof structuredClone === 'function') {
        return structuredClone(state);
    }
    return JSON.parse(JSON.stringify(state)) as T;
};

// Projection runs on every playback tick; copying the state shell and arrays is
// enough because projection only replaces items, never mutates them in place.
const shallowCloneScenarioState = (state: ScenarioState): ScenarioState => ({
    ...state,
    units: [...(state.units ?? [])],
    arrows: [...(state.arrows ?? [])],
    zones: [...(state.zones ?? [])],
    annotations: [...(state.annotations ?? [])],
    rulers: [...(state.rulers ?? [])],
    drawings: [...(state.drawings ?? [])],
    mapImages: [...(state.mapImages ?? [])],
});

const sortEntries = (entries: UnitTimelineEntry[]): UnitTimelineEntry[] => {
    for (let index = 1; index < entries.length; index += 1) {
        if (entries[index - 1].time > entries[index].time) {
            return [...entries].sort((left, right) => left.time - right.time);
        }
    }
    return entries;
};

export const isTimelineMovementArrow = (arrow: Pick<MapArrow, 'id' | 'timelinePreview'>): boolean =>
    arrow.timelinePreview === true || arrow.id.startsWith(TIMELINE_MOVEMENT_ARROW_PREFIX);

export function stripTimelineMovementArrows(state: ScenarioState): ScenarioState {
    return {
        ...state,
        arrows: state.arrows.filter(arrow => !isTimelineMovementArrow(arrow)),
    };
}

const getTimelineMovementColor = (faction: Faction): string => {
    if (faction === 'BLUE') return '#60a5fa';
    if (faction === 'RED') return '#f87171';
    if (faction === 'CIV') return '#34d399';
    return '#a78bfa';
};

// Reusing projected unit/arrow objects across ticks keeps memoized map items
// from re-rendering while a unit is stationary.
export interface ScenarioProjectionCache {
    units: Map<string, { source: MapUnit; projected: MapUnit }>;
    movementArrows: Map<string, { previous: UnitTimelineEntry; next: UnitTimelineEntry; arrow: MapArrow }>;
}

export const createScenarioProjectionCache = (): ScenarioProjectionCache => ({
    units: new Map(),
    movementArrows: new Map(),
});

const positionsEqual = (left: Position, right: Position): boolean =>
    left === right
    || (left.lat === right.lat && left.lng === right.lng && (left.alt ?? 0) === (right.alt ?? 0));

const projectedUnitsEqual = (left: MapUnit, right: MapUnit): boolean =>
    positionsEqual(left.position, right.position)
    && left.status === right.status
    && left.label === right.label;

const interpolatePosition = (
    from: Position,
    to: Position,
    ratio: number,
): Position => ({
    lat: from.lat + (to.lat - from.lat) * ratio,
    lng: from.lng + (to.lng - from.lng) * ratio,
    ...(from.alt !== undefined || to.alt !== undefined
        ? { alt: (from.alt ?? 0) + ((to.alt ?? 0) - (from.alt ?? 0)) * ratio }
        : {}),
});

const getTimelineEntryRoutePoints = (
    previous: UnitTimelineEntry,
    next: UnitTimelineEntry,
): Position[] | null => {
    if (!previous.position || !next.position) return null;
    if (next.pathMode === 'ROUTED' && next.routePoints && next.routePoints.length >= 2) {
        return reshapeRouteForEndpoints(next.routePoints, previous.position, next.position);
    }
    if (next.via && next.via.length > 0) {
        return buildDirectRoutePoints(previous.position, next.position, next.via);
    }
    return null;
};

function projectUnit(
    unit: MapUnit,
    entries: UnitTimelineEntry[],
    timestamp: number,
    cache?: ScenarioProjectionCache,
): MapUnit | null {
    const sorted = sortEntries(entries);
    if (sorted.length === 0) return unit;

    let previous: UnitTimelineEntry | undefined;
    let next: UnitTimelineEntry | undefined;

    for (const entry of sorted) {
        if (entry.time <= timestamp) {
            previous = entry;
            continue;
        }
        next = entry;
        break;
    }

    if (!previous && next) return null;
    if (!previous && !next) return unit;

    let projected: MapUnit = { ...unit };
    if (previous?.position === null) return null;
    if (previous?.position) projected = { ...projected, position: previous.position };
    if (previous?.status) projected = { ...projected, status: previous.status };
    if (previous?.label) projected = { ...projected, label: previous.label };

    if (
        previous?.position
        && next?.position
        && next.interpolate !== false
        && next.time > previous.time
    ) {
        const ratio = (timestamp - previous.time) / (next.time - previous.time);
        const routePosition = interpolateAlongRoute(getTimelineEntryRoutePoints(previous, next) ?? undefined, ratio);
        projected = {
            ...projected,
            position: routePosition ?? interpolatePosition(previous.position, next.position, ratio),
        };
    }

    if (cache) {
        const cached = cache.units.get(unit.id);
        if (cached && cached.source === unit && projectedUnitsEqual(cached.projected, projected)) {
            return cached.projected;
        }
        cache.units.set(unit.id, { source: unit, projected });
    }

    return projected;
}

const getAdjacentPositionEntries = (
    entries: UnitTimelineEntry[],
    timestamp: number,
): { previous?: UnitTimelineEntry; next?: UnitTimelineEntry } => {
    const sorted = sortEntries(entries);
    let previous: UnitTimelineEntry | undefined;
    let next: UnitTimelineEntry | undefined;

    for (const entry of sorted) {
        if (entry.time <= timestamp) {
            if (entry.position) previous = entry;
            continue;
        }
        if (entry.position) {
            next = entry;
            break;
        }
    }

    return { previous, next };
};

const hasDifferentPosition = (from: Position, to: Position): boolean =>
    from.lat !== to.lat || from.lng !== to.lng || (from.alt ?? 0) !== (to.alt ?? 0);

function buildTimelineMovementArrows(
    projectedUnits: MapUnit[],
    timeline: ScenarioTimeline,
    timestamp: number,
    cache?: ScenarioProjectionCache,
): MapArrow[] {
    return projectedUnits.flatMap((unit): MapArrow[] => {
        const { previous, next } = getAdjacentPositionEntries(timeline.unitTracks[unit.id] ?? [], timestamp);
        if (!previous?.position || !next?.position) return [];
        if (next.interpolate === false) return [];
        if (!hasDifferentPosition(previous.position, next.position)) return [];

        const cached = cache?.movementArrows.get(unit.id);
        if (cached && cached.previous === previous && cached.next === next && cached.arrow.faction === unit.faction) {
            return [cached.arrow];
        }

        const routePoints = getTimelineEntryRoutePoints(previous, next);

        const arrow: MapArrow = {
            id: `${TIMELINE_MOVEMENT_ARROW_PREFIX}${unit.id}:${previous.time}:${next.time}`,
            from: previous.position,
            to: next.position,
            color: getTimelineMovementColor(unit.faction),
            faction: unit.faction,
            arrowType: 'MOVEMENT',
            strokeWidth: 2,
            timelinePreview: true,
            ...(routePoints && routePoints.length >= 2
                ? {
                    pathMode: 'ROUTED' as const,
                    routeStatus: 'READY' as const,
                    routeSnapMode: 'FREE' as const,
                    routePoints,
                    routeDistanceMeters: next.routeDistanceMeters ?? calculateRouteDistanceMeters(routePoints),
                }
                : {}),
        };
        cache?.movementArrows.set(unit.id, { previous, next, arrow });
        return [arrow];
    });
}

const mergeById = <T extends { id: string }>(baseItems: T[], slides: Slide[], getItems: (state: ScenarioState) => T[] | undefined): T[] => {
    const itemsById = new Map<string, T>();
    baseItems.forEach(item => itemsById.set(item.id, item));
    slides.forEach(slide => {
        (getItems(slide.state) ?? []).forEach(item => {
            if (!itemsById.has(item.id)) {
                itemsById.set(item.id, cloneValue(item));
            }
        });
    });
    return [...itemsById.values()];
};

export function createTimelineBaseState(slides: Slide[], fallbackState: ScenarioState): ScenarioState {
    const baseState = cloneValue(slides[0]?.state ?? fallbackState);

    baseState.units = mergeById<MapUnit>(baseState.units, slides, state => state.units);
    baseState.arrows = mergeById<MapArrow>(baseState.arrows, slides, state => state.arrows);
    baseState.zones = mergeById<MapZone>(baseState.zones, slides, state => state.zones);
    baseState.annotations = mergeById<MapAnnotation>(baseState.annotations, slides, state => state.annotations);
    baseState.rulers = mergeById<MapRuler>(baseState.rulers, slides, state => state.rulers);
    baseState.drawings = mergeById<MapDrawing>(baseState.drawings, slides, state => state.drawings);
    baseState.mapImages = mergeById<MapOverlay>(baseState.mapImages, slides, state => state.mapImages);

    return baseState;
}

export function projectScenarioAtTime(
    baseState: ScenarioState,
    timeline: ScenarioTimeline,
    timestamp: number = timeline.clock.currentTime,
    cache?: ScenarioProjectionCache,
): ScenarioState {
    const hasUnitTrackEntries = Object.values(timeline.unitTracks)
        .some((entries) => entries.length > 0);
    const hasItemStateEntries = Object.values(timeline.itemStates ?? {})
        .some((entries) => entries.length > 0);
    const hasStaleMovementArrows = baseState.arrows.some(isTimelineMovementArrow);

    if (!hasUnitTrackEntries && !hasItemStateEntries && !hasStaleMovementArrows) {
        return baseState;
    }

    const projectedState = stripTimelineMovementArrows(shallowCloneScenarioState(baseState));

    projectedState.units = projectedState.units
        .map((unit) => projectUnit(unit, timeline.unitTracks[unit.id] ?? [], timestamp, cache))
        .filter((unit): unit is MapUnit => unit !== null);

    if (timeline.itemStates) {
        const hiddenIds = new Set<string>();
        for (const [itemId, entries] of Object.entries(timeline.itemStates)) {
            const latest = [...entries]
                .filter(entry => entry.time <= timestamp)
                .sort((left, right) => right.time - left.time)[0];
            if (!latest) {
                hiddenIds.add(itemId);
                continue;
            }
            if (latest?.visible === false) hiddenIds.add(itemId);
        }

        if (hiddenIds.size > 0) {
            projectedState.arrows = projectedState.arrows.filter(item => !hiddenIds.has(item.id));
            projectedState.zones = projectedState.zones.filter(item => !hiddenIds.has(item.id));
            projectedState.annotations = projectedState.annotations.filter(item => !hiddenIds.has(item.id));
            projectedState.rulers = projectedState.rulers.filter(item => !hiddenIds.has(item.id));
            projectedState.drawings = projectedState.drawings.filter(item => !hiddenIds.has(item.id));
            projectedState.mapImages = projectedState.mapImages.filter(item => !hiddenIds.has(item.id));
        }
    }

    const persistentArrows = projectedState.arrows.filter(arrow => !isTimelineMovementArrow(arrow));
    projectedState.arrows = timeline.settings?.showMovementPaths === false
        ? persistentArrows
        : [
            ...persistentArrows,
            ...buildTimelineMovementArrows(projectedState.units, timeline, timestamp, cache),
        ];

    return projectedState;
}
