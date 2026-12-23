import { useState, useEffect, useCallback, useRef } from 'react';
import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import {
    getLatestPresenterCheckpoint,
    prunePresenterCheckpoints,
    writePresenterCheckpoint,
} from '../services/presenterCheckpointService';
import {
    closePresenterChannelServerSide,
    createPresenterChannelServerSide,
} from '../services/presenterChannelService';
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
    SyncState,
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
import { DEFAULT_PRESENTER_SETTINGS } from '../constants';
import {
    loadPresenterSettingsFromLocal,
    savePresenterSettingsToLocal,
    saveChannelToLocal,
    loadChannelFromLocal,
    clearChannelFromLocal,
    updateChannelExpiry,
} from '../utils/presenterSettingsUtils';
import { safeLocalStorage } from '../utils/browserGuards';
import {
    getAdaptiveCheckpointIntervalMs,
    getAdaptiveCursorBroadcastIntervalMs,
    getAdaptivePresenceSyncCoalesceMs,
    getAdaptiveSyncRequestCoalesceMs,
    getAdaptiveViewerEditFlushMs,
    getMaxTrackedParticipantCursors,
    getMinSyncResponseIntervalMs,
} from '../utils/presenterScale';
import { stableSerialize } from '../utils/stableSerialize';
import { normalizePresenterChannelCode } from '../utils/presenterChannelCode';
import {
    normalizeAnnotationAnswer,
    normalizeChatMessage,
    normalizeLocationRequestPayload,
    normalizeParticipantCursor,
    normalizeParticipantLocation,
    normalizeParticipantPresence,
    normalizePollPayload,
    normalizePollVote,
    normalizePointerState,
    normalizePresenterEventId,
    normalizePresenterSettingsPayload,
    normalizePresenterStatePayload,
    normalizeCameraState,
    normalizeStateDeltas,
    normalizeViewerAnnotation,
    PRESENTER_EVENT_LIMITS,
} from '../utils/presenterEventValidation';

// =============================================================================
// RECONNECTION CONFIGURATION
// =============================================================================

const RECONNECT_CONFIG = {
    maxRetries: 3,
    baseDelayMs: 1000,
    maxDelayMs: 10000,
};

const CHECKPOINT_CONFIG = {
    keepCount: 20,
    pruneEveryNWrites: 10,
};

const GRACE_PERIOD_MS = 30 * 60 * 1000;
const HOST_HEARTBEAT_INTERVAL_MS = 25 * 1000;
const HOST_STALE_AFTER_MS = 90 * 1000;
const HOST_ABSENCE_CHECK_INTERVAL_MS = 15 * 1000;

// Helper to map technical errors to user-friendly messages
const getUserFriendlyError = (error: string): string => {
    const lowerError = error.toLowerCase();
    if (lowerError.includes('timeout')) return 'Connection timed out. Please check your internet connection.';
    if (lowerError.includes('unauthorized') || lowerError.includes('auth')) return 'Session expired. Please sign in again.';
    if (lowerError.includes('network') || lowerError.includes('websocket')) return 'Network error. Please check your connection.';
    if (lowerError.includes('closed')) return 'Channel was closed. Please start a new presentation.';
    return 'Unable to reconnect. Please try again.';
};

// =============================================================================
// INTERFACES
// =============================================================================

// Discriminated union for channel validation results
type ValidationResult =
    | { status: 'valid' }
    | { status: 'invalid' }
    | { status: 'network_error'; error: Error };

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
    // Presentation state callbacks
    onPresentationPaused?: () => void;
    // Channel permanently closed (grace period expired or host ended)
    onChannelClosed?: () => void;
    // Viewer edit callbacks (when permissions allow collaborative editing)
    onViewerEdit?: (edit: ViewerEdit) => void;
    onViewerEditBatch?: (edits: ViewerEdit[]) => void;
    // Optional caller-provided stable viewer ID override (used for guest identity consistency)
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

function getLeftPresenceUserIds(payload: unknown): string[] {
    if (!payload || typeof payload !== 'object') return [];
    const leftPresencesRaw = (payload as { leftPresences?: unknown }).leftPresences;
    if (!leftPresencesRaw) return [];

    const leftPresences = Array.isArray(leftPresencesRaw)
        ? leftPresencesRaw
        : typeof leftPresencesRaw === 'object'
            ? Object.values(leftPresencesRaw as Record<string, unknown>)
            : [];

    const ids = leftPresences.flatMap((presence): string[] => {
        if (!presence || typeof presence !== 'object') return [];
        const record = presence as Record<string, unknown>;
        const directId = record.odUserId;
        if (typeof directId === 'string' && directId.length > 0) {
            return [directId];
        }

        const metas = Array.isArray(record.metas) ? record.metas : [];
        return metas
            .map(meta => (meta && typeof meta === 'object' ? (meta as Record<string, unknown>).odUserId : null))
            .filter((id): id is string => typeof id === 'string' && id.length > 0);
    });

    return [...new Set(ids)];
}

function getViewerCountFromParticipants(users: Participant[]): number {
    return users.filter(user => !user.isHost).length;
}

// =============================================================================
// HOOK
// =============================================================================

export function usePresenterChannel(options?: UsePresenterChannelOptions) {
    const { user, profile } = useAuth();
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

    // Delta sync state
    const [syncState, setSyncState] = useState<SyncState>({ version: 0, lastFullSync: 0, deltas: [] });
    const lastCheckpointVersionRef = useRef<number>(0);
    const checkpointWriteInFlightRef = useRef(false);
    const checkpointWriteCountRef = useRef(0);
    const checkpointIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Participant cursors state
    const [participantCursors, setParticipantCursors] = useState<ParticipantCursor[]>([]);
    const [participantLocations, setParticipantLocations] = useState<ParticipantLocation[]>([]);

    // Reconnection state
    const [isReconnecting, setIsReconnecting] = useState(false);

    // Grace period timer (runs on last remaining participant)
    const gracePeriodTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // Track if this client is the "timer keeper" (last remaining participant)
    const isTimerKeeperRef = useRef(false);
    // Whether a grace period is known to be pending. Joins only need to broadcast
    // a cancellation (and mark the channel occupied) when this is set — otherwise
    // every join from every client produces O(N²) traffic in large rooms.
    const gracePeriodPendingRef = useRef(false);

    // Unique client ID for timer keeper election (prevents multiple keepers)
    const clientIdRef = useRef<string>(`client-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`);

    // Track the elected timer keeper's client ID
    const electedTimerKeeperRef = useRef<string | null>(null);

    // Track channel closed state
    const [isChannelClosed, setIsChannelClosed] = useState(false);

    // Legacy: Disconnect timer for viewers (30 minutes) - kept for backwards compatibility
    const disconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const hostHeartbeatIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const hostAbsenceCheckIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const hostMissingSinceRef = useRef<number | null>(null);

    const channelRef = useRef<RealtimeChannel | null>(null);
    const optionsRef = useRef(options);
    const isMountedRef = useRef(true);
    const presenterSettingsRef = useRef(presenterSettings);

    // Track current display name locally to avoid stale presence reads
    const currentDisplayNameRef = useRef<string>('Viewer');

    // Track sent chat message IDs to skip echoed broadcasts from Supabase
    const sentChatMessageIdsRef = useRef<Set<string>>(new Set());

    // Stable anonymous user ID for unauthenticated users (prevents duplicate presence entries)
    const anonymousUserIdRef = useRef<string | null>(null);

    // Settings broadcast debounce (prevents race conditions from rapid changes)
    const pendingSettingsRef = useRef<PresenterSettings | null>(null);
    const settingsDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const participantsRef = useRef<Participant[]>([]);
    const pendingSyncResponseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingViewerEditsRef = useRef<ViewerEdit[]>([]);
    const pendingViewerEditTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingCursorUpdatesRef = useRef<Map<string, ParticipantCursor>>(new Map());
    const pendingCursorFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingCheckpointPersistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastCheckpointPersistAtRef = useRef(0);
    const lastCheckpointPayloadSignatureRef = useRef<string | null>(null);
    const presenceSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingPresenceSyncRef = useRef<{ channel: RealtimeChannel; followUp?: () => void } | null>(null);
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
                checkpointIntervalMs: getAdaptiveCheckpointIntervalMs(viewerCount),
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
            if (pendingCheckpointPersistTimerRef.current) {
                clearTimeout(pendingCheckpointPersistTimerRef.current);
            }
            if (presenceSyncTimerRef.current) {
                clearTimeout(presenceSyncTimerRef.current);
            }
        };
    }, []);

    // Helper to get a stable user ID (authenticated or anonymous)
    const getStableUserId = useCallback((): string => {
        const overrideId = optionsRef.current?.viewerId;
        if (overrideId && overrideId.trim().length > 0) return overrideId;
        if (user?.id) return user.id;
        if (!anonymousUserIdRef.current) {
            anonymousUserIdRef.current = `anon-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
        }
        return anonymousUserIdRef.current;
    }, [user?.id]);

    // Keep presenterSettings ref in sync
    useEffect(() => {
        presenterSettingsRef.current = presenterSettings;
    }, [presenterSettings]);

    const buildCheckpointPayload = useCallback((): ExtendedPresenterState | null => {
        const syncStatePayload = optionsRef.current?.onSyncRequest?.();
        if (!syncStatePayload) return null;

        return {
            ...syncStatePayload,
            presenterSettings: presenterSettingsRef.current,
        } as ExtendedPresenterState;
    }, []);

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

    const sendCurrentStateSync = useCallback((channel: RealtimeChannel | null): void => {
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
        void channel.send({
            type: 'broadcast',
            event: 'state_sync',
            payload: normalizedPayload,
        }).then((result) => {
            if (result !== 'ok') {
                console.warn('[Presenter sync-response] Broadcast failed:', result);
                setError('Unable to sync the current presenter state. Check the realtime connection and try again.');
            }
        }).catch((err) => {
            console.warn('[Presenter sync-response] Broadcast failed:', err);
            setError('Unable to sync the current presenter state. Check the realtime connection and try again.');
        });
    }, [normalizePresenterSyncPayload]);

    const queueSyncResponse = useCallback((channel: RealtimeChannel | null): void => {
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

    const hydrateFromLatestCheckpoint = useCallback(async (
        code: string,
        password?: string | null
    ): Promise<boolean> => {
        try {
            const latest = await getLatestPresenterCheckpoint(code, password);
            if (!latest) return false;
            if (latest.checkpointVersion <= lastCheckpointVersionRef.current) return false;

            const statePayload = normalizePresenterStatePayload(latest.statePayload);
            if (!statePayload) return false;

            lastCheckpointVersionRef.current = latest.checkpointVersion;
            optionsRef.current?.onStateUpdate?.(statePayload);

            setSyncState(prev => ({
                ...prev,
                version: Math.max(prev.version, latest.checkpointVersion),
                lastFullSync: Date.now(),
            }));

            return true;
        } catch (err) {
            console.warn('[Checkpoint] Failed to hydrate latest checkpoint:', err);
            return false;
        }
    }, []);

    const persistCheckpoint = useCallback(async (code: string): Promise<boolean> => {
        if (!isHost) return false;
        if (checkpointWriteInFlightRef.current) return false;

        const payload = buildCheckpointPayload();
        if (!payload) return false;
        const normalizedPayload = normalizePresenterSyncPayload(payload, 'state');
        if (!normalizedPayload) return false;

        const payloadSignature = stableSerialize(normalizedPayload);
        if (payloadSignature === lastCheckpointPayloadSignatureRef.current) {
            return false;
        }

        checkpointWriteInFlightRef.current = true;
        try {
            const result = await writePresenterCheckpoint(code, normalizedPayload);
            lastCheckpointPayloadSignatureRef.current = payloadSignature;
            lastCheckpointVersionRef.current = Math.max(lastCheckpointVersionRef.current, result.checkpointVersion);
            checkpointWriteCountRef.current += 1;
            lastCheckpointPersistAtRef.current = Date.now();

            setSyncState(prev => ({
                ...prev,
                version: Math.max(prev.version, result.checkpointVersion),
                lastFullSync: Date.now(),
            }));

            if (checkpointWriteCountRef.current % CHECKPOINT_CONFIG.pruneEveryNWrites === 0) {
                void prunePresenterCheckpoints(code, CHECKPOINT_CONFIG.keepCount).catch((pruneError) => {
                    console.warn('[Checkpoint] Failed to prune checkpoints:', pruneError);
                });
            }

            return true;
        } catch (err) {
            console.warn('[Checkpoint] Failed to persist checkpoint:', err);
            return false;
        } finally {
            checkpointWriteInFlightRef.current = false;
        }
    }, [isHost, buildCheckpointPayload, normalizePresenterSyncPayload]);

    const requestCheckpointPersist = useCallback((code: string): void => {
        if (!isHost) return;

        const intervalMs = getAdaptiveCheckpointIntervalMs(getActiveViewerCount());
        const elapsedMs = Date.now() - lastCheckpointPersistAtRef.current;
        const delayMs = Math.max(0, intervalMs - elapsedMs);

        if (pendingCheckpointPersistTimerRef.current) {
            return;
        }

        pendingCheckpointPersistTimerRef.current = setTimeout(() => {
            pendingCheckpointPersistTimerRef.current = null;
            void persistCheckpoint(code);
        }, delayMs);
    }, [getActiveViewerCount, isHost, persistCheckpoint]);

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

    const handleIncomingPresenterState = useCallback((payload: unknown): void => {
        const presenterState = normalizePresenterStatePayload(payload);
        if (!presenterState) return;
        optionsRef.current?.onStateUpdate?.(presenterState);
    }, []);

    const handleIncomingAnnotationAdd = useCallback((payload: unknown): void => {
        const annotation = normalizeViewerAnnotation(payload);
        if (!annotation) return;
        optionsRef.current?.onAnnotationAdd?.(annotation);
    }, []);

    const handleIncomingAnnotationRemove = useCallback((payload: unknown): void => {
        const annotationId = normalizePresenterEventId(payload);
        if (!annotationId) return;
        optionsRef.current?.onAnnotationRemove?.(annotationId);
    }, []);

    const handleIncomingAnswerAdd = useCallback((payload: unknown): void => {
        if (!payload || typeof payload !== 'object') return;
        const record = payload as Record<string, unknown>;
        const answer = normalizeAnnotationAnswer(record.answer);
        const annotationId = normalizePresenterEventId(record.annotationId) || answer?.annotationId;
        if (!annotationId || !answer) return;
        optionsRef.current?.onAnswerAdd?.(annotationId, {
            ...answer,
            annotationId,
        });
    }, []);

    const handleIncomingAnswerRemove = useCallback((payload: unknown): void => {
        if (!payload || typeof payload !== 'object') return;
        const record = payload as Record<string, unknown>;
        const annotationId = normalizePresenterEventId(record.annotationId);
        const answerId = normalizePresenterEventId(record.answerId);
        if (!annotationId || !answerId) return;
        optionsRef.current?.onAnswerRemove?.(annotationId, answerId);
    }, []);

    const handleIncomingViewerEdit = useCallback((payload: unknown): void => {
        if (!payload || typeof payload !== 'object') return;
        dispatchViewerEdits([payload as ViewerEdit]);
    }, [dispatchViewerEdits]);

    const handleIncomingViewerEditBatch = useCallback((payload: unknown): void => {
        if (!Array.isArray(payload)) return;
        dispatchViewerEdits(payload.slice(0, PRESENTER_EVENT_LIMITS.maxViewerEditBatchSize) as ViewerEdit[]);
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
        if (sentChatMessageIdsRef.current.has(message.id)) {
            sentChatMessageIdsRef.current.delete(message.id);
            return;
        }
        optionsRef.current?.onChatMessageAdd?.(message);
    }, []);

    const handleIncomingChatRemove = useCallback((payload: unknown): void => {
        const messageId = normalizePresenterEventId(payload);
        if (!messageId) return;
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

    const stopHostHeartbeat = useCallback((): void => {
        if (hostHeartbeatIntervalRef.current) {
            clearInterval(hostHeartbeatIntervalRef.current);
            hostHeartbeatIntervalRef.current = null;
        }
    }, []);

    const stopHostAbsenceMonitoring = useCallback((): void => {
        if (hostAbsenceCheckIntervalRef.current) {
            clearInterval(hostAbsenceCheckIntervalRef.current);
            hostAbsenceCheckIntervalRef.current = null;
        }
        hostMissingSinceRef.current = null;
    }, []);

    const channelHasHostPresence = useCallback((channel: RealtimeChannel | null): boolean => {
        if (!channel) return false;
        return Object.values(channel.presenceState())
            .flat()
            .map((presence: Record<string, unknown>) => normalizeParticipantPresence(presence))
            .some(presence => presence?.isHost === true);
    }, []);

    const expireEmptyGracePeriod = useCallback(async (code: string, channel: RealtimeChannel | null): Promise<boolean> => {
        const normalizedCode = normalizePresenterChannelCode(code);
        if (!normalizedCode) return false;

        try {
            // @ts-expect-error - RPC type inference issue
            const { data, error: rpcError } = await supabase.rpc('expire_presenter_empty_timeout', {
                p_channel_code: normalizedCode,
            });

            if (rpcError) {
                console.warn('[Presenter] Empty grace expiry check failed:', rpcError.message || rpcError.code || JSON.stringify(rpcError));
                return false;
            }

            if ((data as unknown) === true) {
                setIsChannelClosed(true);
                void channel?.send({
                    type: 'broadcast',
                    event: 'channel_closed',
                    payload: { reason: 'empty_timeout' },
                });
                optionsRef.current?.onChannelClosed?.();
                return true;
            }
        } catch (err) {
            console.warn('[Presenter] Empty grace expiry check failed:', err);
        }

        return false;
    }, []);

    const expireHostTimeoutIfNeeded = useCallback(async (code: string, channel: RealtimeChannel | null): Promise<boolean> => {
        const normalizedCode = normalizePresenterChannelCode(code);
        if (!normalizedCode) return false;

        try {
            // @ts-expect-error - RPC type inference issue
            const { data, error: rpcError } = await supabase.rpc('expire_presenter_host_timeout', {
                p_channel_code: normalizedCode,
            });

            if (rpcError) {
                console.warn('[Presenter] Host timeout expiry check failed:', rpcError.message || rpcError.code || JSON.stringify(rpcError));
                return false;
            }

            if ((data as unknown) === true) {
                stopHostAbsenceMonitoring();
                setIsChannelClosed(true);
                void channel?.send({
                    type: 'broadcast',
                    event: 'channel_closed',
                    payload: { reason: 'host_timeout' },
                });
                optionsRef.current?.onChannelClosed?.();
                return true;
            }
        } catch (err) {
            console.warn('[Presenter] Host timeout expiry check failed:', err);
        }

        return false;
    }, [stopHostAbsenceMonitoring]);

    const startHostAbsenceMonitoring = useCallback((code: string, channel: RealtimeChannel): void => {
        const normalizedCode = normalizePresenterChannelCode(code);
        if (!normalizedCode || hostAbsenceCheckIntervalRef.current || channelHasHostPresence(channel)) {
            return;
        }

        hostMissingSinceRef.current = hostMissingSinceRef.current ?? Date.now();

        const checkHostAbsence = async () => {
            if (!isMountedRef.current) return;
            if (channelHasHostPresence(channel)) {
                stopHostAbsenceMonitoring();
                return;
            }

            const missingSince = hostMissingSinceRef.current ?? Date.now();
            const missingMs = Date.now() - missingSince;
            if (missingMs >= HOST_STALE_AFTER_MS) {
                try {
                    // @ts-expect-error - RPC type inference issue
                    const { error: rpcError } = await supabase.rpc('mark_presenter_host_absent', {
                        p_channel_code: normalizedCode,
                    });
                    if (rpcError) {
                        console.warn('[Presenter Viewer] Host absence mark failed:', rpcError.message || rpcError.code || JSON.stringify(rpcError));
                    }
                } catch (err) {
                    console.warn('[Presenter Viewer] Host absence mark failed:', err);
                }
            }

            await expireHostTimeoutIfNeeded(normalizedCode, channel);
        };

        void checkHostAbsence();
        hostAbsenceCheckIntervalRef.current = setInterval(() => {
            void checkHostAbsence();
        }, HOST_ABSENCE_CHECK_INTERVAL_MS);
    }, [channelHasHostPresence, expireHostTimeoutIfNeeded, stopHostAbsenceMonitoring]);

    const syncHostPresenceMonitoring = useCallback((code: string, channel: RealtimeChannel): void => {
        if (channelHasHostPresence(channel)) {
            stopHostAbsenceMonitoring();
            return;
        }
        startHostAbsenceMonitoring(code, channel);
    }, [channelHasHostPresence, startHostAbsenceMonitoring, stopHostAbsenceMonitoring]);

    const startHostHeartbeat = useCallback((code: string, channel: RealtimeChannel): void => {
        const normalizedCode = normalizePresenterChannelCode(code);
        if (!normalizedCode) return;

        stopHostHeartbeat();
        stopHostAbsenceMonitoring();

        const beat = async () => {
            if (!isMountedRef.current) return;
            try {
                // @ts-expect-error - RPC type inference issue
                const { data, error: rpcError } = await supabase.rpc('record_presenter_host_heartbeat', {
                    p_channel_code: normalizedCode,
                });

                if (rpcError) {
                    console.warn('[Presenter Host] Heartbeat failed:', rpcError.message || rpcError.code || JSON.stringify(rpcError));
                    return;
                }

                if ((data as unknown) === true) {
                    updateChannelExpiry();
                    void channel.send({
                        type: 'broadcast',
                        event: 'host_heartbeat',
                        payload: { sentAt: Date.now() },
                    });
                }
            } catch (err) {
                console.warn('[Presenter Host] Heartbeat failed:', err);
            }
        };

        void beat();
        hostHeartbeatIntervalRef.current = setInterval(() => {
            void beat();
        }, HOST_HEARTBEAT_INTERVAL_MS);
    }, [stopHostAbsenceMonitoring, stopHostHeartbeat]);

    const cleanupChannel = useCallback((): void => {
        const channel = channelRef.current;
        channelRef.current = null;
        stopHostHeartbeat();
        stopHostAbsenceMonitoring();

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
        if (pendingCheckpointPersistTimerRef.current) {
            clearTimeout(pendingCheckpointPersistTimerRef.current);
            pendingCheckpointPersistTimerRef.current = null;
        }
        if (presenceSyncTimerRef.current) {
            clearTimeout(presenceSyncTimerRef.current);
            presenceSyncTimerRef.current = null;
        }
        pendingPresenceSyncRef.current = null;
        lastPresenceSignatureRef.current = null;
        pendingViewerEditsRef.current = [];
        pendingCursorUpdatesRef.current.clear();
        setParticipantLocations([]);

        if (channel) {
            channel.unsubscribe().catch(() => {});
        }
    }, [stopHostAbsenceMonitoring, stopHostHeartbeat]);

    const activeViewerCount = getViewerCountFromParticipants(participants);

    useEffect(() => {
        if (checkpointIntervalRef.current) {
            clearInterval(checkpointIntervalRef.current);
            checkpointIntervalRef.current = null;
        }

        if (!isHost || !connected || !channelCode) return;

        const checkpointIntervalMs = getAdaptiveCheckpointIntervalMs(activeViewerCount);

        // Seed an immediate checkpoint on session start/reconnect.
        void persistCheckpoint(channelCode);

        checkpointIntervalRef.current = setInterval(() => {
            void persistCheckpoint(channelCode);
        }, checkpointIntervalMs);

        return () => {
            if (checkpointIntervalRef.current) {
                clearInterval(checkpointIntervalRef.current);
                checkpointIntervalRef.current = null;
            }
        };
    }, [isHost, connected, channelCode, activeViewerCount, persistCheckpoint]);

    const handlePresenceSync = useCallback((channel: RealtimeChannel): void => {
        if (!isMountedRef.current) return;

        const presenceState = channel.presenceState();
        type NormalizedPresence = NonNullable<ReturnType<typeof normalizeParticipantPresence>>;

        const allPresences = Object.values(presenceState)
            .flat()
            .map((p: Record<string, unknown>) => normalizeParticipantPresence(p))
            .filter((presence): presence is NormalizedPresence => presence !== null);

        // Deduplicate by odUserId (keep entry with highest phx_ref for correct ordering)
        const usersMap = new Map<string, NormalizedPresence>();
        for (const user of allPresences) {
            const existing = usersMap.get(user.odUserId);
            if (!existing) {
                usersMap.set(user.odUserId, user);
            } else if (user._phxRef && existing._phxRef) {
                // Compare phx_ref to determine which is more recent
                // phx_ref format is typically "timestamp.counter" - compare numerically
                const userRef = parseInt(user._phxRef.split('.').pop() || '0', 10);
                const existingRef = parseInt(existing._phxRef.split('.').pop() || '0', 10);
                if (userRef > existingRef) {
                    usersMap.set(user.odUserId, user);
                }
            }
        }
        // Remove internal _phxRef before exposing
        const users = Array.from(usersMap.values()).map((participant) => {
            const { _phxRef: _ignoredPhxRef, ...rest } = participant;
            void _ignoredPhxRef;
            return rest;
        });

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
    // channel.presenceState() at fire time, so the final roster is always correct.
    const schedulePresenceSync = useCallback((channel: RealtimeChannel, followUp?: () => void): void => {
        pendingPresenceSyncRef.current = {
            channel,
            followUp: followUp ?? pendingPresenceSyncRef.current?.followUp,
        };

        const flush = (): void => {
            presenceSyncTimerRef.current = null;
            const pending = pendingPresenceSyncRef.current;
            pendingPresenceSyncRef.current = null;
            if (!pending || !isMountedRef.current) return;
            handlePresenceSync(pending.channel);
            pending.followUp?.();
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
    // PASSWORD FUNCTIONS
    // =============================================================================

    const checkPasswordRequired = useCallback(async (code: string): Promise<boolean> => {
        const normalizedCode = normalizePresenterChannelCode(code);
        if (!normalizedCode) return false;

        // @ts-expect-error - RPC type inference issue
        const { data, error: rpcError } = await supabase.rpc('channel_requires_password', {
            p_channel_code: normalizedCode,
        });

        if (rpcError) {
            console.error('Error checking password requirement:', rpcError);
            return false;
        }

        return (data as unknown) === true;
    }, []);

    const verifyPassword = useCallback(async (code: string, password: string): Promise<boolean> => {
        try {
            const normalizedCode = normalizePresenterChannelCode(code);
            if (!normalizedCode) return false;

            // @ts-expect-error - RPC type inference issue
            const { data, error: rpcError } = await supabase.rpc('verify_channel_password', {
                p_channel_code: normalizedCode,
                p_password: password,
            });

            if (rpcError) {
                console.error('Error verifying password:', rpcError.message || rpcError.code || JSON.stringify(rpcError));
                return false;
            }

            if ((data as unknown) === true) {
                setPasswordVerified(true);
                return true;
            }

            return false;
        } catch (err) {
            console.error('Exception verifying password:', err);
            return false;
        }
    }, []);

    const setChannelPassword = useCallback(async (password: string | null): Promise<boolean> => {
        if (options?.enabled === false) {
            console.warn('Presenter channel disabled; cannot set password');
            return false;
        }
        if (!channelCode || !isHost) {
            console.warn('Cannot set password: not host or no channel code');
            return false;
        }

        try {
            // Use NULL to clear password; non-empty trimmed string to set password.
            const trimmedPassword = typeof password === 'string' ? password.trim() : null;
            const passwordValue = trimmedPassword && trimmedPassword.length > 0 ? trimmedPassword : null;

            // @ts-expect-error - RPC type inference issue
            const { data, error: rpcError } = await supabase.rpc('set_channel_password', {
                p_channel_code: channelCode,
                p_password: passwordValue,
            });

            if (rpcError) {
                console.error('Error setting password:', rpcError.message || rpcError.code || JSON.stringify(rpcError));
                return false;
            }

            const success = (data as unknown) === true;
            if (success) {
                const hasPassword = passwordValue !== null;
                setPasswordRequired(hasPassword);
                setChannelPasswordState(passwordValue);
                setPasswordVerified(true);
            }
            return success;
        } catch (err) {
            console.error('Exception setting password:', err);
            return false;
        }
    }, [channelCode, isHost, options?.enabled]);

    // =============================================================================
    // CHANNEL PERSISTENCE FUNCTIONS
    // =============================================================================

    /**
     * Validate if a persisted channel code is still valid in the database
     * Returns discriminated union to distinguish network errors from invalid channels
     */
    const validatePersistedChannel = useCallback(async (code: string): Promise<ValidationResult> => {
        if (!isSupabaseConfigured || !user) return { status: 'invalid' };
        const normalizedCode = normalizePresenterChannelCode(code);
        if (!normalizedCode) return { status: 'invalid' };

        try {
            // @ts-expect-error - RPC type inference issue
            const { data, error: rpcError } = await supabase.rpc('validate_persisted_channel', {
                p_channel_code: normalizedCode,
                p_user_id: user.id,
            });

            if (rpcError) {
                // Check if this is a network error vs actual validation failure
                const errorMessage = rpcError.message?.toLowerCase() || '';
                if (errorMessage.includes('network') || errorMessage.includes('fetch') || errorMessage.includes('timeout')) {
                    console.warn('Persisted channel validation failed (network error):', rpcError);
                    return { status: 'network_error', error: new Error(rpcError.message || 'Network error') };
                }
                console.warn('Persisted channel validation failed (channel may have expired):', rpcError);
                return { status: 'invalid' };
            }

            return (data as unknown) === true ? { status: 'valid' } : { status: 'invalid' };
        } catch (err) {
            console.error('Exception validating persisted channel:', err);
            return { status: 'network_error', error: err as Error };
        }
    }, [user]);

    /**
     * Attempt a single channel subscription (helper for retry logic)
     */
    const attemptChannelSubscription = useCallback((code: string): Promise<boolean> => {
        return new Promise((resolve, reject) => {
            if (!user) {
                reject(new Error('User not authenticated'));
                return;
            }
            const normalizedCode = normalizePresenterChannelCode(code);
            if (!normalizedCode) {
                reject(new Error('Channel code is invalid.'));
                return;
            }

            // Clean up any existing channel before attempting
            if (channelRef.current) {
                supabase.removeChannel(channelRef.current);
                channelRef.current = null;
            }

            const channel = supabase.channel(`presenter:${normalizedCode}`, {
                config: {
                    presence: { key: user.id },
                },
            });

            let resolved = false;
            let subscriptionTimeout: NodeJS.Timeout | null = null;

            // Safety timeout for subscription
            subscriptionTimeout = setTimeout(() => {
                if (!resolved) {
                    resolved = true;
                    supabase.removeChannel(channel);
                    reject(new Error('Subscription timeout (30s)'));
                }
            }, 30000);

            channel
                .on('presence', { event: 'sync' }, () => schedulePresenceSync(channel))
                .on('broadcast', { event: 'request_sync' }, () => {
                    if (!isMountedRef.current) return;
                    queueSyncResponse(channelRef.current ?? channel);
                })
                // Handle viewer annotations
                .on('broadcast', { event: 'viewer_annotation_add' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingAnnotationAdd(payload.payload);
                })
                .on('broadcast', { event: 'viewer_annotation_remove' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingAnnotationRemove(payload.payload);
                })
                // Handle annotation answers
                .on('broadcast', { event: 'annotation_answer_add' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingAnswerAdd(payload.payload);
                })
                .on('broadcast', { event: 'annotation_answer_remove' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingAnswerRemove(payload.payload);
                })
                .on('broadcast', { event: 'viewer_edit_batch' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingViewerEditBatch(payload.payload);
                })
                // Handle viewer edits (when permissions allow collaborative editing)
                .on('broadcast', { event: 'viewer_edit' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingViewerEdit(payload.payload);
                })
                // Handle poll votes from viewers
                .on('broadcast', { event: 'poll_vote' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingPollVote(payload.payload);
                })
                // Handle team assignment requests
                .on('broadcast', { event: 'team_join_request' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingTeamRequest(payload.payload);
                })
                // Handle chat messages from viewers
                .on('broadcast', { event: 'viewer_chat_add' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingChatAdd(payload.payload);
                })
                .on('broadcast', { event: 'viewer_chat_remove' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingChatRemove(payload.payload);
                })
                // Handle participant cursor updates
                .on('broadcast', { event: 'cursor_sync' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingCursorSync(payload.payload);
                })
                .on('broadcast', { event: 'participant_location_sync' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingParticipantLocation(payload.payload);
                })
                .on('presence', { event: 'leave' }, (payload) => {
                    if (!isMountedRef.current) return;

                    const leftUserIds = getLeftPresenceUserIds(payload);
                    if (leftUserIds.length > 0) {
                        setParticipantCursors(prev => prev.filter(cursor => !leftUserIds.includes(cursor.odUserId)));
                        setParticipantLocations(prev => prev.filter(location => !leftUserIds.includes(location.odUserId)));
                        leftUserIds.forEach(odUserId => optionsRef.current?.onCursorRemove?.(odUserId));
                        leftUserIds.forEach(odUserId => optionsRef.current?.onParticipantLocationRemove?.(odUserId));
                    }

                    setTimeout(() => {
                        const presenceState = channel.presenceState();
                        const participantCount = Object.values(presenceState).flat().length;

                        if (participantCount === 0) {
                            isTimerKeeperRef.current = true;
                            gracePeriodPendingRef.current = true;
                            // @ts-expect-error - RPC type inference issue
                            void supabase.rpc('mark_channel_empty', { p_channel_code: normalizedCode }).then(({ error }) => { if (error) console.error('[Channel] mark_channel_empty failed:', error.message || error.code || JSON.stringify(error)); });
                            channel.send({
                                type: 'broadcast',
                                event: 'grace_period_started',
                                payload: { startedAt: Date.now(), keeperId: clientIdRef.current },
                            });
                        } else if (participantCount === 1 && !isTimerKeeperRef.current) {
                            isTimerKeeperRef.current = true;
                        }
                    }, 100);
                })
                .on('presence', { event: 'join' }, () => {
                    if (!isMountedRef.current) return;
                    const hadPendingGracePeriod = gracePeriodPendingRef.current || gracePeriodTimerRef.current !== null;
                    if (gracePeriodTimerRef.current) {
                        clearTimeout(gracePeriodTimerRef.current);
                        gracePeriodTimerRef.current = null;
                    }
                    isTimerKeeperRef.current = false;
                    electedTimerKeeperRef.current = null;
                    // Only cancel over the wire when a grace period is actually pending;
                    // doing this on every join is O(N²) traffic during large join waves.
                    if (hadPendingGracePeriod) {
                        gracePeriodPendingRef.current = false;
                        // @ts-expect-error - RPC type inference issue
                        void supabase.rpc('mark_channel_occupied', { p_channel_code: normalizedCode }).then(({ error }) => { if (error) console.error('[Channel] mark_channel_occupied failed:', error.message || error.code || JSON.stringify(error)); });
                        channel.send({
                            type: 'broadcast',
                            event: 'grace_period_cancelled',
                            payload: {},
                        });
                    }
                })
                .on('broadcast', { event: 'grace_period_started' }, (payload) => {
                    if (!isMountedRef.current) return;
                    gracePeriodPendingRef.current = true;
                    const { keeperId } = (payload.payload as { startedAt: number; keeperId?: string }) || {};
                    if (keeperId && keeperId === clientIdRef.current && !gracePeriodTimerRef.current) {
                        electedTimerKeeperRef.current = keeperId;
                        gracePeriodTimerRef.current = setTimeout(async () => {
                            await expireEmptyGracePeriod(normalizedCode, channel);
                        }, GRACE_PERIOD_MS);
                    }
                })
                .on('broadcast', { event: 'grace_period_cancelled' }, () => {
                    if (!isMountedRef.current) return;
                    gracePeriodPendingRef.current = false;
                    if (gracePeriodTimerRef.current) {
                        clearTimeout(gracePeriodTimerRef.current);
                        gracePeriodTimerRef.current = null;
                    }
                    isTimerKeeperRef.current = false;
                    electedTimerKeeperRef.current = null;
                })
                .on('broadcast', { event: 'channel_closed' }, () => {
                    if (!isMountedRef.current) return;
                    setIsChannelClosed(true);
                    optionsRef.current?.onChannelClosed?.();
                })
                .subscribe(async (status, err) => {
                    if (resolved) return;

                    console.log('[Presenter Host Reconnect] Channel status:', status, err?.message || '');

                    if (status === 'SUBSCRIBED') {
                        resolved = true;
                        if (subscriptionTimeout) clearTimeout(subscriptionTimeout);

                        try {
                            await channel.track({
                                odUserId: user.id,
                                displayName: profile?.display_name || user.email?.split('@')[0] || 'Host',
                                isHost: true,
                            });

                            channelRef.current = channel;

                            // Recover latest durable checkpoint before resuming live broadcasts.
                            await hydrateFromLatestCheckpoint(code);
                            startHostHeartbeat(normalizedCode, channel);

                            // Update activity to refresh the 7-day timer
                            try {
                                // @ts-expect-error - RPC type inference issue
                                await supabase.rpc('update_channel_activity', { p_channel_code: normalizedCode });
                                updateChannelExpiry();
                            } catch (activityErr) {
                                console.error('Failed to update channel activity:', activityErr);
                            }

                            resolve(true);
                        } catch (trackErr) {
                            supabase.removeChannel(channel);
                            reject(trackErr);
                        }
                    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                        resolved = true;
                        if (subscriptionTimeout) clearTimeout(subscriptionTimeout);

                        const errorDetails = {
                            status,
                            code,
                            userId: user?.id,
                            timestamp: new Date().toISOString(),
                            rawError: err?.message || 'Unknown error',
                        };
                        console.error('[Presenter Host Reconnect] Subscription failed:', errorDetails);

                        supabase.removeChannel(channel);
                        reject(err || new Error(`Subscription failed: ${status}`));
                    } else if (status === 'CLOSED') {
                        resolved = true;
                        if (subscriptionTimeout) clearTimeout(subscriptionTimeout);
                        supabase.removeChannel(channel);
                        reject(new Error('Channel was closed unexpectedly'));
                    }
                });
        });
    }, [
        handleIncomingAnnotationAdd,
        handleIncomingAnnotationRemove,
        handleIncomingAnswerAdd,
        handleIncomingAnswerRemove,
        handleIncomingChatAdd,
        handleIncomingChatRemove,
        handleIncomingCursorSync,
        handleIncomingParticipantLocation,
        handleIncomingPollVote,
        handleIncomingTeamRequest,
        handleIncomingViewerEdit,
        handleIncomingViewerEditBatch,
        schedulePresenceSync,
        hydrateFromLatestCheckpoint,
        expireEmptyGracePeriod,
        profile,
        queueSyncResponse,
        startHostHeartbeat,
        user,
    ]);

    /**
     * Reconnect to a previously created channel with retry logic
     */
    const reconnectToChannel = useCallback(async (code: string): Promise<boolean> => {
        if (!isSupabaseConfigured || !user) {
            console.warn('Cannot reconnect: Supabase not configured or user not logged in');
            return false;
        }

        const normalizedCode = normalizePresenterChannelCode(code);
        if (!normalizedCode) {
            clearChannelFromLocal();
            setError('Channel code is invalid.');
            return false;
        }

        setIsReconnecting(true);
        setError(null);

        try {
            // Validate the channel still exists and is valid
            const validationResult = await validatePersistedChannel(normalizedCode);
            if (validationResult.status === 'invalid') {
                console.log('Persisted channel is no longer valid, clearing from localStorage');
                clearChannelFromLocal();
                setIsReconnecting(false);
                return false;
            }
            if (validationResult.status === 'network_error') {
                console.warn('Network error during validation, allowing retry');
                setError('Network error. Please check your connection and try again.');
                setIsReconnecting(false);
                // Don't clear persisted channel on network error - user can retry
                return false;
            }

            // Clean up any existing channel before retry loop
            cleanupChannel();

            let lastError: Error | null = null;

            // Retry loop with exponential backoff
            for (let attempt = 0; attempt < RECONNECT_CONFIG.maxRetries; attempt++) {
                // Wait before retry (skip delay on first attempt)
                if (attempt > 0) {
                    const delay = Math.min(
                        RECONNECT_CONFIG.baseDelayMs * Math.pow(2, attempt - 1),
                        RECONNECT_CONFIG.maxDelayMs
                    );
                    console.log(`[Presenter Host Reconnect] Retry attempt ${attempt + 1}/${RECONNECT_CONFIG.maxRetries} after ${delay}ms`);
                    await new Promise(resolve => setTimeout(resolve, delay));

                    // Check if still mounted and should continue
                    if (!isMountedRef.current) {
                        console.log('[Presenter Host Reconnect] Component unmounted, aborting reconnection');
                        return false;
                    }
                }

                try {
                    console.log(`[Presenter Host Reconnect] Attempt ${attempt + 1}/${RECONNECT_CONFIG.maxRetries}`);
                    const success = await attemptChannelSubscription(normalizedCode);

                    if (success) {
                        // Success! Update state and return
                        setChannelCode(normalizedCode);
                        setIsHost(true);
                        setIsChannelClosed(false);
                        setPasswordVerified(true);
                        setConnected(true);
                        setError(null);
                        setIsReconnecting(false);
                        console.log('[Presenter Host Reconnect] Successfully reconnected');
                        return true;
                    }
                } catch (err) {
                    lastError = err as Error;
                    console.warn(`[Presenter Host Reconnect] Attempt ${attempt + 1} failed:`, (err as Error).message);
                }
            }

            // All retries exhausted
            const technicalError = lastError?.message || 'Reconnection failed after all retries';
            const friendlyError = getUserFriendlyError(technicalError);
            console.error('[Presenter Host Reconnect] All retries exhausted:', {
                technicalError,
                friendlyError,
                attempts: RECONNECT_CONFIG.maxRetries,
            });

            setError(friendlyError);
            setConnected(false);
            setIsReconnecting(false);
            return false;

        } catch (err) {
            const technicalError = (err as Error).message || 'Unknown error';
            console.error('Exception reconnecting to channel:', err);
            setError(getUserFriendlyError(technicalError));
            setIsReconnecting(false);
            return false;
        }
    }, [user, validatePersistedChannel, cleanupChannel, attemptChannelSubscription]);

    /**
     * Clear the persisted channel from localStorage
     */
    const clearPersistedChannel = useCallback((): void => {
        clearChannelFromLocal();
    }, []);

    // =============================================================================
    // CREATE CHANNEL (HOST)
    // =============================================================================

    const createChannel = useCallback(async (password?: string): Promise<string> => {
        // Note: We don't check options?.enabled here because createChannel is called
        // explicitly when starting presenter mode, and React state updates are async.
        // The caller has already called setPresenterEnabled(true) to indicate intent.
        if (!isSupabaseConfigured) {
            throw new Error('Cloud features not configured');
        }
        if (!user) throw new Error('Must be logged in to host');

        setError(null);
        cleanupChannel();
        // Don't auto-generate password - only use if explicitly provided
        const desiredPassword = password && password.trim().length > 0 ? password.trim() : null;

        const code = normalizePresenterChannelCode(await createPresenterChannelServerSide(desiredPassword));
        if (!code) {
            throw new Error('Presenter channel creation returned an invalid code.');
        }
        setChannelCode(code);
        setIsHost(true);
        setIsChannelClosed(false);
        setPasswordRequired(!!desiredPassword);
        setPasswordVerified(true);

        // Persist channel code to localStorage for reconnection after page refresh
        saveChannelToLocal(code, user.id);

        if (desiredPassword) {
            setChannelPasswordState(desiredPassword);
        }

        const channel = supabase.channel(`presenter:${code}`, {
            config: {
                presence: { key: user.id },
            },
        });

        channel
            .on('presence', { event: 'sync' }, () => schedulePresenceSync(channel))
            .on('broadcast', { event: 'request_sync' }, () => {
                if (!isMountedRef.current) return;
                queueSyncResponse(channelRef.current ?? channel);
            })
            // Handle viewer annotations
            .on('broadcast', { event: 'viewer_annotation_add' }, (payload) => {
                if (!isMountedRef.current) return;
                handleIncomingAnnotationAdd(payload.payload);
            })
            .on('broadcast', { event: 'viewer_annotation_remove' }, (payload) => {
                if (!isMountedRef.current) return;
                handleIncomingAnnotationRemove(payload.payload);
            })
            // Handle annotation answers
            .on('broadcast', { event: 'annotation_answer_add' }, (payload) => {
                if (!isMountedRef.current) return;
                handleIncomingAnswerAdd(payload.payload);
            })
            .on('broadcast', { event: 'annotation_answer_remove' }, (payload) => {
                if (!isMountedRef.current) return;
                handleIncomingAnswerRemove(payload.payload);
            })
            .on('broadcast', { event: 'viewer_edit_batch' }, (payload) => {
                if (!isMountedRef.current) return;
                handleIncomingViewerEditBatch(payload.payload);
            })
            // Handle viewer edits (when permissions allow collaborative editing)
            .on('broadcast', { event: 'viewer_edit' }, (payload) => {
                if (!isMountedRef.current) return;
                handleIncomingViewerEdit(payload.payload);
            })
            // Handle poll votes from viewers
            .on('broadcast', { event: 'poll_vote' }, (payload) => {
                if (!isMountedRef.current) return;
                handleIncomingPollVote(payload.payload);
            })
            // Handle team assignment requests
            .on('broadcast', { event: 'team_join_request' }, (payload) => {
                if (!isMountedRef.current) return;
                handleIncomingTeamRequest(payload.payload);
            })
            // Handle chat messages from viewers
            .on('broadcast', { event: 'viewer_chat_add' }, (payload) => {
                if (!isMountedRef.current) return;
                handleIncomingChatAdd(payload.payload);
            })
            .on('broadcast', { event: 'viewer_chat_remove' }, (payload) => {
                if (!isMountedRef.current) return;
                handleIncomingChatRemove(payload.payload);
            })
            // Handle participant cursor updates
            .on('broadcast', { event: 'cursor_sync' }, (payload) => {
                if (!isMountedRef.current) return;
                handleIncomingCursorSync(payload.payload);
            })
            .on('broadcast', { event: 'participant_location_sync' }, (payload) => {
                if (!isMountedRef.current) return;
                handleIncomingParticipantLocation(payload.payload);
            })
            // Grace period handlers (host also participates in the grace period system)
            .on('presence', { event: 'leave' }, (payload) => {
                if (!isMountedRef.current) return;

                const leftUserIds = getLeftPresenceUserIds(payload);
                if (leftUserIds.length > 0) {
                    setParticipantCursors(prev => prev.filter(cursor => !leftUserIds.includes(cursor.odUserId)));
                    setParticipantLocations(prev => prev.filter(location => !leftUserIds.includes(location.odUserId)));
                    leftUserIds.forEach(odUserId => optionsRef.current?.onCursorRemove?.(odUserId));
                    leftUserIds.forEach(odUserId => optionsRef.current?.onParticipantLocationRemove?.(odUserId));
                }

                // Check participant count after leave
                setTimeout(() => {
                    const presenceState = channel.presenceState();
                    const participantCount = Object.values(presenceState).flat().length;

                    if (participantCount === 0) {
                        // Everyone left - start grace period (we become the timer keeper)
                        console.log('[Presenter Host] All participants left - starting grace period');
                        isTimerKeeperRef.current = true;
                        gracePeriodPendingRef.current = true;
                        // @ts-expect-error - RPC type inference issue
                        void supabase.rpc('mark_channel_empty', { p_channel_code: code }).then(({ error }) => { if (error) console.error('[Channel] mark_channel_empty failed:', error.message || error.code || JSON.stringify(error)); });
                        channel.send({
                            type: 'broadcast',
                            event: 'grace_period_started',
                            payload: { startedAt: Date.now(), keeperId: clientIdRef.current },
                        });
                    } else if (participantCount === 1 && !isTimerKeeperRef.current) {
                        // We're the last one - become timer keeper
                        isTimerKeeperRef.current = true;
                        console.log('[Presenter Host] Became timer keeper');
                    }
                }, 100);
            })
            .on('presence', { event: 'join' }, () => {
                if (!isMountedRef.current) return;
                const hadPendingGracePeriod = gracePeriodPendingRef.current || gracePeriodTimerRef.current !== null;
                // Someone joined - always clear grace period timer (prevents stale timers)
                if (gracePeriodTimerRef.current) {
                    clearTimeout(gracePeriodTimerRef.current);
                    gracePeriodTimerRef.current = null;
                }
                isTimerKeeperRef.current = false;
                electedTimerKeeperRef.current = null;
                // Only cancel over the wire when a grace period is actually pending;
                // doing this on every join is O(N²) traffic during large join waves.
                if (hadPendingGracePeriod) {
                    gracePeriodPendingRef.current = false;
                    console.log('[Presenter Host] Grace period cancelled - participant joined');
                    // @ts-expect-error - RPC type inference issue
                    void supabase.rpc('mark_channel_occupied', { p_channel_code: code }).then(({ error }) => { if (error) console.error('[Channel] mark_channel_occupied failed:', error.message || error.code || JSON.stringify(error)); });
                    channel.send({
                        type: 'broadcast',
                        event: 'grace_period_cancelled',
                        payload: {},
                    });
                }
            })
            .on('broadcast', { event: 'grace_period_started' }, (payload) => {
                if (!isMountedRef.current) return;
                gracePeriodPendingRef.current = true;
                const { keeperId } = (payload.payload as { startedAt: number; keeperId?: string }) || {};
                // Only the elected timer keeper should start the timer
                if (keeperId && keeperId === clientIdRef.current && !gracePeriodTimerRef.current) {
                    electedTimerKeeperRef.current = keeperId;
                    console.log('[Presenter Host] Starting grace period timer (elected keeper)');
                    gracePeriodTimerRef.current = setTimeout(async () => {
                        console.log('[Presenter Host] Grace period expired - closing channel');
                        await expireEmptyGracePeriod(code, channel);
                    }, GRACE_PERIOD_MS);
                }
            })
            .on('broadcast', { event: 'grace_period_cancelled' }, () => {
                if (!isMountedRef.current) return;
                gracePeriodPendingRef.current = false;
                if (gracePeriodTimerRef.current) {
                    clearTimeout(gracePeriodTimerRef.current);
                    gracePeriodTimerRef.current = null;
                }
                isTimerKeeperRef.current = false;
                electedTimerKeeperRef.current = null;
            })
            .on('broadcast', { event: 'channel_closed' }, () => {
                if (!isMountedRef.current) return;
                setIsChannelClosed(true);
                optionsRef.current?.onChannelClosed?.();
            })
            .subscribe(async (status, err) => {
                if (!isMountedRef.current) return;

                console.log('[Presenter Host] Channel status:', status, err?.message || '');

                if (status === 'SUBSCRIBED') {
                    await channel.track({
                        odUserId: user.id,
                        displayName: profile?.display_name || user.email?.split('@')[0] || 'Host',
                        isHost: true,
                    });
                    setConnected(true);
                    setError(null);
                    startHostHeartbeat(code, channel);
                    // Clear any existing empty state when host joins
                    // @ts-expect-error - RPC type inference issue
                    void supabase.rpc('mark_channel_occupied', { p_channel_code: code }).then(({ error }) => { if (error) console.error('[Channel] mark_channel_occupied failed:', error.message || error.code || JSON.stringify(error)); });
                } else if (status === 'CHANNEL_ERROR') {
                    const errorMessage = err?.message || 'Connection lost';
                    console.error('[Presenter Host] Channel error:', errorMessage);
                    setError(errorMessage);
                    setConnected(false);
                } else if (status === 'TIMED_OUT') {
                    setError('Connection timed out');
                    setConnected(false);
                } else if (status === 'CLOSED') {
                    setConnected(false);
                }
            });

        channelRef.current = channel;
        return code;
    }, [
        cleanupChannel,
        handleIncomingAnnotationAdd,
        handleIncomingAnnotationRemove,
        handleIncomingAnswerAdd,
        handleIncomingAnswerRemove,
        handleIncomingChatAdd,
        handleIncomingChatRemove,
        handleIncomingCursorSync,
        handleIncomingParticipantLocation,
        handleIncomingPollVote,
        handleIncomingTeamRequest,
        handleIncomingViewerEdit,
        handleIncomingViewerEditBatch,
        schedulePresenceSync,
        expireEmptyGracePeriod,
        profile,
        queueSyncResponse,
        startHostHeartbeat,
        user,
    ]);

    // =============================================================================
    // JOIN CHANNEL (VIEWER)
    // =============================================================================

    const joinChannel = useCallback(
        async (code: string, password?: string): Promise<boolean> => {
            if (options?.enabled === false) {
                setError('Presenter channel disabled');
                return false;
            }
            if (!isSupabaseConfigured) {
                setError('Cloud features not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY.');
                return false;
            }

            const normalizedCode = normalizePresenterChannelCode(code);
            if (!normalizedCode) {
                setError('Channel code is invalid.');
                return false;
            }

            setError(null);

            // Check if password is required
            const needsPassword = await checkPasswordRequired(normalizedCode);
            setPasswordRequired(needsPassword);

            if (needsPassword && !password) {
                setError('Password required');
                return false;
            }

            // Verify password if required
            if (needsPassword && password) {
                const isValid = await verifyPassword(normalizedCode, password);
                if (!isValid) {
                    setError('Invalid password');
                    return false;
                }
            }

            // @ts-expect-error - RPC type inference issue
            const { data: joinData, error: joinError } = await supabase.rpc('join_presenter_channel', {
                p_channel_code: normalizedCode,
                p_password: password || null,
            }) as { data: { success: boolean; error_message?: string; channel_id?: string; scenario_id?: string; current_slide_index?: number }[] | null; error: Error | null };

            const joinResult = Array.isArray(joinData) ? joinData[0] : joinData;

            // Debug logging for join result
            console.log('[Presenter Join] RPC response:', { joinData, joinError, joinResult });

            if (joinError || !joinResult?.success) {
                const fallbackMessage =
                    joinResult?.error_message ||
                    joinError?.message ||
                    'Failed to join channel. Please verify the code and password.';
                console.error('Presenter channel join error:', {
                    joinError,
                    joinResult,
                    joinData,
                    code: normalizedCode,
                    hasPassword: !!password,
                });
                setError(fallbackMessage);
                return false;
            }

            cleanupChannel();

            setChannelCode(normalizedCode);
            setIsHost(false);
            setIsChannelClosed(false);
            setPasswordVerified(!needsPassword || !!password);
            setChannelPasswordState(password || null);

            const odUserId = getStableUserId();

            const channel = supabase.channel(`presenter:${normalizedCode}`, {
                config: {
                    presence: { key: odUserId },
                },
            });

            channel
                .on('broadcast', { event: 'state_sync' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingPresenterState(payload.payload);
                })
                .on('broadcast', { event: 'camera_sync' }, (payload) => {
                    if (!isMountedRef.current) return;
                    const camera = normalizeCameraState(payload.payload);
                    if (!camera) return;
                    optionsRef.current?.onCameraUpdate?.(camera);
                })
                .on('broadcast', { event: 'temp_shapes_sync' }, (payload) => {
                    if (!isMountedRef.current) return;
                    if (!Array.isArray(payload.payload)) return;
                    optionsRef.current?.onTempShapesUpdate?.(payload.payload.slice(0, 500) as TempShape[]);
                })
                .on('broadcast', { event: 'pointer_sync' }, (payload) => {
                    if (!isMountedRef.current) return;
                    if (payload.payload === null) {
                        optionsRef.current?.onPointerUpdate?.(null);
                        return;
                    }
                    const pointer = normalizePointerState(payload.payload);
                    if (!pointer) return;
                    optionsRef.current?.onPointerUpdate?.(pointer);
                })
                .on('broadcast', { event: 'delta_sync' }, (payload) => {
                    if (!isMountedRef.current) return;
                    const deltas = normalizeStateDeltas(payload.payload);
                    if (deltas.length === 0) return;
                    optionsRef.current?.onDeltaSync?.(deltas);
                })
                .on('broadcast', { event: 'settings_sync' }, (payload) => {
                    if (!isMountedRef.current) return;
                    const settings = normalizePresenterSettingsPayload(payload.payload);
                    setPresenterSettings(settings);
                    optionsRef.current?.onSettingsUpdate?.(settings);
                })
                .on('broadcast', { event: 'poll_start' }, (payload) => {
                    if (!isMountedRef.current) return;
                    const poll = normalizePollPayload(payload.payload);
                    if (!poll) return;
                    optionsRef.current?.onPollStart?.(poll);
                })
                .on('broadcast', { event: 'poll_close' }, (payload) => {
                    if (!isMountedRef.current) return;
                    const pollId = normalizePresenterEventId(payload.payload);
                    if (!pollId) return;
                    optionsRef.current?.onPollClose?.(pollId);
                })
                .on('broadcast', { event: 'viewer_annotation_add' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingAnnotationAdd(payload.payload);
                })
                .on('broadcast', { event: 'viewer_annotation_remove' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingAnnotationRemove(payload.payload);
                })
                // Handle annotation answers
                .on('broadcast', { event: 'annotation_answer_add' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingAnswerAdd(payload.payload);
                })
                .on('broadcast', { event: 'annotation_answer_remove' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingAnswerRemove(payload.payload);
                })
                .on('broadcast', { event: 'presenter_clear_annotations' }, () => {
                    if (!isMountedRef.current) return;
                    optionsRef.current?.onAnnotationsClear?.();
                })
                .on('broadcast', { event: 'team_assign' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingTeamRequest(payload.payload);
                })
                // Chat events
                .on('broadcast', { event: 'viewer_chat_add' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingChatAdd(payload.payload);
                })
                .on('broadcast', { event: 'viewer_chat_remove' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingChatRemove(payload.payload);
                })
                .on('broadcast', { event: 'presenter_chat_clear' }, () => {
                    if (!isMountedRef.current) return;
                    optionsRef.current?.onChatClear?.();
                })
                // Handle presentation paused/ended - viewers go back to waiting screen
                .on('broadcast', { event: 'presentation_paused' }, () => {
                    if (!isMountedRef.current) return;
                    optionsRef.current?.onPresentationPaused?.();
                })
                .on('broadcast', { event: 'host_heartbeat' }, () => {
                    if (!isMountedRef.current) return;
                    syncHostPresenceMonitoring(normalizedCode, channel);
                })
                // Handle participant cursor updates
                .on('broadcast', { event: 'cursor_sync' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingCursorSync(payload.payload);
                })
                .on('broadcast', { event: 'location_request_sync' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingLocationRequest(payload.payload);
                })
                .on('broadcast', { event: 'participant_location_sync' }, (payload) => {
                    if (!isMountedRef.current) return;
                    handleIncomingParticipantLocation(payload.payload);
                })
                .on('presence', { event: 'sync' }, () => {
                    schedulePresenceSync(channel, () => syncHostPresenceMonitoring(normalizedCode, channel));
                })
                // Grace period: detect when anyone leaves
                .on('presence', { event: 'leave' }, (payload) => {
                    if (!isMountedRef.current) return;

                    const leftUserIds = getLeftPresenceUserIds(payload);
                    if (leftUserIds.length > 0) {
                        setParticipantCursors(prev => prev.filter(cursor => !leftUserIds.includes(cursor.odUserId)));
                        setParticipantLocations(prev => prev.filter(location => !leftUserIds.includes(location.odUserId)));
                        leftUserIds.forEach(odUserId => optionsRef.current?.onCursorRemove?.(odUserId));
                        leftUserIds.forEach(odUserId => optionsRef.current?.onParticipantLocationRemove?.(odUserId));
                    }

                    // Check participant count after leave
                    setTimeout(() => {
                        const presenceState = channel.presenceState();
                        const participantCount = Object.values(presenceState).flat().length;

                        if (participantCount === 0) {
                            // Everyone left - start grace period (we become the timer keeper)
                            console.log('[Presenter Viewer] All participants left - starting grace period');
                            isTimerKeeperRef.current = true;
                            gracePeriodPendingRef.current = true;
                            channel.send({
                                type: 'broadcast',
                                event: 'grace_period_started',
                                payload: { startedAt: Date.now(), keeperId: clientIdRef.current },
                            });
                        } else if (participantCount === 1 && !isTimerKeeperRef.current) {
                            // We're the last one - become timer keeper
                            isTimerKeeperRef.current = true;
                            console.log('[Presenter Viewer] Became timer keeper');
                        }

                        syncHostPresenceMonitoring(normalizedCode, channel);
                    }, 100);
                })
                .on('presence', { event: 'join' }, () => {
                    if (!isMountedRef.current) return;
                    const hadPendingGracePeriod = gracePeriodPendingRef.current || gracePeriodTimerRef.current !== null;
                    // Someone joined - always clear grace period timer (prevents stale timers)
                    if (gracePeriodTimerRef.current) {
                        clearTimeout(gracePeriodTimerRef.current);
                        gracePeriodTimerRef.current = null;
                    }
                    isTimerKeeperRef.current = false;
                    electedTimerKeeperRef.current = null;
                    // Only cancel over the wire when a grace period is actually pending;
                    // doing this on every join is O(N²) traffic during large join waves.
                    if (hadPendingGracePeriod) {
                        gracePeriodPendingRef.current = false;
                        console.log('[Presenter Viewer] Grace period cancelled - participant joined');
                        channel.send({
                            type: 'broadcast',
                            event: 'grace_period_cancelled',
                            payload: {},
                        });
                    }
                    syncHostPresenceMonitoring(normalizedCode, channel);
                })
                // Grace period broadcast handlers
                .on('broadcast', { event: 'grace_period_started' }, (payload) => {
                    if (!isMountedRef.current) return;
                    gracePeriodPendingRef.current = true;
                    const { keeperId } = (payload.payload as { startedAt: number; keeperId?: string }) || {};
                    // Only the elected timer keeper should start the timer
                    if (keeperId && keeperId === clientIdRef.current && !gracePeriodTimerRef.current) {
                        electedTimerKeeperRef.current = keeperId;
                        console.log('[Presenter Viewer] Starting grace period timer (elected keeper)');
                        gracePeriodTimerRef.current = setTimeout(async () => {
                            console.log('[Presenter Viewer] Grace period expired - closing channel');
                            await expireEmptyGracePeriod(normalizedCode, channel);
                        }, GRACE_PERIOD_MS);
                    }
                })
                .on('broadcast', { event: 'grace_period_cancelled' }, () => {
                    if (!isMountedRef.current) return;
                    gracePeriodPendingRef.current = false;
                    if (gracePeriodTimerRef.current) {
                        clearTimeout(gracePeriodTimerRef.current);
                        gracePeriodTimerRef.current = null;
                    }
                    electedTimerKeeperRef.current = null;
                    isTimerKeeperRef.current = false;
                })
                .on('broadcast', { event: 'channel_closed' }, () => {
                    if (!isMountedRef.current) return;
                    setIsChannelClosed(true);
                    optionsRef.current?.onChannelClosed?.();
                })
                .subscribe(async (status, err) => {
                    if (!isMountedRef.current) return;

                    console.log('[Presenter Receiver] Channel status:', status, err?.message || '');

                    if (status === 'SUBSCRIBED') {
                        // Check localStorage for viewer name (set by AudienceView name prompt)
                        const storedViewerName = safeLocalStorage.getItem('ihl-viewer-name');
                        const displayName = storedViewerName || profile?.display_name || user?.email?.split('@')[0] || 'Viewer';
                        currentDisplayNameRef.current = displayName;
                        await channel.track({
                            odUserId,
                            displayName,
                            isHost: false,
                        });
                        setConnected(true);
                        setError(null);
                        syncHostPresenceMonitoring(normalizedCode, channel);

                        // Hydrate durable state first so viewers can recover even if host misses request_sync.
                        await hydrateFromLatestCheckpoint(normalizedCode, password || null);

                        channel.send({
                            type: 'broadcast',
                            event: 'request_sync',
                            payload: {},
                        });
                    } else if (status === 'CHANNEL_ERROR') {
                        const errorMessage = err?.message || 'Connection lost';
                        console.error('[Presenter Receiver] Channel error:', errorMessage);
                        setError(errorMessage);
                        setConnected(false);
                    } else if (status === 'TIMED_OUT') {
                        setError('Connection timed out');
                        setConnected(false);
                    } else if (status === 'CLOSED') {
                        setConnected(false);
                    }
                });

            channelRef.current = channel;
            return true;
        },
        [
            user,
            profile,
            cleanupChannel,
            checkPasswordRequired,
            verifyPassword,
            options?.enabled,
            getStableUserId,
            hydrateFromLatestCheckpoint,
            handleIncomingPresenterState,
            handleIncomingAnnotationAdd,
            handleIncomingAnnotationRemove,
            handleIncomingAnswerAdd,
            handleIncomingAnswerRemove,
            handleIncomingTeamRequest,
            handleIncomingChatAdd,
            handleIncomingChatRemove,
            handleIncomingCursorSync,
            handleIncomingLocationRequest,
            handleIncomingParticipantLocation,
            schedulePresenceSync,
            expireEmptyGracePeriod,
            syncHostPresenceMonitoring,
        ]
    );

    const requestStateSync = useCallback((): boolean => {
        if (!channelRef.current || isHost) return false;

        void channelRef.current.send({
            type: 'broadcast',
            event: 'request_sync',
            payload: { requestedAt: Date.now() },
        }).then((result) => {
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

            void channelRef.current.send({
                type: 'broadcast',
                event: 'state_sync',
                payload: normalizedPayload,
            }).then((result) => {
                if (result !== 'ok') {
                    console.warn('[Presenter state] Broadcast failed:', result);
                    setError('Unable to broadcast the current presenter state. Viewers may receive it from the latest checkpoint.');
                }
            }).catch((err) => {
                console.warn('[Presenter state] Broadcast failed:', err);
                setError('Unable to broadcast the current presenter state. Viewers may receive it from the latest checkpoint.');
            });

            if (channelCode) {
                requestCheckpointPersist(channelCode);
            }
        },
        [isHost, channelCode, normalizePresenterSyncPayload, requestCheckpointPersist]
    );

    // Broadcast that presentation is paused/ended - viewers go back to waiting screen
    const broadcastPresentationPaused = useCallback((): void => {
        if (!channelRef.current || !isHost) return;

        channelRef.current.send({
            type: 'broadcast',
            event: 'presentation_paused',
            payload: {},
        });
    }, [isHost]);

    const broadcastCamera = useCallback(
        (camera: CameraState): void => {
            if (!channelRef.current || !isHost) return;

            channelRef.current.send({
                type: 'broadcast',
                event: 'camera_sync',
                payload: camera,
            });
        },
        [isHost]
    );

    const broadcastTempShapes = useCallback(
        (tempShapes: TempShape[]): void => {
            if (!channelRef.current || !isHost) return;

            channelRef.current.send({
                type: 'broadcast',
                event: 'temp_shapes_sync',
                payload: tempShapes,
            });
        },
        [isHost]
    );

    const broadcastPointer = useCallback(
        (pointer: PointerState | null): void => {
            if (!channelRef.current || !isHost) return;

            channelRef.current.send({
                type: 'broadcast',
                event: 'pointer_sync',
                payload: pointer,
            });
        },
        [isHost]
    );

    const broadcastLocationRequest = useCallback(
        (request: LocationRequestState): void => {
            if (!channelRef.current || !isHost) return;
            const safeRequest = normalizeLocationRequestPayload(request);
            if (!safeRequest) return;

            channelRef.current.send({
                type: 'broadcast',
                event: 'location_request_sync',
                payload: safeRequest,
            });
        },
        [isHost]
    );

    const broadcastParticipantLocation = useCallback(
        (location: ParticipantLocation): void => {
            if (!channelRef.current) return;
            const safeLocation = normalizeParticipantLocation(location);
            if (!safeLocation) return;

            channelRef.current.send({
                type: 'broadcast',
                event: 'participant_location_sync',
                payload: safeLocation,
            });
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
                    const result = await channelRef.current.send({
                        type: 'broadcast',
                        event: 'settings_sync',
                        payload: toSend,
                    });
                    if (result === 'ok') {
                        // Only save locally after successful broadcast
                        setPresenterSettings(toSend);
                        savePresenterSettingsToLocal(toSend);
                        if (channelCode) {
                            requestCheckpointPersist(channelCode);
                        }
                    }
                } catch (err) {
                    console.error('[Settings] Broadcast failed:', err);
                }
            }, 100);
        },
        [isHost, channelCode, requestCheckpointPersist]
    );

    // Broadcast cursor position (any participant can broadcast)
    const broadcastCursor = useCallback(
        (cursor: ParticipantCursor): void => {
            if (!channelRef.current) return;
            const safeCursor = normalizeParticipantCursor(cursor);
            if (!safeCursor) return;

            channelRef.current.send({
                type: 'broadcast',
                event: 'cursor_sync',
                payload: safeCursor,
            });
        },
        []
    );

    const broadcastDeltas = useCallback(
        (deltas: StateDelta[]): void => {
            if (!channelRef.current || !isHost || deltas.length === 0) return;
            const safeDeltas = normalizeStateDeltas(deltas);
            if (safeDeltas.length === 0) return;

            const newVersion = syncState.version + 1;
            setSyncState(prev => ({
                ...prev,
                version: newVersion,
                deltas: [...prev.deltas, ...safeDeltas].slice(-100), // Keep last 100 deltas
            }));

            channelRef.current.send({
                type: 'broadcast',
                event: 'delta_sync',
                payload: safeDeltas,
            });
        },
        [isHost, syncState.version]
    );

    // =============================================================================
    // POLL FUNCTIONS (HOST ONLY)
    // =============================================================================

    const broadcastPollStart = useCallback(
        (poll: Poll): void => {
            if (!channelRef.current || !isHost) return;
            const safePoll = normalizePollPayload(poll);
            if (!safePoll) return;

            channelRef.current.send({
                type: 'broadcast',
                event: 'poll_start',
                payload: safePoll,
            });
        },
        [isHost]
    );

    const broadcastPollClose = useCallback(
        (pollId: string): void => {
            if (!channelRef.current || !isHost) return;
            const safePollId = normalizePresenterEventId(pollId);
            if (!safePollId) return;

            channelRef.current.send({
                type: 'broadcast',
                event: 'poll_close',
                payload: safePollId,
            });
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

            // Optimistic update
            optionsRef.current?.onAnnotationAdd?.(safeAnnotation);

            try {
                const result = await channelRef.current.send({
                    type: 'broadcast',
                    event: 'viewer_annotation_add',
                    payload: safeAnnotation,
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
                const result = await channelRef.current.send({
                    type: 'broadcast',
                    event: 'viewer_annotation_remove',
                    payload: safeAnnotationId,
                });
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

            // Optimistic update
            optionsRef.current?.onAnswerAdd?.(safeAnnotationId, safeAnswer);

            try {
                const result = await channelRef.current.send({
                    type: 'broadcast',
                    event: 'annotation_answer_add',
                    payload: { annotationId: safeAnnotationId, answer: safeAnswer },
                });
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
                const result = await channelRef.current.send({
                    type: 'broadcast',
                    event: 'annotation_answer_remove',
                    payload: { annotationId: safeAnnotationId, answerId: safeAnswerId },
                });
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

            channelRef.current.send({
                type: 'broadcast',
                event: 'presenter_clear_annotations',
                payload: {},
            });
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
            const result = await channelRef.current.send({
                type: 'broadcast',
                event,
                payload,
            });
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
                const result = await channelRef.current.send({
                    type: 'broadcast',
                    event: 'poll_vote',
                    payload: safeVote,
                });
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
            channelRef.current.send({
                type: 'broadcast',
                event: 'team_join_request',
                payload: { viewerId: odUserId, teamId: safeTeamId },
            });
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
                isHost,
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

            // Use locally tracked display name to avoid stale presence reads
            await channelRef.current.track({
                odUserId,
                displayName: safePresence.displayName,
                isHost,
                teamId: safePresence.teamId,
                teamColor: safePresence.teamColor,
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

            channelRef.current.send({
                type: 'broadcast',
                event: 'team_assign',
                payload: { viewerId: safeViewerId, teamId: safeTeamId },
            });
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

            // Track this message ID to skip when the broadcast echoes back from Supabase
            sentChatMessageIdsRef.current.add(safeMessage.id);

            // Add to local state immediately for instant feedback (optimistic update)
            optionsRef.current?.onChatMessageAdd?.(safeMessage);

            try {
                const result = await channelRef.current.send({
                    type: 'broadcast',
                    event: 'viewer_chat_add',
                    payload: safeMessage,
                });
                if (result !== 'ok') {
                    // Rollback on failure
                    optionsRef.current?.onChatMessageRemove?.(safeMessage.id);
                    sentChatMessageIdsRef.current.delete(safeMessage.id);
                    return false;
                }
                return true;
            } catch (err) {
                // Rollback on error
                console.error('[Chat] Broadcast failed:', err);
                optionsRef.current?.onChatMessageRemove?.(safeMessage.id);
                sentChatMessageIdsRef.current.delete(safeMessage.id);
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

            channelRef.current.send({
                type: 'broadcast',
                event: 'viewer_chat_remove',
                payload: safeMessageId,
            });
        },
        []
    );

    const clearChat = useCallback(
        (): void => {
            if (!channelRef.current || !isHost) return;

            channelRef.current.send({
                type: 'broadcast',
                event: 'presenter_chat_clear',
                payload: {},
            });
        },
        [isHost]
    );

    // =============================================================================
    // LEAVE CHANNEL
    // =============================================================================

    const leaveChannel = useCallback(async (): Promise<void> => {
        const currentCode = channelCode;
        const wasHost = isHost;

        // Check if we're the last participant before leaving
        const presenceState = channelRef.current?.presenceState();
        const participantCount = presenceState ? Object.values(presenceState).flat().length : 0;
        const isLastParticipant = participantCount <= 1;

        if (!wasHost && pendingViewerEditsRef.current.length > 0) {
            await flushPendingViewerEdits();
        }

        cleanupChannel();

        // Clear grace period timer
        if (gracePeriodTimerRef.current) {
            clearTimeout(gracePeriodTimerRef.current);
            gracePeriodTimerRef.current = null;
        }
        if (checkpointIntervalRef.current) {
            clearInterval(checkpointIntervalRef.current);
            checkpointIntervalRef.current = null;
        }
        checkpointWriteInFlightRef.current = false;
        checkpointWriteCountRef.current = 0;
        lastCheckpointVersionRef.current = 0;
        lastCheckpointPayloadSignatureRef.current = null;
        isTimerKeeperRef.current = false;
        gracePeriodPendingRef.current = false;

        // If the host leaves without ending, start the DB-backed presenter grace period.
        if (currentCode && wasHost && !isChannelClosed) {
            // @ts-expect-error - RPC type inference issue
            void supabase.rpc('mark_presenter_host_disconnected', { p_channel_code: currentCode }).then(({ error }) => { if (error) console.error('[Channel] mark_presenter_host_disconnected failed:', error.message || error.code || JSON.stringify(error)); });
        }

        // If we were the last participant, also mark channel as empty to start zero-participant grace.
        if (currentCode && isLastParticipant && wasHost && !isChannelClosed) {
            // @ts-expect-error - RPC type inference issue
            void supabase.rpc('mark_channel_empty', { p_channel_code: currentCode }).then(({ error }) => { if (error) console.error('[Channel] mark_channel_empty failed:', error.message || error.code || JSON.stringify(error)); });
        }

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
        setSyncState({ version: 0, lastFullSync: 0, deltas: [] });

        // Clear disconnect timer (legacy)
        if (disconnectTimerRef.current) {
            clearTimeout(disconnectTimerRef.current);
            disconnectTimerRef.current = null;
        }
    }, [isHost, channelCode, cleanupChannel, flushPendingViewerEdits, isChannelClosed]);

    // =============================================================================
    // CLOSE CHANNEL PERMANENTLY (HOST ONLY)
    // =============================================================================

    const closeChannelPermanently = useCallback(async (): Promise<void> => {
        if (!channelCode || !isHost) {
            console.warn('Cannot close channel: not host or no channel code');
            return;
        }

        // Close in DB (sets is_closed = true, is_active = false)
        await closePresenterChannelServerSide(channelCode);

        // Clear persisted channel so modal won't offer reconnect to a closed session
        clearChannelFromLocal();

        setIsChannelClosed(true);

        // Broadcast the closed event
        if (channelRef.current) {
            channelRef.current.send({
                type: 'broadcast',
                event: 'channel_closed',
                payload: { reason: 'host_ended' },
            });
        }

        // Then leave the channel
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
            if (channelRef.current) {
                channelRef.current.unsubscribe().catch(() => {});
                channelRef.current = null;
            }
            // Clear grace period timer on unmount
            if (gracePeriodTimerRef.current) {
                clearTimeout(gracePeriodTimerRef.current);
                gracePeriodTimerRef.current = null;
            }
            if (checkpointIntervalRef.current) {
                clearInterval(checkpointIntervalRef.current);
                checkpointIntervalRef.current = null;
            }
            if (hostHeartbeatIntervalRef.current) {
                clearInterval(hostHeartbeatIntervalRef.current);
                hostHeartbeatIntervalRef.current = null;
            }
            if (hostAbsenceCheckIntervalRef.current) {
                clearInterval(hostAbsenceCheckIntervalRef.current);
                hostAbsenceCheckIntervalRef.current = null;
            }
            // Clear disconnect timer on unmount (legacy)
            if (disconnectTimerRef.current) {
                clearTimeout(disconnectTimerRef.current);
                disconnectTimerRef.current = null;
            }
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

        // Sync state
        syncState,

        // Channel management
        createChannel,
        joinChannel,
        leaveChannel,
        closeChannelPermanently,

        // Channel persistence (for reconnection after page refresh)
        validatePersistedChannel,
        reconnectToChannel,
        clearPersistedChannel,
        loadPersistedChannelCode: loadChannelFromLocal,

        // Password management
        setChannelPassword,
        verifyPassword,
        generatePassword: generateSecurePassword,

        // Broadcast functions (host)
        broadcastState,
        broadcastPresentationPaused,
        broadcastCamera,
        broadcastTempShapes,
        broadcastPointer,
        broadcastSettings,
        broadcastDeltas,
        broadcastPollStart,
        broadcastPollClose,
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
