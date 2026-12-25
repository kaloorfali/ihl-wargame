import { useState, useEffect, useCallback, useRef } from 'react';
import {
    closePresentation,
    joinPresentation,
    openPresentation,
    PresentationError,
    setPresentationPassword,
    type OpenedPresentation,
} from '../services/presenterRelay/client';
import { PresenterConnection } from '../services/presenterConnection';
import type {
    ScenarioState,
    CameraState,
    TempShape,
    PresenterSettings,
    PointerState,
    ViewerAnnotation,
    AnnotationAnswer,
    Poll,
    PollVote,
    StateDelta,
    ExtendedPresenterState,
    ChatMessage,
    ParticipantCursor,
    ParticipantLocation,
    LocationRequestState,
    ScenarioTimeline,
    Slide,
    ViewerEdit,
    AIAdvisorMirrorState,
} from '../types';
import { DEFAULT_PRESENTER_SETTINGS, PRESENTER_ID } from '../constants';
import {
    loadPresenterSettingsFromLocal,
    savePresenterSettingsToLocal,
    saveChannelToLocal,
    loadChannelFromLocal,
    clearChannelFromLocal,
    updateChannelExpiry,
} from '../utils/presenterSettingsUtils';
import { safeLocalStorage } from '../utils/browserGuards';
import { generateId } from '../utils/id';
import {
    getAdaptiveCursorBroadcastIntervalMs,
    getAdaptivePresenceSyncCoalesceMs,
    getAdaptiveSyncRequestCoalesceMs,
    getAdaptiveViewerEditFlushMs,
    getMaxTrackedParticipantCursors,
    getMinSyncResponseIntervalMs,
} from '../utils/presenterScale';
import { createPollClock } from '../utils/pollClock';
import type { PollResultsForAudience } from '../utils/pollResults';
import { normalizePresenterChannelCode } from '../utils/presenterChannelCode';
import {
    normalizeAnnotationAnswer,
    normalizeChatMessage,
    normalizeLocationRequestPayload,
    normalizeParticipantCursor,
    normalizeParticipantLocation,
    normalizeParticipantPresence,
    normalizePollPayload,
    normalizePollResults,
    normalizePollVote,
    normalizePointerState,
    normalizePresenterEventId,
    normalizePresenterSettingsPayload,
    normalizePresenterStatePayload,
    normalizeCameraState,
    normalizeStateDeltas,
    normalizeTempShapes,
    normalizeViewerAnnotation,
    PRESENTER_EVENT_LIMITS,
    toAudiencePoll,
    toAudienceSettings,
    toAudienceState,
    withoutOpenPolls,
} from '../utils/presenterEventValidation';

/** Short breaks are not worth a message. */
const SHOW_LOST_AFTER_MS = 3000;
const REOPEN_DELAY_MS = 3000;
/** How long viewers wait for the presenter when the server has restarted. */
const WAIT_FOR_HOST_MS = 5 * 60 * 1000;
/** Viewers come back one by one after a change of password, not all in the same moment. */
const REJOIN_SPREAD_MS = 1500;
const REJOIN_MAX_DELAY_MS = 30 * 1000;

// =============================================================================
// INTERFACES
// =============================================================================

interface PresenterState {
    state: ScenarioState;
    currentSlideIndex: number;
    slides?: Slide[];
    scenarioTimeline?: ScenarioTimeline;
    scenarioName?: string;
    camera?: CameraState;
    tempShapes?: TempShape[];
    settings?: Record<string, unknown>;
    presenterSettings?: PresenterSettings;
    advisorMirrorState?: AIAdvisorMirrorState | null;
    chatMessages?: ChatMessage[];
}

/** The answer to a viewer who wants in. */
type AccessResult =
    | { status: 'allowed'; token: string }
    /** The password is missing or wrong, the server does not know the code, it can work later, or never. */
    | { status: 'password' | 'unknown' | 'try_later' | 'refused'; message: string };

type BroadcastFailureContext = 'state' | 'sync-response' | 'settings';

interface Participant {
    odUserId: string;
    displayName: string;
    isHost: boolean;
    teamId?: string;
    teamColor?: string;
}

interface UsePresenterChannelOptions {
    onStateUpdate?: (state: ExtendedPresenterState) => void;
    onCameraUpdate?: (camera: CameraState) => void;
    onTempShapesUpdate?: (tempShapes: TempShape[]) => void;
    onPresenceChange?: (users: Participant[]) => void;
    onSyncRequest?: () => PresenterState | null;
    // New callbacks for enhancements
    onPointerUpdate?: (pointer: PointerState | null) => void;
    onAnnotationAdd?: (annotation: ViewerAnnotation) => void;
    onAnnotationRemove?: (annotationId: string) => void;
    onAnnotationsClear?: () => void;
    onAnswerAdd?: (annotationId: string, answer: AnnotationAnswer) => void;
    onAnswerRemove?: (annotationId: string, answerId: string) => void;
    onPollStart?: (poll: Poll) => void;
    onPollVote?: (vote: PollVote) => void;
    onPollClose?: (pollId: string) => void;
    onPollResults?: (results: PollResultsForAudience) => void;
    onTeamAssign?: (viewerId: string, teamId: string) => void;
    onDeltaSync?: (deltas: StateDelta[]) => void;
    onSettingsUpdate?: (settings: PresenterSettings) => void;
    // Chat callbacks
    onChatMessageAdd?: (message: ChatMessage) => void;
    onChatMessageRemove?: (messageId: string) => void;
    onChatClear?: () => void;
    // Participant cursor callbacks
    onCursorUpdate?: (cursor: ParticipantCursor) => void;
    onCursorRemove?: (odUserId: string) => void;
    // Live participant location callbacks
    onLocationRequest?: (request: LocationRequestState) => void;
    onParticipantLocationUpdate?: (location: ParticipantLocation) => void;
    onParticipantLocationRemove?: (odUserId: string) => void;
    // Channel permanently closed (the presenter ended it, or was away for too long)
    onChannelClosed?: () => void;
    // Viewer edit callbacks (when permissions allow collaborative editing)
    onViewerEdit?: (edit: ViewerEdit) => void;
    onViewerEditBatch?: (edits: ViewerEdit[]) => void;
    // The id of this viewer, when the caller keeps one that lasts longer than the page
    viewerId?: string;
    enabled?: boolean;
}

// Generate a 24-character alphanumeric password using crypto randomness
function generateSecurePassword(length: number = 24): string {
    const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const values = new Uint32Array(length);
    crypto.getRandomValues(values);
    return Array.from(values).map(v => charset[v % charset.length]).join('');
}

function getViewerCountFromParticipants(users: Participant[]): number {
    return users.filter(user => !user.isHost).length;
}

// =============================================================================
// HOOK
// =============================================================================

const getSavedChannelCode = (): string | null => loadChannelFromLocal()?.channelCode ?? null;

export function usePresenterChannel(options?: UsePresenterChannelOptions) {
    const [channelCode, setChannelCode] = useState<string | null>(null);
    const [isHost, setIsHost] = useState(false);
    const [connected, setConnected] = useState(false);
    const [participants, setParticipants] = useState<Participant[]>([]);
    const [error, setError] = useState<string | null>(null);

    // Password state
    const [passwordRequired, setPasswordRequired] = useState(false);
    const [passwordVerified, setPasswordVerified] = useState(false);
    const [channelPassword, setChannelPasswordState] = useState<string | null>(null);

    // Presenter settings state
    const [presenterSettings, setPresenterSettings] = useState<PresenterSettings>(DEFAULT_PRESENTER_SETTINGS);

    // Participant cursors state
    const [participantCursors, setParticipantCursors] = useState<ParticipantCursor[]>([]);
    const [participantLocations, setParticipantLocations] = useState<ParticipantLocation[]>([]);

    // Reconnection state
    const [isReconnecting, setIsReconnecting] = useState(false);

    // Track channel closed state
    const [isChannelClosed, setIsChannelClosed] = useState(false);

    const channelRef = useRef<PresenterConnection | null>(null);
    const joinPasswordRef = useRef<string | null>(null);
    const rejoinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lostTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const rejoinRef = useRef<(code: string, connection: PresenterConnection, attempt?: number, startedAt?: number) => void>(() => {});
    const connectAsHostRef = useRef<(presentation: OpenedPresentation) => void>(() => {});
    /** Proves to the server that this browser is the presenter's. */
    const hostKeyRef = useRef<string | null>(null);
    /** Another tab can have a presentation of its own, so what is saved in the browser may be about that one. */
    const hostPasswordRef = useRef<string | null>(null);
    const viewerTeamRef = useRef<{ teamId?: string; teamColor?: string }>({});
    // Counts joins and leaves, so that a slow answer to an earlier one is ignored.
    const joinGenerationRef = useRef(0);
    const pollClockRef = useRef(createPollClock());
    // What the presenter wrote. Viewers can take back their own things, but not these.
    const presenterItemIdsRef = useRef<Set<string>>(new Set());
    // Who made the marks and questions that are for the presenter alone. The answers go to them only.
    const privateAskersRef = useRef<Map<string, string>>(new Map());
    const optionsRef = useRef(options);
    const isMountedRef = useRef(true);
    const presenterSettingsRef = useRef(presenterSettings);

    // Track current display name locally to avoid stale presence reads
    const currentDisplayNameRef = useRef<string>('');

    const ownIdRef = useRef<string | null>(null);

    // Settings broadcast debounce (prevents race conditions from rapid changes)
    const pendingSettingsRef = useRef<PresenterSettings | null>(null);
    const settingsDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const participantsRef = useRef<Participant[]>([]);
    const pendingSyncResponseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingViewerEditsRef = useRef<ViewerEdit[]>([]);
    const pendingViewerEditTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingCursorUpdatesRef = useRef<Map<string, ParticipantCursor>>(new Map());
    const pendingCursorFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const presenceSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingPresenceSyncRef = useRef<PresenterConnection | null>(null);
    const lastPresenceSignatureRef = useRef<string | null>(null);
    const lastSyncResponseAtRef = useRef(0);

    useEffect(() => {
        optionsRef.current = options;
    }, [options]);

    useEffect(() => {
        participantsRef.current = participants;
    }, [participants]);

    useEffect(() => {
        if (typeof window === 'undefined' || !channelCode) return;

        const viewerCount = getViewerCountFromParticipants(participants);
        window.dispatchEvent(new CustomEvent('ihl:presenter-room-stats', {
            detail: {
                channelCode,
                isHost,
                participantCount: participants.length,
                viewerCount,
                cursorIntervalMs: getAdaptiveCursorBroadcastIntervalMs(viewerCount),
                syncRequestCoalesceMs: getAdaptiveSyncRequestCoalesceMs(viewerCount),
                viewerEditFlushMs: getAdaptiveViewerEditFlushMs(viewerCount),
            },
        }));
    }, [channelCode, isHost, participants]);

    useEffect(() => {
        return () => {
            if (pendingSyncResponseTimerRef.current) {
                clearTimeout(pendingSyncResponseTimerRef.current);
            }
            if (pendingViewerEditTimerRef.current) {
                clearTimeout(pendingViewerEditTimerRef.current);
            }
            if (pendingCursorFlushTimerRef.current) {
                clearTimeout(pendingCursorFlushTimerRef.current);
            }
            if (presenceSyncTimerRef.current) {
                clearTimeout(presenceSyncTimerRef.current);
            }
            if (rejoinTimerRef.current) {
                clearTimeout(rejoinTimerRef.current);
            }
            if (lostTimerRef.current) {
                clearTimeout(lostTimerRef.current);
            }
        };
    }, []);

    /** The same for as long as the page is open, and longer when the caller keeps one. */
    const getStableUserId = useCallback((): string => {
        const givenId = optionsRef.current?.viewerId?.trim();
        if (givenId) return givenId;
        ownIdRef.current ??= `viewer-${generateId()}`;
        return ownIdRef.current;
    }, []);

    // Keep presenterSettings ref in sync
    useEffect(() => {
        presenterSettingsRef.current = presenterSettings;
    }, [presenterSettings]);

    const normalizePresenterSyncPayload = useCallback((
        payload: PresenterState | ExtendedPresenterState,
        context: BroadcastFailureContext
    ): ExtendedPresenterState | null => {
        const normalizedPayload = normalizePresenterStatePayload({
            ...payload,
            presenterSettings: payload.presenterSettings ?? presenterSettingsRef.current,
        });

        if (!normalizedPayload) {
            const message = 'Presentation state is too large or invalid to sync. Reduce scenario size or remove malformed items, then try again.';
            console.warn(`[Presenter ${context}] Refusing to sync invalid presenter payload.`);
            setError(message);
            return null;
        }

        return normalizedPayload;
    }, []);

    const getActiveViewerCount = useCallback((): number => {
        return getViewerCountFromParticipants(participantsRef.current);
    }, []);

    const sendCurrentStateSync = useCallback((channel: PresenterConnection | null): void => {
        if (!channel) return;

        const currentState = optionsRef.current?.onSyncRequest?.();
        if (!currentState) return;

        const syncPayload = {
            ...currentState,
            presenterSettings: presenterSettingsRef.current,
        };
        const normalizedPayload = normalizePresenterSyncPayload(syncPayload, 'sync-response');
        if (!normalizedPayload) return;

        lastSyncResponseAtRef.current = Date.now();
        void channel.send('state_sync', toAudienceState(normalizedPayload)).then((result) => {
            if (result !== 'ok') {
                console.warn('[Presenter sync-response] Broadcast failed:', result);
                setError('Unable to sync the current presenter state. Check your connection and try again.');
            }
        }).catch((err) => {
            console.warn('[Presenter sync-response] Broadcast failed:', err);
            setError('Unable to sync the current presenter state. Check your connection and try again.');
        });
    }, [normalizePresenterSyncPayload]);

    const queueSyncResponse = useCallback((channel: PresenterConnection | null): void => {
        if (!channel) return;
        if (pendingSyncResponseTimerRef.current) return;

        // Coalesce bursts of request_sync, and additionally enforce a minimum gap
        // between full-state responses: during a 100-viewer join wave, every joiner
        // requests a sync and each response fans out to the whole room.
        const viewerCount = getActiveViewerCount();
        const coalesceMs = getAdaptiveSyncRequestCoalesceMs(viewerCount);
        const minIntervalMs = getMinSyncResponseIntervalMs(viewerCount);
        const sinceLastResponseMs = Date.now() - lastSyncResponseAtRef.current;
        const delayMs = Math.max(coalesceMs, minIntervalMs - sinceLastResponseMs);

        pendingSyncResponseTimerRef.current = setTimeout(() => {
            pendingSyncResponseTimerRef.current = null;
            sendCurrentStateSync(channelRef.current ?? channel);
        }, delayMs);
    }, [getActiveViewerCount, sendCurrentStateSync]);

    const flushQueuedCursorUpdates = useCallback((): void => {
        if (pendingCursorFlushTimerRef.current) {
            clearTimeout(pendingCursorFlushTimerRef.current);
            pendingCursorFlushTimerRef.current = null;
        }

        const queuedCursors = Array.from(pendingCursorUpdatesRef.current.values());
        pendingCursorUpdatesRef.current.clear();
        if (queuedCursors.length === 0 || !isMountedRef.current) return;

        setParticipantCursors(prev => {
            let next = prev;

            for (const cursor of queuedCursors) {
                const filtered = next.filter(existing => existing.odUserId !== cursor.odUserId);
                next = cursor.visible ? [...filtered, cursor] : filtered;
            }

            // Bound render cost in large rooms: keep only the most recently
            // active cursors instead of one marker per participant.
            const maxCursors = getMaxTrackedParticipantCursors(getActiveViewerCount());
            if (next.length > maxCursors) {
                next = [...next]
                    .sort((a, b) => b.timestamp - a.timestamp)
                    .slice(0, maxCursors);
            }

            return next;
        });

        for (const cursor of queuedCursors) {
            optionsRef.current?.onCursorUpdate?.(cursor);
            if (!cursor.visible) {
                optionsRef.current?.onCursorRemove?.(cursor.odUserId);
            }
        }
    }, [getActiveViewerCount]);

    const queueCursorUpdate = useCallback((cursor: ParticipantCursor): void => {
        pendingCursorUpdatesRef.current.set(cursor.odUserId, cursor);

        if (!cursor.visible) {
            flushQueuedCursorUpdates();
            return;
        }

        if (pendingCursorFlushTimerRef.current) return;

        const delayMs = getAdaptiveCursorBroadcastIntervalMs(getActiveViewerCount());
        pendingCursorFlushTimerRef.current = setTimeout(() => {
            flushQueuedCursorUpdates();
        }, delayMs);
    }, [flushQueuedCursorUpdates, getActiveViewerCount]);

    const dispatchViewerEdits = useCallback((edits: ViewerEdit[]): void => {
        if (edits.length === 0) return;

        if (optionsRef.current?.onViewerEditBatch) {
            optionsRef.current.onViewerEditBatch(edits);
            return;
        }

        edits.forEach(edit => {
            optionsRef.current?.onViewerEdit?.(edit);
        });
    }, []);

    /** Moves the start of the polls in settings from the host to the clock of this viewer. */
    const withLocalPollTimes = useCallback((raw: unknown, settings: PresenterSettings): PresenterSettings => {
        const received = (raw as { polls?: unknown } | null | undefined)?.polls;
        const byId = new Map<unknown, unknown>(
            (Array.isArray(received) ? received : []).map(poll => [(poll as { id?: unknown } | null)?.id, poll])
        );
        return { ...settings, polls: settings.polls.map(poll => pollClockRef.current(byId.get(poll.id), poll)) };
    }, []);

    const handleIncomingPresenterState = useCallback((payload: unknown): void => {
        const presenterState = normalizePresenterStatePayload(payload);
        if (!presenterState) return;
        const rawSettings = (payload as { presenterSettings?: unknown }).presenterSettings;
        presenterState.chatMessages?.forEach(message => {
            if (message.isPresenter) presenterItemIdsRef.current.add(message.id);
        });
        optionsRef.current?.onStateUpdate?.(presenterState.presenterSettings
            ? { ...presenterState, presenterSettings: withLocalPollTimes(rawSettings, presenterState.presenterSettings) }
            : presenterState);
    }, [withLocalPollTimes]);

    const handleIncomingAnnotationAdd = useCallback((payload: unknown): void => {
        const annotation = normalizeViewerAnnotation(payload);
        if (!annotation) return;
        if (annotation.visible === 'presenter') privateAskersRef.current.set(annotation.id, annotation.viewerId);
        if (annotation.isPresenter) presenterItemIdsRef.current.add(annotation.id);
        optionsRef.current?.onAnnotationAdd?.(annotation);
    }, []);

    const handleIncomingAnnotationRemove = useCallback((payload: unknown, fromHost: boolean): void => {
        const annotationId = normalizePresenterEventId(payload);
        if (!annotationId || (!fromHost && presenterItemIdsRef.current.has(annotationId))) return;
        optionsRef.current?.onAnnotationRemove?.(annotationId);
    }, []);

    const handleIncomingAnswerAdd = useCallback((payload: unknown): void => {
        if (!payload || typeof payload !== 'object') return;
        const record = payload as Record<string, unknown>;
        const answer = normalizeAnnotationAnswer(record.answer);
        const annotationId = normalizePresenterEventId(record.annotationId) || answer?.annotationId;
        if (!annotationId || !answer) return;
        if (answer.isPresenter) presenterItemIdsRef.current.add(answer.id);
        optionsRef.current?.onAnswerAdd?.(annotationId, {
            ...answer,
            annotationId,
        });
    }, []);

    const handleIncomingAnswerRemove = useCallback((payload: unknown, fromHost: boolean): void => {
        if (!payload || typeof payload !== 'object') return;
        const record = payload as Record<string, unknown>;
        const annotationId = normalizePresenterEventId(record.annotationId);
        const answerId = normalizePresenterEventId(record.answerId);
        if (!annotationId || !answerId || (!fromHost && presenterItemIdsRef.current.has(answerId))) return;
        optionsRef.current?.onAnswerRemove?.(annotationId, answerId);
    }, []);

    const handleIncomingViewerEdit = useCallback((payload: unknown): void => {
        if (!payload || typeof payload !== 'object') return;
        dispatchViewerEdits([payload as ViewerEdit]);
    }, [dispatchViewerEdits]);

    const handleIncomingViewerEditBatch = useCallback((payload: unknown): void => {
        if (!Array.isArray(payload)) return;
        const edits = payload.slice(0, PRESENTER_EVENT_LIMITS.maxViewerEditBatchSize);
        dispatchViewerEdits(edits.filter((edit) => edit && typeof edit === 'object') as ViewerEdit[]);
    }, [dispatchViewerEdits]);

    const handleIncomingPollVote = useCallback((payload: unknown): void => {
        const vote = normalizePollVote(payload);
        if (!vote) return;
        optionsRef.current?.onPollVote?.(vote);
    }, []);

    const handleIncomingTeamRequest = useCallback((payload: unknown): void => {
        if (!payload || typeof payload !== 'object') return;
        const record = payload as Record<string, unknown>;
        const viewerId = normalizePresenterEventId(record.viewerId);
        const teamId = record.teamId === '' ? '' : normalizePresenterEventId(record.teamId);
        if (!viewerId || teamId === null) return;
        optionsRef.current?.onTeamAssign?.(viewerId, teamId);
    }, []);

    const handleIncomingChatAdd = useCallback((payload: unknown): void => {
        const message = normalizeChatMessage(payload);
        if (!message) return;
        if (message.isPresenter) presenterItemIdsRef.current.add(message.id);
        optionsRef.current?.onChatMessageAdd?.(message);
    }, []);

    const handleIncomingChatRemove = useCallback((payload: unknown, fromHost: boolean): void => {
        const messageId = normalizePresenterEventId(payload);
        if (!messageId || (!fromHost && presenterItemIdsRef.current.has(messageId))) return;
        optionsRef.current?.onChatMessageRemove?.(messageId);
    }, []);

    const handleIncomingCursorSync = useCallback((payload: unknown): void => {
        const cursor = normalizeParticipantCursor(payload);
        if (!cursor) return;
        queueCursorUpdate(cursor);
    }, [queueCursorUpdate]);

    const handleIncomingLocationRequest = useCallback((payload: unknown): void => {
        const request = normalizeLocationRequestPayload(payload);
        if (!request) return;
        optionsRef.current?.onLocationRequest?.(request);
    }, []);

    const handleIncomingParticipantLocation = useCallback((payload: unknown): void => {
        const location = normalizeParticipantLocation(payload);
        if (!location) return;

        setParticipantLocations(prev => {
            const filtered = prev.filter(existing => existing.odUserId !== location.odUserId);
            return [...filtered, location];
        });
        optionsRef.current?.onParticipantLocationUpdate?.(location);
        if (location.status === 'stopped') {
            optionsRef.current?.onParticipantLocationRemove?.(location.odUserId);
        }
    }, []);

    // Load persisted presenter settings on mount (only when enabled)
    useEffect(() => {
        if (options?.enabled === false) return;
        const persistedSettings = loadPresenterSettingsFromLocal();
        if (persistedSettings) {
            setPresenterSettings(persistedSettings);
        }
    }, [options?.enabled]);

    /** Asks to be let in as a viewer. The token in the answer opens the connection. */
    const requestAccess = useCallback(async (code: string, password: string | null): Promise<AccessResult> => {
        try {
            const { token } = await joinPresentation(code, password);
            return { status: 'allowed', token };
        } catch (err) {
            const { status, message } = err instanceof PresentationError ? err : new PresentationError(0, String(err));
            if (status === 401) return { status: 'password', message };
            if (status === 404) return { status: 'unknown', message };
            // No connection, too many attempts or a server in trouble: it may work later.
            if (status === 0 || status === 429 || status >= 500) return { status: 'try_later', message };
            return { status: 'refused', message };
        }
    }, []);

    const cleanupChannel = useCallback((): void => {
        const channel = channelRef.current;
        channelRef.current = null;

        if (pendingSyncResponseTimerRef.current) {
            clearTimeout(pendingSyncResponseTimerRef.current);
            pendingSyncResponseTimerRef.current = null;
        }
        if (pendingViewerEditTimerRef.current) {
            clearTimeout(pendingViewerEditTimerRef.current);
            pendingViewerEditTimerRef.current = null;
        }
        if (pendingCursorFlushTimerRef.current) {
            clearTimeout(pendingCursorFlushTimerRef.current);
            pendingCursorFlushTimerRef.current = null;
        }
        if (presenceSyncTimerRef.current) {
            clearTimeout(presenceSyncTimerRef.current);
            presenceSyncTimerRef.current = null;
        }
        pendingPresenceSyncRef.current = null;
        lastPresenceSignatureRef.current = null;
        pendingViewerEditsRef.current = [];
        pendingCursorUpdatesRef.current.clear();
        setParticipantCursors([]);
        setParticipantLocations([]);

        if (rejoinTimerRef.current) {
            clearTimeout(rejoinTimerRef.current);
            rejoinTimerRef.current = null;
        }
        if (lostTimerRef.current) {
            clearTimeout(lostTimerRef.current);
            lostTimerRef.current = null;
        }
        channel?.close();
    }, []);

    const handlePresenceSync = useCallback((channel: PresenterConnection): void => {
        if (!isMountedRef.current) return;

        // One entry per person, also when they have several tabs open. The latest counts, but
        // nobody takes the place of the host by using the same id.
        const usersMap = new Map<string, Participant>();
        for (const presence of channel.presences()) {
            const user = normalizeParticipantPresence(presence);
            if (user && (user.isHost || !usersMap.get(user.odUserId)?.isHost)) usersMap.set(user.odUserId, user);
        }
        const users = [...usersMap.values()];

        // Skip state churn when the roster is unchanged - presence sync fires once
        // per join/leave, so a 100-viewer join wave would otherwise re-render
        // participant consumers on every client for every join.
        const signature = users
            .map(u => `${u.odUserId}|${u.displayName}|${u.isHost ? 1 : 0}|${u.teamId ?? ''}|${u.teamColor ?? ''}`)
            .sort()
            .join(';');
        if (signature === lastPresenceSignatureRef.current) return;
        lastPresenceSignatureRef.current = signature;

        setParticipants(users);
        optionsRef.current?.onPresenceChange?.(users);
    }, []);

    // Coalesce presence sync processing in large rooms. The flush reads
    // the list at fire time, so the final roster is always correct.
    const schedulePresenceSync = useCallback((channel: PresenterConnection): void => {
        pendingPresenceSyncRef.current = channel;

        const flush = (): void => {
            presenceSyncTimerRef.current = null;
            const pending = pendingPresenceSyncRef.current;
            pendingPresenceSyncRef.current = null;
            if (pending && isMountedRef.current) handlePresenceSync(pending);
        };

        const delayMs = getAdaptivePresenceSyncCoalesceMs(participantsRef.current.length);
        if (delayMs <= 0) {
            if (presenceSyncTimerRef.current) {
                clearTimeout(presenceSyncTimerRef.current);
            }
            flush();
            return;
        }

        if (presenceSyncTimerRef.current) return;
        presenceSyncTimerRef.current = setTimeout(flush, delayMs);
    }, [handlePresenceSync]);

    // =============================================================================
    // LIVE CONNECTION
    // =============================================================================

    /** What host and viewers do with what comes in. The connection has checked who may send it. */
    const listen = useCallback((connection: PresenterConnection): void => {
        const isViewer = connection.role === 'viewer';
        const isCurrent = () => isMountedRef.current && channelRef.current === connection;
        const on = (event: string, handler: (payload: unknown, fromHost: boolean) => void) => {
            connection.on(event, (payload, fromHost) => {
                if (isCurrent()) handler(payload, fromHost);
            });
        };

        const applyDeltas = (payload: unknown) => {
            const deltas = normalizeStateDeltas(payload);
            if (deltas.length > 0) optionsRef.current?.onDeltaSync?.(deltas);
        };
        const applySettings = (settings: PresenterSettings) => {
            setPresenterSettings(settings);
            optionsRef.current?.onSettingsUpdate?.(settings);
        };
        let hasLiveState = false;
        // A present host sends the state itself. A viewer who comes back must not see an older one.
        const needsKeptState = () => !hasLiveState || !connection.hasHost();

        on('viewer_annotation_add', handleIncomingAnnotationAdd);
        on('viewer_annotation_remove', handleIncomingAnnotationRemove);
        on('annotation_answer_add', handleIncomingAnswerAdd);
        on('annotation_answer_remove', handleIncomingAnswerRemove);
        on('viewer_chat_add', handleIncomingChatAdd);
        on('viewer_chat_remove', handleIncomingChatRemove);
        on('cursor_sync', handleIncomingCursorSync);
        on('participant_location_sync', handleIncomingParticipantLocation);

        if (isViewer) {
            on('state_sync', (payload) => {
                hasLiveState = true;
                handleIncomingPresenterState(payload);
            });
            // What the server has kept, for when the presenter is away.
            on('last_state', (payload) => {
                if (!needsKeptState()) return;
                const state = normalizePresenterStatePayload(payload);
                if (!state) return;
                handleIncomingPresenterState({
                    ...state,
                    activePoll: undefined,
                    presenterSettings: state.presenterSettings && withoutOpenPolls(state.presenterSettings),
                });
            });
            on('last_deltas', (payload) => {
                if (needsKeptState()) applyDeltas(payload);
            });
            on('last_settings', (payload) => {
                if (needsKeptState()) applySettings(withoutOpenPolls(normalizePresenterSettingsPayload(payload)));
            });
            on('camera_sync', (payload) => {
                const camera = normalizeCameraState(payload);
                if (camera) optionsRef.current?.onCameraUpdate?.(camera);
            });
            on('temp_shapes_sync', (payload) => {
                const shapes = normalizeTempShapes(payload);
                if (shapes) optionsRef.current?.onTempShapesUpdate?.(shapes);
            });
            on('pointer_sync', (payload) => {
                const pointer = payload === null ? null : normalizePointerState(payload);
                if (pointer || payload === null) optionsRef.current?.onPointerUpdate?.(pointer);
            });
            on('delta_sync', applyDeltas);
            on('settings_sync', (payload) => {
                applySettings(withLocalPollTimes(payload, normalizePresenterSettingsPayload(payload)));
            });
            on('poll_start', (payload) => {
                const poll = normalizePollPayload(payload);
                if (poll) optionsRef.current?.onPollStart?.(pollClockRef.current(payload, poll));
            });
            on('poll_close', (payload) => {
                const pollId = normalizePresenterEventId(payload);
                if (pollId) optionsRef.current?.onPollClose?.(pollId);
            });
            on('poll_results', (payload) => {
                const results = normalizePollResults(payload);
                if (results) optionsRef.current?.onPollResults?.(results);
            });
            on('presenter_clear_annotations', () => optionsRef.current?.onAnnotationsClear?.());
            on('team_assign', handleIncomingTeamRequest);
            on('presenter_chat_clear', () => optionsRef.current?.onChatClear?.());
            on('location_request_sync', handleIncomingLocationRequest);
        } else {
            on('request_sync', () => queueSyncResponse(connection));
            on('viewer_edit', handleIncomingViewerEdit);
            on('viewer_edit_batch', handleIncomingViewerEditBatch);
            on('poll_vote', handleIncomingPollVote);
            on('team_join_request', handleIncomingTeamRequest);
        }

        connection
            .onPresence(() => {
                if (isCurrent()) schedulePresenceSync(connection);
            })
            .onLeave(({ odUserId }) => {
                if (!isCurrent() || typeof odUserId !== 'string') return;
                // Still here in another tab.
                if (connection.presences().some((presence) => presence.odUserId === odUserId)) return;
                setParticipantCursors(prev => prev.filter(cursor => cursor.odUserId !== odUserId));
                setParticipantLocations(prev => prev.filter(location => location.odUserId !== odUserId));
                optionsRef.current?.onCursorRemove?.(odUserId);
                optionsRef.current?.onParticipantLocationRemove?.(odUserId);
            });
    }, [
        handleIncomingAnnotationAdd,
        handleIncomingAnnotationRemove,
        handleIncomingAnswerAdd,
        handleIncomingAnswerRemove,
        handleIncomingChatAdd,
        handleIncomingChatRemove,
        handleIncomingCursorSync,
        handleIncomingLocationRequest,
        handleIncomingParticipantLocation,
        handleIncomingPollVote,
        handleIncomingPresenterState,
        handleIncomingTeamRequest,
        handleIncomingViewerEdit,
        handleIncomingViewerEditBatch,
        queueSyncResponse,
        schedulePresenceSync,
        withLocalPollTimes,
    ]);

    /** Shows that the connection is down, unless it is back in a moment. */
    const reportLostConnection = useCallback((): void => {
        if (lostTimerRef.current) return;
        lostTimerRef.current = setTimeout(() => {
            lostTimerRef.current = null;
            if (!isMountedRef.current) return;
            setConnected(false);
            setError('Connection lost. Trying again…');
        }, SHOW_LOST_AFTER_MS);
    }, []);

    const reportConnected = useCallback((): void => {
        if (lostTimerRef.current) {
            clearTimeout(lostTimerRef.current);
            lostTimerRef.current = null;
        }
        setConnected(true);
        setError(null);
    }, []);

    const reportClosed = useCallback((): void => {
        cleanupChannel();
        setConnected(false);
        setParticipants([]);
        setIsChannelClosed(true);
        optionsRef.current?.onChannelClosed?.();
    }, [cleanupChannel]);

    // =============================================================================
    // HOST
    // =============================================================================

    const connectAsHost = useCallback(({ code, hostKey, password }: OpenedPresentation): void => {
        cleanupChannel();
        const connection = new PresenterConnection({ code, role: 'host', token: hostKey });
        channelRef.current = connection;
        hostKeyRef.current = hostKey;
        hostPasswordRef.current = password;
        listen(connection);

        setChannelCode(code);
        setIsHost(true);
        setIsChannelClosed(false);
        setPasswordRequired(password !== null);
        setPasswordVerified(true);
        setChannelPasswordState(password);
        saveChannelToLocal({ channelCode: code, hostKey, password });

        const reopen = async (): Promise<void> => {
            try {
                const opened = await openPresentation({ hostKey, password: hostPasswordRef.current });
                if (isMountedRef.current && channelRef.current === connection) connectAsHostRef.current(opened);
            } catch (err) {
                if (!isMountedRef.current || channelRef.current !== connection) return;
                if (err instanceof PresentationError && err.status === 410) {
                    clearChannelFromLocal();
                    reportClosed();
                    return;
                }
                rejoinTimerRef.current = setTimeout(() => void reopen(), REOPEN_DELAY_MS);
            }
        };

        void connection.track({ odUserId: PRESENTER_ID, displayName: 'Presenter' });
        connection.open((status) => {
            if (!isMountedRef.current || channelRef.current !== connection) return;
            switch (status) {
                case 'SUBSCRIBED':
                    reportConnected();
                    updateChannelExpiry();
                    // For viewers who were here before the host.
                    queueSyncResponse(connection);
                    return;
                case 'LOST':
                    reportLostConnection();
                    return;
                case 'UNKNOWN':
                    // The server has restarted, or this computer was asleep for long.
                    reportLostConnection();
                    void reopen();
                    return;
                case 'REPLACED':
                    cleanupChannel();
                    setConnected(false);
                    setError('You are presenting in another tab. Reload this page to present from here instead.');
                    return;
                default:
                    clearChannelFromLocal();
                    reportClosed();
            }
        });
    }, [cleanupChannel, listen, queueSyncResponse, reportClosed, reportConnected, reportLostConnection]);

    useEffect(() => {
        connectAsHostRef.current = connectAsHost;
    }, [connectAsHost]);

    /** Starts a presentation. The screen follows the connection through "connected" and "error". */
    const createChannel = useCallback(async (password?: string): Promise<string> => {
        setError(null);
        joinGenerationRef.current += 1;
        const opened = await openPresentation({ password: password?.trim() || null });
        connectAsHost(opened);
        return opened.code;
    }, [connectAsHost]);

    /** Continues a presentation that was started in this browser, for example after a reload. */
    const reconnectToChannel = useCallback(async (code: string): Promise<boolean> => {
        const saved = loadChannelFromLocal();
        if (!saved || saved.channelCode !== normalizePresenterChannelCode(code)) return false;

        setIsReconnecting(true);
        setError(null);
        joinGenerationRef.current += 1;
        try {
            connectAsHost(await openPresentation({ hostKey: saved.hostKey, password: saved.password }));
            return true;
        } catch (err) {
            const isGone = err instanceof PresentationError && (err.status === 410 || err.status === 400);
            // After any other problem the presenter can try again.
            if (isGone) clearChannelFromLocal();
            else setError((err as Error).message);
            return false;
        } finally {
            setIsReconnecting(false);
        }
    }, [connectAsHost]);

    const setChannelPassword = useCallback(async (password: string | null): Promise<boolean> => {
        const hostKey = hostKeyRef.current;
        if (!channelCode || !isHost || !hostKey) return false;
        const nextPassword = password?.trim() || null;
        try {
            await setPresentationPassword(channelCode, hostKey, nextPassword);
        } catch (err) {
            console.error('Error setting password:', (err as Error).message);
            return false;
        }
        hostPasswordRef.current = nextPassword;
        setPasswordRequired(nextPassword !== null);
        setChannelPasswordState(nextPassword);
        saveChannelToLocal({ channelCode, hostKey, password: nextPassword });
        return true;
    }, [channelCode, isHost]);

    // =============================================================================
    // VIEWER
    // =============================================================================

    const connectAsViewer = useCallback((code: string, token: string, password: string | null): void => {
        cleanupChannel();
        joinPasswordRef.current = password;
        setChannelCode(code);
        setIsHost(false);
        setIsChannelClosed(false);
        setPasswordRequired(password !== null);
        setPasswordVerified(true);
        setChannelPasswordState(password);

        const connection = new PresenterConnection({ code, role: 'viewer', token });
        channelRef.current = connection;
        listen(connection);

        currentDisplayNameRef.current ||= safeLocalStorage.getItem('ihl-viewer-name') || 'Viewer';
        void connection.track({
            odUserId: getStableUserId(),
            displayName: currentDisplayNameRef.current,
            ...viewerTeamRef.current,
        });
        connection.open((status) => {
            if (!isMountedRef.current || channelRef.current !== connection) return;
            switch (status) {
                case 'SUBSCRIBED':
                    reportConnected();
                    void connection.send('request_sync', {});
                    return;
                case 'LOST':
                    reportLostConnection();
                    return;
                case 'DENIED':
                case 'UNKNOWN':
                    // A new password, or a server that waits for the presenter to come back.
                    reportLostConnection();
                    rejoinRef.current(code, connection);
                    return;
                default:
                    reportClosed();
            }
        });
    }, [cleanupChannel, getStableUserId, listen, reportClosed, reportConnected, reportLostConnection]);

    const joinChannel = useCallback(async (code: string, password?: string): Promise<boolean> => {
        const normalizedCode = normalizePresenterChannelCode(code);
        if (!normalizedCode) {
            setError('Channel code is invalid.');
            return false;
        }

        setError(null);
        const generation = ++joinGenerationRef.current;
        const access = await requestAccess(normalizedCode, password || null);
        if (generation !== joinGenerationRef.current || !isMountedRef.current) return false;
        if (access.status === 'allowed') {
            connectAsViewer(normalizedCode, access.token, password || null);
            return true;
        }
        if (access.status === 'refused') {
            reportClosed();
            return false;
        }
        setPasswordRequired(access.status === 'password');
        setError(access.message);
        return false;
    }, [connectAsViewer, reportClosed, requestAccess]);

    // A viewer who lost its place asks to be let in again with the password it has, and is asked
    // for the new one when that no longer works.
    useEffect(() => {
        rejoinRef.current = (code, connection, attempt = 0, startedAt = Date.now()) => {
            const delayMs = attempt === 0
                ? 200 + Math.random() * REJOIN_SPREAD_MS
                : Math.min(REJOIN_MAX_DELAY_MS, 1000 * 2 ** attempt) * (0.5 + Math.random() / 2);
            rejoinTimerRef.current = setTimeout(async () => {
                rejoinTimerRef.current = null;
                const password = joinPasswordRef.current;
                const access = await requestAccess(code, password);
                if (!isMountedRef.current || channelRef.current !== connection) return;

                const mayComeBack = access.status === 'try_later'
                    || (access.status === 'unknown' && Date.now() - startedAt < WAIT_FOR_HOST_MS);
                if (mayComeBack) {
                    rejoinRef.current(code, connection, attempt + 1, startedAt);
                } else if (access.status === 'allowed') {
                    connectAsViewer(code, access.token, password);
                } else if (access.status === 'password') {
                    cleanupChannel();
                    setConnected(false);
                    setParticipants([]);
                    joinPasswordRef.current = null;
                    setPasswordRequired(true);
                    setError('Password required');
                } else {
                    reportClosed();
                }
            }, delayMs);
        };
    }, [cleanupChannel, connectAsViewer, reportClosed, requestAccess]);

    const requestStateSync = useCallback((): boolean => {
        if (!channelRef.current || isHost) return false;

        void channelRef.current.send('request_sync', { requestedAt: Date.now() }).then((result) => {
            if (result !== 'ok') {
                console.warn('[Presenter Receiver] Sync request failed:', result);
            }
        }).catch((err) => {
            console.warn('[Presenter Receiver] Sync request failed:', err);
        });

        return true;
    }, [isHost]);

    // =============================================================================
    // BROADCAST FUNCTIONS (HOST ONLY)
    // =============================================================================

    const broadcastState = useCallback(
        (state: PresenterState): void => {
            if (!channelRef.current || !isHost) return;
            const normalizedPayload = normalizePresenterSyncPayload(state, 'state');
            if (!normalizedPayload) return;

            void channelRef.current.send('state_sync', toAudienceState(normalizedPayload)).then((result) => {
                if (result !== 'ok') {
                    console.warn('[Presenter state] Broadcast failed:', result);
                    setError('Unable to send the latest changes to the audience. Check your connection.');
                }
            }).catch((err) => {
                console.warn('[Presenter state] Broadcast failed:', err);
                setError('Unable to send the latest changes to the audience. Check your connection.');
            });
        },
        [isHost, normalizePresenterSyncPayload]
    );

    const broadcastCamera = useCallback(
        (camera: CameraState): void => {
            if (!channelRef.current || !isHost) return;

            channelRef.current.send('camera_sync', camera);
        },
        [isHost]
    );

    const broadcastTempShapes = useCallback(
        (tempShapes: TempShape[]): void => {
            if (!channelRef.current || !isHost) return;

            channelRef.current.send('temp_shapes_sync', tempShapes);
        },
        [isHost]
    );

    const broadcastPointer = useCallback(
        (pointer: PointerState | null): void => {
            if (!channelRef.current || !isHost) return;

            channelRef.current.send('pointer_sync', pointer);
        },
        [isHost]
    );

    const broadcastLocationRequest = useCallback(
        (request: LocationRequestState): void => {
            if (!channelRef.current || !isHost) return;
            const safeRequest = normalizeLocationRequestPayload(request);
            if (!safeRequest) return;

            channelRef.current.send('location_request_sync', safeRequest);
        },
        [isHost]
    );

    const broadcastParticipantLocation = useCallback(
        (location: ParticipantLocation, { onlyToHost = false } = {}): void => {
            if (!channelRef.current) return;
            const safeLocation = normalizeParticipantLocation(location);
            if (!safeLocation) return;

            channelRef.current.send('participant_location_sync', safeLocation, { onlyToHost });
        },
        []
    );

    const broadcastSettings = useCallback(
        (settings: PresenterSettings): void => {
            if (!channelRef.current || !isHost) {
                return;
            }

            // Store pending settings and debounce to prevent race conditions from rapid changes
            pendingSettingsRef.current = normalizePresenterSettingsPayload(settings);
            if (settingsDebounceTimerRef.current) {
                clearTimeout(settingsDebounceTimerRef.current);
            }

            settingsDebounceTimerRef.current = setTimeout(async () => {
                const toSend = pendingSettingsRef.current;
                if (!toSend || !channelRef.current) return;

                try {
                    const result = await channelRef.current.send('settings_sync', toAudienceSettings(toSend));
                    if (result === 'ok') {
                        // Only save locally after successful broadcast
                        setPresenterSettings(toSend);
                        savePresenterSettingsToLocal(toSend);
                    }
                } catch (err) {
                    console.error('[Settings] Broadcast failed:', err);
                }
            }, 100);
        },
        [isHost]
    );

    // Broadcast cursor position (any participant can broadcast)
    const broadcastCursor = useCallback(
        (cursor: ParticipantCursor): void => {
            if (!channelRef.current) return;
            const safeCursor = normalizeParticipantCursor(cursor);
            if (!safeCursor) return;

            channelRef.current.send('cursor_sync', safeCursor);
        },
        []
    );

    const broadcastDeltas = useCallback(
        (deltas: StateDelta[]): void => {
            if (!channelRef.current || !isHost || deltas.length === 0) return;
            const safeDeltas = normalizeStateDeltas(deltas);
            if (safeDeltas.length === 0) return;

            channelRef.current.send('delta_sync', safeDeltas);
        },
        [isHost]
    );

    // =============================================================================
    // POLL FUNCTIONS (HOST ONLY)
    // =============================================================================

    const broadcastPollStart = useCallback(
        (poll: Poll): void => {
            if (!channelRef.current || !isHost) return;
            const safePoll = normalizePollPayload(poll);
            if (!safePoll) return;

            channelRef.current.send('poll_start', toAudiencePoll(safePoll));
        },
        [isHost]
    );

    const broadcastPollClose = useCallback(
        (pollId: string): void => {
            if (!channelRef.current || !isHost) return;
            const safePollId = normalizePresenterEventId(pollId);
            if (!safePollId) return;

            channelRef.current.send('poll_close', safePollId);
        },
        [isHost]
    );

    const broadcastPollResults = useCallback(
        (results: PollResultsForAudience): void => {
            if (!channelRef.current || !isHost) return;
            channelRef.current.send('poll_results', results);
        },
        [isHost]
    );

    // =============================================================================
    // ANNOTATION FUNCTIONS
    // =============================================================================

    const sendAnnotation = useCallback(
        async (annotation: ViewerAnnotation): Promise<boolean> => {
            if (!channelRef.current) return false;
            const safeAnnotation = normalizeViewerAnnotation(annotation);
            if (!safeAnnotation) return false;

            if (safeAnnotation.isPresenter) presenterItemIdsRef.current.add(safeAnnotation.id);
            if (safeAnnotation.visible === 'presenter') privateAskersRef.current.set(safeAnnotation.id, safeAnnotation.viewerId);
            // Optimistic update
            optionsRef.current?.onAnnotationAdd?.(safeAnnotation);

            try {
                const result = await channelRef.current.send('viewer_annotation_add', safeAnnotation, {
                    onlyToHost: safeAnnotation.visible === 'presenter',
                });
                if (result !== 'ok') {
                    // Rollback on failure
                    optionsRef.current?.onAnnotationRemove?.(safeAnnotation.id);
                    return false;
                }
                return true;
            } catch (err) {
                console.error('[Annotation] Broadcast failed:', err);
                optionsRef.current?.onAnnotationRemove?.(safeAnnotation.id);
                return false;
            }
        },
        []
    );

    const removeAnnotation = useCallback(
        async (annotationId: string): Promise<boolean> => {
            if (!channelRef.current) return false;
            const safeAnnotationId = normalizePresenterEventId(annotationId);
            if (!safeAnnotationId) return false;

            try {
                const result = await channelRef.current.send('viewer_annotation_remove', safeAnnotationId);
                return result === 'ok';
            } catch (err) {
                console.error('[Annotation] Remove broadcast failed:', err);
                return false;
            }
        },
        []
    );

    const sendAnswer = useCallback(
        async (annotationId: string, answer: AnnotationAnswer): Promise<boolean> => {
            if (!channelRef.current) return false;
            const safeAnnotationId = normalizePresenterEventId(annotationId);
            const safeAnswer = normalizeAnnotationAnswer({
                ...answer,
                annotationId: safeAnnotationId || answer.annotationId,
            });
            if (!safeAnnotationId || !safeAnswer) return false;

            if (safeAnswer.isPresenter) presenterItemIdsRef.current.add(safeAnswer.id);
            // Optimistic update
            optionsRef.current?.onAnswerAdd?.(safeAnnotationId, safeAnswer);

            try {
                const asker = privateAskersRef.current.get(safeAnnotationId);
                const result = await channelRef.current.send(
                    'annotation_answer_add',
                    { annotationId: safeAnnotationId, answer: safeAnswer },
                    // Only the host can choose whom to send to. The one who asked answers the host.
                    channelRef.current.role === 'host' ? { onlyTo: asker } : { onlyToHost: asker !== undefined },
                );
                if (result !== 'ok') {
                    // Rollback on failure
                    optionsRef.current?.onAnswerRemove?.(safeAnnotationId, safeAnswer.id);
                    return false;
                }
                return true;
            } catch (err) {
                console.error('[Answer] Broadcast failed:', err);
                optionsRef.current?.onAnswerRemove?.(safeAnnotationId, safeAnswer.id);
                return false;
            }
        },
        []
    );

    const removeAnswer = useCallback(
        async (annotationId: string, answerId: string): Promise<boolean> => {
            if (!channelRef.current) return false;
            const safeAnnotationId = normalizePresenterEventId(annotationId);
            const safeAnswerId = normalizePresenterEventId(answerId);
            if (!safeAnnotationId || !safeAnswerId) return false;

            try {
                const result = await channelRef.current.send('annotation_answer_remove', { annotationId: safeAnnotationId, answerId: safeAnswerId });
                return result === 'ok';
            } catch (err) {
                console.error('[Answer] Remove broadcast failed:', err);
                return false;
            }
        },
        []
    );

    const clearAllAnnotations = useCallback(
        (): void => {
            if (!channelRef.current || !isHost) return;

            channelRef.current.send('presenter_clear_annotations', {});
        },
        [isHost]
    );

    // =============================================================================
    // VIEWER EDIT FUNCTION (COLLABORATIVE EDITING)
    // =============================================================================

    const flushPendingViewerEdits = useCallback(async (): Promise<void> => {
        if (pendingViewerEditTimerRef.current) {
            clearTimeout(pendingViewerEditTimerRef.current);
            pendingViewerEditTimerRef.current = null;
        }
        if (!channelRef.current || isHost) {
            pendingViewerEditsRef.current = [];
            return;
        }

        const edits = pendingViewerEditsRef.current.slice(0, PRESENTER_EVENT_LIMITS.maxViewerEditBatchSize);
        pendingViewerEditsRef.current = [];
        if (edits.length === 0) return;

        const event = edits.length === 1 ? 'viewer_edit' : 'viewer_edit_batch';
        const payload = edits.length === 1 ? edits[0] : edits;

        try {
            const result = await channelRef.current.send(event, payload);
            if (result !== 'ok') {
                console.error('[Viewer Edit] Broadcast failed:', result);
            }
        } catch (err) {
            console.error('[Viewer Edit] Broadcast failed:', err);
        }
    }, [isHost]);

    const broadcastViewerEdit = useCallback(
        (edit: { type: ViewerEdit['type']; payload: unknown }): void => {
            if (!channelRef.current || isHost) return;

            pendingViewerEditsRef.current.push({
                viewerId: getStableUserId(),
                viewerName: currentDisplayNameRef.current,
                ...edit,
            });

            if (pendingViewerEditsRef.current.length >= PRESENTER_EVENT_LIMITS.maxViewerEditBatchSize) {
                void flushPendingViewerEdits();
                return;
            }

            if (pendingViewerEditTimerRef.current) return;

            const delayMs = getAdaptiveViewerEditFlushMs(getActiveViewerCount());
            pendingViewerEditTimerRef.current = setTimeout(() => {
                void flushPendingViewerEdits();
            }, delayMs);
        },
        [flushPendingViewerEdits, getActiveViewerCount, getStableUserId, isHost]
    );

    // =============================================================================
    // VOTE FUNCTION (VIEWER)
    // =============================================================================

    const sendVote = useCallback(
        async (vote: PollVote): Promise<boolean> => {
            if (!channelRef.current) return false;
            const safeVote = normalizePollVote(vote);
            if (!safeVote) return false;

            try {
                const result = await channelRef.current.send('poll_vote', safeVote);
                return result === 'ok';
            } catch (err) {
                console.error('[Vote] Broadcast failed:', err);
                return false;
            }
        },
        []
    );

    // =============================================================================
    // TEAM FUNCTIONS
    // =============================================================================

    const requestTeamJoin = useCallback(
        (teamId: string): void => {
            if (!channelRef.current || isHost) return;

            const odUserId = getStableUserId();
            const safeTeamId = teamId.trim() === '' ? '' : normalizePresenterEventId(teamId);
            if (safeTeamId === null) return;
            channelRef.current.send('team_join_request', { viewerId: odUserId, teamId: safeTeamId });
        },
        [isHost, getStableUserId]
    );

    // Update display name in presence (viewers only)
    const updateDisplayName = useCallback(
        async (newDisplayName: string): Promise<void> => {
            if (!channelRef.current) return;

            const odUserId = getStableUserId();
            const safePresence = normalizeParticipantPresence({
                odUserId,
                displayName: newDisplayName,
                isHost,
            });
            if (!safePresence) return;

            // Track locally to avoid stale presence reads
            currentDisplayNameRef.current = safePresence.displayName;

            await channelRef.current.track({
                odUserId,
                displayName: safePresence.displayName,
                ...viewerTeamRef.current,
            });
        },
        [isHost, getStableUserId]
    );

    // Update presence with team info (viewers only)
    const updatePresenceWithTeam = useCallback(
        async (teamId: string, teamColor: string): Promise<void> => {
            if (!channelRef.current) return;

            const odUserId = getStableUserId();
            const safePresence = normalizeParticipantPresence({
                odUserId,
                displayName: currentDisplayNameRef.current,
                isHost,
                teamId,
                teamColor,
            });
            if (!safePresence) return;

            viewerTeamRef.current = { teamId: safePresence.teamId, teamColor: safePresence.teamColor };
            // Use locally tracked display name to avoid stale presence reads
            await channelRef.current.track({
                odUserId,
                displayName: safePresence.displayName,
                ...viewerTeamRef.current,
            });
        },
        [isHost, getStableUserId]
    );

    const assignTeam = useCallback(
        (viewerId: string, teamId: string): void => {
            if (!channelRef.current || !isHost) return;
            const safeViewerId = normalizePresenterEventId(viewerId);
            const safeTeamId = normalizePresenterEventId(teamId) || '';
            if (!safeViewerId) return;

            // Optimistic local update - update participants state immediately
            // so the host UI reflects the assignment without waiting for presence sync
            setParticipants(prev => prev.map(p =>
                p.odUserId === safeViewerId
                    ? { ...p, teamId: safeTeamId || undefined, teamColor: undefined }
                    : p
            ));

            channelRef.current.send('team_assign', { viewerId: safeViewerId, teamId: safeTeamId });
        },
        [isHost]
    );

    // =============================================================================
    // CHAT FUNCTIONS
    // =============================================================================

    const sendChatMessage = useCallback(
        async (message: ChatMessage): Promise<boolean> => {
            if (!channelRef.current) return false;
            const safeMessage = normalizeChatMessage(message);
            if (!safeMessage) return false;

            if (safeMessage.isPresenter) presenterItemIdsRef.current.add(safeMessage.id);

            // Add to local state immediately for instant feedback (optimistic update)
            optionsRef.current?.onChatMessageAdd?.(safeMessage);

            try {
                const result = await channelRef.current.send('viewer_chat_add', safeMessage, {
                    onlyToHost: safeMessage.visible === 'presenter',
                });
                if (result !== 'ok') {
                    // Rollback on failure
                    optionsRef.current?.onChatMessageRemove?.(safeMessage.id);
                    return false;
                }
                return true;
            } catch (err) {
                // Rollback on error
                console.error('[Chat] Broadcast failed:', err);
                optionsRef.current?.onChatMessageRemove?.(safeMessage.id);
                return false;
            }
        },
        []
    );

    const removeChatMessage = useCallback(
        (messageId: string): void => {
            if (!channelRef.current) return;
            const safeMessageId = normalizePresenterEventId(messageId);
            if (!safeMessageId) return;

            channelRef.current.send('viewer_chat_remove', safeMessageId);
        },
        []
    );

    const clearChat = useCallback(
        (): void => {
            if (!channelRef.current || !isHost) return;

            channelRef.current.send('presenter_chat_clear', {});
        },
        [isHost]
    );

    // =============================================================================
    // LEAVE CHANNEL
    // =============================================================================

    const leaveChannel = useCallback(async (): Promise<void> => {
        if (!isHost && pendingViewerEditsRef.current.length > 0) {
            await flushPendingViewerEdits();
        }

        joinGenerationRef.current += 1;
        joinPasswordRef.current = null;
        presenterItemIdsRef.current.clear();
        cleanupChannel();

        hostKeyRef.current = null;
        viewerTeamRef.current = {};
        setChannelCode(null);
        setIsHost(false);
        setConnected(false);
        setParticipants([]);
        setParticipantCursors([]);
        setParticipantLocations([]);
        setError(null);
        setPasswordRequired(false);
        setPasswordVerified(false);
        setChannelPasswordState(null);
        // Note: presenterSettings are NOT reset here - they persist across sessions
    }, [isHost, cleanupChannel, flushPendingViewerEdits]);

    // =============================================================================
    // CLOSE CHANNEL PERMANENTLY (HOST ONLY)
    // =============================================================================

    const closeChannelPermanently = useCallback(async (): Promise<void> => {
        if (!channelCode || !isHost || !hostKeyRef.current) return;
        await closePresentation(channelCode, hostKeyRef.current);
        clearChannelFromLocal();
        await leaveChannel();
    }, [channelCode, isHost, leaveChannel]);

    // =============================================================================
    // EXTERNAL SETTINGS SETTER (for loading from scenario)
    // =============================================================================

    const setPresenterSettingsExternal = useCallback((settings: PresenterSettings) => {
        setPresenterSettings(settings);
        savePresenterSettingsToLocal(settings);
    }, []);

    // =============================================================================
    // CLEANUP
    // =============================================================================

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
            channelRef.current?.close();
            channelRef.current = null;
            // Clear settings debounce timer on unmount
            if (settingsDebounceTimerRef.current) {
                clearTimeout(settingsDebounceTimerRef.current);
                settingsDebounceTimerRef.current = null;
            }
        };
    }, []);

    return {
        // Connection state
        channelCode,
        isHost,
        connected,
        participants,
        error,
        isReconnecting,
        isChannelClosed,

        // Password state
        passwordRequired,
        passwordVerified,
        channelPassword,

        // Settings
        presenterSettings,
        setPresenterSettingsExternal,

        // Channel management
        createChannel,
        joinChannel,
        leaveChannel,
        closeChannelPermanently,

        // Continuing after a reload
        reconnectToChannel,
        loadPersistedChannelCode: getSavedChannelCode,

        // Password management
        setChannelPassword,
        generatePassword: generateSecurePassword,

        // Broadcast functions (host)
        broadcastState,
        broadcastCamera,
        broadcastTempShapes,
        broadcastPointer,
        broadcastSettings,
        broadcastDeltas,
        broadcastPollStart,
        broadcastPollClose,
        broadcastPollResults,
        clearAllAnnotations,
        assignTeam,

        // Viewer functions
        sendAnnotation,
        removeAnnotation,
        sendAnswer,
        removeAnswer,
        sendVote,
        requestTeamJoin,
        requestStateSync,
        updateDisplayName,
        updatePresenceWithTeam,
        broadcastViewerEdit,

        // Chat functions
        sendChatMessage,
        removeChatMessage,
        clearChat,

        // Cursor functions (all participants)
        participantCursors,
        broadcastCursor,

        // Live location functions (all participants)
        participantLocations,
        broadcastLocationRequest,
        broadcastParticipantLocation,
    };
}
