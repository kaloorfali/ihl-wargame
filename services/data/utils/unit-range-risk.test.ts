import { describe, expect, it } from 'vitest';
import type { MapArrow, MapUnit } from '../../../types';
import { analyzeUnitRangeRisks } from './unit-range-risk';

const attackArrow: MapArrow = {
    id: 'attack-1',
    from: { lat: 0, lng: 0 },
    to: { lat: 0, lng: 0.01 },
    color: '#ef4444',
    arrowType: 'ATTACK',
    burstRadius: 100,
};

describe('analyzeUnitRangeRisks', () => {
    it('flags attacks that overlap civilian harm ranges', () => {
        const civilian: MapUnit = {
            id: 'civ-1',
            faction: 'CIV',
            type: 'CIVILIAN',
            position: { lat: 0, lng: 0.005 },
            status: 'ACTIVE',
            rangeMeters: 300,
            rangePurpose: 'HARM_RADIUS',
        };

        const results = analyzeUnitRangeRisks([attackArrow], [civilian]);

        expect(results).toHaveLength(1);
        expect(results[0]).toMatchObject({
            id: 'attack-1:unit-range:civ-1',
            riskLevel: 'HIGH',
            location: civilian.position,
        });
        expect(results[0].warning).toContain('harm radius');
    });

    it('does not flag ordinary engagement ranges as civilian harm', () => {
        const infantry: MapUnit = {
            id: 'blue-1',
            faction: 'BLUE',
            type: 'INFANTRY',
            position: { lat: 0, lng: 0.005 },
            status: 'ACTIVE',
            rangeMeters: 300,
            rangePurpose: 'ENGAGEMENT',
        };

        expect(analyzeUnitRangeRisks([attackArrow], [infantry])).toEqual([]);
    });
});
