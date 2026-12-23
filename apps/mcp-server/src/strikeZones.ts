import type { MapZone, Position, ScenarioState } from '../../../types';

export interface StrikeZoneImpact {
    arrowId: string;
    zoneId: string;
    zoneLabel?: string;
    /** 0 when the attack is aimed inside the zone. */
    distanceFromZoneMeters: number;
    blastRadiusMeters: number;
    /** The label names something that usually has special protection. Verify it in the scenario. */
    labelSuggestsProtection: boolean;
}

const PROTECTED_LABEL = /hospital|medic|clinic|ambulance|red (cross|crescent)|school|universit|kindergarten|mosque|church|temple|synagogue|religious|shrine|cultur|museum|heritage|refuge|idp|shelter|humanitarian|protected|civilian|no[- ]?(strike|fire)|dam\b|nuclear/i;

const METERS_PER_DEGREE = 111_320;

/** Distance from the point to the edge of the zone. Triangles count as the circle around them. */
function distanceToZone(point: Position, zone: MapZone): number {
    const east = Math.abs(point.lng - zone.position.lng) * METERS_PER_DEGREE * Math.cos((zone.position.lat * Math.PI) / 180);
    const north = Math.abs(point.lat - zone.position.lat) * METERS_PER_DEGREE;
    return zone.type === 'RECTANGLE'
        ? Math.hypot(Math.max(0, east - (zone.width ?? 0) / 2), Math.max(0, north - (zone.height ?? 0) / 2))
        : Math.max(0, Math.hypot(east, north) - (zone.radius ?? 0));
}

/** Zones that attack arrows hit. Buildings have their own, more exact assessment. */
export function getStrikeZoneImpacts(state: Pick<ScenarioState, 'arrows' | 'zones'>): StrikeZoneImpact[] {
    return state.arrows
        .filter((arrow) => arrow.arrowType === 'ATTACK')
        .flatMap((arrow) => (state.zones ?? []).flatMap((zone) => {
            const blastRadiusMeters = arrow.burstRadius ?? 0;
            const distance = distanceToZone(arrow.to, zone);
            return distance > blastRadiusMeters ? [] : [{
                arrowId: arrow.id,
                zoneId: zone.id,
                zoneLabel: zone.label,
                distanceFromZoneMeters: Math.round(distance),
                blastRadiusMeters,
                labelSuggestsProtection: PROTECTED_LABEL.test(zone.label ?? ''),
            }];
        }));
}

export const describeStrikeZoneImpact = (impact: StrikeZoneImpact): string => (
    `Attack arrow ${impact.arrowId} ${impact.distanceFromZoneMeters === 0 ? 'is aimed inside' : 'reaches'} the zone "${impact.zoneLabel ?? impact.zoneId}", `
    + 'whose name suggests protected status. Review distinction, proportionality and precautions.'
);
