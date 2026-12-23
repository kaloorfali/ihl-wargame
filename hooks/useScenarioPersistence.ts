import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AILiveSessionAction, CloudSaveSlotSummary, FactionDefinition, McpEditLogEntry, PresenterSettings, ScenarioTimeline, Slide, UnitDefinition } from '../types';
import { useCloudAutosave } from './useCloudAutosave';
import {
    buildUniqueCloudSaveSlotName,
    createCloudSaveSlot as createCloudSaveSlotRpc,
    deleteCloudSaveSlot as deleteCloudSaveSlotRpc,
    getCloudSaveSlot,
    listCloudSaveSlots,
    markCloudSaveSlotLoaded,
    renameCloudSaveSlot as renameCloudSaveSlotRpc,
    updateCloudSaveSlot as updateCloudSaveSlotRpc,
} from '../services/cloudSaveService';
import {
    createCurrentScenarioFile,
    parseAndMigrateScenario,
} from '../services/scenario/schema';
import { stableSerialize } from '../utils/stableSerialize';
import { safeConfirm, safeLocalStorage } from '../utils/browserGuards';
import { isSupabasePoolBackoffActive, SUPABASE_POOL_SATURATED_MESSAGE } from '../utils/supabasePoolHealth';
import { supabase } from '../lib/supabase';

interface UseScenarioPersistenceOptions {
    userId?: string | null;
    isGuest?: boolean;
    isStartupSelectionPending?: boolean;
    scenarioName: string;
    setScenarioName: (name: string) => void;
    slides: Slide[];
    scenarioTimeline: ScenarioTimeline;
    unitDefinitions: UnitDefinition[];
    factions: FactionDefinition[];
    mcpEditLog?: McpEditLogEntry[];
    getCurrentSettings: () => unknown;
    leftOpen: boolean;
    rightOpen: boolean;
    bottomOpen: boolean;
    presenterSettings: PresenterSettings;
    addToast: (input: { message: string; type: 'success' | 'error' | 'warning' | 'info' }) => void;
    applyScenarioData: (data: ReturnType<typeof parseAndMigrateScenario>, source?: 'saved' | 'imported') => void;
    onMcpLiveSessionAction?: (action: AILiveSessionAction) => void;
}

type CloudActionType = 'create' | 'save' | 'load' | 'rename' | 'delete' | null;
interface RefreshCloudSaveSlotsOptions {
    showErrorToast?: boolean;
}

const AUTOSAVE_PREF_KEY = 'ihl_cloud_autosave_enabled';
const GUEST_SCENARIO_STORAGE_KEY = 'ihl_guest_scenario_v1';
const GUEST_AUTOSAVE_DEBOUNCE_MS = 2500;
// localStorage quota is ~5MB in most browsers; leave headroom for other keys.
const MAX_GUEST_SCENARIO_BYTES = 4 * 1024 * 1024;
const PROJECT_NAME_SYNC_DEBOUNCE_MS = 800;
// Timeline playback updates clock.currentTime many times per second; serializing
// the full scenario payload on each tick is wasteful, so throttle that input.
const TIMELINE_SERIALIZE_THROTTLE_MS = 500;

function useThrottledValue<T>(value: T, delayMs: number): T {
    const [throttled, setThrottled] = useState(value);
    const lastUpdateRef = useRef(0);

    useEffect(() => {
        if (throttled === value) return undefined;
        const elapsed = Date.now() - lastUpdateRef.current;
        const waitMs = Math.max(0, delayMs - elapsed);
        const timer = setTimeout(() => {
            lastUpdateRef.current = Date.now();
            setThrottled(value);
        }, waitMs);
        return () => clearTimeout(timer);
    }, [delayMs, throttled, value]);

    return throttled;
}
const LEGACY_ENVIRONMENT_DEFAULTS = {
    time: '1200',
    weather: 'CLEAR',
    visibility: 'GOOD',
    civilianPattern: 'NORMAL',
};
const LEGACY_VISIBILITY_ORDER = ['EXCELLENT', 'GOOD', 'MODERATE', 'POOR', 'VERY_POOR'] as const;

function extractFirstValidationIssue(message: string): string | null {
    const lines = message.split('\n').map(line => line.trim());
    const issueLine = lines.find(line => /^-|^[^\w\s]/.test(line));
    if (!issueLine) return null;
    return issueLine.replace(/^-|^[^\w\s]+\s*/, '').trim();
}
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isScenarioStateLike(value: unknown): value is Record<string, unknown> {
    if (!isRecord(value)) return false;
    return Array.isArray(value.units)
        || Array.isArray(value.arrows)
        || Array.isArray(value.rulers);
}

function isScenarioContainerLike(value: unknown): value is Record<string, unknown> {
    if (!isRecord(value)) return false;
    return Array.isArray(value.slides)
        || Array.isArray((value as { phases?: unknown }).phases);
}

function normalizeLegacyVisibility(rawVisibility: unknown): string {
    if (typeof rawVisibility === 'string') {
        const trimmed = rawVisibility.trim().toUpperCase();
        if ((LEGACY_VISIBILITY_ORDER as readonly string[]).includes(trimmed)) {
            return trimmed;
        }

        const numeric = Number(trimmed);
        if (Number.isFinite(numeric)) {
            rawVisibility = numeric;
        } else if (trimmed.length > 0) {
            // Keep unknown but valid legacy strings to avoid destructive coercion.
            return trimmed;
        }
    }

    if (typeof rawVisibility === 'number' && Number.isFinite(rawVisibility)) {
        if (rawVisibility >= 10000) return 'EXCELLENT';
        if (rawVisibility >= 5000) return 'GOOD';
        if (rawVisibility >= 2000) return 'MODERATE';
        if (rawVisibility >= 500) return 'POOR';
        return 'VERY_POOR';
    }

    return LEGACY_ENVIRONMENT_DEFAULTS.visibility;
}

function normalizeLegacyEnvironment(environment: unknown): Record<string, unknown> {
    const source = isRecord(environment) ? environment : {};

    const rawTime = source.time;
    let normalizedTime = LEGACY_ENVIRONMENT_DEFAULTS.time;
    if (typeof rawTime === 'string' && rawTime.trim()) {
        normalizedTime = rawTime;
    } else if (typeof rawTime === 'number' && Number.isFinite(rawTime)) {
        normalizedTime = Math.max(0, Math.floor(rawTime)).toString().padStart(4, '0').slice(-4);
    }

    const rawWeather = typeof source.weather === 'string' ? source.weather.toUpperCase() : source.weather;
    const normalizedWeather = rawWeather === 'CLOUDY'
        ? 'OVERCAST'
        : rawWeather === 'SANDSTORM'
            ? 'STORM'
            : (typeof source.weather === 'string' && source.weather.trim()
                ? source.weather
                : LEGACY_ENVIRONMENT_DEFAULTS.weather);

    const rawPattern = typeof source.civilianPattern === 'string' ? source.civilianPattern.trim() : '';
    const normalizedPattern = rawPattern.length > 0 ? rawPattern : LEGACY_ENVIRONMENT_DEFAULTS.civilianPattern;

    return {
        ...source,
        time: normalizedTime,
        weather: normalizedWeather,
        visibility: normalizeLegacyVisibility(source.visibility),
        civilianPattern: normalizedPattern,
    };
}

function getNestedStateCandidate(input: Record<string, unknown>): unknown {
    if ('state' in input) return input.state;
    if ('statePayload' in input) return input.statePayload;
    if ('state_payload' in input) return input.state_payload;
    if ('scenarioState' in input) return input.scenarioState;
    if ('scenario_state' in input) return input.scenario_state;
    if ('scenarioData' in input) return input.scenarioData;
    if ('scenario_data' in input) return input.scenario_data;
    return undefined;
}

function normalizeLegacyState(value: unknown): Record<string, unknown> | null {
    if (!isScenarioStateLike(value)) return null;
    const state = value as Record<string, unknown>;
    return {
        ...state,
        units: Array.isArray(state.units) ? state.units : [],
        arrows: Array.isArray(state.arrows) ? state.arrows : [],
        rulers: Array.isArray(state.rulers) ? state.rulers : [],
        annotations: Array.isArray(state.annotations) ? state.annotations : [],
        drawings: Array.isArray(state.drawings) ? state.drawings : [],
        mapImages: Array.isArray(state.mapImages) ? state.mapImages : [],
        zones: Array.isArray(state.zones) ? state.zones : [],
        buildingClassifications: Array.isArray(state.buildingClassifications) ? state.buildingClassifications : [],
        environment: normalizeLegacyEnvironment(state.environment),
    };
}

function normalizeSlideLike(slide: unknown, index: number): unknown {
    if (!isRecord(slide)) return slide;
    const stateCandidate = getNestedStateCandidate(slide);
    const normalizedState = normalizeLegacyState(stateCandidate);
    if (normalizedState) {
        return {
            ...slide,
            id: typeof slide.id === 'string' ? slide.id : `cloud-save-legacy-slide-${index + 1}`,
            state: normalizedState,
        };
    }

    const slideAsState = normalizeLegacyState(slide);
    if (slideAsState) {
        return {
            id: `cloud-save-legacy-slide-${index + 1}`,
            state: slideAsState,
        };
    }

    return slide;
}

function buildScenarioFromLegacyState(
    container: Record<string, unknown>,
    state: Record<string, unknown>
): Record<string, unknown> {
    return {
        scenarioName: typeof container.scenarioName === 'string' ? container.scenarioName : 'Cloud Save',
        version: typeof container.version === 'string' ? container.version : '2.0',
        slides: [{
            id: 'cloud-save-legacy-slide',
            state,
        }],
        settings: isRecord(container.settings) ? container.settings : {},
        viewSettings: isRecord(container.viewSettings) ? container.viewSettings : {},
        presenterSettings: isRecord(container.presenterSettings) ? container.presenterSettings : {},
        factions: Array.isArray(container.factions) ? container.factions : [],
        unitDefinitions: Array.isArray(container.unitDefinitions) ? container.unitDefinitions : [],
    };
}

function normalizeLegacyScenarioShape(candidate: unknown): unknown {
    if (!isRecord(candidate)) return candidate;

    const phases = (candidate as { phases?: unknown }).phases;
    const sourceSlides = Array.isArray(candidate.slides)
        ? candidate.slides
        : (Array.isArray(phases) ? phases : null);

    if (sourceSlides) {
        const normalizedSlides = sourceSlides.map((slide, index) => normalizeSlideLike(slide, index));

        return {
            ...candidate,
            slides: normalizedSlides,
        };
    }

    const normalizedNestedState = normalizeLegacyState(getNestedStateCandidate(candidate));
    if (normalizedNestedState) {
        return buildScenarioFromLegacyState(candidate, normalizedNestedState);
    }

    const normalizedDirectState = normalizeLegacyState(candidate);
    if (normalizedDirectState) {
        return buildScenarioFromLegacyState(candidate, normalizedDirectState);
    }

    return candidate;
}

export function normalizeCloudSlotPayload(payload: unknown): unknown {
    const seen = new Set<unknown>();
    const unwrapKeys = [
        'payload',
        'file',
        'scenario',
        'data',
        'scenarioData',
        'scenario_data',
        'snapshot',
        'snapshotData',
        'snapshot_data',
        'snapshotState',
        'snapshot_state',
        'content',
        'value',
        'document',
        'json',
        'statePayload',
        'state_payload',
        'stateData',
        'state_data',
        'scenarioState',
        'scenario_state',
        'snapshotPayload',
        'snapshot_payload',
        'scenarioPayload',
        'scenario_payload',
    ];

    const looksLoadable = (value: unknown): boolean => {
        if (!isRecord(value)) return false;
        return isScenarioContainerLike(value)
            || isScenarioStateLike(value)
            || isScenarioStateLike(getNestedStateCandidate(value));
    };

    const unwrap = (input: unknown, depth: number): unknown => {
        if (depth > 12) {
            return normalizeLegacyScenarioShape(input);
        }

        if (typeof input === 'string') {
            try {
                return unwrap(JSON.parse(input), depth + 1);
            } catch {
                return input;
            }
        }

        if (Array.isArray(input)) {
            if (input.length === 1) {
                return unwrap(input[0], depth + 1);
            }
            for (const item of input) {
                const candidate = unwrap(item, depth + 1);
                if (looksLoadable(candidate)) {
                    return normalizeLegacyScenarioShape(candidate);
                }
            }
            return normalizeLegacyScenarioShape(input);
        }

        if (!isRecord(input)) {
            return normalizeLegacyScenarioShape(input);
        }

        if (seen.has(input)) {
            return normalizeLegacyScenarioShape(input);
        }
        seen.add(input);

        if (looksLoadable(input)) {
            return normalizeLegacyScenarioShape(input);
        }

        for (const key of unwrapKeys) {
            if (!(key in input)) continue;
            const candidate = unwrap(input[key], depth + 1);
            if (looksLoadable(candidate)) {
                return normalizeLegacyScenarioShape(candidate);
            }
        }

        for (const value of Object.values(input)) {
            const candidate = unwrap(value, depth + 1);
            if (looksLoadable(candidate)) {
                return normalizeLegacyScenarioShape(candidate);
            }
        }

        const keys = Object.keys(input);
        if (keys.length === 1) {
            const candidate = unwrap(input[keys[0]], depth + 1);
            if (looksLoadable(candidate)) {
                return normalizeLegacyScenarioShape(candidate);
            }
        }

        return normalizeLegacyScenarioShape(input);
    };

    const normalized = unwrap(payload, 0);
    if (looksLoadable(normalized)) {
        return normalizeLegacyScenarioShape(normalized);
    }

    return normalized;
}

function sortCloudSaveSlots(slots: CloudSaveSlotSummary[]): CloudSaveSlotSummary[] {
    return [...slots].sort((a, b) => {
        const aTime = new Date(a.updatedAt).getTime();
        const bTime = new Date(b.updatedAt).getTime();
        return bTime - aTime;
    });
}
export function useScenarioPersistence({
    userId,
    isStartupSelectionPending = false,
    isGuest = false,
    scenarioName,
    setScenarioName,
    slides,
    scenarioTimeline,
    unitDefinitions,
    factions,
    mcpEditLog = [],
    getCurrentSettings,
    leftOpen,
    rightOpen,
    bottomOpen,
    presenterSettings,
    addToast,
    applyScenarioData,
    onMcpLiveSessionAction,
}: UseScenarioPersistenceOptions) {
    const activeSlotStorageKey = userId ? `ihl_active_cloud_slot_${userId}` : null;
    const [isCloudSavesModalOpen, setIsCloudSavesModalOpen] = useState(false);
    const [cloudSaveSlots, setCloudSaveSlots] = useState<CloudSaveSlotSummary[]>([]);
    const [isCloudSaveSlotsLoading, setIsCloudSaveSlotsLoading] = useState(false);
    const [cloudSaveSlotsError, setCloudSaveSlotsError] = useState<string | null>(null);
    const [activeCloudSaveSlotId, setActiveCloudSaveSlotId] = useState<string | null>(() => {
        if (!activeSlotStorageKey || typeof window === 'undefined') return null;
        return safeLocalStorage.getItem(activeSlotStorageKey);
    });
    const [cloudActionType, setCloudActionType] = useState<CloudActionType>(null);
    const [cloudActionSlotId, setCloudActionSlotId] = useState<string | null>(null);
    const autoRenameTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastAutoRenameKeyRef = useRef<string | null>(null);
    const activeSlotStorageHydratedKeyRef = useRef<string | null>(null);
    const [hasRequestedCloudSaveSlots, setHasRequestedCloudSaveSlots] = useState(false);
    const [autosaveEnabled, setAutosaveEnabled] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        const stored = safeLocalStorage.getItem(AUTOSAVE_PREF_KEY);
        return stored === '1';
    });
    const [hasLoadedCloudSlots, setHasLoadedCloudSlots] = useState(false);

    const throttledScenarioTimeline = useThrottledValue(scenarioTimeline, TIMELINE_SERIALIZE_THROTTLE_MS);

    const scenarioPayload = useMemo(() => createCurrentScenarioFile({
        scenarioName,
        slides,
        scenarioTimeline: throttledScenarioTimeline,
        factions,
        unitDefinitions,
        mcpEditLog,
        settings: getCurrentSettings(),
        viewSettings: {
            leftPanelOpen: leftOpen,
            rightPanelOpen: rightOpen,
            bottomPanelOpen: bottomOpen,
        },
        presenterSettings,
    }), [
        scenarioName,
        slides,
        throttledScenarioTimeline,
        factions,
        unitDefinitions,
        mcpEditLog,
        getCurrentSettings,
        leftOpen,
        rightOpen,
        bottomOpen,
        presenterSettings,
    ]);

    const scenarioSignature = useMemo(() => stableSerialize(scenarioPayload), [scenarioPayload]);
    const scenarioSignatureRef = useRef(scenarioSignature);
    scenarioSignatureRef.current = scenarioSignature;
    const baselineAlignmentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const previousUserIdRef = useRef(userId);

    const [cloudBaselineSignature, setCloudBaselineSignature] = useState(scenarioSignature);

    const scheduleCloudBaselineAlignment = useCallback(() => {
        if (baselineAlignmentTimerRef.current) {
            clearTimeout(baselineAlignmentTimerRef.current);
        }
        baselineAlignmentTimerRef.current = setTimeout(() => {
            baselineAlignmentTimerRef.current = null;
            setCloudBaselineSignature(scenarioSignatureRef.current);
        }, 0);
    }, []);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            safeLocalStorage.setItem(AUTOSAVE_PREF_KEY, autosaveEnabled ? '1' : '0');
        }
    }, [autosaveEnabled]);

    useEffect(() => {
        if (!activeSlotStorageKey || typeof window === 'undefined') return;
        const stored = safeLocalStorage.getItem(activeSlotStorageKey);
        activeSlotStorageHydratedKeyRef.current = activeSlotStorageKey;
        setActiveCloudSaveSlotId(stored || null);
    }, [activeSlotStorageKey]);

    useEffect(() => {
        if (!activeSlotStorageKey || typeof window === 'undefined') return;
        if (activeSlotStorageHydratedKeyRef.current !== activeSlotStorageKey) return;
        if (activeCloudSaveSlotId) {
            safeLocalStorage.setItem(activeSlotStorageKey, activeCloudSaveSlotId);
        } else {
            safeLocalStorage.removeItem(activeSlotStorageKey);
        }
    }, [activeSlotStorageKey, activeCloudSaveSlotId]);

    useEffect(() => {
        if (previousUserIdRef.current === userId) return;
        previousUserIdRef.current = userId;
        setCloudBaselineSignature(scenarioSignatureRef.current);
    }, [userId]);

    // --- Guest-local persistence ---------------------------------------------
    // Guests have no cloud access; their work is autosaved on this device only.
    const isGuestLocal = isGuest && !userId;
    const guestRestoreAttemptedRef = useRef(false);
    const guestSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const guestSizeWarnedRef = useRef(false);
    const scenarioPayloadRef = useRef(scenarioPayload);
    scenarioPayloadRef.current = scenarioPayload;

    const persistGuestScenario = useCallback(() => {
        if (!isGuestLocal) return;
        try {
            const serialized = JSON.stringify(scenarioPayloadRef.current);
            if (new TextEncoder().encode(serialized).length > MAX_GUEST_SCENARIO_BYTES) {
                if (!guestSizeWarnedRef.current) {
                    guestSizeWarnedRef.current = true;
                    addToast({
                        message: 'Scenario is too large for local autosave. Export it to a file to keep it.',
                        type: 'warning',
                    });
                }
                return;
            }
            safeLocalStorage.setItem(GUEST_SCENARIO_STORAGE_KEY, serialized);
        } catch (err) {
            console.warn('Guest local autosave failed:', err);
        }
    }, [isGuestLocal, addToast]);

    useEffect(() => {
        if (!isGuestLocal || guestRestoreAttemptedRef.current) return;
        guestRestoreAttemptedRef.current = true;
        const raw = safeLocalStorage.getItem(GUEST_SCENARIO_STORAGE_KEY);
        if (!raw) return;
        try {
            const data = parseAndMigrateScenario(raw);
            applyScenarioData(data, 'saved');
            addToast({ message: 'Restored your last session (saved on this device).', type: 'info' });
        } catch (err) {
            console.warn('Failed to restore local guest scenario:', err);
            safeLocalStorage.removeItem(GUEST_SCENARIO_STORAGE_KEY);
        }
    }, [isGuestLocal, applyScenarioData, addToast]);

    useEffect(() => {
        if (!isGuestLocal || !guestRestoreAttemptedRef.current) return undefined;
        if (guestSaveTimerRef.current) {
            clearTimeout(guestSaveTimerRef.current);
        }
        guestSaveTimerRef.current = setTimeout(() => {
            guestSaveTimerRef.current = null;
            persistGuestScenario();
        }, GUEST_AUTOSAVE_DEBOUNCE_MS);
        return () => {
            if (guestSaveTimerRef.current) {
                clearTimeout(guestSaveTimerRef.current);
                guestSaveTimerRef.current = null;
            }
        };
    }, [isGuestLocal, scenarioSignature, persistGuestScenario]);

    useEffect(() => {
        if (!isGuestLocal || typeof window === 'undefined') return undefined;
        const flush = () => persistGuestScenario();
        window.addEventListener('beforeunload', flush);
        return () => window.removeEventListener('beforeunload', flush);
    }, [isGuestLocal, persistGuestScenario]);

    const upsertCloudSaveSlot = useCallback((slot: CloudSaveSlotSummary) => {
        setCloudSaveSlots(previous => {
            const next = previous.filter(existing => existing.id !== slot.id);
            next.push(slot);
            return sortCloudSaveSlots(next);
        });
    }, []);

    // Get active project name for display and update preconditions.
    const activeCloudSaveSlot = useMemo(() => {
        if (!activeCloudSaveSlotId) return null;
        return cloudSaveSlots.find(slot => slot.id === activeCloudSaveSlotId) ?? null;
    }, [activeCloudSaveSlotId, cloudSaveSlots]);

    const activeProjectName = useMemo(() => {
        return activeCloudSaveSlot?.slotName || null;
    }, [activeCloudSaveSlot]);

    const cloudSaveSlotNames = useMemo(
        () => cloudSaveSlots.map(slot => slot.slotName),
        [cloudSaveSlots],
    );

    const loadCloudSaveSlotNamesForAutosave = useCallback(async (): Promise<readonly string[]> => {
        if (!userId) {
            return [];
        }

        if (hasLoadedCloudSlots || isCloudSaveSlotsLoading) {
            return cloudSaveSlots.map(slot => slot.slotName);
        }

        if (isSupabasePoolBackoffActive()) {
            return cloudSaveSlots.map(slot => slot.slotName);
        }

        setHasRequestedCloudSaveSlots(true);
        setIsCloudSaveSlotsLoading(true);
        setCloudSaveSlotsError(null);

        try {
            const slots = await listCloudSaveSlots(userId);
            const sorted = sortCloudSaveSlots(slots);
            setCloudSaveSlots(sorted);
            setHasLoadedCloudSlots(true);
            if (activeCloudSaveSlotId && !sorted.some(slot => slot.id === activeCloudSaveSlotId)) {
                setActiveCloudSaveSlotId(null);
            }
            return sorted.map(slot => slot.slotName);
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to load cloud saves.';
            setCloudSaveSlotsError(message);
            setHasLoadedCloudSlots(false);
            return cloudSaveSlots.map(slot => slot.slotName);
        } finally {
            setIsCloudSaveSlotsLoading(false);
        }
    }, [
        userId,
        hasLoadedCloudSlots,
        isCloudSaveSlotsLoading,
        cloudSaveSlots,
        activeCloudSaveSlotId,
    ]);

    const hasUnsavedCloudChanges = scenarioSignature !== cloudBaselineSignature;
    const hasUnsavedCloudChangesRef = useRef(hasUnsavedCloudChanges);
    hasUnsavedCloudChangesRef.current = hasUnsavedCloudChanges;

    const {
        saveStatus,
        lastSavedAt,
        saveError,
        triggerSave: triggerCloudSave,
    } = useCloudAutosave({
        enabled: Boolean(userId) && !isStartupSelectionPending,
        autosaveEnabled: autosaveEnabled && hasUnsavedCloudChanges,
        ownerId: userId,
        activeSlotId: activeCloudSaveSlotId,
        activeSlotUpdatedAt: activeCloudSaveSlot?.updatedAt ?? null,
        createMissingSlot: autosaveEnabled,
        slotName: scenarioName,
        existingSlotNames: cloudSaveSlotNames,
        loadExistingSlotNames: loadCloudSaveSlotNamesForAutosave,
        payload: scenarioPayload,
        debounceMs: 15000,
        onSaveSuccess: (slot) => {
            upsertCloudSaveSlot(slot);
            setHasRequestedCloudSaveSlots(true);
            setHasLoadedCloudSlots(true);
            setActiveCloudSaveSlotId(slot.id);
            setCloudBaselineSignature(scenarioSignatureRef.current);
        },
    });

    const displayedLastSavedAt = useMemo(() => {
        if (lastSavedAt) return lastSavedAt;
        if (!activeCloudSaveSlot?.updatedAt) return null;
        const parsed = new Date(activeCloudSaveSlot.updatedAt);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }, [activeCloudSaveSlot?.updatedAt, lastSavedAt]);

    const clearAutoRenameTimer = useCallback(() => {
        if (autoRenameTimerRef.current) {
            clearTimeout(autoRenameTimerRef.current);
            autoRenameTimerRef.current = null;
        }
    }, []);

    useEffect(() => {
        return () => {
            clearAutoRenameTimer();
            if (baselineAlignmentTimerRef.current) {
                clearTimeout(baselineAlignmentTimerRef.current);
                baselineAlignmentTimerRef.current = null;
            }
        };
    }, [clearAutoRenameTimer]);

    useEffect(() => {
        // Before a choice is made on the start screen, the scenario has nothing to do with the project.
        if (!userId || !activeCloudSaveSlot || isStartupSelectionPending) {
            clearAutoRenameTimer();
            return;
        }

        if (cloudActionType !== null) {
            clearAutoRenameTimer();
            return;
        }

        const rawDesiredName = scenarioName.trim();
        if (!rawDesiredName) {
            clearAutoRenameTimer();
            return;
        }

        const currentName = activeCloudSaveSlot.slotName.trim();
        if (rawDesiredName === currentName) {
            lastAutoRenameKeyRef.current = `${activeCloudSaveSlot.id}:${rawDesiredName}`;
            clearAutoRenameTimer();
            return;
        }

        const existingNames = cloudSaveSlots
            .filter(slot => slot.id !== activeCloudSaveSlot.id)
            .map(slot => slot.slotName);
        let desiredName: string;
        try {
            desiredName = buildUniqueCloudSaveSlotName(rawDesiredName, existingNames);
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to choose a unique project name.';
            addToast({ message, type: 'error' });
            clearAutoRenameTimer();
            return;
        }
        const renameKey = `${activeCloudSaveSlot.id}:${desiredName}`;
        if (lastAutoRenameKeyRef.current === renameKey) return;

        clearAutoRenameTimer();
        autoRenameTimerRef.current = setTimeout(() => {
            void renameCloudSaveSlotRpc({
                ownerId: userId,
                slotId: activeCloudSaveSlot.id,
                slotName: desiredName,
            })
                .then(slot => {
                    upsertCloudSaveSlot(slot);
                    lastAutoRenameKeyRef.current = `${slot.id}:${slot.slotName.trim()}`;
                })
                .catch(err => {
                    const message = err instanceof Error ? err.message : 'Failed to sync project name.';
                    addToast({ message, type: 'error' });
                    // Allow retry on the next relevant change.
                    lastAutoRenameKeyRef.current = null;
                });
        }, PROJECT_NAME_SYNC_DEBOUNCE_MS);
    }, [
        userId,
        isStartupSelectionPending,
        activeCloudSaveSlot,
        cloudSaveSlots,
        cloudActionType,
        scenarioName,
        upsertCloudSaveSlot,
        addToast,
        clearAutoRenameTimer,
    ]);

    // Clear active project (for new scenario)
    const clearActiveProject = useCallback(() => {
        setActiveCloudSaveSlotId(null);
        setCloudBaselineSignature('');
    }, []);

    useEffect(() => {
        if (saveError) {
            addToast({ message: saveError, type: 'error' });
        }
    }, [saveError, addToast]);

    const refreshCloudSaveSlots = useCallback(async (options: RefreshCloudSaveSlotsOptions = {}) => {
        const showErrorToast = options.showErrorToast ?? false;
        if (!userId) {
            setHasLoadedCloudSlots(true);
            setHasRequestedCloudSaveSlots(false);
            setCloudSaveSlotsError(null);
            return;
        }
        setHasRequestedCloudSaveSlots(true);
        if (isSupabasePoolBackoffActive()) {
            setIsCloudSaveSlotsLoading(false);
            setCloudSaveSlotsError(SUPABASE_POOL_SATURATED_MESSAGE);
            setHasLoadedCloudSlots(false);
            if (showErrorToast) {
                addToast({ message: SUPABASE_POOL_SATURATED_MESSAGE, type: 'error' });
            }
            return;
        }

        setIsCloudSaveSlotsLoading(true);
        setCloudSaveSlotsError(null);
        try {
            const slots = await listCloudSaveSlots(userId);
            const sorted = sortCloudSaveSlots(slots);
            setCloudSaveSlots(sorted);
            if (activeCloudSaveSlotId && !sorted.some(slot => slot.id === activeCloudSaveSlotId)) {
                setActiveCloudSaveSlotId(null);
            }
            setHasLoadedCloudSlots(true);
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to load cloud saves.';
            setCloudSaveSlotsError(message);
            setHasLoadedCloudSlots(false);
            if (showErrorToast) {
                addToast({ message, type: 'error' });
            }
        } finally {
            setIsCloudSaveSlotsLoading(false);
        }
    }, [userId, activeCloudSaveSlotId, addToast]);

    useEffect(() => {
        if (
            !userId ||
            !activeCloudSaveSlotId ||
            hasRequestedCloudSaveSlots ||
            hasLoadedCloudSlots ||
            isCloudSaveSlotsLoading
        ) {
            return;
        }

        void refreshCloudSaveSlots();
    }, [
        userId,
        activeCloudSaveSlotId,
        hasRequestedCloudSaveSlots,
        hasLoadedCloudSlots,
        isCloudSaveSlotsLoading,
        refreshCloudSaveSlots,
    ]);


    useEffect(() => {
        if (!userId) {
            setCloudSaveSlots([]);
            setActiveCloudSaveSlotId(null);
            setHasLoadedCloudSlots(false);
            setHasRequestedCloudSaveSlots(false);
            setCloudSaveSlotsError(null);
            return;
        }
        setCloudSaveSlots([]);
        setCloudSaveSlotsError(null);
        setHasLoadedCloudSlots(false);
        setHasRequestedCloudSaveSlots(false);
    }, [userId]);

    const createCloudSaveFromCurrent = useCallback(async (slotName: string) => {
        if (!userId) {
            addToast({ message: 'Sign in to use cloud saves.', type: 'warning' });
            return;
        }

        const trimmed = slotName.trim() || scenarioName.trim() || 'Operation Sandbox';

        setCloudActionType('create');
        setCloudActionSlotId(null);

        try {
            const slot = await createCloudSaveSlotRpc({
                ownerId: userId,
                slotName: trimmed,
                payload: scenarioPayload,
            });
            upsertCloudSaveSlot(slot);
            setHasRequestedCloudSaveSlots(true);
            setHasLoadedCloudSlots(true);
            setActiveCloudSaveSlotId(slot.id);
            // The project and the scenario share one name. Without this the old
            // scenario name would replace the name that was just chosen.
            setScenarioName(slot.slotName);
            scheduleCloudBaselineAlignment();
            addToast({ message: `Created cloud save "${slot.slotName}".`, type: 'success' });
        } catch (err) {
            addToast({ message: err instanceof Error ? err.message : 'Failed to create cloud save.', type: 'error' });
        } finally {
            setCloudActionType(null);
            setCloudActionSlotId(null);
        }
    }, [userId, scenarioName, setScenarioName, scenarioPayload, scheduleCloudBaselineAlignment, upsertCloudSaveSlot, addToast]);

    const saveCurrentToCloudSlot = useCallback(async (slotId: string) => {
        if (!userId) {
            addToast({ message: 'Sign in to use cloud saves.', type: 'warning' });
            return;
        }

        const targetSlot = cloudSaveSlots.find(slot => slot.id === slotId);

        setCloudActionType('save');
        setCloudActionSlotId(slotId);

        try {
            const slot = await updateCloudSaveSlotRpc({
                ownerId: userId,
                slotId,
                payload: scenarioPayload,
                expectedUpdatedAt: targetSlot?.updatedAt ?? null,
            });
            upsertCloudSaveSlot(slot);
            setHasRequestedCloudSaveSlots(true);
            setHasLoadedCloudSlots(true);
            setActiveCloudSaveSlotId(slot.id);
            setCloudBaselineSignature(scenarioSignatureRef.current);
            addToast({ message: `Saved to "${slot.slotName}".`, type: 'success' });
        } catch (err) {
            addToast({ message: err instanceof Error ? err.message : 'Cloud save failed.', type: 'error' });
        } finally {
            setCloudActionType(null);
            setCloudActionSlotId(null);
        }
    }, [userId, cloudSaveSlots, scenarioPayload, upsertCloudSaveSlot, addToast]);

    const openCloudSaves = useCallback(async () => {
        setIsCloudSavesModalOpen(true);
        if (!userId || isCloudSaveSlotsLoading) return;
        if (!hasRequestedCloudSaveSlots || cloudSaveSlotsError) {
            await refreshCloudSaveSlots({ showErrorToast: true });
        }
    }, [
        userId,
        isCloudSaveSlotsLoading,
        hasRequestedCloudSaveSlots,
        cloudSaveSlotsError,
        refreshCloudSaveSlots,
    ]);

    const loadFromCloudSlot = useCallback(async (slotId: string): Promise<boolean> => {
        if (!userId) {
            addToast({ message: 'Sign in to use cloud saves.', type: 'warning' });
            return false;
        }

        setCloudActionType('load');
        setCloudActionSlotId(slotId);

        try {
            const slot = await getCloudSaveSlot(userId, slotId);
            if (!slot) {
                addToast({ message: 'Cloud save slot not found.', type: 'warning' });
                return false;
            }

            upsertCloudSaveSlot(slot);
            setHasRequestedCloudSaveSlots(true);
            setHasLoadedCloudSlots(true);
            const normalizedPayload = normalizeCloudSlotPayload(slot.payload);
            const parsed = parseAndMigrateScenario(JSON.stringify(normalizedPayload));
            applyScenarioData({ ...parsed, scenarioName: slot.slotName }, 'saved');
            scheduleCloudBaselineAlignment();
            setActiveCloudSaveSlotId(slotId);
            setIsCloudSavesModalOpen(false);
            addToast({ message: `Loaded cloud save "${slot.slotName}".`, type: 'success' });

            // Metadata sync should not block successful scenario load.
            void markCloudSaveSlotLoaded(userId, slotId)
                .then(markedSlot => {
                    if (markedSlot) {
                        upsertCloudSaveSlot(markedSlot);
                    }
                })
                .catch(() => {
                    // Ignore non-critical load metadata failures.
                });
            return true;
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to load cloud save.';
            const cloudMessage = message.startsWith('Could not load scenario file')
                ? (() => {
                    const issue = extractFirstValidationIssue(message);
                    return issue
                        ? `Cloud save data is invalid: ${issue}`
                        : 'Cloud save data is invalid or incompatible. Save to a slot again and retry.';
                })()
                : message;
            console.error('[Cloud Save] Failed to load slot:', slotId, message);
            addToast({ message: cloudMessage, type: 'error' });
            return false;
        } finally {
            setCloudActionType(null);
            setCloudActionSlotId(null);
        }
    }, [userId, applyScenarioData, scheduleCloudBaselineAlignment, upsertCloudSaveSlot, addToast]);

    useEffect(() => {
        if (!userId || !activeCloudSaveSlotId) return;

        let cancelled = false;
        const channel = supabase.channel(`mcp-cloud:${userId}:${activeCloudSaveSlotId}`, {
            config: {
                broadcast: { self: false },
            },
        });

        channel
            .on('broadcast', { event: 'cloud_slot_updated' }, (event) => {
                if (cancelled) return;
                const payload = event.payload as {
                    slotId?: unknown;
                    updatedAt?: unknown;
                    source?: unknown;
                } | null;
                if (!payload || payload.slotId !== activeCloudSaveSlotId || payload.source !== 'mcp') {
                    return;
                }

                const incomingUpdatedAt = typeof payload.updatedAt === 'string' ? payload.updatedAt : null;
                if (incomingUpdatedAt && incomingUpdatedAt === activeCloudSaveSlot?.updatedAt) {
                    return;
                }

                if (hasUnsavedCloudChangesRef.current) {
                    const shouldReload = safeConfirm(
                        'An MCP agent updated this cloud project. Reload it now and discard local unsaved cloud changes?'
                    );
                    if (!shouldReload) {
                        addToast({
                            message: 'MCP update available. Save or reload the cloud project when ready.',
                            type: 'info',
                        });
                        return;
                    }
                } else {
                    addToast({ message: 'MCP update detected. Refreshing cloud project...', type: 'info' });
                }

                void loadFromCloudSlot(activeCloudSaveSlotId);
            })
            .on('broadcast', { event: 'live_session_action' }, (event) => {
                if (cancelled || !onMcpLiveSessionAction) return;
                const payload = event.payload as {
                    slotId?: unknown;
                    source?: unknown;
                    action?: unknown;
                } | null;
                if (!payload || payload.slotId !== activeCloudSaveSlotId || payload.source !== 'mcp') {
                    return;
                }
                if (!payload.action || typeof payload.action !== 'object') {
                    return;
                }

                onMcpLiveSessionAction(payload.action as AILiveSessionAction);
            })
            .subscribe();

        return () => {
            cancelled = true;
            void supabase.removeChannel(channel);
        };
    }, [
        userId,
        activeCloudSaveSlotId,
        activeCloudSaveSlot?.updatedAt,
        loadFromCloudSlot,
        addToast,
        onMcpLiveSessionAction,
    ]);

    const renameCloudSaveById = useCallback(async (slotId: string, slotName: string) => {
        if (!userId) {
            addToast({ message: 'Sign in to use cloud saves.', type: 'warning' });
            return;
        }

        const trimmed = slotName.trim();
        if (!trimmed) {
            addToast({ message: 'Slot name is required.', type: 'warning' });
            return;
        }

        const existingNames = cloudSaveSlots
            .filter(slot => slot.id !== slotId)
            .map(slot => slot.slotName);
        let uniqueName: string;
        try {
            uniqueName = buildUniqueCloudSaveSlotName(trimmed, existingNames);
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to choose a unique slot name.';
            addToast({ message, type: 'error' });
            return;
        }

        setCloudActionType('rename');
        setCloudActionSlotId(slotId);

        try {
            const slot = await renameCloudSaveSlotRpc({
                ownerId: userId,
                slotId,
                slotName: uniqueName,
            });
            upsertCloudSaveSlot(slot);
            setHasRequestedCloudSaveSlots(true);
            setHasLoadedCloudSlots(true);
            if (slot.id === activeCloudSaveSlotId) setScenarioName(slot.slotName);
            addToast({ message: `Renamed slot to "${slot.slotName}".`, type: 'success' });
        } catch (err) {
            addToast({ message: err instanceof Error ? err.message : 'Failed to rename slot.', type: 'error' });
        } finally {
            setCloudActionType(null);
            setCloudActionSlotId(null);
        }
    }, [userId, activeCloudSaveSlotId, cloudSaveSlots, setScenarioName, upsertCloudSaveSlot, addToast]);

    const deleteCloudSaveById = useCallback(async (slotId: string) => {
        if (!userId) {
            addToast({ message: 'Sign in to use cloud saves.', type: 'warning' });
            return;
        }

        setCloudActionType('delete');
        setCloudActionSlotId(slotId);

        try {
            const deleted = await deleteCloudSaveSlotRpc(userId, slotId);
            if (!deleted) {
                addToast({ message: 'Cloud save slot not found.', type: 'warning' });
                return;
            }

            setCloudSaveSlots(previous => previous.filter(slot => slot.id !== slotId));
            setHasRequestedCloudSaveSlots(true);
            setHasLoadedCloudSlots(true);
            if (activeCloudSaveSlotId === slotId) {
                setActiveCloudSaveSlotId(null);
            }
            addToast({ message: 'Cloud save slot deleted.', type: 'success' });
        } catch (err) {
            addToast({ message: err instanceof Error ? err.message : 'Failed to delete slot.', type: 'error' });
        } finally {
            setCloudActionType(null);
            setCloudActionSlotId(null);
        }
    }, [userId, activeCloudSaveSlotId, addToast]);

    return {
        scenarioPayload,
        saveStatus,
        lastSavedAt: displayedLastSavedAt,
        openCloudSaves,
        isCloudSavesModalOpen,
        setIsCloudSavesModalOpen,
        cloudSaveSlots,
        hasRequestedCloudSaveSlots,
        isCloudSaveSlotsLoading,
        cloudSaveSlotsError,
        refreshCloudSaveSlots,
        activeCloudSaveSlotId,
        activeProjectName,
        clearActiveProject,
        autosaveEnabled,
        setAutosaveEnabled,
        createCloudSaveFromCurrent,
        saveCurrentToCloudSlot,
        loadFromCloudSlot,
        renameCloudSaveById,
        deleteCloudSaveById,
        cloudActionType,
        cloudActionSlotId,
        hasUnsavedCloudChanges,
        triggerCloudSave,
    };
}

