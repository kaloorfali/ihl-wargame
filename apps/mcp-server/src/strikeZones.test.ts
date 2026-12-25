import { describe, expect, it } from 'vitest';
import type { MapArrow, MapZone } from '../../../types';
import { getStrikeZoneImpacts } from './strikeZones';

const suggestsProtection = (label: string): boolean => {
    const position = { lat: 1, lng: 1 };
    const [impact] = getStrikeZoneImpacts({
        arrows: [{ id: 'arrow', arrowType: 'ATTACK', from: position, to: position } as MapArrow],
        zones: [{ id: 'zone', type: 'CIRCLE', position, radius: 10, label } as MapZone],
    });
    return impact.labelSuggestsProtection;
};

describe('getStrikeZoneImpacts', () => {
    it.each(['Field hospitals', 'IDP camp', 'Refugee shelter', 'No-strike zone', 'Upper dam', 'Red Cross'])('sees protection in "%s"', (label) => {
        expect(suggestsProtection(label)).toBe(true);
    });

    it.each(['Amsterdam', 'Churchill Bridge', 'Midpoint', 'Hospitality centre'])('sees none in "%s"', (label) => {
        expect(suggestsProtection(label)).toBe(false);
    });
});
