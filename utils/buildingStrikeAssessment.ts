import {
    BuildingLegalStatus,
    MapArrow,
    MapBuildingClassification,
    Position,
    ScenarioState,
} from '../types';
import { haversineDistance, projectWebMercator } from './spatial';

export type BuildingStrikeRiskLevel = 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export interface BuildingStrikeImpact {
    arrowId: string;
    buildingId: string;
    building: MapBuildingClassification;
    impactPoint: Position;
    distanceFromImpactMeters: number;
    blastRadiusMeters: number;
    insideFootprint: boolean;
    insideBlastRadius: boolean;
    riskLevel: BuildingStrikeRiskLevel;
    warning: string;
}

const PROTECTED_STATUSES = new Set<BuildingLegalStatus>([
    'PROTECTED_MEDICAL',
    'PROTECTED_EDUCATIONAL',
    'PROTECTED_RELIGIOUS',
    'CULTURAL_PROPERTY',
]);

const getRiskLevelForBuilding = (building: MapBuildingClassification): BuildingStrikeRiskLevel => {
    if (PROTECTED_STATUSES.has(building.legalStatus)) {
        return 'HIGH';
    }

    if (building.legalStatus === 'CIVILIAN_OBJECT') {
        return 'HIGH';
    }

    if (building.legalStatus === 'DUAL_USE' || building.legalStatus === 'UNKNOWN') {
        return 'MEDIUM';
    }

    if (building.militaryUse === 'CONFIRMED') {
        return 'LOW';
    }

    return 'INFO';
};

const pointInPolygon = (point: Position, polygon: Position[]): boolean => {
    if (polygon.length < 3) {
        return false;
    }

    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
        const xi = polygon[i].lng;
        const yi = polygon[i].lat;
        const xj = polygon[j].lng;
        const yj = polygon[j].lat;
        const intersects = ((yi > point.lat) !== (yj > point.lat))
            && point.lng < ((xj - xi) * (point.lat - yi)) / ((yj - yi) || Number.EPSILON) + xi;
        if (intersects) {
            inside = !inside;
        }
    }
    return inside;
};

const distancePointToSegmentMeters = (point: Position, start: Position, end: Position): number => {
    const projectedPoint = projectWebMercator(point);
    const projectedStart = projectWebMercator(start);
    const projectedEnd = projectWebMercator(end);
    const dx = projectedEnd.x - projectedStart.x;
    const dy = projectedEnd.y - projectedStart.y;
    const lengthSquared = dx * dx + dy * dy;

    if (lengthSquared === 0) {
        return haversineDistance(point, start);
    }

    const t = Math.max(0, Math.min(1, (
        ((projectedPoint.x - projectedStart.x) * dx) + ((projectedPoint.y - projectedStart.y) * dy)
    ) / lengthSquared));
    const closest = {
        x: projectedStart.x + t * dx,
        y: projectedStart.y + t * dy,
    };
    const deltaX = projectedPoint.x - closest.x;
    const deltaY = projectedPoint.y - closest.y;
    return Math.sqrt(deltaX * deltaX + deltaY * deltaY);
};

const getDistanceToFootprintMeters = (point: Position, footprint: Position[]): { distance: number; inside: boolean } => {
    if (footprint.length < 3) {
        return { distance: Number.POSITIVE_INFINITY, inside: false };
    }

    if (pointInPolygon(point, footprint)) {
        return { distance: 0, inside: true };
    }

    let distance = Number.POSITIVE_INFINITY;
    for (let index = 0; index < footprint.length; index += 1) {
        const start = footprint[index];
        const end = footprint[(index + 1) % footprint.length];
        distance = Math.min(distance, distancePointToSegmentMeters(point, start, end));
    }

    return { distance, inside: false };
};

const buildImpactWarning = (
    building: MapBuildingClassification,
    riskLevel: BuildingStrikeRiskLevel,
    distance: number,
    radius: number,
): string => {
    const name = building.label || `Building ${building.id.slice(0, 6)}`;
    const status = building.legalStatus.replace(/_/g, ' ').toLowerCase();
    const distanceText = distance === 0 ? 'at the impact point' : `${Math.round(distance)}m from impact`;
    const radiusText = `${Math.round(radius)}m effects radius`;

    if (riskLevel === 'HIGH') {
        return `${name} is classified as ${status} and is ${distanceText} inside the ${radiusText}. Assess distinction, proportionality, and feasible precautions before treating this attack as lawful.`;
    }

    if (riskLevel === 'MEDIUM') {
        return `${name} is ${status} and is ${distanceText} inside the ${radiusText}. The legal assessment depends on verified military use, civilian presence, and available precautions.`;
    }

    return `${name} is ${distanceText} inside the ${radiusText}. Record classification assumptions for post-strike review.`;
};

export function getArrowBuildingImpacts(
    arrow: MapArrow,
    buildings: MapBuildingClassification[] | undefined,
): BuildingStrikeImpact[] {
    if (arrow.arrowType !== 'ATTACK' || !arrow.burstRadius || arrow.burstRadius <= 0 || !buildings?.length) {
        return [];
    }

    return buildings
        .map((building): BuildingStrikeImpact | null => {
            const { distance, inside } = getDistanceToFootprintMeters(arrow.to, building.footprint);
            const insideBlastRadius = inside || distance <= (arrow.burstRadius ?? 0);
            if (!insideBlastRadius) {
                return null;
            }

            const riskLevel = getRiskLevelForBuilding(building);
            return {
                arrowId: arrow.id,
                buildingId: building.id,
                building,
                impactPoint: arrow.to,
                distanceFromImpactMeters: distance,
                blastRadiusMeters: arrow.burstRadius ?? 0,
                insideFootprint: inside,
                insideBlastRadius,
                riskLevel,
                warning: buildImpactWarning(building, riskLevel, distance, arrow.burstRadius ?? 0),
            };
        })
        .filter((impact): impact is BuildingStrikeImpact => impact !== null)
        .sort((left, right) => (
            left.distanceFromImpactMeters - right.distanceFromImpactMeters
            || left.buildingId.localeCompare(right.buildingId)
        ));
}

export function getScenarioBuildingStrikeImpacts(state: ScenarioState): BuildingStrikeImpact[] {
    return state.arrows.flatMap((arrow) => getArrowBuildingImpacts(arrow, state.buildingClassifications));
}
