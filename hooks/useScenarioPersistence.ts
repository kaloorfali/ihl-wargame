import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FactionDefinition, McpEditLogEntry, PresenterSettings, ScenarioTimeline, Slide, UnitDefinition } from '../types';
import { INITIAL_STATE } from '../constants';
import { compactScenarioFile } from '../services/scenario/compact';
import { createCurrentScenarioFile, openScenario, type CurrentScenarioFile } from '../services/scenario/schema';
import { describeScenarioRepair } from '../services/scenario/repair';
import { stableSerialize } from '../utils/stableSerialize';
import { safeLocalStorage } from '../utils/browserGuards';

interface UseScenarioPersistenceOptions {
    scenarioName: string;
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
    applyScenarioData: (data: CurrentScenarioFile) => void;
    /** The copy on this device could not be opened. It is kept until it has been downloaded. */
    onUnreadableCopy?: (text: string, markAsDownloaded: () => void) => void;
}

export type DeviceSaveStatus = 'idle' | 'saved' | 'error';

// The names are from when there were accounts too. Work saved by earlier versions is still found.
const STORAGE_KEY = 'ihl_guest_scenario_v1';
const UNREADABLE_STORAGE_KEY = 'ihl_guest_scenario_unreadable_v1';
const SAVE_DEBOUNCE_MS = 2500;
// Browsers allow about 5 MB in localStorage. Other settings need room too.
const MAX_SCENARIO_BYTES = 4 * 1024 * 1024;
// Playback moves the clock many times per second.
const TIMELINE_THROTTLE_MS = 500;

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

/** Whether someone has made anything, so that it is worth asking about. */
function hasContent({ slides }: Pick<CurrentScenarioFile, 'slides'>): boolean {
    return slides.length > 1 || slides.some(({ state }) => [
        state.units, state.arrows, state.zones, state.annotations, state.rulers, state.drawings, state.mapImages,
        state.buildingClassifications, state.missionBinder, state.notes, state.operationalNotes,
    ].some((value) => Boolean(value?.length)) || Boolean(state.roe && state.roe !== INITIAL_STATE.roe));
}

/** The app adds these to every map item by itself, so they are not changes that someone has made. */
const OWNERSHIP_FIELDS = new Set(['createdByViewerId', 'createdByViewerName', 'isPresenterCreated', 'createdAt']);

/** What the scenario says, apart from how the screen looks and who placed each item. */
const getContentSignature = ({ scenarioName, slides, factions, unitDefinitions }: CurrentScenarioFile): string =>
    stableSerialize({ scenarioName, slides, factions, unitDefinitions }, OWNERSHIP_FIELDS);

/** The content of a copy, or null when there is nothing in it to lose. */
const getSignatureOfCopy = (text: string | null): string | null => {
    try {
        const data = text ? openScenario(text).data : null;
        return data && hasContent(data) ? getContentSignature(data) : null;
    } catch {
        return null;
    }
};

/**
 * Keeps one copy of the scenario on this device, so that a reload loses nothing.
 * Everything else is saved as files.
 */
export function useScenarioPersistence({
    scenarioName,
    slides,
    scenarioTimeline,
    unitDefinitions,
    factions,
    mcpEditLog,
    getCurrentSettings,
    leftOpen,
    rightOpen,
    bottomOpen,
    presenterSettings,
    addToast,
    applyScenarioData,
    onUnreadableCopy,
}: UseScenarioPersistenceOptions) {
    const throttledTimeline = useThrottledValue(scenarioTimeline, TIMELINE_THROTTLE_MS);
    const [saveStatus, setSaveStatus] = useState<DeviceSaveStatus>('idle');
    const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
    /** The name of the scenario that was found on this device at the start. */
    const [restoredScenarioName, setRestoredScenarioName] = useState<string | null>(null);

    const scenarioPayload = useMemo(() => createCurrentScenarioFile({
        scenarioName,
        slides,
        scenarioTimeline: throttledTimeline,
        factions,
        unitDefinitions,
        mcpEditLog: mcpEditLog ?? [],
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
        throttledTimeline,
        factions,
        unitDefinitions,
        mcpEditLog,
        getCurrentSettings,
        leftOpen,
        rightOpen,
        bottomOpen,
        presenterSettings,
    ]);
    const scenarioPayloadRef = useRef(scenarioPayload);
    scenarioPayloadRef.current = scenarioPayload;

    /** The content that also exists as a file. */
    const signatureInFileRef = useRef<string | null>(null);
    const restoreAttemptedRef = useRef(false);
    const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const sizeWarnedRef = useRef(false);
    const otherTabWarnedRef = useRef(false);
    /** The copy on this device as this tab last read or wrote it. */
    const knownCopyRef = useRef<string | null>(null);

    /** Call after the scenario has been opened from a file or written to one. */
    const [fileMark, setFileMark] = useState(0);
    const markAsInFile = useCallback(() => setFileMark((mark) => mark + 1), []);
    useEffect(() => {
        // An opened scenario is in place in the same render as the mark, never before it.
        if (fileMark > 0) signatureInFileRef.current = getContentSignature(scenarioPayloadRef.current);
    }, [fileMark]);

    /** Whether something would be lost if another scenario took its place. */
    const hasUnsavedWork = useCallback((): boolean => (
        hasContent(scenarioPayloadRef.current)
        && getContentSignature(scenarioPayloadRef.current) !== signatureInFileRef.current
    ), []);

    /** Compares this scenario with the copy on this device, which another tab may have changed. */
    const compareWithCopy = useCallback((serialized: string): 'may-replace' | 'nothing-new' | 'conflict' => {
        const copy = safeLocalStorage.getItem(STORAGE_KEY);
        const known = knownCopyRef.current;
        if (copy === null || copy === known) return 'may-replace';
        const [inCopy, inKnown, here] = [copy, known, serialized].map(getSignatureOfCopy);
        if (inCopy === null || inCopy === inKnown || inCopy === here) return 'may-replace';
        return here === inKnown ? 'nothing-new' : 'conflict';
    }, []);

    /**
     * Returns whether the scenario really is on this device now. When another tab has saved
     * something else since, that is only replaced if the user has asked for it.
     */
    const saveOnThisDevice = useCallback(({ replaceOtherTab = true } = {}): boolean => {
        const save = (): boolean => {
            try {
                const serialized = JSON.stringify(compactScenarioFile(scenarioPayloadRef.current));
                if (new TextEncoder().encode(serialized).length > MAX_SCENARIO_BYTES) {
                    if (!sizeWarnedRef.current) {
                        sizeWarnedRef.current = true;
                        addToast({
                            message: 'Scenario is too large to keep on this device. Export it to a file to keep it.',
                            type: 'warning',
                        });
                    }
                    return false;
                }
                const comparison = replaceOtherTab ? 'may-replace' : compareWithCopy(serialized);
                if (comparison === 'nothing-new') return true;
                if (comparison === 'conflict') {
                    if (!otherTabWarnedRef.current) {
                        otherTabWarnedRef.current = true;
                        addToast({
                            message: 'Another tab has saved a different scenario on this device. To keep this one, export it to a file, or choose Save on This Device to replace the other.',
                            type: 'warning',
                        });
                    }
                    return false;
                }
                safeLocalStorage.setItem(STORAGE_KEY, serialized);
                // The browser can refuse silently, for example when its storage is full.
                if (safeLocalStorage.getItem(STORAGE_KEY) !== serialized) return false;
                knownCopyRef.current = serialized;
                otherTabWarnedRef.current = false;
                return true;
            } catch (err) {
                console.warn('Keeping the scenario on this device failed:', err);
                return false;
            }
        };

        const isSaved = save();
        setSaveStatus(isSaved ? 'saved' : 'error');
        if (isSaved) setLastSavedAt(new Date());
        return isSaved;
    }, [addToast, compareWithCopy]);

    useEffect(() => {
        if (restoreAttemptedRef.current) return;
        restoreAttemptedRef.current = true;
        const markAsDownloaded = () => safeLocalStorage.removeItem(UNREADABLE_STORAGE_KEY);
        const raw = safeLocalStorage.getItem(STORAGE_KEY);
        knownCopyRef.current = raw;
        if (raw) {
            try {
                const { data, repair } = openScenario(raw);
                applyScenarioData(data);
                if (hasContent(data)) setRestoredScenarioName(data.scenarioName ?? 'Untitled');
                const repairMessage = describeScenarioRepair(repair);
                if (repairMessage) addToast({ message: repairMessage, type: 'warning' });
            } catch (err) {
                console.warn('The scenario on this device could not be opened:', err);
                // Move it first: there may not be room for both, and the next save would replace it.
                safeLocalStorage.removeItem(STORAGE_KEY);
                safeLocalStorage.setItem(UNREADABLE_STORAGE_KEY, raw);
                onUnreadableCopy?.(raw, markAsDownloaded);
                return;
            }
        }
        // Ask at every visit until it has been downloaded.
        const unreadable = safeLocalStorage.getItem(UNREADABLE_STORAGE_KEY);
        if (unreadable) onUnreadableCopy?.(unreadable, markAsDownloaded);
    }, [applyScenarioData, addToast, onUnreadableCopy]);

    useEffect(() => {
        saveTimerRef.current = setTimeout(() => {
            saveTimerRef.current = null;
            saveOnThisDevice({ replaceOtherTab: false });
        }, SAVE_DEBOUNCE_MS);
        return () => {
            if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
            saveTimerRef.current = null;
        };
    }, [scenarioPayload, saveOnThisDevice]);

    useEffect(() => {
        const saveNow = (): boolean => {
            if (!saveTimerRef.current) return true;
            clearTimeout(saveTimerRef.current);
            saveTimerRef.current = null;
            return saveOnThisDevice({ replaceOtherTab: false });
        };
        const handleBeforeUnload = (event: BeforeUnloadEvent) => {
            const isSaved = saveNow() && saveStatus !== 'error';
            if (isSaved || !hasUnsavedWork()) return;
            event.preventDefault();
            event.returnValue = '';
        };
        // Phones close a page in the background without asking it first.
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden') saveNow();
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [hasUnsavedWork, saveOnThisDevice, saveStatus]);

    return {
        scenarioPayload,
        saveStatus,
        lastSavedAt,
        restoredScenarioName,
        saveOnThisDevice,
        hasUnsavedWork,
        markAsInFile,
    };
}
