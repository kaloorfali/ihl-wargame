import { Faction, MapUnit, UnitDefinition, UnitRangePurpose } from '../types';

export const UNIT_RANGE_PURPOSES: Array<{
    value: UnitRangePurpose;
    label: string;
    shortLabel: string;
    description: string;
}> = [
    {
        value: 'ENGAGEMENT',
        label: 'Engagement',
        shortLabel: 'Engagement',
        description: 'Weapon or effective tactical engagement range.',
    },
    {
        value: 'HARM_RADIUS',
        label: 'Harm radius',
        shortLabel: 'Harm',
        description: 'Civilian exposure or expected harm area for attacks near this unit.',
    },
    {
        value: 'PROTECTED_BUFFER',
        label: 'Protected buffer',
        shortLabel: 'Protected',
        description: 'Caution buffer around protected persons, sites, or civilian objects.',
    },
    {
        value: 'OBSERVATION',
        label: 'Observation',
        shortLabel: 'Observation',
        description: 'Sensor, visibility, or observation range.',
    },
];

export const UNIT_RANGE_PURPOSE_VALUES = UNIT_RANGE_PURPOSES.map(purpose => purpose.value);

const PROTECTED_UNIT_IDS = new Set(['HOSPITAL', 'SCHOOL', 'RELIGIOUS', 'REFUGEE_CAMP']);
const CIVILIAN_UNIT_CATEGORIES = new Set(['CIVILIAN', 'INFRASTRUCTURE', 'PERSONNEL']);

export function isUnitRangePurpose(value: unknown): value is UnitRangePurpose {
    return typeof value === 'string' && UNIT_RANGE_PURPOSE_VALUES.includes(value as UnitRangePurpose);
}

export function getUnitRangePurposeMeta(purpose: UnitRangePurpose) {
    return UNIT_RANGE_PURPOSES.find(entry => entry.value === purpose) ?? UNIT_RANGE_PURPOSES[0];
}

export function inferUnitRangePurpose(unit: MapUnit, definition?: UnitDefinition): UnitRangePurpose {
    const unitId = unit.type.toUpperCase();
    const capabilities = [
        ...(unit.capabilities ?? []),
        ...(definition?.capabilities ?? []),
        definition?.label ?? '',
    ].join(' ').toLowerCase();

    if (
        PROTECTED_UNIT_IDS.has(unitId) ||
        unit.status === 'MEDICAL' ||
        definition?.categoryId === 'cat_protected' ||
        capabilities.includes('protected status') ||
        capabilities.includes('medical care') ||
        capabilities.includes('cultural protection')
    ) {
        return 'PROTECTED_BUFFER';
    }

    if (unit.faction === Faction.CIV || (definition?.type && CIVILIAN_UNIT_CATEGORIES.has(definition.type))) {
        return 'HARM_RADIUS';
    }

    return 'ENGAGEMENT';
}

export function getEffectiveUnitRangePurpose(unit: MapUnit, definition?: UnitDefinition): UnitRangePurpose {
    return isUnitRangePurpose(unit.rangePurpose)
        ? unit.rangePurpose
        : inferUnitRangePurpose(unit, definition);
}

export function getUnitRangeMapStyle(purpose: UnitRangePurpose, factionColor: string) {
    switch (purpose) {
        case 'HARM_RADIUS':
            return {
                color: '#f97316',
                fillColor: '#f97316',
                dashArray: '4 4',
            };
        case 'PROTECTED_BUFFER':
            return {
                color: '#22c55e',
                fillColor: '#22c55e',
                dashArray: '2 5',
            };
        case 'OBSERVATION':
            return {
                color: '#38bdf8',
                fillColor: '#38bdf8',
                dashArray: '10 4 2 4',
            };
        case 'ENGAGEMENT':
        default:
            return {
                color: factionColor,
                fillColor: factionColor,
                dashArray: '8 6',
            };
    }
}
