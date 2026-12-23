import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AutosaveStatus, CloudSaveSlotSummary } from '../types';
import {
    buildUniqueCloudSaveSlotName,
    createCloudSaveSlot,
    isCloudSaveSlotNameConflictError,
    updateCloudSaveSlot,
} from '../services/cloudSaveService';
import { stableSerialize } from '../utils/stableSerialize';

interface UseCloudAutosaveOptions {
    enabled: boolean;
    autosaveEnabled?: boolean;
    ownerId?: string | null;
    activeSlotId?: string | null;
    activeSlotUpdatedAt?: string | null;
    createMissingSlot?: boolean;
    slotName?: string;
    existingSlotNames?: readonly string[];
    loadExistingSlotNames?: () => Promise<readonly string[]>;
    payload: Record<string, unknown>;
    debounceMs?: number;
    onSaveSuccess?: (slot: CloudSaveSlotSummary) => void;
}

export interface TriggerCloudSaveOptions {
    // Reserved for future options
}

export interface SaveCloudSlotResult {
    ok: boolean;
    message?: string;
    slot?: CloudSaveSlotSummary;
    reason?: 'disabled' | 'in_progress' | 'slot_selection_required' | 'conflict' | 'error';
}

export interface UseCloudAutosaveResult {
    saveStatus: AutosaveStatus;
    lastSavedAt: Date | null;
    saveError: string | null;
    triggerSave: (options?: TriggerCloudSaveOptions) => Promise<SaveCloudSlotResult>;
}

export function useCloudAutosave({
    enabled,
    autosaveEnabled = false,
    ownerId,
    activeSlotId = null,
    activeSlotUpdatedAt = null,
    createMissingSlot = false,
    slotName = 'Operation Sandbox',
    existingSlotNames = [],
    loadExistingSlotNames,
    payload,
    debounceMs = 15000,
    onSaveSuccess,
}: UseCloudAutosaveOptions): UseCloudAutosaveResult {
    const [saveStatus, setSaveStatus] = useState<AutosaveStatus>('idle');
    const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isSavingRef = useRef(false);
    const hasQueuedSaveRef = useRef(false);
    const latestPayloadRef = useRef(payload);
    const latestActiveSlotIdRef = useRef<string | null>(activeSlotId);
    const latestActiveSlotUpdatedAtRef = useRef<string | null>(activeSlotUpdatedAt);
    const latestSlotNameRef = useRef(slotName);
    const latestExistingSlotNamesRef = useRef(existingSlotNames);
    const loadExistingSlotNamesRef = useRef(loadExistingSlotNames);

    latestPayloadRef.current = payload;
    latestActiveSlotIdRef.current = activeSlotId;
    latestActiveSlotUpdatedAtRef.current = activeSlotUpdatedAt;
    latestSlotNameRef.current = slotName;
    latestExistingSlotNamesRef.current = existingSlotNames;
    loadExistingSlotNamesRef.current = loadExistingSlotNames;

    const canSave = enabled && Boolean(ownerId);

    const clearTimers = useCallback(() => {
        if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
        if (settleTimerRef.current) {
            clearTimeout(settleTimerRef.current);
            settleTimerRef.current = null;
        }
    }, []);

    const persistCloudSave = useCallback(async (): Promise<SaveCloudSlotResult> => {
        if (!canSave || !ownerId) {
            return { ok: false, reason: 'disabled', message: 'Cloud save unavailable.' };
        }

        if (isSavingRef.current) {
            hasQueuedSaveRef.current = true;
            return { ok: false, reason: 'in_progress', message: 'Save queued while another save finishes.' };
        }

        isSavingRef.current = true;
        setSaveStatus('saving');
        setSaveError(null);
        clearTimers();

        try {
            let slot: CloudSaveSlotSummary | undefined;
            let fallbackActiveSlotId = latestActiveSlotIdRef.current;
            let fallbackExpectedUpdatedAt = latestActiveSlotUpdatedAtRef.current;

            do {
                hasQueuedSaveRef.current = false;

                const effectiveActiveSlotId = latestActiveSlotIdRef.current ?? fallbackActiveSlotId;
                const effectiveExpectedUpdatedAt = latestActiveSlotUpdatedAtRef.current ?? fallbackExpectedUpdatedAt;

                if (!effectiveActiveSlotId) {
                    if (!createMissingSlot) {
                        // Silently skip - this is expected when in "untitled" state
                        isSavingRef.current = false;
                        setSaveStatus('idle');
                        return {
                            ok: false,
                            reason: 'slot_selection_required',
                            message: 'No active project. Save to create one.',
                        };
                    }

                    const loadedSlotNames = await loadExistingSlotNamesRef.current?.();
                    if (loadedSlotNames) {
                        latestExistingSlotNamesRef.current = loadedSlotNames;
                    }

                    const attemptedNames: string[] = [];
                    for (let attempt = 0; attempt < 10; attempt += 1) {
                        const candidateName = buildUniqueCloudSaveSlotName(
                            latestSlotNameRef.current.trim() || 'Operation Sandbox',
                            [
                                ...latestExistingSlotNamesRef.current,
                                ...attemptedNames,
                            ],
                        );
                        attemptedNames.push(candidateName);

                        try {
                            slot = await createCloudSaveSlot({
                                ownerId,
                                slotName: candidateName,
                                payload: latestPayloadRef.current,
                            });
                            break;
                        } catch (err) {
                            if (!isCloudSaveSlotNameConflictError(err)) {
                                throw err;
                            }
                        }
                    }

                    if (!slot) {
                        throw new Error('No available cloud save name. Delete or rename an existing cloud save and try again.');
                    }

                    latestExistingSlotNamesRef.current = [
                        ...latestExistingSlotNamesRef.current,
                        slot.slotName,
                    ];
                    fallbackActiveSlotId = slot.id;
                    fallbackExpectedUpdatedAt = slot.updatedAt;
                    latestActiveSlotIdRef.current = slot.id;
                    latestActiveSlotUpdatedAtRef.current = slot.updatedAt;
                    onSaveSuccess?.(slot);

                    if (hasQueuedSaveRef.current) {
                        await Promise.resolve();
                    }
                    continue;
                }

                slot = await updateCloudSaveSlot({
                    ownerId,
                    slotId: effectiveActiveSlotId,
                    payload: latestPayloadRef.current,
                    expectedUpdatedAt: effectiveExpectedUpdatedAt,
                });
                fallbackActiveSlotId = slot.id;
                fallbackExpectedUpdatedAt = slot.updatedAt;
                latestActiveSlotUpdatedAtRef.current = slot.updatedAt;

                onSaveSuccess?.(slot);

                if (hasQueuedSaveRef.current) {
                    // Allow pending React updates to commit before replaying queued save.
                    await Promise.resolve();
                }
            } while (hasQueuedSaveRef.current);

            if (!slot) {
                return { ok: false, reason: 'error', message: 'Cloud save returned no data.' };
            }

            setLastSavedAt(new Date(slot.updatedAt));
            setSaveStatus('saved');
            settleTimerRef.current = setTimeout(() => {
                setSaveStatus(current => (current === 'saved' ? 'idle' : current));
            }, 1200);

            return { ok: true, slot };
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to save cloud scenario.';
            const reason = message.toLowerCase().includes('save conflict') ||
                message.toLowerCase().includes('changed in another tab')
                ? 'conflict'
                : 'error';
            setSaveStatus('error');
            setSaveError(message);
            return { ok: false, reason, message };
        } finally {
            isSavingRef.current = false;
        }
    }, [canSave, createMissingSlot, ownerId, clearTimers, onSaveSuccess]);

    const payloadSignature = useMemo(() => stableSerialize(payload), [payload]);

    useEffect(() => {
        if (!canSave || !autosaveEnabled || (!activeSlotId && !createMissingSlot)) return;

        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
            void persistCloudSave();
        }, debounceMs);

        return () => {
            if (timerRef.current) {
                clearTimeout(timerRef.current);
                timerRef.current = null;
            }
        };
    }, [payloadSignature, debounceMs, canSave, autosaveEnabled, activeSlotId, createMissingSlot, persistCloudSave]);

    useEffect(() => {
        if (!canSave || !autosaveEnabled || (!activeSlotId && !createMissingSlot)) return;

        const flushOnHide = () => {
            if (document.visibilityState === 'hidden') {
                void persistCloudSave();
            }
        };

        const flushOnPageHide = () => {
            void persistCloudSave();
        };

        document.addEventListener('visibilitychange', flushOnHide);
        window.addEventListener('pagehide', flushOnPageHide);

        return () => {
            document.removeEventListener('visibilitychange', flushOnHide);
            window.removeEventListener('pagehide', flushOnPageHide);
        };
    }, [canSave, autosaveEnabled, activeSlotId, createMissingSlot, persistCloudSave]);

    useEffect(() => clearTimers, [clearTimers]);

    return {
        saveStatus,
        lastSavedAt,
        saveError,
        triggerSave: persistCloudSave,
    };
}
