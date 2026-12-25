import { z } from 'zod';
import type {
    AnnotationAnswer,
    CameraState,
    ChatMessage,
    ExtendedPresenterState,
    LocationRequestState,
    LocationSharingStatus,
    ParticipantCursor,
    ParticipantLocation,
    PointerState,
    Poll,
    PollOption,
    PollVote,
    PresenterSettings,
    ScenarioState,
    Slide,
    StateDelta,
    TempShape,
    ViewerAnnotation,
} from '../types';
import type { PollResultsForAudience } from './pollResults';
import { sanitizeColor, sanitizeText } from './sanitize';
import { deserializePresenterSettings } from './presenterSettingsUtils';
import {
    MapArrowRouteSchema,
    MapArrowSchema,
    MapAnnotationSchema,
    MapBuildingClassificationSchema,
    MapDrawingSchema,
    MapOverlaySchema,
    MapRulerSchema,
    MapUnitSchema,
    MapZoneSchema,
    PositionSchema,
    ScenarioStateSchema,
    SlideSchema,
} from './validation';
import { normalizeScenarioTimeline } from '../services/timeline';

export const PRESENTER_EVENT_LIMITS = {
    maxIdLength: 128,
    maxNameLength: 40,
    maxChatMessageLength: 500,
    maxAnnotationMessageLength: 500,
    maxAnswerMessageLength: 500,
    maxPollQuestionLength: 500,
    maxPollOptionLength: 220,
    maxPollCount: 100,
    maxPollOptions: 12,
    maxSelectedOptions: 12,
    maxChatMessages: 500,
    maxAnnotations: 500,
    maxAnswersPerAnnotation: 100,
    maxCursorBatch: 250,
    maxLocationBatch: 250,
    maxLocationErrorLength: 180,
    maxDeltaBatch: 250,
    maxViewerEditBatchSize: 50,
    maxStatePayloadBytes: 2_000_000,
    maxRealtimePayloadBytes: 250_000,
    maxSlidesPerSync: 200,
    maxTempShapes: 500,
    maxTempShapePoints: 5_000,
} as const;

type RecordLike = Record<string, unknown>;
type DeltaTargetSchema = z.ZodTypeAny;

const VALID_VISIBILITY = new Set(['presenter', 'all', 'team']);
const VALID_ANNOTATION_TYPES = new Set(['mark', 'question']);
const VALID_DELTA_TYPES = new Set(['ADD', 'UPDATE', 'DELETE']);
const VALID_DELTA_TARGETS = new Set(['unit', 'arrow', 'zone', 'annotation', 'ruler', 'drawing', 'overlay', 'building']);
const VALID_LOCATION_STATUSES = new Set(['pending', 'sharing', 'denied', 'unavailable', 'error', 'stopped']);
const VALID_WEATHER = new Set(['CLEAR', 'CLOUDY', 'RAIN', 'FOG', 'SANDSTORM', 'SNOW']);
const VALID_CIVILIAN_PATTERN = new Set(['NORMAL', 'MARKET_DAY', 'RELIGIOUS_GATHERING', 'CURFEW', 'EVACUATION', 'PANIC']);
const VALID_CIVILIAN_DENSITY = new Set(['SPARSE', 'MODERATE', 'DENSE', 'EXTREME']);

const DeltaOwnershipUpdateSchema = {
    createdByViewerId: z.string().optional(),
    createdByViewerName: z.string().optional(),
    isPresenterCreated: z.boolean().optional(),
    createdAt: z.number().optional(),
};

const DeltaUpdateSchemas: Record<StateDelta['target'], DeltaTargetSchema> = {
    unit: z.object({
        id: z.string().optional(),
        faction: z.string().optional(),
        type: z.string().optional(),
        position: PositionSchema.optional(),
        label: z.string().optional(),
        capabilities: z.array(z.string()).optional(),
        rangeMeters: z.number().nonnegative().optional(),
        rangePurpose: z.enum(['ENGAGEMENT', 'HARM_RADIUS', 'PROTECTED_BUFFER', 'OBSERVATION']).optional(),
        status: z.enum(['ACTIVE', 'DAMAGED', 'INCAPACITATED', 'SURRENDERING', 'MEDICAL']).optional(),
        context: z.string().optional(),
        ...DeltaOwnershipUpdateSchema,
    }),
    arrow: z.object({
        id: z.string().optional(),
        from: PositionSchema.optional(),
        to: PositionSchema.optional(),
        color: z.string().optional(),
        label: z.string().optional(),
        faction: z.string().optional(),
        arrowType: z.enum(['MOVEMENT', 'ATTACK']).optional(),
        sourceUnitId: z.string().optional(),
        targetUnitId: z.string().optional(),
        targetBuildingId: z.string().optional(),
        burstRadius: z.number().nonnegative().optional(),
        strokeWidth: z.number().positive().optional(),
        munitionType: z.string().optional(),
        targetDescription: z.string().optional(),
        collateralEstimate: z.string().optional(),
        ...MapArrowRouteSchema,
        ...DeltaOwnershipUpdateSchema,
    }),
    zone: z.object({
        id: z.string().optional(),
        type: z.enum(['CIRCLE', 'RECTANGLE', 'TRIANGLE']).optional(),
        position: PositionSchema.optional(),
        radius: z.number().positive().optional(),
        width: z.number().positive().optional(),
        height: z.number().positive().optional(),
        color: z.string().optional(),
        label: z.string().optional(),
        ...DeltaOwnershipUpdateSchema,
    }),
    annotation: z.object({
        id: z.string().optional(),
        position: PositionSchema.optional(),
        text: z.string().optional(),
        color: z.string().optional(),
        ...DeltaOwnershipUpdateSchema,
    }),
    ruler: z.object({
        id: z.string().optional(),
        from: PositionSchema.optional(),
        to: PositionSchema.optional(),
        label: z.string().optional(),
        ...DeltaOwnershipUpdateSchema,
    }),
    drawing: z.object({
        id: z.string().optional(),
        points: z.array(PositionSchema).min(2).optional(),
        color: z.string().optional(),
        ...DeltaOwnershipUpdateSchema,
    }),
    overlay: z.object({
        id: z.string().optional(),
        url: z.string().optional(),
        bounds: z.tuple([
            z.tuple([z.number(), z.number()]),
            z.tuple([z.number(), z.number()]),
        ]).optional(),
        opacity: z.number().optional(),
        locked: z.boolean().optional(),
        label: z.string().optional(),
        rotationDegrees: z.number().finite().optional(),
        ...DeltaOwnershipUpdateSchema,
    }),
    building: z.object({
        id: z.string().optional(),
        footprint: z.array(PositionSchema).min(3).optional(),
        centroid: PositionSchema.optional(),
        label: z.string().optional(),
        legalStatus: z.enum([
            'CIVILIAN_OBJECT',
            'MILITARY_OBJECTIVE',
            'PROTECTED_MEDICAL',
            'PROTECTED_EDUCATIONAL',
            'PROTECTED_RELIGIOUS',
            'CULTURAL_PROPERTY',
            'DUAL_USE',
            'UNKNOWN',
        ]).optional(),
        factionId: z.string().optional(),
        controlStatus: z.enum(['CONTROLLED', 'OCCUPIED', 'CONTESTED', 'ABANDONED', 'UNKNOWN']).optional(),
        militaryUse: z.enum(['NONE', 'OBSERVED', 'SUSPECTED', 'CONFIRMED', 'UNKNOWN']).optional(),
        source: z.enum(['MANUAL', 'AI', 'OSM', 'PROTECTED_SITE_SEARCH', 'IMPORTED']).optional(),
        sourceFeatureId: z.string().optional(),
        notes: z.string().optional(),
        color: z.string().optional(),
        heightMeters: z.number().finite().nonnegative().optional(),
        baseMeters: z.number().finite().nonnegative().optional(),
        updatedAt: z.number().finite().optional(),
        ...DeltaOwnershipUpdateSchema,
    }),
};

function isRecord(value: unknown): value is RecordLike {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function getPayloadSize(value: unknown): number {
    try {
        return JSON.stringify(value).length;
    } catch {
        return Number.MAX_SAFE_INTEGER;
    }
}

export function isPresenterPayloadSizeAcceptable(value: unknown, maxBytes: number = PRESENTER_EVENT_LIMITS.maxRealtimePayloadBytes): boolean {
    return getPayloadSize(value) <= maxBytes;
}

function cleanText(value: unknown, maxLength: number): string {
    if (typeof value !== 'string') return '';
    return sanitizeText(value, {
        maxLength,
        allowNewlines: false,
        allowHtml: false,
    });
}

function cleanId(value: unknown): string | null {
    const text = cleanText(value, PRESENTER_EVENT_LIMITS.maxIdLength);
    return text.length > 0 ? text : null;
}

export function normalizePresenterEventId(value: unknown): string | null {
    return cleanId(value);
}

function cleanName(value: unknown, fallback = 'Viewer'): string {
    return cleanText(value, PRESENTER_EVENT_LIMITS.maxNameLength) || fallback;
}

function cleanOptionalId(value: unknown): string | undefined {
    return cleanId(value) ?? undefined;
}

function cleanTimestamp(value: unknown): number {
    const now = Date.now();
    if (typeof value !== 'number' || !Number.isFinite(value)) return now;
    return Math.max(0, Math.min(value, now + 60_000));
}

function normalizeVisibility(value: unknown): ViewerAnnotation['visible'] {
    return typeof value === 'string' && VALID_VISIBILITY.has(value)
        ? value as ViewerAnnotation['visible']
        : 'all';
}

function normalizePosition(value: unknown) {
    const result = PositionSchema.safeParse(value);
    return result.success ? result.data : null;
}

function clampNumber(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

export function normalizeCameraState(value: unknown): CameraState | undefined {
    if (!isRecord(value)) return undefined;
    const center = normalizePosition(value.center);
    const zoom = typeof value.zoom === 'number' && Number.isFinite(value.zoom)
        ? value.zoom
        : null;

    if (!center || zoom === null) return undefined;

    const camera: CameraState = {
        center,
        zoom: clampNumber(zoom, 0, 24),
    };

    if (typeof value.bearing === 'number' && Number.isFinite(value.bearing)) {
        camera.bearing = clampNumber(value.bearing, -360, 360);
    }

    if (typeof value.pitch === 'number' && Number.isFinite(value.pitch)) {
        camera.pitch = clampNumber(value.pitch, 0, 85);
    }

    if (typeof value.altitude === 'number' && Number.isFinite(value.altitude) && value.altitude >= 0) {
        camera.altitude = value.altitude;
    }

    return camera;
}

function normalizeScenarioEnvironment(value: unknown): ScenarioState['environment'] {
    const record = isRecord(value) ? value : {};
    const visibilityByLabel: Record<string, number> = {
        EXCELLENT: 10_000,
        GOOD: 5_000,
        MODERATE: 2_000,
        POOR: 500,
        VERY_POOR: 100,
    };
    const numericVisibility = typeof record.visibility === 'number'
        ? record.visibility
        : typeof record.visibility === 'string'
            ? Number(record.visibility)
            : NaN;
    const mappedVisibility = typeof record.visibility === 'string'
        ? visibilityByLabel[record.visibility]
        : undefined;

    return {
        time: typeof record.time === 'string' && record.time.length <= 8 ? record.time : '1200',
        weather: typeof record.weather === 'string' && VALID_WEATHER.has(record.weather)
            ? record.weather as ScenarioState['environment']['weather']
            : 'CLEAR',
        windSpeed: typeof record.windSpeed === 'number' && Number.isFinite(record.windSpeed)
            ? Math.max(0, Math.min(300, record.windSpeed))
            : 0,
        visibility: Number.isFinite(numericVisibility)
            ? Math.max(0, Math.min(100_000, numericVisibility))
            : mappedVisibility ?? 1_000,
        civilianPattern: typeof record.civilianPattern === 'string' && VALID_CIVILIAN_PATTERN.has(record.civilianPattern)
            ? record.civilianPattern as ScenarioState['environment']['civilianPattern']
            : 'NORMAL',
        civilianDensity: typeof record.civilianDensity === 'string' && VALID_CIVILIAN_DENSITY.has(record.civilianDensity)
            ? record.civilianDensity as ScenarioState['environment']['civilianDensity']
            : 'SPARSE',
    };
}

function normalizeScenarioStateValue(value: unknown): ScenarioState | null {
    const result = ScenarioStateSchema.safeParse(value);
    if (!result.success) return null;
    const data = result.data;
    return {
        units: data.units || [],
        arrows: data.arrows || [],
        annotations: data.annotations || [],
        rulers: data.rulers || [],
        drawings: data.drawings || [],
        mapImages: (data.mapImages || []).map((image) => ({
            ...image,
            opacity: typeof image.opacity === 'number' ? image.opacity : 1,
            locked: image.locked === true,
        })),
        zones: data.zones || [],
        buildingClassifications: data.buildingClassifications || [],
        environment: normalizeScenarioEnvironment(data.environment),
        notes: typeof data.notes === 'string' ? data.notes : '',
        operationalNotes: typeof data.operationalNotes === 'string' ? data.operationalNotes : undefined,
        roe: typeof data.roe === 'string' ? data.roe : undefined,
        missionBinder: data.missionBinder,
        decisionPoints: data.decisionPoints,
        injects: data.injects,
    };
}

function normalizeSlideValue(value: unknown): Slide | null {
    const result = SlideSchema.safeParse(value);
    if (!result.success) return null;
    const state = normalizeScenarioStateValue(result.data.state);
    if (!state) return null;
    return {
        ...result.data,
        state,
    } as Slide;
}

function normalizePollOption(value: unknown): PollOption | null {
    if (!isRecord(value)) return null;
    const id = cleanId(value.id);
    const text = cleanText(value.text, PRESENTER_EVENT_LIMITS.maxPollOptionLength);
    if (!id || !text) return null;
    return {
        id,
        text,
        isCorrect: typeof value.isCorrect === 'boolean' ? value.isCorrect : undefined,
    };
}

export function normalizePollPayload(value: unknown): Poll | null {
    if (!isRecord(value)) return null;
    const id = cleanId(value.id);
    const question = cleanText(value.question, PRESENTER_EVENT_LIMITS.maxPollQuestionLength);
    const options = Array.isArray(value.options)
        ? value.options
            .slice(0, PRESENTER_EVENT_LIMITS.maxPollOptions)
            .map(normalizePollOption)
            .filter((option): option is PollOption => option !== null)
        : [];

    if (!id || !question || options.length < 2) return null;

    const type = value.type === 'quiz' ? 'quiz' : 'poll';
    const status = value.status === 'active' || value.status === 'closed' ? value.status : 'draft';
    const showResults = value.showResults === 'immediate' || value.showResults === 'never'
        ? value.showResults
        : 'after_close';
    const resultsMode = value.resultsMode === 'individuals' ? 'individuals' : 'teams';
    const individualDisplay = value.individualDisplay === 'named' ? 'named' : 'anonymous';
    const timeLimitSeconds = typeof value.timeLimitSeconds === 'number' && Number.isFinite(value.timeLimitSeconds)
        ? Math.max(5, Math.min(300, Math.floor(value.timeLimitSeconds)))
        : undefined;

    return {
        id,
        question,
        type,
        options,
        allowMultiple: value.allowMultiple === true,
        showResults,
        resultsMode,
        individualDisplay,
        status,
        timeLimitSeconds,
        createdAt: cleanTimestamp(value.createdAt),
        startedAt: typeof value.startedAt === 'number' ? cleanTimestamp(value.startedAt) : undefined,
        closedAt: typeof value.closedAt === 'number' ? cleanTimestamp(value.closedAt) : undefined,
    };
}

const PollResultsSchema = z.object({
    pollId: z.string().min(1).max(PRESENTER_EVENT_LIMITS.maxIdLength),
    question: z.string().max(PRESENTER_EVENT_LIMITS.maxPollQuestionLength),
    isFinal: z.boolean(),
    totalVotes: z.number().int().nonnegative(),
    options: z.array(z.object({
        id: z.string(),
        text: z.string().max(PRESENTER_EVENT_LIMITS.maxPollOptionLength),
        votes: z.number().int().nonnegative(),
        isCorrect: z.boolean().optional(),
        names: z.array(z.string().max(PRESENTER_EVENT_LIMITS.maxNameLength)).max(200).optional(),
    })).min(2).max(PRESENTER_EVENT_LIMITS.maxPollOptions),
    teams: z.array(z.object({
        id: z.string(),
        name: z.string(),
        color: z.string().transform((color) => sanitizeColor(color, '#6b7280')),
        totalVotes: z.number().int().nonnegative(),
        votes: z.record(z.string(), z.number().int().nonnegative()),
    })).max(50).optional(),
    leaderboard: z.array(z.object({
        name: z.string(),
        color: z.string().transform((color) => sanitizeColor(color, '#6b7280')).optional(),
        correct: z.number().int().nonnegative(),
        total: z.number().int().nonnegative(),
    })).max(20).optional(),
});

export function normalizePollResults(value: unknown): PollResultsForAudience | null {
    const result = PollResultsSchema.safeParse(value);
    return result.success ? result.data : null;
}

/** A poll as it is sent to viewers: with the time that is left instead of the host's clock. */
export type AudiencePoll = Poll & { remainingMs?: number };

/** The right answers stay with the host until the poll is closed. */
export function toAudiencePoll(poll: Poll, now: number = Date.now()): AudiencePoll {
    return {
        ...poll,
        options: poll.status === 'closed' ? poll.options : poll.options.map(({ id, text }) => ({ id, text })),
        remainingMs: poll.status === 'active' && poll.timeLimitSeconds && poll.startedAt
            ? Math.max(0, poll.startedAt + poll.timeLimitSeconds * 1000 - now)
            : undefined,
    };
}

/** Settings as they are sent to viewers. Polls that have not been asked yet are left out. */
export function toAudienceSettings(settings: PresenterSettings, now: number = Date.now()): PresenterSettings {
    return {
        ...settings,
        polls: settings.polls.filter((poll) => poll.status !== 'draft').map((poll) => toAudiencePoll(poll, now)),
    };
}

/**
 * Strips what only the host may know from a state for viewers. A checkpoint may be read much
 * later, when the time left is no longer true, so it has no open poll: the host sends that.
 */
export function toAudienceState(
    payload: ExtendedPresenterState,
    { isCheckpoint = false, now = Date.now() }: { isCheckpoint?: boolean; now?: number } = {}
): ExtendedPresenterState {
    const settings = payload.presenterSettings ? toAudienceSettings(payload.presenterSettings, now) : undefined;
    const isForAudience = (item: { visible: string }) => item.visible !== 'presenter';

    return {
        ...payload,
        presenterSettings: settings && isCheckpoint
            ? { ...settings, activePollId: null, polls: settings.polls.filter((poll) => poll.status === 'closed') }
            : settings,
        activePoll: payload.activePoll && !isCheckpoint ? toAudiencePoll(payload.activePoll, now) : undefined,
        chatMessages: payload.chatMessages?.filter(isForAudience),
        viewerAnnotations: payload.viewerAnnotations?.filter(isForAudience),
    };
}

/** Lines the presenter is drawing or measuring right now. Null when the payload is no list. */
export function normalizeTempShapes(value: unknown): TempShape[] | null {
    if (!Array.isArray(value)) return null;
    return value
        .slice(0, PRESENTER_EVENT_LIMITS.maxTempShapes)
        .map((item): TempShape | null => {
            if (!isRecord(item) || !Array.isArray(item.points)) return null;
            const id = cleanId(item.id);
            const type = item.type === 'FREEHAND' || item.type === 'MEASURE' ? item.type : null;
            const points = item.points
                .slice(0, PRESENTER_EVENT_LIMITS.maxTempShapePoints)
                .map(normalizePosition)
                .filter((point): point is NonNullable<typeof point> => point !== null);
            if (!id || !type || points.length === 0) return null;
            return {
                id,
                type,
                points,
                color: typeof item.color === 'string' ? sanitizeColor(item.color, '#ef4444') : undefined,
            };
        })
        .filter((shape): shape is TempShape => shape !== null);
}

export function normalizePresenterSettingsPayload(value: unknown): PresenterSettings {
    const settings = deserializePresenterSettings(value);
    const polls = settings.polls
        .slice(-PRESENTER_EVENT_LIMITS.maxPollCount)
        .map(normalizePollPayload)
        .filter((poll): poll is Poll => poll !== null);
    const activePollId = settings.activePollId && polls.some((poll) => poll.id === settings.activePollId)
        ? settings.activePollId
        : null;

    return {
        ...settings,
        pointerSettings: {
            ...settings.pointerSettings,
            color: sanitizeColor(settings.pointerSettings.color, '#ef4444'),
            size: Math.max(4, Math.min(64, settings.pointerSettings.size || 16)),
        },
        teamSettings: {
            ...settings.teamSettings,
            teams: settings.teamSettings.teams.slice(0, 32).map(team => ({
                ...team,
                id: cleanId(team.id) || `team-${Date.now()}`,
                name: cleanText(team.name, 40) || 'Team',
                color: sanitizeColor(team.color, '#6b7280'),
                members: Array.isArray(team.members) ? team.members.map(cleanId).filter((id): id is string => Boolean(id)) : [],
            })),
        },
        annotationSettings: {
            ...settings.annotationSettings,
            maxPerViewer: Math.max(1, Math.min(25, settings.annotationSettings.maxPerViewer || 1)),
        },
        chatSettings: {
            ...settings.chatSettings,
            maxMessagesPerViewer: Math.max(1, Math.min(250, settings.chatSettings.maxMessagesPerViewer || 50)),
        },
        locationSettings: {
            ...settings.locationSettings,
            requestId: settings.locationSettings.requestId
                ? cleanId(settings.locationSettings.requestId)
                : null,
            staleAfterMs: Math.max(5000, Math.min(120000, settings.locationSettings.staleAfterMs || 30000)),
            maxVisibleLocations: Math.max(10, Math.min(250, Math.floor(settings.locationSettings.maxVisibleLocations || 75))),
        },
        cursorSettings: {
            ...settings.cursorSettings,
            maxVisibleCursors: Math.max(10, Math.min(250, Math.floor(settings.cursorSettings.maxVisibleCursors || 75))),
        },
        polls,
        activePollId,
    };
}

export function normalizeAnnotationAnswer(value: unknown): AnnotationAnswer | null {
    if (!isRecord(value)) return null;
    const id = cleanId(value.id);
    const annotationId = cleanId(value.annotationId);
    const viewerId = cleanId(value.viewerId);
    const message = cleanText(value.message, PRESENTER_EVENT_LIMITS.maxAnswerMessageLength);
    if (!id || !annotationId || !viewerId || !message) return null;

    return {
        id,
        annotationId,
        viewerId,
        viewerName: cleanName(value.viewerName),
        teamId: cleanOptionalId(value.teamId),
        teamColor: typeof value.teamColor === 'string' ? sanitizeColor(value.teamColor, '#6b7280') : undefined,
        message,
        timestamp: cleanTimestamp(value.timestamp),
        isPresenter: value.isPresenter === true,
    };
}

export function normalizeViewerAnnotation(value: unknown): ViewerAnnotation | null {
    if (!isRecord(value)) return null;
    const id = cleanId(value.id);
    const viewerId = cleanId(value.viewerId);
    const position = normalizePosition(value.position);
    const type = typeof value.type === 'string' && VALID_ANNOTATION_TYPES.has(value.type)
        ? value.type as ViewerAnnotation['type']
        : null;
    if (!id || !viewerId || !position || !type) return null;

    const answers = Array.isArray(value.answers)
        ? value.answers
            .slice(0, PRESENTER_EVENT_LIMITS.maxAnswersPerAnnotation)
            .map(normalizeAnnotationAnswer)
            .filter((answer): answer is AnnotationAnswer => answer !== null)
        : undefined;

    return {
        id,
        viewerId,
        viewerName: cleanName(value.viewerName),
        teamId: cleanOptionalId(value.teamId),
        teamColor: typeof value.teamColor === 'string' ? sanitizeColor(value.teamColor, '#6b7280') : undefined,
        position,
        type,
        message: cleanText(value.message, PRESENTER_EVENT_LIMITS.maxAnnotationMessageLength) || undefined,
        timestamp: cleanTimestamp(value.timestamp),
        visible: normalizeVisibility(value.visible),
        isPresenter: value.isPresenter === true,
        answers,
    };
}

export function normalizeChatMessage(value: unknown): ChatMessage | null {
    if (!isRecord(value)) return null;
    const id = cleanId(value.id);
    const viewerId = cleanId(value.viewerId);
    const message = cleanText(value.message, PRESENTER_EVENT_LIMITS.maxChatMessageLength);
    if (!id || !viewerId || !message) return null;

    return {
        id,
        viewerId,
        viewerName: cleanName(value.viewerName),
        teamId: cleanOptionalId(value.teamId),
        teamColor: typeof value.teamColor === 'string' ? sanitizeColor(value.teamColor, '#6b7280') : undefined,
        teamName: cleanText(value.teamName, 40) || undefined,
        isPresenter: value.isPresenter === true,
        message,
        timestamp: cleanTimestamp(value.timestamp),
        visible: normalizeVisibility(value.visible),
        targetTeamId: cleanOptionalId(value.targetTeamId),
    };
}

export function normalizePollVote(value: unknown): PollVote | null {
    if (!isRecord(value)) return null;
    const id = cleanId(value.id);
    const pollId = cleanId(value.pollId);
    const viewerId = cleanId(value.viewerId);
    const selectedOptions = Array.isArray(value.selectedOptions)
        ? Array.from(new Set(value.selectedOptions.map(cleanId).filter((option): option is string => Boolean(option))))
            .slice(0, PRESENTER_EVENT_LIMITS.maxSelectedOptions)
        : [];

    if (!id || !pollId || !viewerId || selectedOptions.length === 0) return null;

    return {
        id,
        pollId,
        viewerId,
        viewerName: cleanName(value.viewerName),
        teamId: cleanOptionalId(value.teamId),
        selectedOptions,
        timestamp: cleanTimestamp(value.timestamp),
    };
}

export function normalizeParticipantCursor(value: unknown): ParticipantCursor | null {
    if (!isRecord(value)) return null;
    const odUserId = cleanId(value.odUserId);
    if (!odUserId) return null;
    const position = normalizePosition(value.position) || { lat: 0, lng: 0 };

    return {
        odUserId,
        displayName: cleanName(value.displayName),
        teamId: cleanOptionalId(value.teamId),
        teamColor: typeof value.teamColor === 'string' ? sanitizeColor(value.teamColor, '#6b7280') : undefined,
        position,
        timestamp: cleanTimestamp(value.timestamp),
        visible: value.visible === true,
        isPresenter: value.isPresenter === true,
    };
}

export function normalizeParticipantLocation(value: unknown): ParticipantLocation | null {
    if (!isRecord(value)) return null;
    const odUserId = cleanId(value.odUserId);
    if (!odUserId) return null;

    const rawStatus = typeof value.status === 'string' && VALID_LOCATION_STATUSES.has(value.status)
        ? value.status as LocationSharingStatus
        : 'error';
    const position = normalizePosition(value.position) ?? undefined;
    const isSharing = rawStatus === 'sharing' && Boolean(position);
    const accuracy = typeof value.accuracyMeters === 'number' && Number.isFinite(value.accuracyMeters)
        ? Math.max(0, Math.min(50000, value.accuracyMeters))
        : undefined;

    return {
        odUserId,
        displayName: cleanName(value.displayName),
        teamId: cleanOptionalId(value.teamId),
        teamColor: typeof value.teamColor === 'string' ? sanitizeColor(value.teamColor, '#6b7280') : undefined,
        position: isSharing ? position : undefined,
        accuracyMeters: isSharing ? accuracy : undefined,
        timestamp: cleanTimestamp(value.timestamp),
        status: rawStatus,
        visible: value.visible === true && isSharing,
        errorMessage: cleanText(value.errorMessage, PRESENTER_EVENT_LIMITS.maxLocationErrorLength) || undefined,
    };
}

export function normalizeLocationRequestPayload(value: unknown): LocationRequestState | null {
    if (!isRecord(value)) return null;
    return {
        active: value.active === true,
        requestId: cleanOptionalId(value.requestId) || null,
        requestedAt: cleanTimestamp(value.requestedAt),
    };
}

export function normalizePointerState(value: unknown): PointerState | null {
    if (!isRecord(value)) return null;
    const position = normalizePosition(value.position);
    if (!position) return null;
    const style = value.style === 'dot' || value.style === 'crosshair' || value.style === 'spotlight'
        ? value.style
        : 'cursor';

    return {
        position,
        style,
        color: typeof value.color === 'string' ? sanitizeColor(value.color, '#ef4444') : '#ef4444',
        visible: value.visible === true,
        timestamp: cleanTimestamp(value.timestamp),
    };
}

export function normalizeParticipantPresence(value: unknown) {
    if (!isRecord(value)) return null;
    const odUserId = cleanId(value.odUserId);
    if (!odUserId) return null;
    return {
        odUserId,
        displayName: cleanName(value.displayName, value.isHost === true ? 'Host' : 'Viewer'),
        isHost: value.isHost === true,
        teamId: cleanOptionalId(value.teamId),
        teamColor: typeof value.teamColor === 'string' ? sanitizeColor(value.teamColor, '#6b7280') : undefined,
        _phxRef: typeof value.phx_ref === 'string' ? value.phx_ref : undefined,
    };
}

function getDeltaTargetSchema(target: StateDelta['target']): DeltaTargetSchema | null {
    switch (target) {
        case 'unit':
            return MapUnitSchema;
        case 'arrow':
            return MapArrowSchema;
        case 'zone':
            return MapZoneSchema;
        case 'ruler':
            return MapRulerSchema;
        case 'drawing':
            return MapDrawingSchema;
        case 'overlay':
            return MapOverlaySchema;
        case 'building':
            return MapBuildingClassificationSchema;
        case 'annotation':
            return MapAnnotationSchema;
        default:
            return null;
    }
}

function getDeltaUpdateSchema(target: StateDelta['target']): DeltaTargetSchema {
    return DeltaUpdateSchemas[target];
}

function normalizeDeltaData(target: StateDelta['target'], type: StateDelta['type'], data: unknown): StateDelta['data'] | undefined {
    if (type === 'DELETE') return undefined;
    if (!isRecord(data)) return undefined;

    const schema = getDeltaTargetSchema(target);
    if (!schema) return undefined;

    if (type === 'ADD') {
        const result = schema.safeParse(data);
        return result.success ? result.data as StateDelta['data'] : undefined;
    }

    const result = getDeltaUpdateSchema(target).safeParse(data);
    if (!result.success || !isRecord(result.data) || Object.keys(result.data).length === 0) return undefined;
    return result.data as StateDelta['data'];
}

export function normalizeStateDeltas(value: unknown): StateDelta[] {
    if (!Array.isArray(value) || !isPresenterPayloadSizeAcceptable(value)) return [];

    return value
        .slice(0, PRESENTER_EVENT_LIMITS.maxDeltaBatch)
        .map((item): StateDelta | null => {
            if (!isRecord(item)) return null;
            const type = typeof item.type === 'string' && VALID_DELTA_TYPES.has(item.type)
                ? item.type as StateDelta['type']
                : null;
            const target = typeof item.target === 'string' && VALID_DELTA_TARGETS.has(item.target)
                ? item.target as StateDelta['target']
                : null;
            const id = cleanId(item.id);
            if (!type || !target || !id) return null;

            const data = normalizeDeltaData(target, type, item.data);
            if (type !== 'DELETE' && !data) return null;

            return {
                type,
                target,
                id,
                data,
                timestamp: cleanTimestamp(item.timestamp),
            };
        })
        .filter((delta): delta is StateDelta => delta !== null);
}

export function normalizePresenterStatePayload(value: unknown): ExtendedPresenterState | null {
    if (!isRecord(value) || !isPresenterPayloadSizeAcceptable(value, PRESENTER_EVENT_LIMITS.maxStatePayloadBytes)) {
        return null;
    }

    const state = normalizeScenarioStateValue(value.state);
    if (!state) return null;

    const slides = Array.isArray(value.slides)
        ? value.slides
            .slice(0, PRESENTER_EVENT_LIMITS.maxSlidesPerSync)
            .map(normalizeSlideValue)
            .filter((slide): slide is Slide => slide !== null)
        : undefined;

    const currentSlideIndex = typeof value.currentSlideIndex === 'number' && Number.isFinite(value.currentSlideIndex)
        ? Math.max(0, Math.floor(value.currentSlideIndex))
        : 0;

    return {
        state,
        currentSlideIndex: slides ? Math.min(currentSlideIndex, Math.max(0, slides.length - 1)) : currentSlideIndex,
        slides,
        scenarioTimeline: value.scenarioTimeline ? normalizeScenarioTimeline(value.scenarioTimeline) : undefined,
        camera: normalizeCameraState(value.camera),
        tempShapes: normalizeTempShapes(value.tempShapes) ?? undefined,
        settings: isRecord(value.settings) ? value.settings : undefined,
        scenarioName: cleanText(value.scenarioName, 200) || undefined,
        presenterSettings: value.presenterSettings ? normalizePresenterSettingsPayload(value.presenterSettings) : undefined,
        advisorMirrorState: isRecord(value.advisorMirrorState) ? value.advisorMirrorState as unknown as ExtendedPresenterState['advisorMirrorState'] : value.advisorMirrorState === null ? null : undefined,
        pointer: value.pointer ? normalizePointerState(value.pointer) || undefined : undefined,
        viewerAnnotations: Array.isArray(value.viewerAnnotations)
            ? value.viewerAnnotations
                .slice(-PRESENTER_EVENT_LIMITS.maxAnnotations)
                .map(normalizeViewerAnnotation)
                .filter((annotation): annotation is ViewerAnnotation => annotation !== null)
            : undefined,
        chatMessages: Array.isArray(value.chatMessages)
            ? value.chatMessages
                .slice(-PRESENTER_EVENT_LIMITS.maxChatMessages)
                .map(normalizeChatMessage)
                .filter((message): message is ChatMessage => message !== null)
            : undefined,
        activePoll: value.activePoll ? normalizePollPayload(value.activePoll) || undefined : undefined,
        syncState: isRecord(value.syncState) ? value.syncState as unknown as ExtendedPresenterState['syncState'] : undefined,
        participantCursors: Array.isArray(value.participantCursors)
            ? value.participantCursors
                .slice(-PRESENTER_EVENT_LIMITS.maxCursorBatch)
                .map(normalizeParticipantCursor)
                .filter((cursor): cursor is ParticipantCursor => cursor !== null)
            : undefined,
    };
}
