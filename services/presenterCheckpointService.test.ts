import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpcMock } = vi.hoisted(() => ({
    rpcMock: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
    supabase: {
        rpc: rpcMock,
    },
    isSupabaseConfigured: true,
}));

import {
    getLatestPresenterCheckpoint,
    prunePresenterCheckpoints,
    writePresenterCheckpoint,
} from './presenterCheckpointService';

describe('presenterCheckpointService', () => {
    beforeEach(() => {
        rpcMock.mockReset();
    });

    it('writes presenter checkpoint and maps response', async () => {
        rpcMock.mockResolvedValueOnce({
            data: [{ checkpoint_version: 12, created_at: '2026-02-12T13:00:00.000Z' }],
            error: null,
        });

        const result = await writePresenterCheckpoint('ABC123', {
            state: {
                units: [],
                arrows: [],
                annotations: [],
                rulers: [],
                drawings: [],
                mapImages: [],
                zones: [],
                environment: {
                    time: '1200',
                    weather: 'CLEAR',
                    windSpeed: 5,
                    visibility: 10000,
                    civilianPattern: 'NORMAL',
                    civilianDensity: 'MODERATE',
                },
                notes: '',
            },
            currentSlideIndex: 0,
        });

        expect(result).toEqual({
            checkpointVersion: 12,
            createdAt: '2026-02-12T13:00:00.000Z',
        });
    });

    it('reads latest presenter checkpoint', async () => {
        rpcMock.mockResolvedValueOnce({
            data: [{
                checkpoint_version: 15,
                state_payload: {
                    state: {
                        units: [],
                        arrows: [],
                        annotations: [],
                        rulers: [],
                        drawings: [],
                        mapImages: [],
                        zones: [],
                        environment: {
                            time: '1200',
                            weather: 'CLEAR',
                            windSpeed: 5,
                            visibility: 10000,
                            civilianPattern: 'NORMAL',
                            civilianDensity: 'MODERATE',
                        },
                        notes: '',
                    },
                    currentSlideIndex: 1,
                },
                created_at: '2026-02-12T13:05:00.000Z',
            }],
            error: null,
        });

        const result = await getLatestPresenterCheckpoint('ABC123');
        expect(result?.checkpointVersion).toBe(15);
        expect(result?.createdAt).toBe('2026-02-12T13:05:00.000Z');
        expect(result?.statePayload.currentSlideIndex).toBe(1);
    });

    it('returns zero when prune response is empty', async () => {
        rpcMock.mockResolvedValueOnce({
            data: null,
            error: null,
        });

        const deleted = await prunePresenterCheckpoints('ABC123', 120);
        expect(deleted).toBe(0);
    });
});
