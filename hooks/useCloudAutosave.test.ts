// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCloudAutosave } from './useCloudAutosave';

const { createCloudSaveSlotMock, updateCloudSaveSlotMock } = vi.hoisted(() => ({
    createCloudSaveSlotMock: vi.fn(),
    updateCloudSaveSlotMock: vi.fn(),
}));

vi.mock('../services/cloudSaveService', () => ({
    buildUniqueCloudSaveSlotName: (slotName: string, existingSlotNames: readonly string[]) => {
        const baseName = slotName.trim().replace(/\s+/g, ' ');
        const existingKeys = new Set(existingSlotNames.map(name => name.trim().replace(/\s+/g, ' ').toLowerCase()));
        if (!existingKeys.has(baseName.toLowerCase())) return baseName;
        for (let suffix = 2; suffix < 100; suffix += 1) {
            const candidate = `${baseName} ${suffix}`;
            if (!existingKeys.has(candidate.toLowerCase())) return candidate;
        }
        throw new Error('No available cloud save name.');
    },
    createCloudSaveSlot: createCloudSaveSlotMock,
    isCloudSaveSlotNameConflictError: (error: unknown) => (
        error instanceof Error && error.message.includes('Slot name already exists')
    ),
    updateCloudSaveSlot: updateCloudSaveSlotMock,
}));

describe('useCloudAutosave', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        createCloudSaveSlotMock.mockReset();
        updateCloudSaveSlotMock.mockReset();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('does not autosave by default when the autosave flag is omitted', async () => {
        renderHook(() => useCloudAutosave({
            enabled: true,
            ownerId: 'user-1',
            activeSlotId: 'slot-1',
            payload: { scenarioName: 'Alpha' },
            debounceMs: 1000,
        }));

        await act(async () => {
            await vi.advanceTimersByTimeAsync(1500);
        });

        expect(createCloudSaveSlotMock).not.toHaveBeenCalled();
        expect(updateCloudSaveSlotMock).not.toHaveBeenCalled();
    });

    it('autosaves to the active slot after debounce', async () => {
        updateCloudSaveSlotMock.mockResolvedValue({
            id: 'slot-1',
            slotName: 'Alpha',
            createdAt: '2026-02-12T11:50:00.000Z',
            updatedAt: '2026-02-12T12:00:00.000Z',
            lastLoadedAt: null,
        });

        const { result } = renderHook(() => useCloudAutosave({
            enabled: true,
            autosaveEnabled: true,
            ownerId: 'user-1',
            activeSlotId: 'slot-1',
            payload: { scenarioName: 'Alpha' },
            debounceMs: 1000,
        }));

        await act(async () => {
            await vi.advanceTimersByTimeAsync(1010);
        });

        expect(updateCloudSaveSlotMock).toHaveBeenCalledTimes(1);
        expect(updateCloudSaveSlotMock).toHaveBeenCalledWith(expect.objectContaining({
            ownerId: 'user-1',
            slotId: 'slot-1',
        }));
        expect(result.current.lastSavedAt?.toISOString()).toBe('2026-02-12T12:00:00.000Z');
    });

    it('does not autosave when no active slot is set', async () => {
        const { result } = renderHook(() => useCloudAutosave({
            enabled: true,
            autosaveEnabled: true,
            ownerId: 'user-1',
            activeSlotId: null,
            payload: { scenarioName: 'Bravo' },
            debounceMs: 1000,
        }));

        await act(async () => {
            await vi.advanceTimersByTimeAsync(1500);
        });

        // Should not call update since there's no active slot
        expect(createCloudSaveSlotMock).not.toHaveBeenCalled();
        expect(updateCloudSaveSlotMock).not.toHaveBeenCalled();
        expect(result.current.saveStatus).toBe('idle');
    });

    it('creates the first cloud slot when autosave is enabled without an active slot', async () => {
        const onSaveSuccess = vi.fn();
        createCloudSaveSlotMock.mockResolvedValue({
            id: 'slot-created',
            slotName: 'Bravo',
            createdAt: '2026-02-12T12:05:00.000Z',
            updatedAt: '2026-02-12T12:05:00.000Z',
            lastLoadedAt: null,
        });

        const { result } = renderHook(() => useCloudAutosave({
            enabled: true,
            autosaveEnabled: true,
            ownerId: 'user-1',
            activeSlotId: null,
            createMissingSlot: true,
            slotName: 'Bravo',
            payload: { scenarioName: 'Bravo' },
            debounceMs: 1000,
            onSaveSuccess,
        }));

        await act(async () => {
            await vi.advanceTimersByTimeAsync(1010);
        });

        expect(createCloudSaveSlotMock).toHaveBeenCalledWith(expect.objectContaining({
            ownerId: 'user-1',
            slotName: 'Bravo',
            payload: { scenarioName: 'Bravo' },
        }));
        expect(updateCloudSaveSlotMock).not.toHaveBeenCalled();
        expect(onSaveSuccess).toHaveBeenCalledWith(expect.objectContaining({
            id: 'slot-created',
        }));
        expect(result.current.lastSavedAt?.toISOString()).toBe('2026-02-12T12:05:00.000Z');
    });

    it('uses the next available autosave slot name when the scenario name already exists', async () => {
        const onSaveSuccess = vi.fn();
        createCloudSaveSlotMock.mockResolvedValue({
            id: 'slot-created',
            slotName: 'New Operation 2',
            createdAt: '2026-02-12T12:05:00.000Z',
            updatedAt: '2026-02-12T12:05:00.000Z',
            lastLoadedAt: null,
        });

        renderHook(() => useCloudAutosave({
            enabled: true,
            autosaveEnabled: true,
            ownerId: 'user-1',
            activeSlotId: null,
            createMissingSlot: true,
            slotName: 'New Operation',
            existingSlotNames: ['New Operation'],
            payload: { scenarioName: 'New Operation' },
            debounceMs: 1000,
            onSaveSuccess,
        }));

        await act(async () => {
            await vi.advanceTimersByTimeAsync(1010);
        });

        expect(createCloudSaveSlotMock).toHaveBeenCalledTimes(1);
        expect(createCloudSaveSlotMock).toHaveBeenCalledWith(expect.objectContaining({
            slotName: 'New Operation 2',
        }));
        expect(onSaveSuccess).toHaveBeenCalledWith(expect.objectContaining({
            slotName: 'New Operation 2',
        }));
    });

    it('loads existing slot names before creating an autosave slot', async () => {
        const loadExistingSlotNames = vi.fn().mockResolvedValue(['New Operation']);
        createCloudSaveSlotMock.mockResolvedValue({
            id: 'slot-created',
            slotName: 'New Operation 2',
            createdAt: '2026-02-12T12:05:00.000Z',
            updatedAt: '2026-02-12T12:05:00.000Z',
            lastLoadedAt: null,
        });

        const { result } = renderHook(() => useCloudAutosave({
            enabled: true,
            autosaveEnabled: false,
            ownerId: 'user-1',
            activeSlotId: null,
            createMissingSlot: true,
            slotName: 'New Operation',
            payload: { scenarioName: 'New Operation' },
            loadExistingSlotNames,
        }));

        await act(async () => {
            await result.current.triggerSave();
        });

        expect(loadExistingSlotNames).toHaveBeenCalledTimes(1);
        expect(createCloudSaveSlotMock).toHaveBeenCalledWith(expect.objectContaining({
            slotName: 'New Operation 2',
        }));
    });

    it('retries with a new autosave slot name if another tab creates the first candidate', async () => {
        createCloudSaveSlotMock
            .mockRejectedValueOnce(new Error('Slot name already exists'))
            .mockResolvedValueOnce({
                id: 'slot-created',
                slotName: 'New Operation 3',
                createdAt: '2026-02-12T12:05:00.000Z',
                updatedAt: '2026-02-12T12:05:00.000Z',
                lastLoadedAt: null,
            });

        const { result } = renderHook(() => useCloudAutosave({
            enabled: true,
            autosaveEnabled: false,
            ownerId: 'user-1',
            activeSlotId: null,
            createMissingSlot: true,
            slotName: 'New Operation',
            existingSlotNames: ['New Operation'],
            payload: { scenarioName: 'New Operation' },
        }));

        let outcome: Awaited<ReturnType<typeof result.current.triggerSave>> | null = null;
        await act(async () => {
            outcome = await result.current.triggerSave();
        });

        expect(outcome).toEqual(expect.objectContaining({ ok: true }));
        expect(createCloudSaveSlotMock).toHaveBeenNthCalledWith(1, expect.objectContaining({
            slotName: 'New Operation 2',
        }));
        expect(createCloudSaveSlotMock).toHaveBeenNthCalledWith(2, expect.objectContaining({
            slotName: 'New Operation 3',
        }));
    });

    it('returns slot-selection-required when triggering save without active slot', async () => {
        const { result } = renderHook(() => useCloudAutosave({
            enabled: true,
            autosaveEnabled: false,
            ownerId: 'user-1',
            activeSlotId: null,
            payload: { scenarioName: 'Charlie' },
        }));

        let outcome: Awaited<ReturnType<typeof result.current.triggerSave>> | null = null;
        await act(async () => {
            outcome = await result.current.triggerSave();
        });

        expect(outcome).toEqual(expect.objectContaining({
            ok: false,
            reason: 'slot_selection_required',
        }));
        expect(updateCloudSaveSlotMock).not.toHaveBeenCalled();
    });

    it('sets error status when cloud save fails', async () => {
        updateCloudSaveSlotMock.mockRejectedValue(new Error('network fail'));

        const { result } = renderHook(() => useCloudAutosave({
            enabled: true,
            autosaveEnabled: false,
            ownerId: 'user-1',
            activeSlotId: 'slot-2',
            payload: { scenarioName: 'Delta' },
        }));

        await act(async () => {
            await result.current.triggerSave();
            await vi.advanceTimersByTimeAsync(1300);
        });

        expect(result.current.saveStatus).toBe('error');
        expect(result.current.saveError).toBe('network fail');
    });

    it('passes the active slot timestamp as a stale-save precondition', async () => {
        updateCloudSaveSlotMock.mockResolvedValue({
            id: 'slot-2',
            slotName: 'Delta',
            createdAt: '2026-02-12T11:50:00.000Z',
            updatedAt: '2026-02-12T12:10:00.000Z',
            lastLoadedAt: null,
        });

        const { result } = renderHook(() => useCloudAutosave({
            enabled: true,
            autosaveEnabled: false,
            ownerId: 'user-1',
            activeSlotId: 'slot-2',
            activeSlotUpdatedAt: '2026-02-12T12:00:00.000Z',
            payload: { scenarioName: 'Delta' },
        }));

        await act(async () => {
            await result.current.triggerSave();
        });

        expect(updateCloudSaveSlotMock).toHaveBeenCalledWith(expect.objectContaining({
            expectedUpdatedAt: '2026-02-12T12:00:00.000Z',
        }));
    });

    it('classifies stale-save errors as conflicts', async () => {
        updateCloudSaveSlotMock.mockRejectedValue(new Error(
            'Save conflict. Project changed in another tab or device.'
        ));

        const { result } = renderHook(() => useCloudAutosave({
            enabled: true,
            autosaveEnabled: false,
            ownerId: 'user-1',
            activeSlotId: 'slot-2',
            activeSlotUpdatedAt: '2026-02-12T12:00:00.000Z',
            payload: { scenarioName: 'Delta' },
        }));

        let outcome: Awaited<ReturnType<typeof result.current.triggerSave>> | null = null;
        await act(async () => {
            outcome = await result.current.triggerSave();
        });

        expect(outcome).toEqual(expect.objectContaining({
            ok: false,
            reason: 'conflict',
        }));
    });

    it('queues one follow-up save when a new save is requested mid-flight', async () => {
        let resolveFirstSave: ((value: {
            id: string;
            slotName: string;
            createdAt: string;
            updatedAt: string;
            lastLoadedAt: null;
        }) => void) | null = null;

        updateCloudSaveSlotMock
            .mockImplementationOnce(() => new Promise((resolve) => {
                resolveFirstSave = resolve;
            }))
            .mockResolvedValueOnce({
                id: 'slot-3',
                slotName: 'Echo',
                createdAt: '2026-02-12T12:30:00.000Z',
                updatedAt: '2026-02-12T12:32:00.000Z',
                lastLoadedAt: null,
            });

        const { result, rerender } = renderHook(
            ({ payload }) => useCloudAutosave({
                enabled: true,
                autosaveEnabled: false,
                ownerId: 'user-1',
                activeSlotId: 'slot-3',
                payload,
            }),
            {
                initialProps: {
                    payload: { scenarioName: 'Echo-v1' },
                },
            }
        );

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let firstOutcome: any = null;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let firstPromise: Promise<any> | null = null;

        await act(async () => {
            firstPromise = result.current.triggerSave();
        });

        await act(async () => {
            const queuedOutcome = await result.current.triggerSave();
            expect(queuedOutcome).toEqual(expect.objectContaining({
                ok: false,
                reason: 'in_progress',
            }));
        });

        await act(async () => {
            rerender({ payload: { scenarioName: 'Echo-v2' } });
        });

        await act(async () => {
            resolveFirstSave?.({
                id: 'slot-3',
                slotName: 'Echo',
                createdAt: '2026-02-12T12:30:00.000Z',
                updatedAt: '2026-02-12T12:31:00.000Z',
                lastLoadedAt: null,
            });
            firstOutcome = await firstPromise!;
        });

        expect(firstOutcome?.ok).toBe(true);
        expect(updateCloudSaveSlotMock).toHaveBeenCalledTimes(2);
        expect(updateCloudSaveSlotMock).toHaveBeenNthCalledWith(2, expect.objectContaining({
            payload: { scenarioName: 'Echo-v2' },
        }));
    });
});
