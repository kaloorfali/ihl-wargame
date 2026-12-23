import { IHLSearchResult, MapArrow, MapUnit, Position } from '../../../types';
import { calculateDistance } from './distance';
import { getEffectiveUnitRangePurpose, getUnitRangePurposeMeta } from '../../../utils/unitRange';

function samplePathPoints(from: Position, to: Position, intervalMeters = 200): Position[] {
    const totalDistance = calculateDistance(from.lat, from.lng, to.lat, to.lng);
    const points: Position[] = [from];

    if (totalDistance <= intervalMeters) {
        points.push(to);
        return points;
    }

    const segments = Math.ceil(totalDistance / intervalMeters);
    const latStep = (to.lat - from.lat) / segments;
    const lngStep = (to.lng - from.lng) / segments;

    for (let index = 1; index < segments; index += 1) {
        points.push({
            lat: from.lat + latStep * index,
            lng: from.lng + lngStep * index,
        });
    }

    points.push(to);
    return points;
}

function closestPathDistanceMeters(arrow: MapArrow, target: Position): number {
    return samplePathPoints(arrow.from, arrow.to).reduce((closest, point) => {
        const distance = calculateDistance(point.lat, point.lng, target.lat, target.lng);
        return Math.min(closest, distance);
    }, Number.POSITIVE_INFINITY);
}

function formatMeters(value: number): string {
    return `${Math.round(value)}m`;
}

export function analyzeUnitRangeRisks(arrows: MapArrow[], units: MapUnit[]): IHLSearchResult[] {
    const attackArrows = arrows.filter(arrow => arrow.arrowType === 'ATTACK');
    const rangedRiskUnits = units.filter(unit => {
        const rangeMeters = unit.rangeMeters ?? 0;
        const purpose = getEffectiveUnitRangePurpose(unit);
        return rangeMeters > 0 && (purpose === 'HARM_RADIUS' || purpose === 'PROTECTED_BUFFER');
    });

    if (attackArrows.length === 0 || rangedRiskUnits.length === 0) {
        return [];
    }

    const results: IHLSearchResult[] = [];

    for (const arrow of attackArrows) {
        const burstRadius = arrow.burstRadius ?? 50;

        for (const unit of rangedRiskUnits) {
            const purpose = getEffectiveUnitRangePurpose(unit);
            const rangeMeters = unit.rangeMeters ?? 0;
            const closestDistance = closestPathDistanceMeters(arrow, unit.position);
            const overlapThreshold = rangeMeters + burstRadius;

            if (closestDistance > overlapThreshold) {
                continue;
            }

            const purposeMeta = getUnitRangePurposeMeta(purpose);
            const unitLabel = unit.label || unit.type;
            const insideRange = closestDistance <= rangeMeters;
            const riskLevel = purpose === 'PROTECTED_BUFFER' || insideRange ? 'HIGH' : 'MEDIUM';
            const relation = insideRange ? 'passes through' : 'overlaps';

            results.push({
                id: `${arrow.id}:unit-range:${unit.id}`,
                riskLevel,
                warning: `UNIT RANGE RISK: Attack effects ${relation} ${unitLabel} ${purposeMeta.label.toLowerCase()} (${formatMeters(rangeMeters)}). Closest approach approx ${formatMeters(closestDistance)}; modeled blast radius ${formatMeters(burstRadius)}.`,
                citation: purpose === 'PROTECTED_BUFFER'
                    ? 'AP I Arts. 52, 57; protected status precautions'
                    : 'AP I Arts. 51, 57; proportionality and precautions',
                location: unit.position,
            });
        }
    }

    return results;
}
