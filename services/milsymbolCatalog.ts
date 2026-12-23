import type { SymbolStandard, UnitTypeCategory } from '../types';
import { normalizeSidc } from '../utils/symbology';

export type MilsymbolCatalogGroup =
    | 'Command'
    | 'Maneuver'
    | 'Fires'
    | 'Protection'
    | 'Sustainment'
    | 'Air'
    | 'Maritime'
    | 'Civilian';

export interface MilsymbolCatalogEntry {
    id: string;
    label: string;
    description: string;
    sidc: string;
    standard: Exclude<SymbolStandard, 'SIMPLIFIED'>;
    type: UnitTypeCategory;
    categoryId?: string;
    group: MilsymbolCatalogGroup;
    keywords: string[];
    capabilities?: string[];
    defaultLabel?: string;
}

export interface MilsymbolCatalogSearchOptions {
    civilianMode?: boolean;
    limit?: number;
}

const normalizeCatalogEntry = (entry: MilsymbolCatalogEntry): MilsymbolCatalogEntry => ({
    ...entry,
    sidc: normalizeSidc(entry.sidc) || entry.sidc,
});

export const MILSYMBOL_CATALOG: MilsymbolCatalogEntry[] = ([
    {
        id: 'legacy-infantry',
        label: 'Infantry',
        description: 'Dismounted maneuver element.',
        sidc: 'SFGPUCI--------',
        standard: 'MIL-STD-2525',
        type: 'LAND',
        categoryId: 'cat_land',
        group: 'Maneuver',
        keywords: ['rifle', 'dismounted', 'patrol', 'ground'],
        capabilities: ['Small Arms', 'Maneuver', 'Patrol'],
    },
    {
        id: 'legacy-mechanized-infantry',
        label: 'Mechanized Infantry',
        description: 'Infantry element with armored mobility.',
        sidc: 'SFGPUCIZ-------',
        standard: 'MIL-STD-2525',
        type: 'LAND',
        categoryId: 'cat_land',
        group: 'Maneuver',
        keywords: ['ifv', 'mounted', 'mechanized', 'maneuver'],
        capabilities: ['Small Arms', 'IFV Support', 'Rapid Maneuver'],
    },
    {
        id: 'legacy-armor',
        label: 'Armor',
        description: 'Armored direct-fire maneuver element.',
        sidc: 'SFGPUCA--------',
        standard: 'MIL-STD-2525',
        type: 'LAND',
        categoryId: 'cat_land',
        group: 'Maneuver',
        keywords: ['tank', 'tracked', 'direct fire', 'heavy'],
        capabilities: ['Direct Fire', 'Heavy Armor', 'Shock Action'],
    },
    {
        id: 'legacy-recon',
        label: 'Reconnaissance',
        description: 'Scouting, surveillance, and target acquisition element.',
        sidc: 'SFGPUCR--------',
        standard: 'MIL-STD-2525',
        type: 'LAND',
        categoryId: 'cat_land',
        group: 'Maneuver',
        keywords: ['recon', 'scout', 'surveillance', 'isr'],
        capabilities: ['Surveillance', 'Target Acquisition', 'Scout'],
    },
    {
        id: 'legacy-engineer',
        label: 'Engineer',
        description: 'Mobility, counter-mobility, and construction support.',
        sidc: 'SFGPUCE--------',
        standard: 'MIL-STD-2525',
        type: 'LAND',
        categoryId: 'cat_land',
        group: 'Protection',
        keywords: ['breach', 'mobility', 'demolition', 'construction'],
        capabilities: ['Mobility/Counter-Mobility', 'Construction', 'Demolition'],
    },
    {
        id: 'legacy-artillery',
        label: 'Artillery',
        description: 'Indirect fires element.',
        sidc: 'SFGPUCF--------',
        standard: 'MIL-STD-2525',
        type: 'LAND',
        categoryId: 'cat_land',
        group: 'Fires',
        keywords: ['fires', 'cannon', 'indirect', '155'],
        capabilities: ['Indirect Fire', 'Area Denial'],
    },
    {
        id: 'legacy-mortar',
        label: 'Mortar',
        description: 'Organic indirect fire support.',
        sidc: 'SFGPUCFM-------',
        standard: 'MIL-STD-2525',
        type: 'LAND',
        categoryId: 'cat_land',
        group: 'Fires',
        keywords: ['mortar', 'indirect', 'organic fires'],
        capabilities: ['Indirect Fire', 'Organic Support'],
    },
    {
        id: 'legacy-air-defense',
        label: 'Air Defense',
        description: 'Air-defense or radar-capable protection element.',
        sidc: 'SFGPUCD--------',
        standard: 'MIL-STD-2525',
        type: 'LAND',
        categoryId: 'cat_land',
        group: 'Protection',
        keywords: ['air defense', 'radar', 'missile', 'counter air'],
        capabilities: ['Anti-Air', 'Radar'],
    },
    {
        id: 'legacy-hq',
        label: 'Headquarters',
        description: 'Command and control node.',
        sidc: 'SFGPUH---------',
        standard: 'MIL-STD-2525',
        type: 'LAND',
        categoryId: 'cat_land',
        group: 'Command',
        keywords: ['hq', 'command', 'cp', 'control'],
        capabilities: ['Command & Control', 'Communications'],
        defaultLabel: 'HQ',
    },
    {
        id: 'legacy-medical-unit',
        label: 'Medical Unit',
        description: 'Military medical unit with protected-status context.',
        sidc: 'SFGPUSM--------',
        standard: 'MIL-STD-2525',
        type: 'LAND',
        categoryId: 'cat_land',
        group: 'Protection',
        keywords: ['medical', 'medevac', 'aid', 'protected'],
        capabilities: ['Medical Evac', 'First Aid', 'Protected Status'],
    },
    {
        id: 'legacy-supply',
        label: 'Supply',
        description: 'Logistics and sustainment support.',
        sidc: 'SFGPUSS--------',
        standard: 'MIL-STD-2525',
        type: 'LAND',
        categoryId: 'cat_land',
        group: 'Sustainment',
        keywords: ['supply', 'logistics', 'resupply', 'sustainment'],
        capabilities: ['Logistics', 'Resupply'],
    },
    {
        id: 'legacy-rotary-wing',
        label: 'Rotary Wing',
        description: 'Helicopter or rotary-wing aviation asset.',
        sidc: 'SFAPMHA--------',
        standard: 'MIL-STD-2525',
        type: 'AIR',
        categoryId: 'cat_air',
        group: 'Air',
        keywords: ['helo', 'helicopter', 'rotary', 'cas', 'transport'],
        capabilities: ['CAS', 'Transport', 'Air Recon'],
    },
    {
        id: 'legacy-fixed-wing',
        label: 'Fixed Wing',
        description: 'Fixed-wing aviation asset.',
        sidc: 'SFAPMF---------',
        standard: 'MIL-STD-2525',
        type: 'AIR',
        categoryId: 'cat_air',
        group: 'Air',
        keywords: ['aircraft', 'fixed wing', 'jet', 'strike'],
        capabilities: ['Air Strike', 'Air Superiority'],
    },
    {
        id: 'legacy-uav',
        label: 'UAV',
        description: 'Uncrewed aviation asset for ISR or strike.',
        sidc: 'SFAPMFQ--------',
        standard: 'MIL-STD-2525',
        type: 'AIR',
        categoryId: 'cat_air',
        group: 'Air',
        keywords: ['drone', 'uas', 'uav', 'isr', 'strike'],
        capabilities: ['ISR', 'Strike'],
    },
    {
        id: 'legacy-naval',
        label: 'Naval Unit',
        description: 'Surface maritime unit.',
        sidc: 'SFSPCL---------',
        standard: 'MIL-STD-2525',
        type: 'SEA',
        categoryId: 'cat_sea',
        group: 'Maritime',
        keywords: ['naval', 'maritime', 'surface', 'sea'],
        capabilities: ['Naval Support', 'Transport'],
    },
    {
        id: 'legacy-neutral-civilian-group',
        label: 'Civilian Group',
        description: 'Neutral civilian population marker.',
        sidc: 'SNGPUCI--------',
        standard: 'MIL-STD-2525',
        type: 'PERSONNEL',
        categoryId: 'cat_personnel',
        group: 'Civilian',
        keywords: ['civilian', 'neutral', 'crowd', 'population'],
        capabilities: ['Civilian Presence', 'Protected Persons'],
    },
] satisfies MilsymbolCatalogEntry[]).map(normalizeCatalogEntry);

const entrySearchText = (entry: MilsymbolCatalogEntry): string => (
    [
        entry.label,
        entry.description,
        entry.sidc,
        entry.standard,
        entry.type,
        entry.group,
        ...(entry.keywords || []),
        ...(entry.capabilities || []),
    ].join(' ').toLowerCase()
);

export const searchMilsymbolCatalog = (
    query: string,
    options: MilsymbolCatalogSearchOptions = {},
): MilsymbolCatalogEntry[] => {
    const normalizedQuery = query.trim().toLowerCase();
    const filteredByFaction = MILSYMBOL_CATALOG.filter((entry) => (
        options.civilianMode
            ? entry.group === 'Civilian' || entry.type === 'PERSONNEL' || entry.type === 'CIVILIAN'
            : entry.group !== 'Civilian'
    ));

    const matches = normalizedQuery
        ? filteredByFaction.filter((entry) => entrySearchText(entry).includes(normalizedQuery))
        : filteredByFaction;

    return typeof options.limit === 'number' ? matches.slice(0, options.limit) : matches;
};
