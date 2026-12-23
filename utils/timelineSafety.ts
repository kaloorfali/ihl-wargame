import { INITIAL_MAP_VIEW } from '../config/map.config';
import { INITIAL_STATE } from '../constants';
import type { CameraState, PhaseType, Position, ScenarioState, Slide, SlideTiming } from '../types';
import { normalizePhaseType } from '../services/timeline';
import { generateId } from './id';

export const TIMELINE_LIMITS = {
    maxSlides: 200,
    slideIdMaxLength: 256,
    slideNameMaxLength: 80,
    speakerNotesMaxLength: 4000,
    stateTextMaxLength: 20000,
    timingLabelMaxLength: 80,
} as const;

const REMOVED_TEXT_CONTROLS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;

const cloneInitialState = (): ScenarioState => {
    if (typeof structuredClone === 'function') {
        return structuredClone(INITIAL_STATE);
    }
    return JSON.parse(JSON.stringify(INITIAL_STATE)) as ScenarioState;
};

const toFiniteNumber = (value: unknown): number | null => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    return value;
};

const clamp = (value: number, min: number, max: number): number =>
    Math.min(max, Math.max(min, value));

export const sanitizeTimelineText = (
    value: unknown,
    maxLength: number = TIMELINE_LIMITS.stateTextMaxLength
): string => {
    if (typeof value !== 'string') return '';
    return value
        .replace(/\r\n?/g, '\n')
        .replace(REMOVED_TEXT_CONTROLS, '')
        .slice(0, maxLength);
};

export const sanitizeSlideName = (value: unknown): string | undefined => {
    const sanitized = sanitizeTimelineText(value, TIMELINE_LIMITS.slideNameMaxLength)
        .replace(/\s+/g, ' ')
        .trim();
    return sanitized.length > 0 ? sanitized : undefined;
};

const sanitizeOptionalLongText = (value: unknown): string | undefined => {
    if (value === undefined) return undefined;
    return sanitizeTimelineText(value, TIMELINE_LIMITS.stateTextMaxLength);
};

const normalizeEnvironmentTime = (value: unknown): string => {
    if (typeof value !== 'string') return INITIAL_STATE.environment.time;
    const compact = value.replace(/\D/g, '').slice(0, 4);
    if (!/^\d{4}$/.test(compact)) return INITIAL_STATE.environment.time;

    const hours = Number(compact.slice(0, 2));
    const minutes = Number(compact.slice(2, 4));
    if (hours > 23 || minutes > 59) return INITIAL_STATE.environment.time;
    return compact;
};

export const formatEnvironmentTimeLabel = (timeValue: unknown): string => {
    const time = normalizeEnvironmentTime(timeValue);
    return `${time.slice(0, 2)}${time.slice(2, 4)} Hrs`;
};

const formatTimestampTimeOfDayLabel = (timestamp: number): string => {
    const date = new Date(timestamp);
    const pad = (value: number) => value.toString().padStart(2, '0');
    return `${pad(date.getHours())}${pad(date.getMinutes())} Hrs`;
};

export const formatSlideTimeLabel = (slide: Pick<Slide, 'state' | 'timing'> | undefined): string => {
    const startsAt = slide?.timing?.startsAt;
    if (typeof startsAt === 'number' && Number.isFinite(startsAt)) {
        return formatTimestampTimeOfDayLabel(startsAt);
    }

    return formatEnvironmentTimeLabel(slide?.state?.environment?.time);
};

// These labels render on every playback frame; constructing an
// Intl.DateTimeFormat per call is expensive, so cache per zone + options.
const timestampFormatterCache = new Map<string, Intl.DateTimeFormat>();

const getTimestampFormatter = (timeZone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => {
    const key = `${timeZone}|${JSON.stringify(options)}`;
    let formatter = timestampFormatterCache.get(key);
    if (!formatter) {
        formatter = new Intl.DateTimeFormat(undefined, { ...options, timeZone });
        timestampFormatterCache.set(key, formatter);
    }
    return formatter;
};

const formatTimestampInTimeZone = (
    timestamp: number,
    timeZone: string | undefined,
    options: Intl.DateTimeFormatOptions,
): string => {
    try {
        return getTimestampFormatter(timeZone || 'UTC', options).format(new Date(timestamp));
    } catch {
        return getTimestampFormatter('UTC', options).format(new Date(timestamp));
    }
};

export const formatScenarioClockLabel = (timestamp: unknown, timeZone?: string): string | null => {
    if (typeof timestamp !== 'number' || !Number.isFinite(timestamp)) return null;
    return formatTimestampInTimeZone(timestamp, timeZone, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

const normalizePosition = (value: unknown): Position | null => {
    if (!isRecord(value)) return null;

    const lat = toFiniteNumber(value.lat);
    const lng = toFiniteNumber(value.lng);
    if (lat === null || lng === null) return null;

    const position: Position = {
        lat: clamp(lat, -90, 90),
        lng: clamp(lng, -180, 180),
    };

    const alt = toFiniteNumber(value.alt);
    if (alt !== null) {
        position.alt = alt;
    }

    return position;
};

export const normalizeSlideCamera = (value: unknown): CameraState | undefined => {
    if (!isRecord(value)) return undefined;

    const center = normalizePosition(value.center);
    const zoom = toFiniteNumber(value.zoom);
    if (!center || zoom === null) return undefined;

    const camera: CameraState = {
        center,
        zoom: clamp(zoom, INITIAL_MAP_VIEW.minZoom, INITIAL_MAP_VIEW.maxZoom),
    };

    const bearing = toFiniteNumber(value.bearing);
    if (bearing !== null) {
        camera.bearing = clamp(bearing, -360, 360);
    }

    const pitch = toFiniteNumber(value.pitch);
    if (pitch !== null) {
        camera.pitch = clamp(pitch, 0, 85);
    }

    const altitude = toFiniteNumber(value.altitude);
    if (altitude !== null && altitude >= 0) {
        camera.altitude = altitude;
    }

    return camera;
};

export const normalizeSlideTiming = (value: unknown): SlideTiming | undefined => {
    if (!isRecord(value)) return undefined;

    const startsAt = toFiniteNumber(value.startsAt);
    const durationMinutes = toFiniteNumber(value.durationMinutes);
    const label = sanitizeTimelineText(value.label, TIMELINE_LIMITS.timingLabelMaxLength)
        .replace(/\s+/g, ' ')
        .trim();

    const timing: SlideTiming = {};
    if (startsAt !== null) timing.startsAt = startsAt;
    if (durationMinutes !== null && durationMinutes > 0) {
        timing.durationMinutes = Math.min(24 * 60, Math.floor(durationMinutes));
    }
    if (label.length > 0) timing.label = label;

    return Object.keys(timing).length > 0 ? timing : undefined;
};

export const normalizeSlidePhaseType = (value: unknown): PhaseType | undefined =>
    normalizePhaseType(value);

export const normalizeScenarioState = (value: unknown): ScenarioState => {
    const defaults = cloneInitialState();
    if (!isRecord(value)) return defaults;

    const environment = isRecord(value.environment) ? value.environment : {};
    const windSpeed = toFiniteNumber(environment.windSpeed);
    const visibility = toFiniteNumber(environment.visibility);

    return {
        ...defaults,
        ...(value as Partial<ScenarioState>),
        units: Array.isArray(value.units) ? value.units as ScenarioState['units'] : [],
        arrows: Array.isArray(value.arrows) ? value.arrows as ScenarioState['arrows'] : [],
        annotations: Array.isArray(value.annotations) ? value.annotations as ScenarioState['annotations'] : [],
        rulers: Array.isArray(value.rulers) ? value.rulers as ScenarioState['rulers'] : [],
        drawings: Array.isArray(value.drawings) ? value.drawings as ScenarioState['drawings'] : [],
        mapImages: Array.isArray(value.mapImages) ? value.mapImages as ScenarioState['mapImages'] : [],
        zones: Array.isArray(value.zones) ? value.zones as ScenarioState['zones'] : [],
        buildingClassifications: Array.isArray(value.buildingClassifications)
            ? value.buildingClassifications as ScenarioState['buildingClassifications']
            : [],
        environment: {
            ...defaults.environment,
            ...(environment as Partial<ScenarioState['environment']>),
            time: normalizeEnvironmentTime(environment.time),
            windSpeed: windSpeed ?? defaults.environment.windSpeed,
            visibility: visibility ?? defaults.environment.visibility,
        },
        notes: sanitizeTimelineText(value.notes ?? defaults.notes),
        operationalNotes: sanitizeOptionalLongText(value.operationalNotes) ?? defaults.operationalNotes,
        roe: sanitizeOptionalLongText(value.roe) ?? defaults.roe,
        missionBinder: Array.isArray(value.missionBinder) ? value.missionBinder as ScenarioState['missionBinder'] : defaults.missionBinder,
        decisionPoints: Array.isArray(value.decisionPoints) ? value.decisionPoints as ScenarioState['decisionPoints'] : undefined,
        injects: Array.isArray(value.injects) ? value.injects as ScenarioState['injects'] : undefined,
    };
};

const normalizeSlideId = (value: unknown, usedIds: Set<string>): string => {
    const candidate = typeof value === 'string'
        ? sanitizeTimelineText(value, TIMELINE_LIMITS.slideIdMaxLength).trim()
        : '';

    if (candidate.length > 0 && !usedIds.has(candidate)) {
        usedIds.add(candidate);
        return candidate;
    }

    let generated = generateId();
    while (usedIds.has(generated)) {
        generated = generateId();
    }
    usedIds.add(generated);
    return generated;
};

const normalizeSlide = (value: unknown, usedIds: Set<string>): Slide => {
    const source = isRecord(value) ? value : {};
    const name = sanitizeSlideName(source.name);
    const notes = sanitizeTimelineText(source.notes, TIMELINE_LIMITS.speakerNotesMaxLength);
    const camera = normalizeSlideCamera(source.camera);
    const timing = normalizeSlideTiming(source.timing);
    const phaseType = normalizeSlidePhaseType(source.phaseType);

    return {
        id: normalizeSlideId(source.id, usedIds),
        ...(name ? { name } : {}),
        state: normalizeScenarioState(source.state),
        ...(camera ? { camera } : {}),
        ...(notes ? { notes } : {}),
        ...(timing ? { timing } : {}),
        ...(phaseType ? { phaseType } : {}),
    };
};

export const normalizeSlides = (value: unknown): Slide[] => {
    if (!Array.isArray(value) || value.length === 0) {
        return [{ id: generateId(), state: cloneInitialState() }];
    }

    const usedIds = new Set<string>();
    return value
        .slice(0, TIMELINE_LIMITS.maxSlides)
        .map(slide => normalizeSlide(slide, usedIds));
};

export const normalizeSlideIndex = (index: unknown, slideCount: number): number => {
    const numericIndex = typeof index === 'number' && Number.isFinite(index)
        ? Math.trunc(index)
        : 0;

    if (slideCount <= 0) return 0;
    return clamp(numericIndex, 0, slideCount - 1);
};

export const getSlideDisplayName = (slide: Slide | undefined, index: number, fallbackName?: string): string =>
    slide?.name || fallbackName || `Phase ${index + 1}`;

export const getSlideUnitCount = (slide: Slide | undefined): number =>
    Array.isArray(slide?.state?.units) ? slide.state.units.length : 0;
