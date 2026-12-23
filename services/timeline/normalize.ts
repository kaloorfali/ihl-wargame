import {
    DecisionPoint,
    MapArrow,
    MapArrowPathMode,
    MapItemTimelineEntry,
    PhaseType,
    Position,
    ScenarioInject,
    ScenarioMapItemType,
    ScenarioTimeline,
    Slide,
    TimelineEvent,
    TimelineMode,
    UnitTimelineEntry,
} from '../../types';
import { generateId } from '../../utils/id';
import { haversineDistance } from '../../utils/spatial';
import { calculateRouteDistanceMeters, getArrowRoutePoints, normalizeRoutePoints } from '../routing';

export const DEFAULT_SCENARIO_START_TIME = Date.UTC(2026, 0, 1, 12, 0);
export const DEFAULT_SCENARIO_TIME_ZONE = 'UTC';
export const DEFAULT_TIMELINE_SNAP_MINUTES = 15;
export const DEFAULT_TIMELINE_PLAYBACK_SPEED = 15;
export const MIN_TIMELINE_VISIBLE_SPAN_MS = 60 * 60 * 1000;
export const DEFAULT_TIMELINE_VISIBLE_SPAN_MS = 24 * MIN_TIMELINE_VISIBLE_SPAN_MS;
export const MAX_TIMELINE_VISIBLE_SPAN_MS = 14 * 24 * MIN_TIMELINE_VISIBLE_SPAN_MS;
const TIMELINE_HOUR_MS = 60 * 60 * 1000;
const TIMELINE_DAY_MS = 24 * TIMELINE_HOUR_MS;

const VALID_TIMELINE_MODES = new Set<TimelineMode>(['PHASE_DECK', 'EVENT_TIMELINE']);
const VALID_PHASE_TYPES = new Set<PhaseType>(['SETUP', 'MOVEMENT', 'ENGAGEMENT', 'DECISION', 'DEBRIEF']);
const VALID_MAP_ITEM_TYPES = new Set<ScenarioMapItemType>(['UNIT', 'ARROW', 'RULER', 'IMAGE', 'ZONE', 'DRAWING', 'ANNOTATION']);
const VALID_MOVEMENT_PATH_MODES = new Set<MapArrowPathMode>(['STRAIGHT', 'ROUTED']);
const VALID_EVENT_TYPES = new Set<TimelineEvent['type']>([
    'PHASE',
    'INJECT',
    'DECISION',
    'ROE_CHANGE',
    'ATTACK',
    'MOVEMENT',
    'NOTE',
    'IHL_RISK',
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;

const finiteNumber = (value: unknown, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const cleanText = (value: unknown, maxLength = 300): string | undefined => {
    if (typeof value !== 'string') return undefined;
    const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLength);
    return cleaned || undefined;
};

const normalizeMovementPathMode = (value: unknown): MapArrowPathMode | undefined =>
    typeof value === 'string' && VALID_MOVEMENT_PATH_MODES.has(value as MapArrowPathMode)
        ? value as MapArrowPathMode
        : undefined;

interface TimeOfDayParts {
    hours: number;
    minutes: number;
}

export interface PhaseTimelineEntry {
    slideId: string;
    time: number;
    source: 'TIMING' | 'ENVIRONMENT' | 'FALLBACK';
}

const parseTimeOfDayParts = (value: unknown): TimeOfDayParts | null => {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    const timeOnlyMatch = /^(\d{1,2}):(\d{2})$/.exec(trimmed) ?? /^(\d{2})(\d{2})$/.exec(trimmed);
    if (!timeOnlyMatch) return null;

    const hours = Number(timeOnlyMatch[1]);
    const minutes = Number(timeOnlyMatch[2]);
    if (hours > 23 || minutes > 59) return null;
    return { hours, minutes };
};

const applyTimeOfDayUtc = (timestamp: number, timeOfDay: TimeOfDayParts): number => {
    const date = new Date(timestamp);
    date.setUTCHours(timeOfDay.hours, timeOfDay.minutes, 0, 0);
    return date.valueOf();
};

const normalizeClock = (value: unknown): ScenarioTimeline['clock'] => {
    const source = isRecord(value) ? value : {};
    const startTime = finiteNumber(source.startTime, DEFAULT_SCENARIO_START_TIME);
    const currentTime = finiteNumber(source.currentTime, startTime);
    const mode = typeof source.mode === 'string' && VALID_TIMELINE_MODES.has(source.mode as TimelineMode)
        ? source.mode as TimelineMode
        : 'PHASE_DECK';

    return {
        mode,
        startTime,
        currentTime,
        timeZone: cleanText(source.timeZone, 80) ?? DEFAULT_SCENARIO_TIME_ZONE,
        snapMinutes: Math.max(1, Math.min(1440, Math.floor(finiteNumber(source.snapMinutes, DEFAULT_TIMELINE_SNAP_MINUTES)))),
        playbackSpeed: Math.max(1, Math.min(1440, Math.floor(finiteNumber(source.playbackSpeed, DEFAULT_TIMELINE_PLAYBACK_SPEED)))),
    };
};

const normalizeTimelineSettings = (value: unknown): NonNullable<ScenarioTimeline['settings']> => {
    const source = isRecord(value) ? value : {};
    const visibleSpanMs = finiteNumber(source.visibleSpanMs, DEFAULT_TIMELINE_VISIBLE_SPAN_MS);

    return {
        visibleSpanMs: Math.max(
            MIN_TIMELINE_VISIBLE_SPAN_MS,
            Math.min(MAX_TIMELINE_VISIBLE_SPAN_MS, Math.floor(visibleSpanMs)),
        ),
        showMovementPaths: typeof source.showMovementPaths === 'boolean' ? source.showMovementPaths : true,
        movementPathMode: normalizeMovementPathMode(source.movementPathMode) ?? 'STRAIGHT',
    };
};

const normalizeEvent = (value: unknown): TimelineEvent | null => {
    if (!isRecord(value)) return null;
    const time = finiteNumber(value.time, Number.NaN);
    const title = cleanText(value.title, 160);
    if (!Number.isFinite(time) || !title) return null;
    const type = typeof value.type === 'string' && VALID_EVENT_TYPES.has(value.type as TimelineEvent['type'])
        ? value.type as TimelineEvent['type']
        : 'NOTE';

    return {
        id: cleanText(value.id, 120) ?? generateId(),
        time,
        type,
        title,
        description: cleanText(value.description, 2000),
        relatedIds: Array.isArray(value.relatedIds)
            ? value.relatedIds.map(item => cleanText(item, 120)).filter((item): item is string => Boolean(item)).slice(0, 20)
            : undefined,
        pausePlayback: typeof value.pausePlayback === 'boolean' ? value.pausePlayback : undefined,
        audienceVisible: typeof value.audienceVisible === 'boolean' ? value.audienceVisible : undefined,
        source: typeof value.source === 'string' ? value.source as TimelineEvent['source'] : undefined,
        riskLevel: typeof value.riskLevel === 'string' ? value.riskLevel as TimelineEvent['riskLevel'] : undefined,
    };
};

const normalizePosition = (value: unknown): UnitTimelineEntry['position'] | undefined => {
    if (value === null) return null;
    if (!isRecord(value)) return undefined;
    const lat = finiteNumber(value.lat, Number.NaN);
    const lng = finiteNumber(value.lng, Number.NaN);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
    return {
        lat: Math.max(-90, Math.min(90, lat)),
        lng: Math.max(-180, Math.min(180, lng)),
        ...(typeof value.alt === 'number' && Number.isFinite(value.alt) ? { alt: value.alt } : {}),
    };
};

const normalizeTimelineRoutePoints = (value: unknown): Position[] | undefined => {
    const points = Array.isArray(value)
        ? value.map(normalizePosition).filter((item): item is NonNullable<UnitTimelineEntry['position']> => Boolean(item))
        : [];
    const normalized = normalizeRoutePoints(points);
    return normalized.length >= 2 ? normalized : undefined;
};

const normalizeUnitEntry = (value: unknown, unitIdFromTrack?: string): UnitTimelineEntry | null => {
    if (!isRecord(value)) return null;
    const time = finiteNumber(value.time, Number.NaN);
    const unitId = cleanText(value.unitId, 160) ?? unitIdFromTrack;
    if (!Number.isFinite(time) || !unitId) return null;

    const routePoints = normalizeTimelineRoutePoints(value.routePoints);
    const routeDistanceMeters = finiteNumber(value.routeDistanceMeters, Number.NaN);

    return {
        id: cleanText(value.id, 120) ?? generateId(),
        unitId,
        time,
        position: normalizePosition(value.position),
        status: typeof value.status === 'string' ? value.status as UnitTimelineEntry['status'] : undefined,
        label: cleanText(value.label, 160),
        interpolate: typeof value.interpolate === 'boolean' ? value.interpolate : undefined,
        via: Array.isArray(value.via)
            ? value.via.map(normalizePosition).filter((item): item is NonNullable<UnitTimelineEntry['position']> => Boolean(item))
            : undefined,
        pathMode: normalizeMovementPathMode(value.pathMode),
        routePoints,
        routeDistanceMeters: Number.isFinite(routeDistanceMeters) && routeDistanceMeters >= 0 ? routeDistanceMeters : undefined,
    };
};

const normalizeItemEntry = (value: unknown, itemIdFromTrack?: string): MapItemTimelineEntry | null => {
    if (!isRecord(value)) return null;
    const time = finiteNumber(value.time, Number.NaN);
    const itemId = cleanText(value.itemId, 160) ?? itemIdFromTrack;
    if (!Number.isFinite(time) || !itemId) return null;

    const itemType = typeof value.itemType === 'string' && VALID_MAP_ITEM_TYPES.has(value.itemType as ScenarioMapItemType)
        ? value.itemType as ScenarioMapItemType
        : 'ANNOTATION';

    return {
        id: cleanText(value.id, 120) ?? generateId(),
        itemId,
        itemType,
        time,
        visible: typeof value.visible === 'boolean' ? value.visible : undefined,
        label: cleanText(value.label, 160),
    };
};

export function createDefaultScenarioTimeline(): ScenarioTimeline {
    return {
        clock: {
            mode: 'PHASE_DECK',
            startTime: DEFAULT_SCENARIO_START_TIME,
            currentTime: DEFAULT_SCENARIO_START_TIME,
            timeZone: DEFAULT_SCENARIO_TIME_ZONE,
            snapMinutes: DEFAULT_TIMELINE_SNAP_MINUTES,
            playbackSpeed: DEFAULT_TIMELINE_PLAYBACK_SPEED,
        },
        events: [],
        unitTracks: {},
        itemStates: {},
        settings: normalizeTimelineSettings(undefined),
    };
}

export function normalizeScenarioTimeline(value: unknown): ScenarioTimeline {
    if (!isRecord(value)) return createDefaultScenarioTimeline();
    const clock = normalizeClock(value.clock);
    const unitTracks: ScenarioTimeline['unitTracks'] = {};
    const itemStates: NonNullable<ScenarioTimeline['itemStates']> = {};
    const rawTracks = isRecord(value.unitTracks) ? value.unitTracks : {};
    const rawItemStates = isRecord(value.itemStates) ? value.itemStates : {};

    for (const [unitId, entries] of Object.entries(rawTracks)) {
        if (!Array.isArray(entries)) continue;
        const normalized = entries
            .map(entry => normalizeUnitEntry(entry, unitId))
            .filter((entry): entry is UnitTimelineEntry => entry !== null)
            .sort((left, right) => left.time - right.time)
            .slice(0, 500);
        if (normalized.length > 0) unitTracks[unitId] = normalized;
    }

    for (const [itemId, entries] of Object.entries(rawItemStates)) {
        if (!Array.isArray(entries)) continue;
        const normalized = entries
            .map(entry => normalizeItemEntry(entry, itemId))
            .filter((entry): entry is MapItemTimelineEntry => entry !== null)
            .sort((left, right) => left.time - right.time)
            .slice(0, 500);
        if (normalized.length > 0) itemStates[itemId] = normalized;
    }

    return {
        clock,
        events: Array.isArray(value.events)
            ? value.events.map(normalizeEvent).filter((event): event is TimelineEvent => event !== null).sort((left, right) => left.time - right.time).slice(0, 1000)
            : [],
        unitTracks,
        itemStates,
        settings: normalizeTimelineSettings(value.settings),
    };
}

export function normalizePhaseType(value: unknown): PhaseType | undefined {
    return typeof value === 'string' && VALID_PHASE_TYPES.has(value as PhaseType)
        ? value as PhaseType
        : undefined;
}

export function parseScenarioTimeHint(value: unknown, fallbackDate: number): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value !== 'string') return null;

    const trimmed = value.trim();
    if (!trimmed) return null;

    if (/^(\d{1,2}):(\d{2})$/.test(trimmed) || /^(\d{2})(\d{2})$/.test(trimmed)) {
        const timeOfDay = parseTimeOfDayParts(trimmed);
        return timeOfDay ? applyTimeOfDayUtc(fallbackDate, timeOfDay) : null;
    }

    const timeOfDay = parseTimeOfDayParts(trimmed);
    if (timeOfDay) return applyTimeOfDayUtc(fallbackDate, timeOfDay);

    const parsed = Date.parse(trimmed);
    if (Number.isFinite(parsed)) return parsed;

    const compactTimeOfDay = parseTimeOfDayParts(trimmed.replace(/\D/g, '').slice(0, 4));
    return compactTimeOfDay ? applyTimeOfDayUtc(fallbackDate, compactTimeOfDay) : null;
}

export function derivePhaseTimelineEntries(
    slides: Slide[],
    fallbackStartTime: number = DEFAULT_SCENARIO_START_TIME,
): PhaseTimelineEntry[] {
    const safeStartTime = Number.isFinite(fallbackStartTime)
        ? fallbackStartTime
        : DEFAULT_SCENARIO_START_TIME;
    let previousTime: number | null = null;

    return slides.map((slide, index) => {
        const explicitTime = typeof slide.timing?.startsAt === 'number' && Number.isFinite(slide.timing.startsAt)
            ? slide.timing.startsAt
            : null;

        if (explicitTime !== null) {
            previousTime = explicitTime;
            return {
                slideId: slide.id,
                time: explicitTime,
                source: 'TIMING',
            };
        }

        const timeOfDay = parseTimeOfDayParts(slide.state?.environment?.time);
        if (timeOfDay) {
            const anchorTime = previousTime ?? safeStartTime;
            let derivedTime = applyTimeOfDayUtc(anchorTime, timeOfDay);
            while (previousTime !== null && derivedTime < previousTime) {
                derivedTime += TIMELINE_DAY_MS;
            }
            previousTime = derivedTime;
            return {
                slideId: slide.id,
                time: derivedTime,
                source: 'ENVIRONMENT',
            };
        }

        const fallbackTime = previousTime === null
            ? safeStartTime + index * TIMELINE_HOUR_MS
            : previousTime + TIMELINE_HOUR_MS;
        previousTime = fallbackTime;
        return {
            slideId: slide.id,
            time: fallbackTime,
            source: 'FALLBACK',
        };
    });
}

export function deriveTimelineEventsFromSlides(
    slides: Slide[],
    timeline: ScenarioTimeline,
): TimelineEvent[] {
    const phaseTimes = derivePhaseTimelineEntries(slides, timeline.clock.startTime);
    const synthetic: TimelineEvent[] = [];

    slides.forEach((slide, index) => {
        const phaseTime = phaseTimes[index]?.time ?? timeline.clock.startTime + index * TIMELINE_HOUR_MS;
        synthetic.push({
            id: `phase:${slide.id}`,
            time: phaseTime,
            type: 'PHASE',
            title: slide.name || `Phase ${index + 1}`,
            source: 'PHASE',
            relatedIds: [slide.id],
            audienceVisible: true,
        });

        const decisions = slide.state?.decisionPoints ?? [];
        decisions.forEach((decision: DecisionPoint) => {
            synthetic.push({
                id: `decision:${decision.id}`,
                time: decision.triggeredAt ?? phaseTime,
                type: 'DECISION',
                title: decision.title,
                description: decision.description,
                source: 'DECISION_POINT',
                relatedIds: [slide.id, decision.id],
                pausePlayback: true,
                audienceVisible: true,
                riskLevel: 'INFO',
            });
        });

        const injects = slide.state?.injects ?? [];
        injects.forEach((inject: ScenarioInject, injectIndex: number) => {
            synthetic.push({
                id: `inject:${inject.id}`,
                time: parseScenarioTimeHint(inject.timestamp, phaseTime) ?? phaseTime + (injectIndex + 1) * 15 * 60 * 1000,
                type: inject.type === 'ROE_CHANGE' ? 'ROE_CHANGE' : 'INJECT',
                title: inject.title,
                description: inject.description,
                source: 'INJECT',
                relatedIds: [slide.id, inject.id],
                pausePlayback: inject.requiresAction,
                audienceVisible: true,
                riskLevel: inject.impact,
            });
        });
    });

    return [...timeline.events, ...synthetic].sort((left, right) => left.time - right.time);
}

/**
 * Where the play button should stop. Synthetic phase markers get auto-derived
 * times that can extend well past the last recorded keyframe, so playback ends
 * at the latest actual content (recorded unit/item keyframes and non-phase
 * events) and only falls back to the last phase marker when no such content
 * exists.
 */
export function getTimelinePlaybackEndTime(
    timeline: ScenarioTimeline,
    events: TimelineEvent[],
): number | null {
    let latest: number | null = null;
    const consider = (time: number) => {
        if (!Number.isFinite(time)) return;
        latest = latest === null ? time : Math.max(latest, time);
    };

    Object.values(timeline.unitTracks).forEach(entries => entries.forEach(entry => consider(entry.time)));
    Object.values(timeline.itemStates ?? {}).forEach(entries => entries.forEach(entry => consider(entry.time)));
    events.forEach(event => {
        if (event.type !== 'PHASE') consider(event.time);
    });

    if (latest !== null) return latest;

    let lastEventTime: number | null = null;
    events.forEach(event => {
        if (!Number.isFinite(event.time)) return;
        lastEventTime = lastEventTime === null ? event.time : Math.max(lastEventTime, event.time);
    });
    return lastEventTime;
}

const getRoutedMovementArrowScore = (
    arrow: MapArrow,
    unitId: string,
    currentPosition: Position,
    previousPosition?: Position,
): number | null => {
    if (arrow.arrowType === 'ATTACK' || arrow.pathMode !== 'ROUTED') return null;
    const routePoints = normalizeRoutePoints(arrow.routePoints);
    if (routePoints.length < 2 && (!arrow.routeWaypoints || arrow.routeWaypoints.length === 0)) return null;

    const sourceScore = arrow.sourceUnitId === unitId
        ? 0
        : previousPosition
            ? haversineDistance(arrow.from, previousPosition)
            : Number.POSITIVE_INFINITY;
    if (!Number.isFinite(sourceScore)) return null;

    return sourceScore * 0.35 + haversineDistance(arrow.to, currentPosition);
};

const findRoutedMovementArrowForUnit = (
    arrows: MapArrow[],
    unitId: string,
    currentPosition: Position,
    previousPosition?: Position,
): MapArrow | null => {
    const candidates = arrows
        .map(arrow => ({
            arrow,
            score: getRoutedMovementArrowScore(arrow, unitId, currentPosition, previousPosition),
        }))
        .filter((candidate): candidate is { arrow: MapArrow; score: number } => candidate.score !== null)
        .sort((left, right) => left.score - right.score);
    return candidates[0]?.arrow ?? null;
};

export function deriveTimelineFromSlides(slides: Slide[], previous?: ScenarioTimeline): ScenarioTimeline {
    const base = previous ?? createDefaultScenarioTimeline();
    const phaseTimes = derivePhaseTimelineEntries(slides, base.clock.startTime);
    const startTime = phaseTimes[0]?.time ?? base.clock.startTime;
    const unitTracks: ScenarioTimeline['unitTracks'] = {};
    const itemVisibilityByTime: Array<{ time: number; ids: Set<string>; types: Map<string, ScenarioMapItemType> }> = [];
    const allItemTypes = new Map<string, ScenarioMapItemType>();
    const phaseTimeValues: number[] = [];

    slides.forEach((slide, index) => {
        const time = phaseTimes[index]?.time ?? startTime + index * TIMELINE_HOUR_MS;
        phaseTimeValues.push(time);
        slide.state.units.forEach((unit) => {
            const previousEntry = unitTracks[unit.id]?.[unitTracks[unit.id].length - 1];
            const previousPosition = previousEntry?.position && previousEntry.position !== null
                ? previousEntry.position
                : undefined;
            const routeSourceArrows = [
                ...(slides[index - 1]?.state.arrows ?? []),
                ...(slide.state.arrows ?? []),
            ];
            const routeArrow = base.settings?.movementPathMode === 'ROUTED' && previousPosition
                ? findRoutedMovementArrowForUnit(routeSourceArrows, unit.id, unit.position, previousPosition)
                : null;
            const routePoints = routeArrow
                ? getArrowRoutePoints(routeArrow, previousPosition ?? routeArrow.from, unit.position)
                : undefined;
            const entry: UnitTimelineEntry = {
                id: `phase:${slide.id}:unit:${unit.id}`,
                unitId: unit.id,
                time,
                position: unit.position,
                status: unit.status,
                label: unit.label,
                ...(routePoints && routePoints.length >= 2
                    ? {
                        pathMode: 'ROUTED',
                        routePoints,
                        routeDistanceMeters: calculateRouteDistanceMeters(routePoints),
                    }
                    : {}),
            };
            unitTracks[unit.id] = [...(unitTracks[unit.id] ?? []), entry];
        });

        const visibleIds = new Set<string>();
        const itemTypes = new Map<string, ScenarioMapItemType>();
        const collect = (items: Array<{ id: string }> | undefined, itemType: ScenarioMapItemType) => {
            (items ?? []).forEach((item) => {
                visibleIds.add(item.id);
                itemTypes.set(item.id, itemType);
                allItemTypes.set(item.id, itemType);
            });
        };

        collect(slide.state.arrows, 'ARROW');
        collect(slide.state.zones, 'ZONE');
        collect(slide.state.annotations, 'ANNOTATION');
        collect(slide.state.rulers, 'RULER');
        collect(slide.state.drawings, 'DRAWING');
        collect(slide.state.mapImages, 'IMAGE');
        itemVisibilityByTime.push({ time, ids: visibleIds, types: itemTypes });
    });

    const itemStates: NonNullable<ScenarioTimeline['itemStates']> = {};
    allItemTypes.forEach((itemType, itemId) => {
        itemStates[itemId] = itemVisibilityByTime.map(({ time, ids, types }) => ({
            id: `phase:item:${itemId}:${time}`,
            itemId,
            itemType: types.get(itemId) ?? itemType,
            time,
            visible: ids.has(itemId),
        }));
    });

    const minTime = phaseTimeValues.length > 0 ? Math.min(...phaseTimeValues) : startTime;
    const maxTime = phaseTimeValues.length > 0 ? Math.max(...phaseTimeValues) : startTime;
    const currentTime = base.clock.currentTime >= minTime && base.clock.currentTime <= maxTime
        ? base.clock.currentTime
        : startTime;

    return normalizeScenarioTimeline({
        ...base,
        clock: {
            ...base.clock,
            startTime,
            currentTime,
        },
        unitTracks: {
            ...base.unitTracks,
            ...unitTracks,
        },
        itemStates: {
            ...(base.itemStates ?? {}),
            ...itemStates,
        },
    });
}
