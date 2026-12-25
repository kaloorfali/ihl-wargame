// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCloudSave } from './useCloudSave';

const { updateCloudSaveSlotMock } = vi.hoisted(() => ({
    updateCloudSaveSlotMock: vi.fn(),
}));

vi.mock('../services/cloudSaveService', () => ({ updateCloudSaveSlot: updateCloudSaveSlotMock }));

describe('useCloudSave', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        updateCloudSaveSlotMock.mockReset();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('saves only when asked, however the scenario changes', async () => {
        updateCloudSaveSlotMock.mockResolvedValue({
            id: 'slot-1',
            slotName: 'Alpha',
            createdAt: '2026-02-12T11:50:00.000Z',
            updatedAt: '2026-02-12T12:00:00.000Z',
            lastLoadedAt: null,
        });
        const { result, rerender } = renderHook(({ payload }) => useCloudSave({
            enabled: true,
            ownerId: 'user-1',
            activeSlotId: 'slot-1',
            payload,
        }), { initialProps: { payload: { scenarioName: 'Alpha' } } });

        rerender({ payload: { scenarioName: 'Alpha 2' } });
        await act(async () => {
            await vi.advanceTimersByTimeAsync(60_000);
            window.dispatchEvent(new Event('pagehide'));
        });
        expect(updateCloudSaveSlotMock).not.toHaveBeenCalled();

        await act(async () => {
            await result.current.triggerSave();
        });
        expect(updateCloudSaveSlotMock).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
            slotId: 'slot-1',
            payload: { scenarioName: 'Alpha 2' },
        }));
        expect(result.current.lastSavedAt?.toISOString()).toBe('2026-02-12T12:00:00.000Z');
    });

    it('returns slot-selection-required when triggering save without active slot', async () => {
        const { result } = renderHook(() => useCloudSave({
            enabled: true,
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

        const { result } = renderHook(() => useCloudSave({
            enabled: true,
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

        const { result } = renderHook(() => useCloudSave({
            enabled: true,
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

        const { result } = renderHook(() => useCloudSave({
            enabled: true,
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
            ({ payload }) => useCloudSave({
                enabled: true,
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

    it('reports what was sent, not what the scenario has become since', async () => {
        const slot = { id: 'slot-1', slotName: 'Alpha', createdAt: '', updatedAt: '2026-02-12T12:00:00.000Z', lastLoadedAt: null };
        let finishSave: (value: typeof slot) => void = () => undefined;
        updateCloudSaveSlotMock.mockImplementation(() => new Promise((resolve) => { finishSave = resolve; }));
        const onSaveSuccess = vi.fn();
        const { result, rerender } = renderHook(
            ({ payload }) => useCloudSave({ enabled: true, ownerId: 'user-1', activeSlotId: 'slot-1', payload, onSaveSuccess }),
            { initialProps: { payload: { scenarioName: 'sent' } } },
        );

        let saving: Promise<unknown> = Promise.resolve();
        act(() => { saving = result.current.triggerSave(); });
        rerender({ payload: { scenarioName: 'later' } });
        await act(async () => {
            finishSave(slot);
            await saving;
        });

        expect(onSaveSuccess).toHaveBeenCalledWith(slot, { scenarioName: 'sent' });
    });
});
