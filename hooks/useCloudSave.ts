import { useCallback, useEffect, useRef, useState } from 'react';
import { CloudSaveStatus, CloudSaveSlotSummary } from '../types';
import { updateCloudSaveSlot } from '../services/cloudSaveService';

interface UseCloudSaveOptions {
    enabled: boolean;
    ownerId?: string | null;
    activeSlotId?: string | null;
    activeSlotUpdatedAt?: string | null;
    payload: Record<string, unknown>;
    /** `savedPayload` is what was sent. The scenario may have changed since. */
    onSaveSuccess?: (slot: CloudSaveSlotSummary, savedPayload: Record<string, unknown>) => void;
}

export interface SaveCloudSlotResult {
    ok: boolean;
    message?: string;
    slot?: CloudSaveSlotSummary;
    reason?: 'disabled' | 'in_progress' | 'slot_selection_required' | 'conflict' | 'error';
}

export interface UseCloudSaveResult {
    saveStatus: CloudSaveStatus;
    lastSavedAt: Date | null;
    saveError: string | null;
    triggerSave: () => Promise<SaveCloudSlotResult>;
}

export function useCloudSave({
    enabled,
    ownerId,
    activeSlotId = null,
    activeSlotUpdatedAt = null,
    payload,
    onSaveSuccess,
}: UseCloudSaveOptions): UseCloudSaveResult {
    const [saveStatus, setSaveStatus] = useState<CloudSaveStatus>('idle');
    const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isSavingRef = useRef(false);
    const hasQueuedSaveRef = useRef(false);
    const latestPayloadRef = useRef(payload);
    const latestActiveSlotIdRef = useRef<string | null>(activeSlotId);
    const latestActiveSlotUpdatedAtRef = useRef<string | null>(activeSlotUpdatedAt);

    latestPayloadRef.current = payload;
    latestActiveSlotIdRef.current = activeSlotId;
    latestActiveSlotUpdatedAtRef.current = activeSlotUpdatedAt;

    const canSave = enabled && Boolean(ownerId);

    const clearTimers = useCallback(() => {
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
                    setSaveStatus('idle');
                    return {
                        ok: false,
                        reason: 'slot_selection_required',
                        message: 'No active project. Save to create one.',
                    };
                }
                const savedPayload = latestPayloadRef.current;
                slot = await updateCloudSaveSlot({
                    ownerId,
                    slotId: effectiveActiveSlotId,
                    payload: savedPayload,
                    expectedUpdatedAt: effectiveExpectedUpdatedAt,
                });
                fallbackActiveSlotId = slot.id;
                fallbackExpectedUpdatedAt = slot.updatedAt;
                latestActiveSlotUpdatedAtRef.current = slot.updatedAt;

                onSaveSuccess?.(slot, savedPayload);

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
    }, [canSave, ownerId, clearTimers, onSaveSuccess]);

    useEffect(() => clearTimers, [clearTimers]);

    return {
        saveStatus,
        lastSavedAt,
        saveError,
        triggerSave: persistCloudSave,
    };
}
