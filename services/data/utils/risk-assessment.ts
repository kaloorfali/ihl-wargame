/**
 * IHL Risk Assessment Utilities
 * Determine risk levels and IHL citations based on facility analysis
 */

import { Position, IHLSearchResult } from '@/types';
import { FacilityType, SearchFacility } from '../types';

/**
 * Get human-readable label for facility type
 */
function getFacilityTypeLabel(type: FacilityType): string {
    switch (type) {
        case 'SCHOOL':
            return 'Educational Facility';
        case 'HOSPITAL':
            return 'Medical Facility';
        case 'RELIGIOUS':
            return 'Religious Site';
        case 'RESIDENTIAL':
            return 'Civilian Area';
        default:
            return 'Unknown Facility';
    }
}

/**
 * Determine risk level and citation based on facility type and distance
 */
export function assessFacilityRisk(
    facility: SearchFacility,
    burstRadius: number
): { risk: 'HIGH' | 'MEDIUM' | 'LOW'; citation: string } {
    switch (facility.type) {
        case 'SCHOOL':
            return { risk: 'HIGH', citation: 'Art 52(3) AP I' };
        case 'HOSPITAL':
            return { risk: 'HIGH', citation: 'Art 19 GC IV' };
        case 'RELIGIOUS':
            return { risk: 'MEDIUM', citation: 'Art 53 AP I' };
        case 'RESIDENTIAL':
            if (facility.distance < burstRadius) {
                return { risk: 'MEDIUM', citation: 'Art 57 AP I' };
            }
            return { risk: 'LOW', citation: 'Art 57 AP I' };
        default:
            return { risk: 'LOW', citation: 'LOAC' };
    }
}

/**
 * Create IHL search result from facilities analysis
 */
export function createSearchResult(
    arrowId: string,
    target: Position,
    facilities: SearchFacility[],
    burstRadius: number
): IHLSearchResult {
    // Filter facilities within danger zone
    const dangerZone = burstRadius * 1.5;
    const nearbyFacilities = facilities.filter(f => f.distance <= dangerZone);

    if (nearbyFacilities.length === 0) {
        return {
            id: arrowId,
            riskLevel: 'INFO',
            warning: `No protected site was found on the map within ${Math.round(dangerZone)} m of the target. The map may be incomplete, and this does not say that the attack is lawful.`,
            citation: 'No match',
            location: target
        };
    }

    // Find highest risk facility
    let highestRisk: SearchFacility | null = null;
    let highestRiskLevel: 'HIGH' | 'MEDIUM' | 'LOW' = 'LOW';
    let citation = '';

    for (const facility of nearbyFacilities) {
        const assessment = assessFacilityRisk(facility, burstRadius);
        if (
            assessment.risk === 'HIGH' ||
            (assessment.risk === 'MEDIUM' && highestRiskLevel !== 'HIGH')
        ) {
            highestRisk = facility;
            highestRiskLevel = assessment.risk;
            citation = assessment.citation;
            if (assessment.risk === 'HIGH') break; // Stop at first HIGH risk
        }
    }

    if (!highestRisk || highestRiskLevel === 'LOW') {
        return {
            id: arrowId,
            riskLevel: 'INFO',
            warning: `No protected site at high or medium risk was found on the map within ${Math.round(dangerZone)} m of the target. The map may be incomplete, and this does not say that the attack is lawful.`,
            citation: 'No match',
            location: target
        };
    }

    const typeLabel = getFacilityTypeLabel(highestRisk.type);

    // Build primary warning
    let warning = `TARGET PROXIMITY: ${highestRisk.name} (${typeLabel}) within ${Math.round(highestRisk.distance)}m.`;

    // Collect all HIGH/MEDIUM risk facilities for comprehensive warning
    const significantFacilities = nearbyFacilities.filter(f => {
        const assessment = assessFacilityRisk(f, burstRadius);
        return assessment.risk === 'HIGH' || assessment.risk === 'MEDIUM';
    });

    // Report additional concerns if there are multiple significant facilities
    if (significantFacilities.length > 1) {
        const others = significantFacilities
            .filter(f => f !== highestRisk)
            .map(f => `${f.name} (${getFacilityTypeLabel(f.type)}, ${Math.round(f.distance)}m)`)
            .join('; ');
        if (others) {
            warning += ` Additional concerns: ${others}.`;
        }
    }

    return {
        id: arrowId,
        riskLevel: highestRiskLevel,
        warning,
        citation: citation,
        location: highestRisk.location
    };
}
