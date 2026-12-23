/**
 * Presenter Settings Persistence Utilities
 *
 * Handles saving and loading presenter settings to localStorage (guests)
 * and optionally to cloud storage (logged-in users).
 */

import type {
    PresenterSettings,
    PresenterViewSettings,
    PointerSettings,
    AnnotationSettings,
    TeamSettings,
    ResultsDisplaySettings,
    ChatSettings,
    CursorSettings,
    LivePresenceVisibility,
    LocationSettings,
    ViewerPermissions,
    AIActivityLogEntry,
    AIControlSettings,
} from '../types';
import { DEFAULT_PRESENTER_SETTINGS } from '../constants';
import { safeLocalStorage } from './browserGuards';
import { normalizePresenterChannelCode } from './presenterChannelCode';

// Storage key for localStorage
const STORAGE_KEY = 'ihl_presenter_settings';
const SETTINGS_VERSION = '1.0';

// Serialized settings format with version for future migrations
interface SerializedPresenterSettings {
    version: string;
    settings: PresenterSettings;
    updatedAt: string;
}

const LIVE_PRESENCE_VISIBILITIES = new Set<LivePresenceVisibility>([
    'presenter_only',
    'team',
    'team_and_presenter',
    'everyone',
    'everyone_except_presenter',
]);

export function normalizeLivePresenceVisibility(
    value: unknown,
    fallback: LivePresenceVisibility
): LivePresenceVisibility {
    if (typeof value !== 'string') return fallback;
    if (LIVE_PRESENCE_VISIBILITIES.has(value as LivePresenceVisibility)) {
        return value as LivePresenceVisibility;
    }

    if (value === 'all') return 'everyone';
    if (value === 'team') return 'team';
    if (value === 'none') return 'presenter_only';
    return fallback;
}

function clampLivePresenceRenderLimit(value: unknown, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value)
        ? Math.max(10, Math.min(250, Math.floor(value)))
        : fallback;
}

/**
 * Validate and provide defaults for PresenterViewSettings
 */
function deserializeViewSettings(data: unknown): PresenterViewSettings {
    const settings = data as Partial<PresenterViewSettings> | null | undefined;
    const defaults = DEFAULT_PRESENTER_SETTINGS.viewSettings;
    if (!settings) return defaults;

    return {
        showToolbar: settings.showToolbar ?? defaults.showToolbar,
        showTimeline: settings.showTimeline ?? defaults.showTimeline,
        showInfoPanel: settings.showInfoPanel ?? defaults.showInfoPanel,
        showIHLAdvisor: settings.showIHLAdvisor ?? defaults.showIHLAdvisor,
        audienceAIAdvisorMode: settings.audienceAIAdvisorMode
            ?? (settings.showIHLAdvisor ? 'INTERACTIVE' : defaults.audienceAIAdvisorMode),
        showTopBar: settings.showTopBar ?? defaults.showTopBar,
        showMapControls: settings.showMapControls ?? defaults.showMapControls,
        showMapLayerControls: settings.showMapLayerControls ?? defaults.showMapLayerControls,
        showLegend: settings.showLegend ?? defaults.showLegend,
        syncViewerCamera: settings.syncViewerCamera ?? defaults.syncViewerCamera,
        showAudienceTools: settings.showAudienceTools ?? defaults.showAudienceTools,
    };
}

/**
 * Validate and provide defaults for PointerSettings
 */
function deserializePointerSettings(data: unknown): PointerSettings {
    const settings = data as Partial<PointerSettings> | null | undefined;
    const defaults = DEFAULT_PRESENTER_SETTINGS.pointerSettings;
    if (!settings) return defaults;

    return {
        enabled: settings.enabled ?? defaults.enabled,
        style: settings.style ?? defaults.style,
        color: settings.color ?? defaults.color,
        size: settings.size ?? defaults.size,
    };
}

/**
 * Validate and provide defaults for AnnotationSettings
 */
function deserializeAnnotationSettings(data: unknown): AnnotationSettings {
    const settings = data as Partial<AnnotationSettings> | null | undefined;
    const defaults = DEFAULT_PRESENTER_SETTINGS.annotationSettings;
    if (!settings) return defaults;

    return {
        enabled: settings.enabled ?? defaults.enabled,
        requireName: settings.requireName ?? defaults.requireName,
        defaultVisibility: settings.defaultVisibility ?? defaults.defaultVisibility,
        allowedTypes: settings.allowedTypes ?? defaults.allowedTypes,
        maxPerViewer: settings.maxPerViewer ?? defaults.maxPerViewer,
        autoExpireSeconds: settings.autoExpireSeconds ?? defaults.autoExpireSeconds,
        showNotifications: settings.showNotifications ?? defaults.showNotifications,
        answerPermission: settings.answerPermission ?? defaults.answerPermission,
    };
}

/**
 * Validate and provide defaults for TeamSettings
 */
function deserializeTeamSettings(data: unknown): TeamSettings {
    const settings = data as Partial<TeamSettings> | null | undefined;
    const defaults = DEFAULT_PRESENTER_SETTINGS.teamSettings;
    if (!settings) return defaults;

    return {
        enabled: settings.enabled ?? defaults.enabled,
        teams: Array.isArray(settings.teams) ? settings.teams : defaults.teams,
        autoAssign: settings.autoAssign ?? defaults.autoAssign,
        allowTeamSwitch: settings.allowTeamSwitch ?? defaults.allowTeamSwitch,
        viewerListVisibility: settings.viewerListVisibility ?? defaults.viewerListVisibility,
    };
}

/**
 * Validate and provide defaults for ResultsDisplaySettings
 */
function deserializeResultsSettings(data: unknown): ResultsDisplaySettings {
    const settings = data as Partial<ResultsDisplaySettings> | null | undefined;
    const defaults = DEFAULT_PRESENTER_SETTINGS.resultsSettings;
    if (!settings) return defaults;

    return {
        mode: settings.mode ?? defaults.mode,
        individualDisplay: settings.individualDisplay ?? defaults.individualDisplay,
        showLeaderboard: settings.showLeaderboard ?? defaults.showLeaderboard,
        showCorrectAnswer: settings.showCorrectAnswer ?? defaults.showCorrectAnswer,
    };
}

/**
 * Validate and provide defaults for ChatSettings
 */
function deserializeChatSettings(data: unknown): ChatSettings {
    const settings = data as Partial<ChatSettings> | null | undefined;
    const defaults = DEFAULT_PRESENTER_SETTINGS.chatSettings;
    if (!settings) return defaults;

    return {
        enabled: settings.enabled ?? defaults.enabled,
        maxMessagesPerViewer: settings.maxMessagesPerViewer ?? defaults.maxMessagesPerViewer,
        autoExpireSeconds: settings.autoExpireSeconds ?? defaults.autoExpireSeconds,
        defaultVisibility: settings.defaultVisibility ?? defaults.defaultVisibility,
    };
}

/**
 * Validate and provide defaults for CursorSettings
 */
function deserializeCursorSettings(data: unknown): CursorSettings {
    const settings = data as Partial<CursorSettings> | null | undefined;
    const defaults = DEFAULT_PRESENTER_SETTINGS.cursorSettings;
    if (!settings) return defaults;
    const legacyHidden = (settings as { cursorVisibility?: unknown }).cursorVisibility === 'none';

    return {
        showCursors: legacyHidden ? false : settings.showCursors ?? defaults.showCursors,
        cursorVisibility: normalizeLivePresenceVisibility(settings.cursorVisibility, defaults.cursorVisibility),
        showCursorNames: settings.showCursorNames ?? defaults.showCursorNames,
        maxVisibleCursors: clampLivePresenceRenderLimit(settings.maxVisibleCursors, defaults.maxVisibleCursors),
    };
}

/**
 * Validate and provide defaults for LocationSettings
 */
function deserializeLocationSettings(data: unknown): LocationSettings {
    const settings = data as Partial<LocationSettings> | null | undefined;
    const defaults = DEFAULT_PRESENTER_SETTINGS.locationSettings;
    if (!settings) return defaults;

    const staleAfterMs = typeof settings.staleAfterMs === 'number' && Number.isFinite(settings.staleAfterMs)
        ? Math.max(5000, Math.min(120000, Math.floor(settings.staleAfterMs)))
        : defaults.staleAfterMs;

    return {
        enabled: settings.enabled ?? defaults.enabled,
        requestActive: settings.requestActive ?? defaults.requestActive,
        requestId: typeof settings.requestId === 'string' && settings.requestId.length > 0 ? settings.requestId : null,
        locationVisibility: normalizeLivePresenceVisibility(settings.locationVisibility, defaults.locationVisibility),
        showLocationNames: settings.showLocationNames ?? defaults.showLocationNames,
        showAccuracyRadius: settings.showAccuracyRadius ?? defaults.showAccuracyRadius,
        staleAfterMs,
        maxVisibleLocations: clampLivePresenceRenderLimit(settings.maxVisibleLocations, defaults.maxVisibleLocations),
    };
}

/**
 * Validate and provide defaults for ViewerPermissions
 */
function deserializeViewerPermissions(data: unknown): ViewerPermissions {
    const settings = data as Partial<ViewerPermissions> | null | undefined;
    const defaults = DEFAULT_PRESENTER_SETTINGS.viewerPermissions;
    if (!settings) return defaults;

    return {
        canPlaceUnits: settings.canPlaceUnits ?? defaults.canPlaceUnits,
        canDrawArrows: settings.canDrawArrows ?? defaults.canDrawArrows,
        canAddZones: settings.canAddZones ?? defaults.canAddZones,
        canMeasure: settings.canMeasure ?? defaults.canMeasure,
        canAddAnnotations: settings.canAddAnnotations ?? defaults.canAddAnnotations,
        canChangeView: settings.canChangeView ?? defaults.canChangeView,
    };
}

function deserializeAIControlSettings(data: unknown): AIControlSettings {
    const settings = data as Partial<AIControlSettings> | null | undefined;
    const defaults = DEFAULT_PRESENTER_SETTINGS.aiControlSettings;
    if (!settings) return defaults;

    const permissionMode = settings.permissionMode;
    const teacherPersona = settings.teacherPersona;
    const learnerAccessMode = settings.learnerAccessMode;

    return {
        permissionMode: permissionMode === 'PREVIEW_FIRST'
            || permissionMode === 'ASK_FOR_RISKY_ACTIONS'
            || permissionMode === 'AUTO_APPLY_TRUSTED'
            || permissionMode === 'OBSERVE_ONLY'
            ? permissionMode
            : defaults.permissionMode,
        teacherPersona: teacherPersona === 'FRIENDLY_INSTRUCTOR'
            || teacherPersona === 'STRICT_LEGAL_INSTRUCTOR'
            || teacherPersona === 'OPPOSING_FORCE_REVIEWER'
            || teacherPersona === 'CIVILIAN_PROTECTION_OBSERVER'
            || teacherPersona === 'ADVERSARIAL_EXAMINER'
            ? teacherPersona
            : defaults.teacherPersona,
        learnerAccessMode: learnerAccessMode === 'HIDDEN'
            || learnerAccessMode === 'FRIENDLY_HELP'
            || learnerAccessMode === 'SOCRATIC_HINTS'
            || learnerAccessMode === 'ADVERSARIAL_CHALLENGE'
            || learnerAccessMode === 'FULL_ACCESS'
            ? learnerAccessMode
            : defaults.learnerAccessMode,
        showLearnerActivityLog: settings.showLearnerActivityLog ?? defaults.showLearnerActivityLog,
    };
}

function deserializeAIActivityLog(data: unknown): AIActivityLogEntry[] {
    if (!Array.isArray(data)) return [];
    // Retention: AI activity entries expire after 24 hours, so drop stale
    // entries when restoring persisted settings.
    const expiryCutoff = Date.now() - 24 * 60 * 60 * 1000;
    return data
        .filter((entry): entry is AIActivityLogEntry => Boolean(
            entry
            && typeof entry === 'object'
            && typeof (entry as Partial<AIActivityLogEntry>).id === 'string'
            && typeof (entry as Partial<AIActivityLogEntry>).timestamp === 'string'
            && typeof (entry as Partial<AIActivityLogEntry>).summary === 'string'
        ))
        .filter((entry) => {
            const time = Date.parse(entry.timestamp);
            return Number.isFinite(time) && time >= expiryCutoff;
        })
        .slice(0, 200);
}

/**
 * Deserialize and validate PresenterSettings from unknown data
 * Returns defaults for any missing or invalid fields
 */
export function deserializePresenterSettings(data: unknown): PresenterSettings {
    const settings = data as Partial<PresenterSettings> | null | undefined;
    if (!settings) return DEFAULT_PRESENTER_SETTINGS;

    return {
        viewSettings: deserializeViewSettings(settings.viewSettings),
        pointerSettings: deserializePointerSettings(settings.pointerSettings),
        annotationSettings: deserializeAnnotationSettings(settings.annotationSettings),
        teamSettings: deserializeTeamSettings(settings.teamSettings),
        resultsSettings: deserializeResultsSettings(settings.resultsSettings),
        chatSettings: deserializeChatSettings(settings.chatSettings),
        cursorSettings: deserializeCursorSettings(settings.cursorSettings),
        locationSettings: deserializeLocationSettings(settings.locationSettings),
        viewerPermissions: deserializeViewerPermissions(settings.viewerPermissions),
        aiControlSettings: deserializeAIControlSettings(settings.aiControlSettings),
        aiActivityLog: deserializeAIActivityLog(settings.aiActivityLog),
        // Poll management
        polls: Array.isArray(settings.polls) ? settings.polls : [],
        activePollId: typeof settings.activePollId === 'string' ? settings.activePollId : null,
    };
}

/**
 * Serialize PresenterSettings for storage
 */
export function serializePresenterSettings(settings: PresenterSettings): SerializedPresenterSettings {
    return {
        version: SETTINGS_VERSION,
        settings: { ...settings },
        updatedAt: new Date().toISOString(),
    };
}

/**
 * Save presenter settings to localStorage
 */
export function savePresenterSettingsToLocal(settings: PresenterSettings): void {
    const serialized = serializePresenterSettings(settings);
    safeLocalStorage.setJSON(STORAGE_KEY, serialized);
}

/**
 * Load presenter settings from localStorage
 * Returns null if no settings are stored
 */
export function loadPresenterSettingsFromLocal(): PresenterSettings | null {
    const data = safeLocalStorage.getJSON<SerializedPresenterSettings | null>(STORAGE_KEY, null);
    if (!data || !data.settings) return null;

    // Validate and return with defaults for any missing fields
    return deserializePresenterSettings(data.settings);
}

// =============================================================================
// Channel Code Persistence
// =============================================================================

// Storage key for channel persistence (separate from settings)
const CHANNEL_STORAGE_KEY = 'ihl_presenter_channel';
const CHANNEL_EXPIRY_DAYS = 7;

/**
 * Persisted channel data structure
 */
interface PersistedChannel {
    channelCode: string;
    userId: string;
    createdAt: string;
    expiresAt: string;
}

/**
 * Save channel code to localStorage with 7-day expiry
 */
export function saveChannelToLocal(channelCode: string, userId: string): void {
    const normalizedChannelCode = normalizePresenterChannelCode(channelCode);
    if (!normalizedChannelCode) return;

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + CHANNEL_EXPIRY_DAYS);

    const data: PersistedChannel = {
        channelCode: normalizedChannelCode,
        userId,
        createdAt: new Date().toISOString(),
        expiresAt: expiresAt.toISOString(),
    };
    safeLocalStorage.setJSON(CHANNEL_STORAGE_KEY, data);
}

/**
 * Load channel code from localStorage
 * Returns null if no channel exists, user doesn't match, or channel is expired
 */
export function loadChannelFromLocal(userId: string): string | null {
    const data = safeLocalStorage.getJSON<PersistedChannel | null>(CHANNEL_STORAGE_KEY, null);
    if (!data) return null;

    // Check user match
    if (data.userId !== userId) return null;

    // Check expiry
    if (new Date(data.expiresAt) < new Date()) {
        clearChannelFromLocal();
        return null;
    }

    const normalizedChannelCode = normalizePresenterChannelCode(data.channelCode);
    if (!normalizedChannelCode) {
        clearChannelFromLocal();
        return null;
    }

    return normalizedChannelCode;
}

/**
 * Clear channel code from localStorage
 */
export function clearChannelFromLocal(): void {
    safeLocalStorage.removeItem(CHANNEL_STORAGE_KEY);
}

/**
 * Update channel expiry to extend by another 7 days (activity tracking)
 */
export function updateChannelExpiry(): void {
    const data = safeLocalStorage.getJSON<PersistedChannel | null>(CHANNEL_STORAGE_KEY, null);
    if (!data) return;

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + CHANNEL_EXPIRY_DAYS);
    data.expiresAt = expiresAt.toISOString();
    safeLocalStorage.setJSON(CHANNEL_STORAGE_KEY, data);
}
