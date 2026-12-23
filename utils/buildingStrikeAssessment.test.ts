import { describe, expect, it } from 'vitest';
import { MapArrow, MapBuildingClassification } from '../types';
import { createBuildingClassification } from './buildingClassification';
import { getArrowBuildingImpacts } from './buildingStrikeAssessment';

const attackArrow: MapArrow = {
    id: 'attack-1',
    from: { lat: 50, lng: 10 },
    to: { lat: 50.0004, lng: 10.0004 },
    color: '#ef4444',
    arrowType: 'ATTACK',
    burstRadius: 120,
};

const createBuilding = (
    id: string,
    lat: number,
    lng: number,
    legalStatus: MapBuildingClassification['legalStatus'],
): MapBuildingClassification => ({
    ...createBuildingClassification({
        center: { lat, lng },
        legalStatus,
        source: 'MANUAL',
    }),
    id,
});

describe('buildingStrikeAssessment', () => {
    it('flags protected buildings inside an attack blast radius as high risk', () => {
        const hospital = createBuilding('hospital-1', 50.00045, 10.00045, 'PROTECTED_MEDICAL');

        const impacts = getArrowBuildingImpacts(attackArrow, [hospital]);

        expect(impacts).toHaveLength(1);
        expect(impacts[0]).toMatchObject({
            buildingId: 'hospital-1',
            riskLevel: 'HIGH',
            insideBlastRadius: true,
        });
        expect(impacts[0].warning).toContain('distinction');
    });

    it('ignores buildings outside the blast radius', () => {
        const school = createBuilding('school-1', 50.02, 10.02, 'PROTECTED_EDUCATIONAL');

        expect(getArrowBuildingImpacts(attackArrow, [school])).toHaveLength(0);
    });

    it('does not assess movement arrows as strike impacts', () => {
        const civilianBuilding = createBuilding('civilian-1', 50.00045, 10.00045, 'CIVILIAN_OBJECT');

        expect(getArrowBuildingImpacts({ ...attackArrow, arrowType: 'MOVEMENT' }, [civilianBuilding])).toHaveLength(0);
    });
});
