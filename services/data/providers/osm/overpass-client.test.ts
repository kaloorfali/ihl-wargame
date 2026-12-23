import { describe, expect, it } from 'vitest';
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
