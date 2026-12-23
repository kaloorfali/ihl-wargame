// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getSessionTokenMock } = vi.hoisted(() => ({
    getSessionTokenMock: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
    isSupabaseConfigured: true,
    getSessionToken: getSessionTokenMock,
}));

import {
    MAX_CLOUD_SAVE_PAYLOAD_BYTES,
    MAX_CLOUD_SAVE_SLOT_NAME_LENGTH,
    buildUniqueCloudSaveSlotName,
    createCloudSaveSlot,
    deleteCloudSaveSlot,
    getCloudSaveSlot,
    isCloudSaveSlotNameConflictError,
    listCloudSaveSlots,
    normalizeCloudSaveSlotName,
    renameCloudSaveSlot,
    updateCloudSaveSlot,
} from './cloudSaveService';
import { clearSupabasePoolBackoff, noteSupabasePoolTimeout } from '../utils/supabasePoolHealth';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const SLOT_ID = '22222222-2222-4222-8222-222222222222';

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            'Content-Type': 'application/json',
        },
    });
}

describe('cloudSaveService', () => {
    let fetchMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        getSessionTokenMock.mockReset();
        getSessionTokenMock.mockResolvedValue('token');
        clearSupabasePoolBackoff();
        sessionStorage.clear();
    });

    it('lists and maps cloud save slots through the server API', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({
            slots: [
                {
                    id: 'slot-1',
                    slotName: 'Alpha',
                    createdAt: '2026-02-12T12:00:00.000Z',
                    updatedAt: '2026-02-12T12:05:00.000Z',
                    lastLoadedAt: null,
                },
            ],
        }));

        const result = await listCloudSaveSlots(USER_ID);

        expect(result).toEqual([
            {
                id: 'slot-1',
                slotName: 'Alpha',
                createdAt: '2026-02-12T12:00:00.000Z',
                updatedAt: '2026-02-12T12:05:00.000Z',
                lastLoadedAt: null,
            },
        ]);
        expect(fetchMock).toHaveBeenCalledWith('/api/cloud-saves', expect.objectContaining({
            credentials: 'include',
            headers: expect.any(Headers),
        }));
    });

    it('creates a cloud save slot and sends only slot data to the server', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({
            slot: {
                id: 'slot-2',
                slotName: 'Bravo',
                createdAt: '2026-02-12T12:10:00.000Z',
                updatedAt: '2026-02-12T12:10:00.000Z',
                lastLoadedAt: null,
            },
        }, 201));

        const result = await createCloudSaveSlot({
            ownerId: USER_ID,
            slotName: '  Bravo\nOne  ',
            payload: { scenarioName: 'Bravo' },
        });

        const request = fetchMock.mock.calls[0][1] as RequestInit;
        expect(result.slotName).toBe('Bravo');
        expect(fetchMock.mock.calls[0][0]).toBe('/api/cloud-saves');
        expect(request.method).toBe('POST');
        expect(JSON.parse(String(request.body))).toEqual({
            slotName: 'Bravo One',
            payload: { scenarioName: 'Bravo' },
        });
    });

    it('updates and renames a cloud save slot through slot-scoped routes', async () => {
        fetchMock
            .mockResolvedValueOnce(jsonResponse({
                slot: {
                    id: 'slot-3',
                    slotName: 'Charlie',
                    createdAt: '2026-02-12T12:20:00.000Z',
                    updatedAt: '2026-02-12T12:21:00.000Z',
                    lastLoadedAt: null,
                },
            }))
            .mockResolvedValueOnce(jsonResponse({
                slot: {
                    id: 'slot-3',
                    slotName: 'Charlie Updated',
                    createdAt: '2026-02-12T12:20:00.000Z',
                    updatedAt: '2026-02-12T12:22:00.000Z',
                    lastLoadedAt: null,
                },
            }));

        const updated = await updateCloudSaveSlot({
            ownerId: USER_ID,
            slotId: SLOT_ID,
            payload: { a: 1 },
            expectedUpdatedAt: '2026-02-12T12:20:00.000Z',
        });

        const renamed = await renameCloudSaveSlot({
            ownerId: USER_ID,
            slotId: SLOT_ID,
            slotName: 'Charlie Updated',
        });

        expect(updated.updatedAt).toBe('2026-02-12T12:21:00.000Z');
        expect(renamed.slotName).toBe('Charlie Updated');
        expect(fetchMock.mock.calls[0][0]).toBe(`/api/cloud-saves/${SLOT_ID}`);
        expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe('PUT');
        expect(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))).toEqual({
            payload: { a: 1 },
            expectedUpdatedAt: '2026-02-12T12:20:00.000Z',
        });
        expect((fetchMock.mock.calls[1][1] as RequestInit).method).toBe('PATCH');
    });

    it('returns null when a slot does not exist', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ slot: null }));
        const result = await getCloudSaveSlot(USER_ID, SLOT_ID);
        expect(result).toBeNull();
    });

    it('normalizes delete result', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ deleted: true }));
        await expect(deleteCloudSaveSlot(USER_ID, SLOT_ID)).resolves.toBe(true);
    });

    it('throws on API errors', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'denied', code: 'denied' }, 403));
        await expect(listCloudSaveSlots(USER_ID)).rejects.toThrow('denied');
    });

    it('classifies slot-name conflicts from API responses', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({
            error: 'Slot name already exists',
            code: 'slot_name_conflict',
        }, 409));

        try {
            await createCloudSaveSlot({
                ownerId: USER_ID,
                slotName: 'Alpha',
                payload: { scenarioName: 'Alpha' },
            });
            throw new Error('Expected createCloudSaveSlot to reject');
        } catch (error) {
            expect(isCloudSaveSlotNameConflictError(error)).toBe(true);
        }
    });

    it('maps Supabase pool exhaustion to a user-facing cloud saves error', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({
            error: 'Cloud saves are temporarily unavailable because the database connection pool is saturated. Try again in a minute.',
            code: 'supabase_pool_saturated',
        }, 503));

        await expect(listCloudSaveSlots(USER_ID)).rejects.toThrow(
            'Cloud saves are temporarily unavailable because the database connection pool is saturated.'
        );
    });

    it('does not call the API while Supabase pool backoff is active', async () => {
        noteSupabasePoolTimeout();

        await expect(listCloudSaveSlots(USER_ID)).rejects.toThrow(
            'Cloud saves are temporarily unavailable because the database connection pool is saturated.'
        );
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('throws clear error when session token is missing', async () => {
        getSessionTokenMock.mockResolvedValueOnce(null);
        await expect(listCloudSaveSlots(USER_ID)).rejects.toThrow('Session expired. Please sign in again.');
    });

    it('normalizes slot names before sending them to the API', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({
            slot: {
                id: SLOT_ID,
                slotName: 'Alpha Beta',
                createdAt: '2026-02-12T12:00:00.000Z',
                updatedAt: '2026-02-12T12:00:00.000Z',
                lastLoadedAt: null,
            },
        }, 201));

        await createCloudSaveSlot({
            ownerId: USER_ID,
            slotName: '  Alpha\nBeta  ',
            payload: { scenarioName: 'Alpha' },
        });

        expect(normalizeCloudSaveSlotName('  Alpha\nBeta  ')).toBe('Alpha Beta');
        expect(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))).toMatchObject({
            slotName: 'Alpha Beta',
        });
    });

    it('builds a unique autosave slot name from existing names', () => {
        expect(buildUniqueCloudSaveSlotName('New Operation', ['New Operation'])).toBe('New Operation 2');
        expect(buildUniqueCloudSaveSlotName('New Operation', ['New Operation', 'new operation 2'])).toBe('New Operation 3');
        expect(buildUniqueCloudSaveSlotName('  Alpha\nBeta  ', ['alpha beta'])).toBe('Alpha Beta 2');
    });

    it('keeps unique autosave slot names within the slot name limit', () => {
        const longName = 'A'.repeat(MAX_CLOUD_SAVE_SLOT_NAME_LENGTH);
        const unique = buildUniqueCloudSaveSlotName(longName, [longName]);

        expect(unique).toHaveLength(MAX_CLOUD_SAVE_SLOT_NAME_LENGTH);
        expect(unique.endsWith(' 2')).toBe(true);
    });

    it('rejects oversized payloads before calling the API', async () => {
        await expect(createCloudSaveSlot({
            ownerId: USER_ID,
            slotName: 'Too Large',
            payload: { scenarioName: 'x'.repeat(MAX_CLOUD_SAVE_PAYLOAD_BYTES) },
        })).rejects.toThrow('Cloud save payload is too large');

        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects invalid client ids before calling the API', async () => {
        await expect(listCloudSaveSlots('user-1')).rejects.toThrow('Owner id is invalid.');
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
