import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveRoute } from '../../../routing/index';
import { OverpassClient } from './overpass-client';
import { isSupportedOverpassQuery } from './overpassQuery';

const around = (area: string, tags = '["amenity"="school"]', timeout = 10) =>
    `[out:json][timeout:${timeout}];(node${tags}(${area}););out center;`;

describe('isSupportedOverpassQuery', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('accepts every query the app itself asks', async () => {
        const queries: string[] = [];
        vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
            if (String(url).includes('overpass')) queries.push(String(init?.body));
            return new Response(JSON.stringify({ elements: [] }));
        }));
        const client = new OverpassClient();
        const center = { lat: -33.5, lng: 1e-7 };
        await client.searchFacilities(center.lat, center.lng, 5000);
        for (const category of ['SCHOOL', 'HOSPITAL', 'RELIGIOUS'] as const) {
            await client.searchProtectedSites(center, category, 50_000);
            await client.searchProtectedSitesEnhanced(center, category);
        }
        await resolveRoute({ start: { lat: 69.6, lng: 18.9 }, end: { lat: 69.8, lng: 19.3 }, snapMode: 'ROAD' });

        expect(queries.length).toBeGreaterThanOrEqual(8);
        for (const query of queries) {
            expect(isSupportedOverpassQuery(query), query).toBe(true);
        }
    });

    it.each([
        ['something else than Overpass', 'hello'],
        ['no area', '[out:json][timeout:10];(node["amenity"="school"];);out center;'],
        ['too large a circle', around('around:50001,59,18')],
        ['too large a box', around('59,18,60,19')],
        ['a place outside the world', around('around:100,95,18')],
        ['too long a time', around('around:100,59,18', undefined, 900)],
        ['more memory', '[out:json][timeout:10][maxsize:1073741824];(node["a"](around:1,1,1););out center;'],
        ['a second search', `${around('around:100,59,18')}node["amenity"];out;`],
        ['everything around the results', '[out:json][timeout:10];(node["a"](around:1,1,1);>>;);out geom;'],
        ['a hidden statement in a tag', around('around:100,59,18', '["a"="b"];node["c"]')],
        ['too long a query', around('around:100,59,18', `["a"="${'x'.repeat(5000)}"]`)],
    ])('refuses %s', (_, query) => {
        expect(isSupportedOverpassQuery(query)).toBe(false);
    });
});
