'use client';

import React, { createContext, useContext, useState, useCallback, ReactNode, useMemo, useRef, useEffect } from 'react';
import {
    PhaseType,
    ScenarioMapItemType,
    ScenarioState,
    ScenarioTimeline,
    Slide,
    SlideTiming,
    MapOverlay,
    AddMapImageOptions,
    Position,
    TimelineEvent,
    UnitDefinition,
    UnitTimelineEntry,
    FactionDefinition,
    UnitCategory,
    FactionUnitLibrary,
    TemplateLibraryId,
} from '../types';
import { INITIAL_STATE, DEFAULT_UNIT_DEFINITIONS, DEFAULT_FACTIONS, DEFAULT_MILITARY_TEMPLATE, DEFAULT_CIVILIAN_TEMPLATE, cloneUnitLibrary } from '../constants';
import { generateId } from '../utils/id';
import { useHistory, useUndoRedoShortcuts } from '../hooks/useHistory';
import { haversineDistance, moveGeoBounds, normalizeGeoBoundsTuple } from '../utils/spatial';
import {
    normalizeScenarioState,
    normalizeSlideCamera,
    normalizeSlideIndex,
    normalizeSlides as normalizeTimelineSlides,
    sanitizeSlideName,
    sanitizeTimelineText,
    TIMELINE_LIMITS,
} from '../utils/timelineSafety';
import {
    applyDraftToSlides,
    createDefaultScenarioTimeline,
    createScenarioProjectionCache,
    createTimelineBaseState,
    derivePhaseTimelineEntries,
    deriveTimelineFromSlides,
    hasDraftChanges,
    isTimelineMovementArrow,
    normalizeScenarioTimeline,
    projectScenarioAtTime,
    stripTimelineMovementArrows,
    type TimelineDraft,
} from '../services/timeline';
import { calculateRouteDistanceMeters, getArrowRoutePoints, normalizeRoutePoints, reshapeRouteForEndpoints, resolveRoute } from '../services/routing';

// Safe deep clone helper to avoid JSON.parse GC spikes on large payloads
const deepClone = <T,>(value: T): T => {
    if (typeof structuredClone === 'function') {
        return structuredClone(value);
    }
    return JSON.parse(JSON.stringify(value));
};

const formatEnvironmentTimeFromTimestamp = (timestamp: number): string => {
    const date = new Date(timestamp);
    const pad = (value: number) => value.toString().padStart(2, '0');
    return `${pad(date.getHours())}${pad(date.getMinutes())}`;
};

const parseEnvironmentTimeParts = (time: unknown): { hours: number; minutes: number } | null => {
    if (typeof time !== 'string') return null;
    const compact = time.replace(/\D/g, '').slice(0, 4);
    if (!/^\d{4}$/.test(compact)) return null;

    const hours = Number(compact.slice(0, 2));
    const minutes = Number(compact.slice(2, 4));
    if (hours > 23 || minutes > 59) return null;
    return { hours, minutes };
};

const applyEnvironmentTimeToTimestamp = (timestamp: number, time: unknown): number | null => {
    if (!Number.isFinite(timestamp)) return null;
    const parts = parseEnvironmentTimeParts(time);
    if (!parts) return null;

    const date = new Date(timestamp);
    date.setHours(parts.hours, parts.minutes, 0, 0);
    return date.valueOf();
};

const syncSlideTimingFromStateTime = (slide: Slide, state: ScenarioState): Slide => {
    const startsAt = slide.timing?.startsAt;
    if (typeof startsAt !== 'number' || !Number.isFinite(startsAt)) {
        return {
            ...slide,
            state,
        };
    }

    const nextStartsAt = applyEnvironmentTimeToTimestamp(startsAt, state.environment?.time);
    return {
        ...slide,
        state,
        timing: {
            ...slide.timing,
            startsAt: nextStartsAt ?? startsAt,
        },
    };
};

const createDefaultSlide = (): Slide => ({
    id: generateId(),
    state: deepClone(INITIAL_STATE),
});

const normalizeSlides = (inputSlides: unknown): Slide[] => normalizeTimelineSlides(inputSlides);

const collectTimelineItems = (state: ScenarioState): Array<{ id: string; itemType: ScenarioMapItemType; label?: string }> => {
    const items: Array<{ id: string; itemType: ScenarioMapItemType; label?: string }> = [];
    const addItems = (
        source: Array<{ id: string; label?: string; text?: string }> | undefined,
        itemType: ScenarioMapItemType,
    ) => {
        (source ?? []).forEach(item => {
            items.push({
                id: item.id,
                itemType,
                label: item.label ?? item.text,
            });
        });
    };

    addItems(state.arrows.filter(arrow => !isTimelineMovementArrow(arrow)), 'ARROW');
    addItems(state.zones, 'ZONE');
    addItems(state.annotations, 'ANNOTATION');
    addItems(state.rulers, 'RULER');
    addItems(state.drawings, 'DRAWING');
    addItems(state.mapImages, 'IMAGE');

    return items;
};

const RECORD_EVENT_ID_PREFIX = 'record:';

const getRecordEventId = (time: number): string => `${RECORD_EVENT_ID_PREFIX}${time}`;

const getRecordUnitEntryId = (time: number, unitId: string): string =>
    `${RECORD_EVENT_ID_PREFIX}${time}:unit:${unitId}`;

const getRecordItemEntryId = (time: number, itemId: string): string =>
    `${RECORD_EVENT_ID_PREFIX}${time}:item:${itemId}`;

const getPreviousRecordedPosition = (
    entries: UnitTimelineEntry[] | undefined,
    time: number,
): Position | undefined => {
    const previous = [...(entries ?? [])]
        .filter(entry => entry.time < time && entry.position && entry.position !== null)
        .sort((left, right) => right.time - left.time)[0];
    return previous?.position && previous.position !== null ? previous.position : undefined;
};

const buildRecordedRouteForUnit = (
    timeline: ScenarioTimeline,
    sourceState: ScenarioState,
    unit: ScenarioState['units'][number],
): Pick<UnitTimelineEntry, 'pathMode' | 'routePoints' | 'routeDistanceMeters'> => {
    if (timeline.settings?.movementPathMode !== 'ROUTED') return {};
    const previousPosition = getPreviousRecordedPosition(timeline.unitTracks[unit.id], timeline.clock.currentTime);
    if (!previousPosition) return {};

    // Dragging a unit reshapes its attached routed arrows to follow it, so an
    // arrow only counts as the plan for this leg while it still spans it.
    const legDistance = haversineDistance(previousPosition, unit.position);
    const endpointTolerance = Math.max(50, legDistance * 0.5);
    const routeArrow = (sourceState.arrows ?? [])
        .filter(arrow => arrow.arrowType !== 'ATTACK' && arrow.pathMode === 'ROUTED' && arrow.sourceUnitId === unit.id)
        .filter(arrow => haversineDistance(arrow.from, previousPosition) <= endpointTolerance
            && haversineDistance(arrow.to, unit.position) <= endpointTolerance)
        .map(arrow => ({ arrow, score: haversineDistance(arrow.to, unit.position) }))
        .sort((left, right) => left.score - right.score)[0]?.arrow;
    if (!routeArrow) return {};

    const routePoints = normalizeRoutePoints(
        reshapeRouteForEndpoints(getArrowRoutePoints(routeArrow, previousPosition, unit.position), previousPosition, unit.position)
    );
    if (routePoints.length < 2) return {};

    return {
        pathMode: 'ROUTED',
        routePoints,
        routeDistanceMeters: calculateRouteDistanceMeters(routePoints),
    };
};

interface RecordedRouteLeg {
    unitId: string;
    time: number;
    from: Position;
    to: Position;
}

const MIN_AUTO_ROUTE_LEG_METERS = 10;
const RECORDED_ROUTE_RESOLVE_ATTEMPTS = 3;
const RECORDED_ROUTE_RETRY_BASE_DELAY_MS = 1_200;

// Recorded legs without an arrow-derived route still deserve road-following
// playback in ROUTED mode; these legs get resolved asynchronously after Record.
const collectAutoRouteLegs = (
    timeline: ScenarioTimeline,
    sourceState: ScenarioState,
): RecordedRouteLeg[] => {
    if (timeline.settings?.movementPathMode !== 'ROUTED') return [];
    const time = timeline.clock.currentTime;
    return (sourceState.units ?? []).flatMap((unit): RecordedRouteLeg[] => {
        const previousPosition = getPreviousRecordedPosition(timeline.unitTracks[unit.id], time);
        if (!previousPosition) return [];
        if (haversineDistance(previousPosition, unit.position) < MIN_AUTO_ROUTE_LEG_METERS) return [];
        const arrowRoute = buildRecordedRouteForUnit(timeline, sourceState, unit);
        if (arrowRoute.routePoints && arrowRoute.routePoints.length >= 2) return [];
        return [{ unitId: unit.id, time, from: previousPosition, to: unit.position }];
    });
};

const isRecordedSnapshotEvent = (event: TimelineEvent | undefined): event is TimelineEvent =>
    Boolean(event?.id.startsWith(RECORD_EVENT_ID_PREFIX) && event.type === 'MOVEMENT');

const parseRecordTimeFromId = (id: string): number | null => {
    if (!id.startsWith(RECORD_EVENT_ID_PREFIX)) return null;
    const [rawTime] = id.slice(RECORD_EVENT_ID_PREFIX.length).split(':');
    const parsed = Number(rawTime);
    return Number.isFinite(parsed) ? parsed : null;
};

const getRecordedSnapshotTimes = (event: TimelineEvent): number[] => {
    const times = new Set<number>();
    if (Number.isFinite(event.time)) {
        times.add(event.time);
    }
    const idTime = parseRecordTimeFromId(event.id);
    if (idTime !== null) {
        times.add(idTime);
    }
    return [...times];
};

const removeRecordedSnapshotAtTime = (
    timeline: ScenarioTimeline,
    time: number,
): ScenarioTimeline => {
    if (!Number.isFinite(time)) return timeline;

    const unitTracks: ScenarioTimeline['unitTracks'] = {};
    Object.entries(timeline.unitTracks).forEach(([unitId, entries]) => {
        const nextEntries = entries.filter(entry => entry.time !== time);
        if (nextEntries.length > 0) {
            unitTracks[unitId] = nextEntries;
        }
    });

    const itemStates: NonNullable<ScenarioTimeline['itemStates']> = {};
    Object.entries(timeline.itemStates ?? {}).forEach(([itemId, entries]) => {
        const nextEntries = entries.filter(entry => entry.time !== time);
        if (nextEntries.length > 0) {
            itemStates[itemId] = nextEntries;
        }
    });

    return {
        ...timeline,
        unitTracks,
        itemStates,
    };
};

const moveRecordedSnapshotTime = (
    timeline: ScenarioTimeline,
    fromTime: number,
    toTime: number,
): ScenarioTimeline => {
    if (!Number.isFinite(fromTime) || !Number.isFinite(toTime) || fromTime === toTime) {
        return timeline;
    }
    const hasEntriesAtFromTime = Object.values(timeline.unitTracks).some(entries =>
        entries.some(entry => entry.time === fromTime)
    ) || Object.values(timeline.itemStates ?? {}).some(entries =>
        entries.some(entry => entry.time === fromTime)
    );
    if (!hasEntriesAtFromTime) return timeline;

    const unitTracks: ScenarioTimeline['unitTracks'] = {};
    Object.entries(timeline.unitTracks).forEach(([unitId, entries]) => {
        const movedEntries = entries
            .filter(entry => entry.time === fromTime)
            .map(entry => ({
                ...entry,
                id: getRecordUnitEntryId(toTime, entry.unitId || unitId),
                time: toTime,
            }));
        const nextEntries = [
            ...entries.filter(entry => entry.time !== fromTime && entry.time !== toTime),
            ...movedEntries,
        ].sort((left, right) => left.time - right.time);
        if (nextEntries.length > 0) {
            unitTracks[unitId] = nextEntries;
        }
    });

    const itemStates: NonNullable<ScenarioTimeline['itemStates']> = {};
    Object.entries(timeline.itemStates ?? {}).forEach(([itemId, entries]) => {
        const movedEntries = entries
            .filter(entry => entry.time === fromTime)
            .map(entry => ({
                ...entry,
                id: getRecordItemEntryId(toTime, entry.itemId || itemId),
                time: toTime,
            }));
        const nextEntries = [
            ...entries.filter(entry => entry.time !== fromTime && entry.time !== toTime),
            ...movedEntries,
        ].sort((left, right) => left.time - right.time);
        if (nextEntries.length > 0) {
            itemStates[itemId] = nextEntries;
        }
    });

    return {
        ...timeline,
        unitTracks,
        itemStates,
    };
};

const recordStateSnapshotOnTimeline = (
    timeline: ScenarioTimeline,
    sourceState: ScenarioState,
    options: { addEvent?: boolean; previousState?: ScenarioState } = {},
): ScenarioTimeline => {
    const time = timeline.clock.currentTime;
    // Something without a recording is on the map all the time. When it is removed, it has
    // to be recorded first that it was there until now.
    const wasThereBefore = timeline.clock.startTime < time;
    const units = sourceState.units ?? [];
    const sourceUnitIds = new Set(units.map(unit => unit.id));
    const unitTracks = { ...timeline.unitTracks };

    units.forEach((unit) => {
        unitTracks[unit.id] = [
            ...(unitTracks[unit.id] ?? []).filter(existing => existing.time !== time),
            {
                id: getRecordUnitEntryId(time, unit.id),
                unitId: unit.id,
                time,
                position: unit.position,
                status: unit.status,
                label: unit.label,
                ...buildRecordedRouteForUnit(timeline, sourceState, unit),
            },
        ].sort((left, right) => left.time - right.time);
    });

    (options.previousState?.units ?? []).forEach((unit) => {
        if (sourceUnitIds.has(unit.id) || unitTracks[unit.id]?.length) return;
        const startTime = timeline.clock.startTime;
        unitTracks[unit.id] = wasThereBefore
            ? [{ id: getRecordUnitEntryId(startTime, unit.id), unitId: unit.id, time: startTime, position: unit.position }]
            : [];
    });

    Object.keys(unitTracks).forEach((unitId) => {
        if (sourceUnitIds.has(unitId)) return;
        unitTracks[unitId] = [
            ...unitTracks[unitId].filter(existing => existing.time !== time),
            {
                id: getRecordUnitEntryId(time, unitId),
                unitId,
                time,
                position: null,
            },
        ].sort((left, right) => left.time - right.time);
    });

    const visibleItems = collectTimelineItems(sourceState);
    const visibleItemIds = new Set(visibleItems.map(item => item.id));
    const itemStates: NonNullable<ScenarioTimeline['itemStates']> = { ...(timeline.itemStates ?? {}) };

    visibleItems.forEach((item) => {
        itemStates[item.id] = [
            ...(itemStates[item.id] ?? []).filter(existing => existing.time !== time),
            {
                id: getRecordItemEntryId(time, item.id),
                itemId: item.id,
                itemType: item.itemType,
                time,
                visible: true,
                label: item.label,
            },
        ].sort((left, right) => left.time - right.time);
    });

    (options.previousState ? collectTimelineItems(options.previousState) : []).forEach(({ id, itemType, label }) => {
        if (visibleItemIds.has(id) || itemStates[id]?.length) return;
        const hide = { itemId: id, itemType, label, time, visible: false, id: getRecordItemEntryId(time, id) };
        const startTime = timeline.clock.startTime;
        itemStates[id] = wasThereBefore
            ? [{ ...hide, id: getRecordItemEntryId(startTime, id), time: startTime, visible: true }, hide]
            : [hide];
    });

    Object.entries(itemStates).forEach(([itemId, entries]) => {
        if (visibleItemIds.has(itemId) || entries.some(entry => entry.time === time)) return;
        const latest = [...entries].sort((left, right) => right.time - left.time)[0];
        itemStates[itemId] = [
            ...entries,
            {
                id: getRecordItemEntryId(time, itemId),
                itemId,
                itemType: latest?.itemType ?? 'ANNOTATION',
                time,
                visible: false,
                label: latest?.label,
            },
        ].sort((left, right) => left.time - right.time);
    });

    const nextTimeline: ScenarioTimeline = {
        ...timeline,
        unitTracks,
        itemStates,
    };

    if (!options.addEvent) return nextTimeline;

    const eventId = getRecordEventId(time);
    const recordEvent: TimelineEvent = {
        id: eventId,
        time,
        type: 'MOVEMENT',
        title: units.length === 1 ? 'Recorded 1 unit' : `Recorded ${units.length} units`,
        description: 'Keyframe recorded from the active scenario state.',
        source: 'USER',
        audienceVisible: false,
    };

    return {
        ...nextTimeline,
        events: [
            ...timeline.events.filter(event => event.id !== eventId),
            recordEvent,
        ].sort((left, right) => left.time - right.time),
    };
};

interface ScenarioContextType {
    // Scenario metadata
    scenarioName: string;
    setScenarioName: (name: string) => void;

    // Slides
    slides: Slide[];
    setSlides: React.Dispatch<React.SetStateAction<Slide[]>>;
    currentSlideIndex: number;
    setCurrentSlideIndex: React.Dispatch<React.SetStateAction<number>>;
    currentState: ScenarioState;
    scenarioTimeline: ScenarioTimeline;
    setScenarioTimeline: React.Dispatch<React.SetStateAction<ScenarioTimeline>>;
    /** Map edits in time mode that Record has not been pressed for. Moving in time drops them. */
    hasTimelineDraft: boolean;
    /** The phases and the timeline with those edits recorded, so that a save never leaves them out. */
    slidesToSave: Slide[];
    timelineToSave: ScenarioTimeline;

    // Definitions (custom units and factions)
    unitDefinitions: UnitDefinition[];
    setUnitDefinitions: React.Dispatch<React.SetStateAction<UnitDefinition[]>>;
    factions: FactionDefinition[];
    setFactions: React.Dispatch<React.SetStateAction<FactionDefinition[]>>;

    // State update handlers
    handleStateUpdate: (newState: ScenarioState) => void;
    handleUpdateNotes: (notes: string) => void;
    handleUpdateOperationalNotes: (operationalNotes: string) => void;
    handleUpdateROE: (roe: string) => void;

    // Slide management
    handleAddSlide: () => void;
    handleCopySlide: (index: number) => void;
    handleDeleteSlide: (index: number) => void;
    handleMoveSlide: (fromIndex: number, toIndex: number) => void;
    handleRenameSlide: (id: string, newName: string) => void;
    handleUpdateSlideNotes: (id: string, notes: string) => void;
    handleUpdateSlideTiming: (id: string, timing: SlideTiming | undefined) => void;
    handleUpdateSlidePhaseType: (id: string, phaseType: PhaseType | undefined) => void;
    handleNavigateSlide: (direction: -1 | 1) => void;
    handleReplaceSlides: (newSlides: Slide[]) => void;
    setSlideCamera: (slideId: string, camera: { center: Position; zoom: number } | null) => void;
    setTimelineMode: (mode: ScenarioTimeline['clock']['mode']) => void;
    setScenarioTime: (timestamp: number) => void;
    addTimelineEvent: (event: Omit<TimelineEvent, 'id'> & { id?: string }) => string;
    deleteTimelineEvent: (eventId: string) => void;
    recordCurrentStateAtTime: () => number;
    generateTimelineFromSlides: () => void;

    // Scenario actions
    resetScenario: () => void;
    handleAddMapImage: (imageUrl: string, options?: AddMapImageOptions) => string;

    // ===== Per-Faction Library Management =====

    // Faction CRUD
    addFaction: (faction: Omit<FactionDefinition, 'unitLibrary'>, templateId?: TemplateLibraryId) => void;
    updateFaction: (factionId: string, updates: Partial<Omit<FactionDefinition, 'id' | 'unitLibrary'>>) => void;
    removeFaction: (factionId: string) => { removedUnitCount: number };
    duplicateFaction: (factionId: string, newLabel?: string) => string | null;

    // Get faction library
    getFactionLibrary: (factionId: string) => FactionUnitLibrary | null;

    // Unit management within faction
    addUnitToFaction: (factionId: string, unit: UnitDefinition) => void;
    updateUnitInFaction: (factionId: string, unitId: string, updates: Partial<Omit<UnitDefinition, 'id'>>) => void;
    removeUnitFromFaction: (factionId: string, unitId: string) => void;

    // Category management within faction
    addCategoryToFaction: (factionId: string, category: Omit<UnitCategory, 'id' | 'order'>) => string;
    updateCategoryInFaction: (factionId: string, categoryId: string, updates: Partial<Omit<UnitCategory, 'id'>>) => void;
    removeCategoryFromFaction: (factionId: string, categoryId: string) => void;

    // Template functions
    importFromTemplate: (factionId: string, templateId: TemplateLibraryId, merge?: boolean) => void;
    resetFactionLibrary: (factionId: string, templateId?: TemplateLibraryId) => void;

    // Default label propagation
    updateFactionDefaultLabel: (factionId: string, newLabel: string, propagateToExisting?: boolean) => number;

    // Undo/Redo
    undo: () => void;
    redo: () => void;
    canUndo: boolean;
    canRedo: boolean;
    clearHistory: (newState?: Slide[]) => void;
    /** Changes the phases without a step to undo, for what the user has not done themselves. */
    amendSlides: (change: (slides: Slide[]) => Slide[]) => void;
}

const ScenarioContext = createContext<ScenarioContextType | null>(null);

interface ScenarioProviderProps {
    children: ReactNode;
}

type ScenarioStateSlice = Pick<ScenarioContextType,
    'scenarioName' |
    'slides' |
    'currentSlideIndex' |
    'currentState' |
    'scenarioTimeline' |
    'hasTimelineDraft' |
    'slidesToSave' |
    'timelineToSave' |
    'unitDefinitions' |
    'factions' |
    'canUndo' |
    'canRedo'>;

type ScenarioActionsSlice = Omit<ScenarioContextType, keyof ScenarioStateSlice>;

const ScenarioStateContext = createContext<ScenarioStateSlice | null>(null);
const ScenarioActionsContext = createContext<ScenarioActionsSlice | null>(null);

export const ScenarioProvider: React.FC<ScenarioProviderProps> = ({ children }) => {
    const [scenarioName, setScenarioName] = useState<string>("Operation Sandbox");

    // Use history for undo/redo support on slides
    const {
        state: slides,
        setState: setHistorySlides,
        undo,
        redo,
        canUndo,
        canRedo,
        clear: clearHistory,
        replaceState: replaceSlides,
    } = useHistory<Slide[]>(
        [createDefaultSlide()],
        { maxHistoryLength: 50, debounceMs: 300 }
    );

    const [scenarioTimelineState, setScenarioTimelineState] = useState<ScenarioTimeline>(() => createDefaultScenarioTimeline());
    const [eventTimelineDraftState, setEventTimelineDraftState] = useState<TimelineDraft | null>(null);
    const setScenarioTimeline: React.Dispatch<React.SetStateAction<ScenarioTimeline>> = useCallback((action) => {
        setScenarioTimelineState(prev => normalizeScenarioTimeline(
            typeof action === 'function' ? action(prev) : action
        ));
    }, []);

    // Wrapper to maintain setSlides API compatibility
    const setSlides: React.Dispatch<React.SetStateAction<Slide[]>> = useCallback(
        (action) => {
            setHistorySlides(prev => {
                const nextSlides = typeof action === 'function' ? action(prev) : action;
                return normalizeSlides(nextSlides);
            });
        },
        [setHistorySlides]
    );

    const [currentSlideIndexState, setCurrentSlideIndexState] = useState(0);
    const currentSlideIndexRef = useRef(currentSlideIndexState);
    const setCurrentSlideIndex: React.Dispatch<React.SetStateAction<number>> = useCallback((action) => {
        const next = typeof action === 'function'
            ? action(currentSlideIndexRef.current)
            : action;
        const normalizedNext = normalizeSlideIndex(next, Number.MAX_SAFE_INTEGER);
        currentSlideIndexRef.current = normalizedNext;
        setCurrentSlideIndexState(normalizedNext);
    }, []);
    const currentSlideIndex = currentSlideIndexState;

    // Unit & Faction Definitions
    const [unitDefinitions, setUnitDefinitions] = useState<UnitDefinition[]>(DEFAULT_UNIT_DEFINITIONS);
    const [factions, setFactions] = useState<FactionDefinition[]>(DEFAULT_FACTIONS);

    // Wire up keyboard shortcuts for undo/redo (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+Y)
    useUndoRedoShortcuts(undo, redo, canUndo, canRedo);

    useEffect(() => {
        const safeIndex = normalizeSlideIndex(currentSlideIndexRef.current, slides.length);
        if (safeIndex !== currentSlideIndexRef.current || safeIndex !== currentSlideIndexState) {
            currentSlideIndexRef.current = safeIndex;
            setCurrentSlideIndexState(safeIndex);
        }
    }, [currentSlideIndexState, slides.length]);

    const safeSlideIndex = normalizeSlideIndex(currentSlideIndex, slides.length);
    const currentSlide = slides[safeSlideIndex];
    const baseCurrentState = currentSlide?.state ?? deepClone(INITIAL_STATE);
    const scenarioTimeline = scenarioTimelineState;
    const eventTimelineBaseState = useMemo(
        () => createTimelineBaseState(slides, INITIAL_STATE),
        [slides],
    );
    // The cache keeps projected unit/arrow identities stable across playback
    // ticks so memoized map items only re-render when a unit actually moves.
    const projectionCacheRef = useRef(createScenarioProjectionCache());
    const projectedEventTimelineState = useMemo(
        () => (scenarioTimeline.clock.mode === 'EVENT_TIMELINE'
            ? projectScenarioAtTime(eventTimelineBaseState, scenarioTimeline, scenarioTimeline.clock.currentTime, projectionCacheRef.current)
            : null),
        [eventTimelineBaseState, scenarioTimeline],
    );
    const currentState = scenarioTimeline.clock.mode === 'EVENT_TIMELINE'
        ? eventTimelineDraftState?.state ?? projectedEventTimelineState ?? baseCurrentState
        : baseCurrentState;
    const currentStateRef = useRef(currentState);
    currentStateRef.current = currentState;

    const hasTimelineDraft = useMemo(
        () => eventTimelineDraftState !== null && hasDraftChanges(eventTimelineDraftState),
        [eventTimelineDraftState],
    );
    const slidesToSave = useMemo(() => (
        eventTimelineDraftState && hasTimelineDraft
            ? normalizeSlides(applyDraftToSlides(slides, eventTimelineDraftState))
            : slides
    ), [eventTimelineDraftState, hasTimelineDraft, slides]);
    const timelineToSave = useMemo(() => (
        eventTimelineDraftState && hasTimelineDraft
            ? normalizeScenarioTimeline(recordStateSnapshotOnTimeline(scenarioTimeline, eventTimelineDraftState.state, {
                addEvent: true,
                previousState: eventTimelineDraftState.base,
            }))
            : scenarioTimeline
    ), [eventTimelineDraftState, hasTimelineDraft, scenarioTimeline]);

    useEffect(() => {
        if (scenarioTimeline.clock.mode !== 'PHASE_DECK') return;

        const phaseTime = derivePhaseTimelineEntries(slides, scenarioTimeline.clock.startTime)[safeSlideIndex]?.time;
        if (typeof phaseTime !== 'number' || !Number.isFinite(phaseTime) || phaseTime === scenarioTimeline.clock.currentTime) return;

        setScenarioTimeline(prev => {
            if (prev.clock.mode !== 'PHASE_DECK' || prev.clock.currentTime === phaseTime) {
                return prev;
            }

            return {
                ...prev,
                clock: {
                    ...prev.clock,
                    currentTime: phaseTime,
                },
            };
        });
    }, [
        safeSlideIndex,
        scenarioTimeline.clock.currentTime,
        scenarioTimeline.clock.mode,
        scenarioTimeline.clock.startTime,
        setScenarioTimeline,
        slides,
    ]);

    const handleStateUpdate = useCallback((newState: ScenarioState) => {
        const normalizedState = stripTimelineMovementArrows(normalizeScenarioState(newState));
        if (scenarioTimeline.clock.mode === 'EVENT_TIMELINE') {
            setEventTimelineDraftState(prev => ({
                base: prev?.base ?? stripTimelineMovementArrows(normalizeScenarioState(currentStateRef.current)),
                state: normalizedState,
            }));
            return;
        }

        setSlides(prev => {
            const safeSlides = normalizeSlides(prev);
            const targetIndex = normalizeSlideIndex(currentSlideIndexRef.current, safeSlides.length);
            const newSlides = [...safeSlides];
            newSlides[targetIndex] = syncSlideTimingFromStateTime(newSlides[targetIndex], normalizedState);
            return newSlides;
        });
    }, [scenarioTimeline.clock.mode, setSlides]);

    /** Texts are saved at once, also in time mode. Unrecorded map edits must not bring back the old text. */
    const updateDraftText = useCallback((text: Partial<ScenarioState>) => {
        setEventTimelineDraftState(prev => prev && {
            base: { ...prev.base, ...text },
            state: { ...prev.state, ...text },
        });
    }, []);

    const handleUpdateNotes = useCallback((notes: string) => {
        updateDraftText({ notes: sanitizeTimelineText(notes) });
        setSlides(prev => {
            const safeSlides = normalizeSlides(prev);
            const targetIndex = normalizeSlideIndex(currentSlideIndexRef.current, safeSlides.length);
            const newSlides = [...safeSlides];
            newSlides[targetIndex] = {
                ...newSlides[targetIndex],
                state: { ...newSlides[targetIndex].state, notes: sanitizeTimelineText(notes) }
            };
            return newSlides;
        });
    }, [setSlides, updateDraftText]);

    const handleUpdateOperationalNotes = useCallback((operationalNotes: string) => {
        updateDraftText({ operationalNotes: sanitizeTimelineText(operationalNotes) });
        setSlides(prev => {
            const safeSlides = normalizeSlides(prev);
            const targetIndex = normalizeSlideIndex(currentSlideIndexRef.current, safeSlides.length);
            const newSlides = [...safeSlides];
            newSlides[targetIndex] = {
                ...newSlides[targetIndex],
                state: { ...newSlides[targetIndex].state, operationalNotes: sanitizeTimelineText(operationalNotes) }
            };
            return newSlides;
        });
    }, [setSlides, updateDraftText]);

    const handleUpdateROE = useCallback((roe: string) => {
        updateDraftText({ roe: sanitizeTimelineText(roe) });
        setSlides(prev => {
            const safeSlides = normalizeSlides(prev);
            const targetIndex = normalizeSlideIndex(currentSlideIndexRef.current, safeSlides.length);
            const newSlides = [...safeSlides];
            newSlides[targetIndex] = {
                ...newSlides[targetIndex],
                state: { ...newSlides[targetIndex].state, roe: sanitizeTimelineText(roe) }
            };
            return newSlides;
        });
    }, [setSlides, updateDraftText]);

    const handleAddSlide = useCallback(() => {
        setSlides(prev => {
            const safeSlides = normalizeSlides(prev);
            const sourceIndex = normalizeSlideIndex(currentSlideIndexRef.current, safeSlides.length);
            const sourceSlide = safeSlides[sourceIndex];
            const sourceDuration = sourceSlide?.timing?.durationMinutes ?? 60;
            const nextTiming = typeof sourceSlide?.timing?.startsAt === 'number'
                ? {
                    startsAt: sourceSlide.timing.startsAt + sourceDuration * 60 * 1000,
                    durationMinutes: sourceDuration,
                }
                : undefined;
            const newSlide: Slide = {
                id: generateId(),
                state: deepClone(INITIAL_STATE),
                camera: normalizeSlideCamera(sourceSlide?.camera),
                timing: nextTiming,
            };
            const newSlides = [...safeSlides, newSlide];
            setCurrentSlideIndex(newSlides.length - 1);
            return newSlides;
        });
    }, [setSlides, setCurrentSlideIndex]);

    const handleCopySlide = useCallback((index: number) => {
        setSlides(prev => {
            const safeSlides = normalizeSlides(prev);
            if (index < 0 || index >= safeSlides.length) return safeSlides;

            const slideToCopy = safeSlides[index];
            const newSlide: Slide = {
                id: generateId(),
                name: slideToCopy.name ? `${slideToCopy.name} (Copy)` : undefined,
                state: normalizeScenarioState(deepClone(slideToCopy.state)),
                camera: normalizeSlideCamera(slideToCopy.camera),
                notes: slideToCopy.notes ? sanitizeTimelineText(slideToCopy.notes, TIMELINE_LIMITS.speakerNotesMaxLength) : undefined,
                timing: slideToCopy.timing ? deepClone(slideToCopy.timing) : undefined,
                phaseType: slideToCopy.phaseType,
            };
            const insertIndex = index + 1;
            const newSlides = [...safeSlides];
            newSlides.splice(insertIndex, 0, newSlide);
            setCurrentSlideIndex(insertIndex);
            return newSlides;
        });
    }, [setCurrentSlideIndex, setSlides]);

    const handleDeleteSlide = useCallback((index: number) => {
        setSlides(prev => {
            const safeSlides = normalizeSlides(prev);
            if (safeSlides.length <= 1) return safeSlides;
            if (index < 0 || index >= safeSlides.length) return safeSlides;

            const newSlides = safeSlides.filter((_, i) => i !== index);
            // Update currentSlideIndex based on new slides array length
            setCurrentSlideIndex(currIdx => {
                const safeCurrentIndex = normalizeSlideIndex(currIdx, safeSlides.length);
                if (safeCurrentIndex > index) return safeCurrentIndex - 1;
                if (safeCurrentIndex === index) {
                    return Math.min(index, newSlides.length - 1);
                }
                return safeCurrentIndex;
            });
            return newSlides;
        });
    }, [setCurrentSlideIndex, setSlides]);

    const handleMoveSlide = useCallback((fromIndex: number, toIndex: number) => {
        if (fromIndex === toIndex) return;
        setSlides(prev => {
            const safeSlides = normalizeSlides(prev);
            if (
                fromIndex < 0 || fromIndex >= safeSlides.length ||
                toIndex < 0 || toIndex >= safeSlides.length
            ) {
                return safeSlides;
            }

            const activeSlideIndex = normalizeSlideIndex(currentSlideIndexRef.current, safeSlides.length);
            const currentSlideId = safeSlides[activeSlideIndex]?.id;
            const newSlides = [...safeSlides];
            const [movedSlide] = newSlides.splice(fromIndex, 1);
            newSlides.splice(toIndex, 0, movedSlide);
            const newCurrentIndex = currentSlideId
                ? newSlides.findIndex(s => s.id === currentSlideId)
                : -1;
            setCurrentSlideIndex(newCurrentIndex >= 0 ? newCurrentIndex : 0);
            return newSlides;
        });
    }, [setSlides, setCurrentSlideIndex]);

    const handleRenameSlide = useCallback((id: string, newName: string) => {
        const safeName = sanitizeSlideName(newName);
        setSlides(prev => prev.map(s =>
            s.id === id ? { ...s, name: safeName } : s
        ));
    }, [setSlides]);

    const handleUpdateSlideNotes = useCallback((id: string, notes: string) => {
        const safeNotes = sanitizeTimelineText(notes, TIMELINE_LIMITS.speakerNotesMaxLength);
        setSlides(prev => prev.map(s =>
            s.id === id ? { ...s, notes: safeNotes || undefined } : s
        ));
    }, [setSlides]);

    const handleUpdateSlideTiming = useCallback((id: string, timing: SlideTiming | undefined) => {
        setSlides(prev => prev.map(s => {
            if (s.id !== id) return s;
            const startsAt = typeof timing?.startsAt === 'number' && Number.isFinite(timing.startsAt)
                ? timing.startsAt
                : undefined;
            const safeTiming = timing
                ? {
                    ...(startsAt !== undefined ? { startsAt } : {}),
                    ...(typeof timing.durationMinutes === 'number' && Number.isFinite(timing.durationMinutes) && timing.durationMinutes > 0
                        ? { durationMinutes: Math.min(24 * 60, Math.floor(timing.durationMinutes)) }
                        : {}),
                    ...(timing.label ? { label: sanitizeTimelineText(timing.label, TIMELINE_LIMITS.timingLabelMaxLength).trim() } : {}),
                }
                : undefined;
            const nextState = startsAt !== undefined
                ? {
                    ...s.state,
                    environment: {
                        ...s.state.environment,
                        time: formatEnvironmentTimeFromTimestamp(startsAt),
                    },
                }
                : s.state;
            return {
                ...s,
                state: nextState,
                timing: safeTiming && Object.keys(safeTiming).length > 0 ? safeTiming : undefined,
            };
        }));
    }, [setSlides]);

    const handleUpdateSlidePhaseType = useCallback((id: string, phaseType: PhaseType | undefined) => {
        setSlides(prev => prev.map(s => (
            s.id === id ? { ...s, phaseType } : s
        )));
    }, [setSlides]);

    const setSlideCamera = useCallback((slideId: string, camera: { center: Position; zoom: number } | null) => {
        const safeCamera = camera ? normalizeSlideCamera(camera) : undefined;
        setSlides(prev => prev.map(slide =>
            slide.id === slideId
                ? { ...slide, camera: safeCamera }
                : slide
        ));
    }, [setSlides]);

    const handleNavigateSlide = useCallback((direction: -1 | 1) => {
        const slideCount = slides.length;
        setCurrentSlideIndex(prev => {
            const safeCurrentIndex = normalizeSlideIndex(prev, slideCount);
            const next = safeCurrentIndex + direction;
            if (next >= 0 && next < slideCount) return next;
            return safeCurrentIndex;
        });
    }, [setCurrentSlideIndex, slides.length]);

    const handleReplaceSlides = useCallback((newSlides: Slide[]) => {
        // Undo must not lead back into the scenario that was open before.
        clearHistory(normalizeSlides(newSlides));
        setCurrentSlideIndex(0);
        setEventTimelineDraftState(null);
    }, [clearHistory, setCurrentSlideIndex]);

    const amendSlides = useCallback((change: (slides: Slide[]) => Slide[]) => {
        replaceSlides(prev => normalizeSlides(change(prev)));
    }, [replaceSlides]);

    const resetScenario = useCallback(() => {
        // Clear history when resetting to avoid confusion
        clearHistory([createDefaultSlide()]);
        setScenarioName("New Operation");
        setCurrentSlideIndex(0);
        setScenarioTimeline(createDefaultScenarioTimeline());
        setEventTimelineDraftState(null);
        setUnitDefinitions(DEFAULT_UNIT_DEFINITIONS);
        setFactions(DEFAULT_FACTIONS);
    }, [clearHistory, setCurrentSlideIndex, setScenarioTimeline]);

    const setTimelineMode = useCallback((mode: ScenarioTimeline['clock']['mode']) => {
        setScenarioTimeline(prev => {
            return {
                ...prev,
                clock: {
                    ...prev.clock,
                    mode,
                },
            };
        });
        setEventTimelineDraftState(null);
    }, [setScenarioTimeline]);

    const setScenarioTime = useCallback((timestamp: number) => {
        if (!Number.isFinite(timestamp)) return;
        // Hot path during playback/scrubbing: update only the clock so track,
        // event, and settings identities survive and skip full renormalization.
        setScenarioTimelineState(prev => (prev.clock.currentTime === timestamp
            ? prev
            : {
                ...prev,
                clock: {
                    ...prev.clock,
                    currentTime: timestamp,
                },
            }));
        setEventTimelineDraftState(null);
    }, []);

    const addTimelineEvent = useCallback((event: Omit<TimelineEvent, 'id'> & { id?: string }): string => {
        const requestedId = event.id || generateId();
        const isRecordingUpdate = requestedId.startsWith(RECORD_EVENT_ID_PREFIX);
        const id = isRecordingUpdate && Number.isFinite(event.time)
            ? getRecordEventId(event.time)
            : requestedId;
        const newEvent: TimelineEvent = {
            ...event,
            id,
            type: isRecordingUpdate ? 'MOVEMENT' : event.type,
            source: isRecordingUpdate ? 'USER' : event.source,
            title: sanitizeTimelineText(event.title, 160).trim() || 'Timeline Event',
            description: event.description ? sanitizeTimelineText(event.description, 2000) : undefined,
        };
        setScenarioTimeline(prev => {
            const existingEvent = prev.events.find(item => item.id === requestedId);
            const nextTimeline = isRecordedSnapshotEvent(existingEvent)
                ? getRecordedSnapshotTimes(existingEvent).reduce(
                    (timeline, time) => moveRecordedSnapshotTime(timeline, time, newEvent.time),
                    prev,
                )
                : prev;
            const replacedEventIds = new Set([requestedId, id]);

            return {
                ...nextTimeline,
                events: [
                    ...nextTimeline.events.filter(item => !replacedEventIds.has(item.id)),
                    newEvent,
                ].sort((left, right) => left.time - right.time),
            };
        });
        return id;
    }, [setScenarioTimeline]);

    const deleteTimelineEvent = useCallback((eventId: string) => {
        const safeId = sanitizeTimelineText(eventId, 160).trim();
        if (!safeId) return;
        setScenarioTimeline(prev => {
            const deletedEvent = prev.events.find(event => event.id === safeId);
            const nextTimeline = {
                ...prev,
                events: prev.events.filter(event => event.id !== safeId),
            };

            return isRecordedSnapshotEvent(deletedEvent)
                ? getRecordedSnapshotTimes(deletedEvent).reduce(removeRecordedSnapshotAtTime, nextTimeline)
                : nextTimeline;
        });
        setEventTimelineDraftState(null);
    }, [setScenarioTimeline]);

    const applyRecordedRouteToEntry = useCallback((leg: RecordedRouteLeg, points: Position[]) => {
        setScenarioTimeline(prev => {
            const entries = prev.unitTracks[leg.unitId];
            if (!entries) return prev;
            const index = entries.findIndex(entry => entry.time === leg.time);
            if (index < 0) return prev;
            const entry = entries[index];
            // The keyframe may have been re-recorded or retimed while the route
            // was resolving; only attach the route to the leg it was built for.
            if (!entry.position || entry.position.lat !== leg.to.lat || entry.position.lng !== leg.to.lng) return prev;
            if (entry.pathMode === 'ROUTED' && entry.routePoints && entry.routePoints.length >= 2) return prev;
            const routePoints = normalizeRoutePoints(reshapeRouteForEndpoints(points, leg.from, leg.to));
            if (routePoints.length < 2) return prev;
            const nextEntries = [...entries];
            nextEntries[index] = {
                ...entry,
                pathMode: 'ROUTED',
                routePoints,
                routeDistanceMeters: calculateRouteDistanceMeters(routePoints),
            };
            return {
                ...prev,
                unitTracks: { ...prev.unitTracks, [leg.unitId]: nextEntries },
            };
        });
    }, [setScenarioTimeline]);

    const resolveRecordedRouteLeg = useCallback((leg: RecordedRouteLeg) => {
        // The public routing services are rate-limited and occasionally return a
        // transient failure, which previously left the leg permanently straight.
        // Retry a couple of times with backoff before giving up so Route mode is
        // reliable rather than intermittent.
        const attemptResolve = async (attempt: number): Promise<void> => {
            try {
                const route = await resolveRoute({ start: leg.from, end: leg.to, snapMode: 'ROAD', preferOsrm: true });
                if (route.status !== 'FAILED' && route.status !== 'FALLBACK' && route.points && route.points.length >= 2) {
                    applyRecordedRouteToEntry(leg, route.points);
                    return;
                }
            } catch {
                // Fall through to the retry/backoff path below.
            }

            if (attempt >= RECORDED_ROUTE_RESOLVE_ATTEMPTS - 1) return;
            await new Promise<void>(resolve => setTimeout(resolve, RECORDED_ROUTE_RETRY_BASE_DELAY_MS * (attempt + 1)));
            await attemptResolve(attempt + 1);
        };

        void attemptResolve(0);
    }, [applyRecordedRouteToEntry]);

    const recordCurrentStateAtTime = useCallback((): number => {
        const recordedState = stripTimelineMovementArrows(normalizeScenarioState(currentState));
        const autoRouteLegs = collectAutoRouteLegs(scenarioTimeline, recordedState);

        const draft = scenarioTimeline.clock.mode === 'EVENT_TIMELINE' ? eventTimelineDraftState : null;
        if (draft) setSlides(prev => applyDraftToSlides(normalizeSlides(prev), draft));
        setScenarioTimeline(prev => recordStateSnapshotOnTimeline(prev, recordedState, {
            addEvent: true,
            previousState: draft?.base,
        }));
        setEventTimelineDraftState(null);
        autoRouteLegs.forEach(resolveRecordedRouteLeg);
        return recordedState.units.length;
    }, [currentState, eventTimelineDraftState, resolveRecordedRouteLeg, scenarioTimeline, setScenarioTimeline, setSlides]);

    const generateTimelineFromSlides = useCallback(() => {
        setScenarioTimeline(prev => {
            const derived = deriveTimelineFromSlides(slides, prev);
            return {
                ...derived,
                clock: {
                    ...derived.clock,
                    mode: 'EVENT_TIMELINE',
                },
            };
        });
        setEventTimelineDraftState(null);
    }, [setScenarioTimeline, slides]);

    const handleAddMapImage = useCallback((imageUrl: string, options: AddMapImageOptions = {}): string => {
        const bounds = options.bounds
            ? normalizeGeoBoundsTuple(options.bounds)
            : (() => {
                const cLat = options.center?.lat ?? 51.505;
                const cLng = options.center?.lng ?? -0.09;
                const heightDeg = 0.02;
                const widthDeg = 0.03;

                return moveGeoBounds([
                    [-heightDeg / 2, -widthDeg / 2],
                    [heightDeg / 2, widthDeg / 2],
                ], cLat, cLng);
            })();

        const newImage: MapOverlay = {
            id: generateId(),
            url: imageUrl,
            bounds,
            opacity: options.opacity ?? 0.8,
            locked: options.locked ?? false,
            label: options.label ?? 'New Map Overlay',
        };

        handleStateUpdate({
            ...currentState,
            mapImages: [...(currentState.mapImages || []), newImage]
        });
        return newImage.id;
    }, [currentState, handleStateUpdate]);

    // ===== Per-Faction Library Management =====

    // Helper to get template library by ID
    const getTemplateLibrary = useCallback((templateId: TemplateLibraryId): FactionUnitLibrary => {
        return templateId === 'CIVILIAN'
            ? cloneUnitLibrary(DEFAULT_CIVILIAN_TEMPLATE)
            : cloneUnitLibrary(DEFAULT_MILITARY_TEMPLATE);
    }, []);

    // Add a new faction
    const addFaction = useCallback((
        faction: Omit<FactionDefinition, 'unitLibrary'>,
        templateId: TemplateLibraryId = 'MILITARY'
    ) => {
        const newFaction: FactionDefinition = {
            ...faction,
            unitLibrary: getTemplateLibrary(templateId),
        };
        setFactions(prev => [...prev, newFaction]);
    }, [getTemplateLibrary]);

    // Update faction properties (not library)
    const updateFaction = useCallback((
        factionId: string,
        updates: Partial<Omit<FactionDefinition, 'id' | 'unitLibrary'>>
    ) => {
        setFactions(prev => prev.map(f =>
            f.id === factionId ? { ...f, ...updates } : f
        ));
    }, []);

    // Remove a faction (must keep at least 1)
    const removeFaction = useCallback((factionId: string): { removedUnitCount: number } => {
        if (factions.length <= 1) {
            return { removedUnitCount: 0 };
        }

        // Count units to be removed across all slides
        let removedUnitCount = 0;

        // Remove units belonging to this faction from all slides
        setSlides(prev => prev.map(slide => {
            const unitsToRemove = slide.state.units.filter(u => u.faction === factionId);
            removedUnitCount += unitsToRemove.length;

            return {
                ...slide,
                state: {
                    ...slide.state,
                    units: slide.state.units.filter(u => u.faction !== factionId),
                    // Also remove arrows associated with this faction
                    arrows: slide.state.arrows.filter(a => a.faction !== factionId),
                }
            };
        }));

        // Remove the faction
        setFactions(prev => prev.filter(f => f.id !== factionId));

        return { removedUnitCount };
    }, [factions.length, setSlides]);

    // Duplicate a faction (copy all properties + library)
    const duplicateFaction = useCallback((factionId: string, newLabel?: string): string | null => {
        const sourceFaction = factions.find(f => f.id === factionId);
        if (!sourceFaction) return null;

        // Generate new ID
        const newId = `${sourceFaction.id}_${Date.now()}`;

        // Generate label with numbering (e.g., "OPFOR 2")
        let label = newLabel;
        if (!label) {
            const baseLabel = sourceFaction.label;
            const existingLabels = factions.map(f => f.label);
            let counter = 2;
            label = `${baseLabel} ${counter}`;
            while (existingLabels.includes(label)) {
                counter++;
                label = `${baseLabel} ${counter}`;
            }
        }

        const newFaction: FactionDefinition = {
            ...sourceFaction,
            id: newId,
            label,
            unitLibrary: cloneUnitLibrary(sourceFaction.unitLibrary),
        };

        setFactions(prev => [...prev, newFaction]);
        return newId;
    }, [factions]);

    // Get faction's unit library
    const getFactionLibrary = useCallback((factionId: string): FactionUnitLibrary | null => {
        const faction = factions.find(f => f.id === factionId);
        return faction?.unitLibrary ?? null;
    }, [factions]);

    // Add unit to faction's library
    const addUnitToFaction = useCallback((factionId: string, unit: UnitDefinition) => {
        setFactions(prev => prev.map(f => {
            if (f.id !== factionId) return f;
            return {
                ...f,
                unitLibrary: {
                    ...f.unitLibrary,
                    units: [...f.unitLibrary.units, unit],
                }
            };
        }));
    }, []);

    // Update unit in faction's library
    const updateUnitInFaction = useCallback((
        factionId: string,
        unitId: string,
        updates: Partial<Omit<UnitDefinition, 'id'>>
    ) => {
        setFactions(prev => prev.map(f => {
            if (f.id !== factionId) return f;
            return {
                ...f,
                unitLibrary: {
                    ...f.unitLibrary,
                    units: f.unitLibrary.units.map(u =>
                        u.id === unitId ? { ...u, ...updates } : u
                    ),
                }
            };
        }));
    }, []);

    // Remove unit from faction's library
    const removeUnitFromFaction = useCallback((factionId: string, unitId: string) => {
        setFactions(prev => prev.map(f => {
            if (f.id !== factionId) return f;
            return {
                ...f,
                unitLibrary: {
                    ...f.unitLibrary,
                    units: f.unitLibrary.units.filter(u => u.id !== unitId),
                }
            };
        }));
    }, []);

    // Add category to faction
    const addCategoryToFaction = useCallback((
        factionId: string,
        category: Omit<UnitCategory, 'id' | 'order'>
    ): string => {
        const newId = `cat_${Date.now()}`;

        setFactions(prev => prev.map(f => {
            if (f.id !== factionId) return f;
            const maxOrder = Math.max(0, ...f.unitLibrary.categories.map(c => c.order));
            const newCategory: UnitCategory = {
                ...category,
                id: newId,
                order: maxOrder + 1,
            };
            return {
                ...f,
                unitLibrary: {
                    ...f.unitLibrary,
                    categories: [...f.unitLibrary.categories, newCategory],
                }
            };
        }));

        return newId;
    }, []);

    // Update category in faction
    const updateCategoryInFaction = useCallback((
        factionId: string,
        categoryId: string,
        updates: Partial<Omit<UnitCategory, 'id'>>
    ) => {
        setFactions(prev => prev.map(f => {
            if (f.id !== factionId) return f;
            return {
                ...f,
                unitLibrary: {
                    ...f.unitLibrary,
                    categories: f.unitLibrary.categories.map(c =>
                        c.id === categoryId ? { ...c, ...updates } : c
                    ),
                }
            };
        }));
    }, []);

    // Remove category from faction
    const removeCategoryFromFaction = useCallback((factionId: string, categoryId: string) => {
        setFactions(prev => prev.map(f => {
            if (f.id !== factionId) return f;
            return {
                ...f,
                unitLibrary: {
                    ...f.unitLibrary,
                    categories: f.unitLibrary.categories.filter(c => c.id !== categoryId),
                    // Clear categoryId from units that had this category
                    units: f.unitLibrary.units.map(u =>
                        u.categoryId === categoryId ? { ...u, categoryId: undefined } : u
                    ),
                }
            };
        }));
    }, []);

    // Import units from a template library
    const importFromTemplate = useCallback((
        factionId: string,
        templateId: TemplateLibraryId,
        merge: boolean = true
    ) => {
        const template = getTemplateLibrary(templateId);

        setFactions(prev => prev.map(f => {
            if (f.id !== factionId) return f;

            if (merge) {
                // Merge: add units that don't exist by ID
                const existingIds = new Set(f.unitLibrary.units.map(u => u.id));
                const newUnits = template.units.filter(u => !existingIds.has(u.id));
                const existingCatIds = new Set(f.unitLibrary.categories.map(c => c.id));
                const newCategories = template.categories.filter(c => !existingCatIds.has(c.id));

                return {
                    ...f,
                    unitLibrary: {
                        units: [...f.unitLibrary.units, ...newUnits],
                        categories: [...f.unitLibrary.categories, ...newCategories],
                    }
                };
            } else {
                // Replace: use template directly
                return {
                    ...f,
                    unitLibrary: template,
                };
            }
        }));
    }, [getTemplateLibrary]);

    // Reset faction library to defaults
    const resetFactionLibrary = useCallback((factionId: string, templateId?: TemplateLibraryId) => {
        setFactions(prev => prev.map(f => {
            if (f.id !== factionId) return f;

            // If no template specified, use CIVILIAN for CIV faction, MILITARY for others
            const effectiveTemplate = templateId ?? (f.id === 'CIV' ? 'CIVILIAN' : 'MILITARY');

            return {
                ...f,
                unitLibrary: getTemplateLibrary(effectiveTemplate),
            };
        }));
    }, [getTemplateLibrary]);

    // Update faction's default unit label with optional propagation
    const updateFactionDefaultLabel = useCallback((
        factionId: string,
        newLabel: string,
        propagateToExisting: boolean = false
    ): number => {
        let updatedCount = 0;

        // Update faction's default label
        setFactions(prev => prev.map(f =>
            f.id === factionId ? { ...f, defaultUnitLabel: newLabel } : f
        ));

        // Optionally propagate to existing units without custom labels
        if (propagateToExisting) {
            setSlides(prev => prev.map(slide => {
                const updatedUnits = slide.state.units.map(unit => {
                    // Only update units of this faction that don't have a custom label
                    if (unit.faction === factionId && !unit.label) {
                        updatedCount++;
                        return { ...unit, label: newLabel };
                    }
                    return unit;
                });

                return {
                    ...slide,
                    state: {
                        ...slide.state,
                        units: updatedUnits,
                    }
                };
            }));
        }

        return updatedCount;
    }, [setSlides]);

    const stateValue: ScenarioStateSlice = useMemo(() => ({
        scenarioName,
        slides,
        currentSlideIndex: safeSlideIndex,
        currentState,
        scenarioTimeline,
        hasTimelineDraft,
        slidesToSave,
        timelineToSave,
        unitDefinitions,
        factions,
        canUndo,
        canRedo,
    }), [
        scenarioName,
        slides,
        safeSlideIndex,
        currentState,
        scenarioTimeline,
        hasTimelineDraft,
        slidesToSave,
        timelineToSave,
        unitDefinitions,
        factions,
        canUndo,
        canRedo,
    ]);

    const actionsValue: ScenarioActionsSlice = useMemo(() => ({
        setScenarioName,
        setSlides,
        setScenarioTimeline,
        setCurrentSlideIndex,
        setUnitDefinitions,
        setFactions,
        handleStateUpdate,
        handleUpdateNotes,
        handleUpdateOperationalNotes,
        handleUpdateROE,
        handleAddSlide,
        handleCopySlide,
        handleDeleteSlide,
        handleMoveSlide,
        handleRenameSlide,
        handleUpdateSlideNotes,
        handleUpdateSlideTiming,
        handleUpdateSlidePhaseType,
        handleNavigateSlide,
        handleReplaceSlides,
        setSlideCamera,
        setTimelineMode,
        setScenarioTime,
        addTimelineEvent,
        deleteTimelineEvent,
        recordCurrentStateAtTime,
        generateTimelineFromSlides,
        resetScenario,
        handleAddMapImage,
        addFaction,
        updateFaction,
        removeFaction,
        duplicateFaction,
        getFactionLibrary,
        addUnitToFaction,
        updateUnitInFaction,
        removeUnitFromFaction,
        addCategoryToFaction,
        updateCategoryInFaction,
        removeCategoryFromFaction,
        importFromTemplate,
        resetFactionLibrary,
        updateFactionDefaultLabel,
        undo,
        redo,
        clearHistory,
        amendSlides,
    }), [
        setScenarioName,
        setSlides,
        setScenarioTimeline,
        setCurrentSlideIndex,
        setUnitDefinitions,
        setFactions,
        handleStateUpdate,
        handleUpdateNotes,
        handleUpdateOperationalNotes,
        handleUpdateROE,
        handleAddSlide,
        handleCopySlide,
        handleDeleteSlide,
        handleMoveSlide,
        handleRenameSlide,
        handleUpdateSlideNotes,
        handleUpdateSlideTiming,
        handleUpdateSlidePhaseType,
        handleNavigateSlide,
        handleReplaceSlides,
        setSlideCamera,
        setTimelineMode,
        setScenarioTime,
        addTimelineEvent,
        deleteTimelineEvent,
        recordCurrentStateAtTime,
        generateTimelineFromSlides,
        resetScenario,
        handleAddMapImage,
        addFaction,
        updateFaction,
        removeFaction,
        duplicateFaction,
        getFactionLibrary,
        addUnitToFaction,
        updateUnitInFaction,
        removeUnitFromFaction,
        addCategoryToFaction,
        updateCategoryInFaction,
        removeCategoryFromFaction,
        importFromTemplate,
        resetFactionLibrary,
        updateFactionDefaultLabel,
        undo,
        redo,
        clearHistory,
        amendSlides,
    ]);

    const value: ScenarioContextType = useMemo(() => ({
        ...stateValue,
        ...actionsValue,
    }), [stateValue, actionsValue]);

    return (
        <ScenarioStateContext.Provider value={stateValue}>
            <ScenarioActionsContext.Provider value={actionsValue}>
                <ScenarioContext.Provider value={value}>
                    {children}
                </ScenarioContext.Provider>
            </ScenarioActionsContext.Provider>
        </ScenarioStateContext.Provider>
    );
};

export const useScenarioContext = (): ScenarioContextType => {
    const context = useContext(ScenarioContext);
    if (!context) {
        throw new Error('useScenarioContext must be used within a ScenarioProvider');
    }
    return context;
};

export { ScenarioContext };
