import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MapArrow } from '../../../../types';
import { OSMDataProvider } from './index';

const attack: MapArrow = {
    id: 'attack',
    from: { lat: 50, lng: 10 },
    to: { lat: 50.5, lng: 10 },
    color: '#f00',
    arrowType: 'ATTACK',
    burstRadius: 100,
};

const answerWith = (status: number, body: unknown) => {
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
};

describe('IHL search with OpenStreetMap', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('asks once, about the target, however long the attack is', async () => {
        const fetchMock = answerWith(200, {
            elements: [{ id: 1, type: 'node', lat: 50.5005, lon: 10, tags: { amenity: 'hospital', name: 'Test Hospital' } }],
        });

        const result = await new OSMDataProvider().analyzeArrow(attack);

        expect(fetchMock).toHaveBeenCalledOnce();
        expect(String(fetchMock.mock.calls[0][1]?.body)).toContain('50.5,10');
        expect(result).toMatchObject({ riskLevel: 'HIGH', citation: 'Art 19 GC IV' });
    });

    it('never calls a target clear when the lookup failed', async () => {
        answerWith(400, { error: 'unavailable' });

        const provider = new OSMDataProvider();
        const result = await provider.analyzeArrow(attack);

        expect(result.warning).toContain('nothing was checked');
        await expect(provider.searchProtectedSites(attack.to, 'HOSPITAL')).rejects.toThrow();
    });
});
