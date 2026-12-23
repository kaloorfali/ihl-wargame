import {
    BuildingClassificationSource,
    BuildingControlStatus,
    BuildingLegalStatus,
    BuildingMilitaryUse,
    Faction,
    FactionDefinition,
    MapBuildingClassification,
    MapTheme,
    Position,
    ColorMode,
} from '../types';
import { generateId } from './id';
import { getFactionColor } from './mapUtils';
import { sanitizeColor, sanitizeLabel } from './sanitize';
import { haversineDistance, isGeoPoint, metersToLatitudeDegrees, metersToLongitudeDegrees } from './spatial';

const MAX_RENDERABLE_MAP_FEATURE_FOOTPRINTS = 16;
const MAX_RENDERABLE_MAP_FEATURE_DIAGONAL_METERS = 1500;

export const BUILDING_LEGAL_STATUS_META: Record<BuildingLegalStatus, { label: string; shortLabel: string; color: string }> = {
    CIVILIAN_OBJECT: { label: 'Civilian Object', shortLabel: 'Civilian', color: '#facc15' },
    MILITARY_OBJECTIVE: { label: 'Military Objective', shortLabel: 'Military', color: '#ef4444' },
    PROTECTED_MEDICAL: { label: 'Protected Medical Facility', shortLabel: 'Medical', color: '#22c55e' },
    PROTECTED_EDUCATIONAL: { label: 'Protected Educational Site', shortLabel: 'School', color: '#38bdf8' },
    PROTECTED_RELIGIOUS: { label: 'Protected Religious Site', shortLabel: 'Religious', color: '#a78bfa' },
    CULTURAL_PROPERTY: { label: 'Cultural Property', shortLabel: 'Cultural', color: '#fb923c' },
    DUAL_USE: { label: 'Dual-Use Object', shortLabel: 'Dual-use', color: '#f97316' },
    UNKNOWN: { label: 'Unclassified', shortLabel: 'Unknown', color: '#94a3b8' },
};

export const BUILDING_CONTROL_STATUS_META: Record<BuildingControlStatus, { label: string }> = {
    CONTROLLED: { label: 'Controlled' },
    OCCUPIED: { label: 'Occupied' },
    CONTESTED: { label: 'Contested' },
    ABANDONED: { label: 'Abandoned' },
    UNKNOWN: { label: 'Unknown' },
};

export const BUILDING_MILITARY_USE_META: Record<BuildingMilitaryUse, { label: string }> = {
    NONE: { label: 'No military use observed' },
    OBSERVED: { label: 'Military activity observed' },
    SUSPECTED: { label: 'Military use suspected' },
    CONFIRMED: { label: 'Military use confirmed' },
    UNKNOWN: { label: 'Military use unknown' },
};

export const getBuildingLegalStatusMeta = (status: BuildingLegalStatus) =>
    BUILDING_LEGAL_STATUS_META[status] ?? BUILDING_LEGAL_STATUS_META.UNKNOWN;

export const getBuildingControlStatusMeta = (status: BuildingControlStatus | undefined) =>
    BUILDING_CONTROL_STATUS_META[status ?? 'UNKNOWN'];

export const getBuildingMilitaryUseMeta = (status: BuildingMilitaryUse | undefined) =>
    BUILDING_MILITARY_USE_META[status ?? 'UNKNOWN'];

export const normalizeBuildingFootprint = (footprint: Position[] | null | undefined, fallbackCenter: Position): Position[] => {
    const cleanFootprint = (footprint ?? []).filter(isGeoPoint).map((point) => ({ lat: point.lat, lng: point.lng }));
    return cleanFootprint.length >= 3 ? cleanFootprint : createRectangularBuildingFootprint(fallbackCenter);
};

const getFootprintArea = (footprint: Position[]): number => {
    if (footprint.length < 3) {
        return 0;
    }

    return Math.abs(footprint.reduce((sum, point, index) => {
        const next = footprint[(index + 1) % footprint.length];
        return sum + point.lng * next.lat - next.lng * point.lat;
    }, 0) / 2);
};

export const normalizeBuildingFootprints = (
    footprints: Position[][] | null | undefined,
    fallbackFootprint: Position[],
): Position[][] => {
    const normalized = (footprints ?? [])
        .map((footprint) => normalizeBuildingFootprint(footprint, fallbackFootprint[0] ?? { lat: 0, lng: 0 }))
        .filter((footprint) => footprint.length >= 3);

    if (normalized.length > 0) {
        return normalized;
    }

    return [fallbackFootprint];
};

export const getBuildingClassificationFootprints = (
    building: Pick<MapBuildingClassification, 'footprint' | 'footprints'>,
): Position[][] => (
    (building.footprints?.length ? building.footprints : [building.footprint])
        .filter((footprint) => footprint.length >= 3)
);

export const getPrimaryBuildingFootprint = (footprints: Position[][]): Position[] => (
    footprints.reduce<Position[] | null>((largest, footprint) => (
        !largest || getFootprintArea(footprint) > getFootprintArea(largest) ? footprint : largest
    ), null) ?? []
);

export const getBuildingCentroid = (footprint: Position[] | null | undefined, fallback?: Position): Position => {
    const cleanFootprint = (footprint ?? []).filter(isGeoPoint);
    if (cleanFootprint.length === 0) {
        return fallback ?? { lat: 0, lng: 0 };
    }

    return {
        lat: cleanFootprint.reduce((sum, point) => sum + point.lat, 0) / cleanFootprint.length,
        lng: cleanFootprint.reduce((sum, point) => sum + point.lng, 0) / cleanFootprint.length,
    };
};

const getFootprintsBounds = (footprints: Position[][]) => {
    const points = footprints.flat().filter(isGeoPoint);
    if (points.length === 0) {
        return null;
    }

    return points.reduce((bounds, point) => ({
        north: Math.max(bounds.north, point.lat),
        south: Math.min(bounds.south, point.lat),
        east: Math.max(bounds.east, point.lng),
        west: Math.min(bounds.west, point.lng),
    }), {
        north: -Infinity,
        south: Infinity,
        east: -Infinity,
        west: Infinity,
    });
};

export const getBuildingClassificationGeometryStats = (
    building: Pick<MapBuildingClassification, 'footprint' | 'footprints'>,
): { footprintCount: number; diagonalMeters: number } => {
    const footprints = getBuildingClassificationFootprints(building);
    const bounds = getFootprintsBounds(footprints);
    if (!bounds) {
        return { footprintCount: 0, diagonalMeters: 0 };
    }

    return {
        footprintCount: footprints.length,
        diagonalMeters: haversineDistance(
            { lat: bounds.north, lng: bounds.west },
            { lat: bounds.south, lng: bounds.east },
        ),
    };
};

export const isRenderableMapFeatureBuildingClassification = (
    building: Pick<MapBuildingClassification, 'footprint' | 'footprints' | 'source' | 'sourceFeatureId'>,
): boolean => {
    if (building.source === 'MANUAL' || !building.sourceFeatureId) {
        return true;
    }

    const stats = getBuildingClassificationGeometryStats(building);
    return stats.footprintCount > 0
        && stats.footprintCount <= MAX_RENDERABLE_MAP_FEATURE_FOOTPRINTS
        && stats.diagonalMeters <= MAX_RENDERABLE_MAP_FEATURE_DIAGONAL_METERS;
};

export const createRectangularBuildingFootprint = (center: Position, sizeMeters = 28): Position[] => {
    const half = Math.max(4, sizeMeters / 2);
    const dLat = metersToLatitudeDegrees(half);
    const dLng = metersToLongitudeDegrees(half, center.lat);

    return [
        { lat: center.lat + dLat, lng: center.lng - dLng },
        { lat: center.lat + dLat, lng: center.lng + dLng },
        { lat: center.lat - dLat, lng: center.lng + dLng },
        { lat: center.lat - dLat, lng: center.lng - dLng },
    ];
};

export const getBuildingClassificationColor = (
    building: Pick<MapBuildingClassification, 'color' | 'factionId' | 'legalStatus'>,
    factions: FactionDefinition[],
    colorMode: ColorMode,
    mapTheme: MapTheme,
): string => {
    if (building.color) {
        return sanitizeColor(building.color, BUILDING_LEGAL_STATUS_META.UNKNOWN.color);
    }

    if (building.factionId) {
        return getFactionColor(building.factionId, factions, colorMode, mapTheme);
    }

    return getBuildingLegalStatusMeta(building.legalStatus).color;
};

export const getBuildingClassificationFactionLabel = (
    building: Pick<MapBuildingClassification, 'factionId'>,
    factions: FactionDefinition[],
): string | undefined => {
    if (!building.factionId) {
        return undefined;
    }

    return factions.find((faction) => faction.id === building.factionId)?.label ?? building.factionId;
};

export const getBuildingClassificationTitle = (
    building: Pick<MapBuildingClassification, 'label' | 'factionId' | 'legalStatus'>,
    factions: FactionDefinition[],
): string => (
    building.label
    || getBuildingClassificationFactionLabel(building, factions)
    || getBuildingLegalStatusMeta(building.legalStatus).shortLabel
);

export const getBuildingClassificationSubtitle = (
    building: Pick<MapBuildingClassification, 'label' | 'factionId' | 'legalStatus'>,
    factions: FactionDefinition[],
): string => {
    const legalMeta = getBuildingLegalStatusMeta(building.legalStatus);
    const factionLabel = getBuildingClassificationFactionLabel(building, factions);

    if (factionLabel && building.label) {
        return `${factionLabel} - ${legalMeta.label}`;
    }

    return legalMeta.label;
};

export interface CreateBuildingClassificationInput {
    center: Position;
    footprint?: Position[];
    footprints?: Position[][];
    selectedFaction?: Faction;
    factions?: FactionDefinition[];
    legalStatus?: BuildingLegalStatus;
    controlStatus?: BuildingControlStatus;
    militaryUse?: BuildingMilitaryUse;
    source?: BuildingClassificationSource;
    sourceFeatureId?: string;
    label?: string;
    notes?: string;
    classificationReason?: string;
    observedUse?: string;
    protectedFunction?: string;
    classificationNotes?: string;
    evidence?: string[];
    color?: string;
    heightMeters?: number;
    baseMeters?: number;
}

export function createBuildingClassification(input: CreateBuildingClassificationInput): MapBuildingClassification {
    const factionExists = input.selectedFaction && (
        !input.factions?.length || input.factions.some((faction) => faction.id === input.selectedFaction)
    );
    const factionId = factionExists ? input.selectedFaction : undefined;
    const legalStatus = input.legalStatus ?? (factionId === 'CIV' ? 'CIVILIAN_OBJECT' : 'UNKNOWN');
    const fallbackFootprint = normalizeBuildingFootprint(input.footprint, input.center);
    const footprints = normalizeBuildingFootprints(input.footprints, fallbackFootprint);
    const footprint = getPrimaryBuildingFootprint(footprints);
    const centroid = getBuildingCentroid(footprints.flat(), input.center);

    return {
        id: generateId(),
        footprint,
        footprints: footprints.length > 1 ? footprints : undefined,
        centroid,
        legalStatus,
        factionId,
        controlStatus: input.controlStatus ?? (factionId ? 'CONTROLLED' : 'UNKNOWN'),
        militaryUse: input.militaryUse ?? 'UNKNOWN',
        source: input.source ?? 'MANUAL',
        sourceFeatureId: input.sourceFeatureId,
        label: input.label ? sanitizeLabel(input.label, 80) : undefined,
        notes: input.notes,
        classificationReason: input.classificationReason,
        observedUse: input.observedUse,
        protectedFunction: input.protectedFunction,
        classificationNotes: input.classificationNotes,
        evidence: input.evidence,
        color: input.color ? sanitizeColor(input.color, getBuildingLegalStatusMeta(legalStatus).color) : undefined,
        heightMeters: input.heightMeters,
        baseMeters: input.baseMeters,
        updatedAt: Date.now(),
    };
}
