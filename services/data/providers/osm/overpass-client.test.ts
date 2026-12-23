import { afterEach, describe, expect, it, vi } from 'vitest';
import { OverpassClient } from './overpass-client';

describe('OverpassClient coordinate parsing', () => {
    const client = new OverpassClient() as unknown as {
        parseElement: (element: Record<string, unknown>, targetLat: number, targetLng: number) => unknown;
        parseToProtectedSite: (element: Record<string, unknown>, category: 'SCHOOL' | 'HOSPITAL' | 'RELIGIOUS') => unknown;
    };

    it('keeps facilities located on the equator and prime meridian', () => {
        const facility = client.parseElement({
            id: 1,
            type: 'node',
            lat: 0,
            lon: 0,
            tags: {
                amenity: 'school',
                name: 'Equator School',
            },
        }, 0, 0);

        expect(facility).toMatchObject({
            name: 'Equator School',
            location: { lat: 0, lng: 0 },
        });
    });

    it('keeps protected sites when one coordinate is zero', () => {
        const site = client.parseToProtectedSite({
            id: 42,
            type: 'way',
            center: {
                lat: 0,
                lon: 32.1,
            },
            tags: {
                name: 'Meridian Hospital',
            },
        }, 'HOSPITAL');

        expect(site).toEqual({
            id: 'HOSPITAL-42',
            name: 'Meridian Hospital',
            location: { lat: 0, lng: 32.1 },
        });
    });
});

describe('OverpassClient without an answer', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    const search = async (fetchImplementation: (init: RequestInit) => Promise<Response>, signal?: AbortSignal) => {
        vi.useFakeTimers();
        vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => fetchImplementation(init)));
        const result = new OverpassClient().searchFacilities(59.8, 17.6, 500, { signal }).then(
            (facilities) => ({ facilities }),
            (error: Error) => ({ error: error.message }),
        );
        await vi.advanceTimersByTimeAsync(90_000);
        return result;
    };
    const untilAborted = (init: RequestInit) => new Promise<Response>((_, reject) => {
        const abort = () => reject(new DOMException('Aborted', 'AbortError'));
        if (init.signal?.aborted) abort();
        init.signal?.addEventListener('abort', abort);
    });

    it('fails instead of finding nothing when the server is too slow', async () => {
        await expect(search(untilAborted)).resolves.toEqual({ error: expect.stringContaining('timeout') });
    });

    it('fails instead of finding nothing when the server gave up', async () => {
        const gaveUp = JSON.stringify({ elements: [], remark: 'runtime error: Query timed out' });
        await expect(search(async () => new Response(gaveUp))).resolves.toEqual({ error: expect.any(String) });
    });

    it('is quiet when the user has moved on', async () => {
        await expect(search(untilAborted, AbortSignal.abort())).resolves.toEqual({ facilities: [] });
    });
});
