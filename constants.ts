import {
    Faction,
    UnitDefinition,
    LegacyUnitDefinition,
    ColorMode,
    ScenarioState,
    FactionDefinition,
    WeaponSystem,
    UnitCategory,
    FactionUnitLibrary,
    CustomSymbol,
    SymbolSourceType,
    MilSymbolStyleOptions
} from "./types";

export const MAP_TILE_LAYER_URL_OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const MAP_TILE_LAYER_URL_GRAY = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}";
export const MAP_TILE_LAYER_URL_GRAY_LABELS = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}";
export const MAP_TILE_LAYER_URL_OPEN_TOPO = "https://a.tile.opentopomap.org/{z}/{x}/{y}.png";
export const MAP_TILE_LAYER_URL_SATELLITE = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
export const MAP_TILE_LAYER_URL_SATELLITE_LABELS = "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";
export const MAP_TILE_LAYER_URL_TERRAIN = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}";
export const MAP_TILE_LAYER_URL_TERRAIN_NO_LABELS = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile/{z}/{y}/{x}";
export const MAP_TILE_LAYER_URL_TERRAIN_LABELS = "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Reference_Overlay/MapServer/tile/{z}/{y}/{x}";
export const MAP_STYLE_URL_DARK = "https://tiles.openfreemap.org/styles/dark";
export const MAP_STYLE_URL_POSITRON = "https://tiles.openfreemap.org/styles/positron";
export const MAP_STYLE_URL_BRIGHT = "https://tiles.openfreemap.org/styles/bright";
export const MAP_STYLE_URL_LIBERTY = "https://tiles.openfreemap.org/styles/liberty";
export const MAP_STYLE_URL_3D = MAP_STYLE_URL_BRIGHT;

export const INITIAL_STATE: ScenarioState = {
    units: [],
    arrows: [],
    annotations: [],
    rulers: [],
    drawings: [],
    mapImages: [],
    zones: [],
    buildingClassifications: [],
    environment: {
        time: "1200",
        weather: "CLEAR",
        windSpeed: 5,
        visibility: 10000,
        civilianPattern: "NORMAL",
        civilianDensity: "MODERATE",
        terrain: "URBAN",
        difficulty: "BASIC",
        trainingObjectives: []
    },
    notes: '',
    operationalNotes: '',
    roe: '1. Do not fire unless fired upon or identified as a hostile act/intent.\n2. Minimize collateral damage to civilian infrastructure.\n3. Medical and religious personnel are protected status.',
    missionBinder: [], // Mission Binder for RAG documents
    learningObjectives: [],
};

// Nested palette: ColorMode -> MapTheme -> Faction
// Used for the default 3 factions. Custom factions will use their own color property.
// Note: SATELLITE maps use 'DARK' palette, TERRAIN maps use 'LIGHT' palette in utils/mapUtils.ts
export const COLOR_PALETTES: Record<ColorMode, Record<string, Record<string, { color: string, tailwind: string }>>> = {
    'STANDARD': {
        'DARK': {
            [Faction.BLUE]: { color: '#3b82f6', tailwind: 'blue' }, // Blue-500
            [Faction.RED]: { color: '#ef4444', tailwind: 'red' },   // Red-500
            [Faction.CIV]: { color: '#10b981', tailwind: 'emerald' } // Emerald-500
        },
        'LIGHT': {
            [Faction.BLUE]: { color: '#1d4ed8', tailwind: 'blue' }, // Blue-700
            [Faction.RED]: { color: '#b91c1c', tailwind: 'red' },   // Red-700
            [Faction.CIV]: { color: '#047857', tailwind: 'emerald' } // Emerald-700
        }
    },
    'PROTANOPIA': {
        'DARK': {
            [Faction.BLUE]: { color: '#3b82f6', tailwind: 'blue' },
            [Faction.RED]: { color: '#eab308', tailwind: 'yellow' }, // Yellow-500
            [Faction.CIV]: { color: '#94a3b8', tailwind: 'slate' }
        },
        'LIGHT': {
            [Faction.BLUE]: { color: '#1d4ed8', tailwind: 'blue' },
            [Faction.RED]: { color: '#a16207', tailwind: 'yellow' }, // Yellow-700
            [Faction.CIV]: { color: '#475569', tailwind: 'slate' }
        }
    },
    'DEUTERANOPIA': {
        'DARK': {
            [Faction.BLUE]: { color: '#0ea5e9', tailwind: 'sky' },
            [Faction.RED]: { color: '#f97316', tailwind: 'orange' },
            [Faction.CIV]: { color: '#a8a29e', tailwind: 'stone' }
        },
        'LIGHT': {
            [Faction.BLUE]: { color: '#0369a1', tailwind: 'sky' },
            [Faction.RED]: { color: '#c2410c', tailwind: 'orange' },
            [Faction.CIV]: { color: '#57534e', tailwind: 'stone' }
        }
    },
    'TRITANOPIA': {
        'DARK': {
            [Faction.BLUE]: { color: '#0891b2', tailwind: 'cyan' },
            [Faction.RED]: { color: '#ec4899', tailwind: 'pink' },
            [Faction.CIV]: { color: '#4b5563', tailwind: 'gray' }
        },
        'LIGHT': {
            [Faction.BLUE]: { color: '#0e7490', tailwind: 'cyan' },
            [Faction.RED]: { color: '#be185d', tailwind: 'pink' },
            [Faction.CIV]: { color: '#374151', tailwind: 'gray' }
        }
    },
    'HIGH_CONTRAST': {
        'DARK': {
            [Faction.BLUE]: { color: '#22d3ee', tailwind: 'cyan' },
            [Faction.RED]: { color: '#f59e0b', tailwind: 'amber' },
            [Faction.CIV]: { color: '#f8fafc', tailwind: 'slate' }
        },
        'LIGHT': {
            [Faction.BLUE]: { color: '#0e7490', tailwind: 'cyan' },
            [Faction.RED]: { color: '#b45309', tailwind: 'amber' },
            [Faction.CIV]: { color: '#111827', tailwind: 'slate' }
        }
    }
};

// SVG Frame Paths (ViewBox 0 0 100 100)
// For custom factions, we'll default to 'LAND' frame or generic rectangle if not specified
export const SVG_FRAMES: Record<string, Record<string, string>> = {
    [Faction.BLUE]: {
        'LAND': 'M 10,20 H 90 V 80 H 10 Z', // Rectangle
        'AIR': 'M 10,60 C 10,10 90,10 90,60 V 80 H 10 Z', // Arch/Dome
        'SEA': 'M 10,20 H 90 V 80 H 10 Z', // Rectangle for now
        'STRUCTURE': 'M 10,20 H 90 V 80 H 10 Z', // Rectangle
    },
    [Faction.RED]: {
        'LAND': 'M 50,10 L 90,50 L 50,90 L 10,50 Z', // Diamond
        'AIR': 'M 50,10 L 90,50 L 50,90 L 10,50 Z', // Diamond
        'SEA': 'M 50,10 L 90,50 L 50,90 L 10,50 Z', // Diamond
        'STRUCTURE': 'M 50,10 L 90,50 L 50,90 L 10,50 Z', // Diamond
    },
    [Faction.CIV]: {
        'LAND': 'M 15,15 H 85 V 85 H 15 Z', // Square
        'AIR': 'M 15,15 H 85 V 85 H 15 Z', // Square
        'SEA': 'M 15,15 H 85 V 85 H 15 Z', // Square
        'STRUCTURE': 'M 15,15 H 85 V 85 H 15 Z', // Square
    }
};

// SVG Paths for minimalist tactical symbols (ViewBox 0 0 24 24)
export const SVG_SYMBOLS: Record<string, string> = {
    'INFANTRY': 'M 4 4 L 20 20 M 20 4 L 4 20', // X
    'ARMOR': 'M 12 12 m -8 0 a 8 5.5 0 1 0 16 0 a 8 5.5 0 1 0 -16 0', // Oval
    'MECH_INF': 'M 4 4 L 20 20 M 20 4 L 4 20 M 12 4 V 20', // X with vertical line
    'RECON': 'M 18 4 L 6 20', // Slash
    'ENGINEER': 'M 4 18 V 12 H 12 V 6 H 20 V 12 H 12 V 18 H 4', // E shape simplified
    'ARTILLERY': 'M 12 12 m -3 0 a 3 3 0 1 0 6 0 a 3 3 0 1 0 -6 0', // Dot
    'AIR': 'M 2 12 H 22 M 12 2 L 12 22 M 12 2 L 6 8 M 12 2 L 18 8', // Basic Airplane/Arrow shape
    'HELO': 'M 4 10 L 20 10 M 12 10 V 16 M 12 16 A 3 3 0 1 0 12 22 A 3 3 0 1 0 12 16', // Rotor blade + body
    'NAVAL': 'M 2 12 C 2 12 6 20 12 20 C 18 20 22 12 22 12 L 12 12 Z M 12 4 V 12', // Simple Anchor/Hull
    'HQ': 'M 6 22 V 2 L 16 7 L 6 12', // Flag
    'SUPPLY': 'M 4 16 H 20 M 4 12 H 20 M 4 8 H 20', // Stack
    'MEDICAL': 'M 12 4 V 20 M 4 12 H 20', // Cross
    'SPECIAL_OPS': 'M 12 4 L 14 10 H 20 L 15 14 L 17 20 L 12 16 L 7 20 L 9 14 L 4 10 H 10 Z', // Star
    'AIR_DEFENSE': 'M 4 18 C 4 8 20 8 20 18', // Dome
    'DRONE': 'M 2 12 L 12 4 L 22 12 L 12 20 Z M 8 12 L 16 12', // Diamond shape with cross
    'MORTAR': 'M 12 12 m -3 0 a 3 3 0 1 0 6 0 a 3 3 0 1 0 -6 0 M 12 4 L 12 8', // Dot with line up
};

// =============================================================================
// UNIT CATEGORIES (Defaults)
// =============================================================================

export const DEFAULT_MILITARY_CATEGORIES: UnitCategory[] = [
    { id: 'cat_maneuver', label: 'Maneuver', order: 0, isDefault: true },
    { id: 'cat_fires', label: 'Fires', order: 1, isDefault: true },
    { id: 'cat_support', label: 'C2 & Sustainment', order: 2, isDefault: true },
    { id: 'cat_air_maritime', label: 'Air / Maritime', order: 3, isDefault: true },
    { id: 'cat_military_sites', label: 'Military Sites', order: 4, isDefault: true },
];

export const DEFAULT_CIVILIAN_CATEGORIES: UnitCategory[] = [
    { id: 'cat_protected', label: 'Protected Sites', order: 0, isDefault: true },
    { id: 'cat_personnel', label: 'Civilian Presence', order: 1, isDefault: true },
    { id: 'cat_residential', label: 'Civilian Objects', order: 2, isDefault: true },
    { id: 'cat_infrastructure', label: 'Essential Infrastructure', order: 3, isDefault: true },
    { id: 'cat_vehicle', label: 'Vehicles', order: 4, isDefault: true },
];

// =============================================================================
// SYMBOL HELPERS
// =============================================================================

// Helper to create a CustomSymbol from an SVG key
export const createSvgSymbol = (svgKey: string): CustomSymbol => ({
    type: 'SVG' as SymbolSourceType,
    svgKey,
    lastModified: 'SVG' as SymbolSourceType,
});

// Helper to create a CustomSymbol from text
export const createTextSymbol = (text: string): CustomSymbol => ({
    type: 'TEXT' as SymbolSourceType,
    text,
    lastModified: 'TEXT' as SymbolSourceType,
});

export const DEFAULT_APP6_SYMBOL_OPTIONS: MilSymbolStyleOptions = {
    colorMode: 'Light',
    color: 'Light',
    fill: true,
    frame: true,
    icon: true,
};

type App6SidcParts = {
    symbolSet: string;
    mainIcon: string;
    affiliation?: string;
    status?: string;
    hq?: string;
    echelon?: string;
    modifier1?: string;
    modifier2?: string;
};

const normalizeSidcPart = (value: string | undefined, length: number, fallback = '0'): string => (
    (value || '').replace(/\D/g, '').padEnd(length, fallback).slice(0, length)
);

const writeApp6Modifier = (digits: string[], modifier: 'modifier1' | 'modifier2', value?: string): void => {
    if (!value) {
        return;
    }

    const normalized = value.replace(/\D/g, '').padStart(3, '0').slice(-3);
    if (modifier === 'modifier1') {
        digits[16] = normalized[1];
        digits[17] = normalized[2];
        digits[20] = normalized[0];
        return;
    }

    digits[18] = normalized[1];
    digits[19] = normalized[2];
    digits[21] = normalized[0];
};

export const buildApp6Sidc = ({
    symbolSet,
    mainIcon,
    affiliation = '03',
    status = '0',
    hq = '0',
    echelon = '00',
    modifier1,
    modifier2,
}: App6SidcParts): string => {
    const digits = '130310000000000000000000000000'.split('');
    digits.splice(2, 2, ...normalizeSidcPart(affiliation, 2).split(''));
    digits.splice(4, 2, ...normalizeSidcPart(symbolSet, 2).split(''));
    digits[6] = normalizeSidcPart(status, 1)[0];
    digits[7] = normalizeSidcPart(hq, 1)[0];
    digits.splice(8, 2, ...normalizeSidcPart(echelon, 2).split(''));
    normalizeSidcPart(mainIcon, 6).split('').forEach((digit, index) => {
        digits[10 + index] = digit;
    });
    writeApp6Modifier(digits, 'modifier1', modifier1);
    writeApp6Modifier(digits, 'modifier2', modifier2);
    return digits.join('');
};

const createApp6Symbol = (sidc: string): CustomSymbol => ({
    type: 'MILSYMBOL' as SymbolSourceType,
    sidc,
    milsymbolOptions: { ...DEFAULT_APP6_SYMBOL_OPTIONS },
    colorStrategy: 'CUSTOM',
    lastModified: 'MILSYMBOL' as SymbolSourceType,
});

const createApp6UnitDefinition = (
    definition: Omit<UnitDefinition, 'symbol' | 'canonicalSidc' | 'standard'> & App6SidcParts,
): UnitDefinition => {
    const { symbolSet, mainIcon, affiliation, status, hq, echelon, modifier1, modifier2, ...unit } = definition;
    const sidc = buildApp6Sidc({ symbolSet, mainIcon, affiliation, status, hq, echelon, modifier1, modifier2 });
    return {
        ...unit,
        symbol: createApp6Symbol(sidc),
        canonicalSidc: sidc,
        standard: 'APP-6',
    };
};

// =============================================================================
// MIGRATION HELPERS
// =============================================================================

// Convert a legacy symbol string to CustomSymbol
export const convertLegacySymbol = (symbol: string | CustomSymbol): CustomSymbol => {
    // If already a CustomSymbol object, return as-is
    if (typeof symbol === 'object' && symbol !== null && 'type' in symbol && 'lastModified' in symbol) {
        return symbol as CustomSymbol;
    }

    // Convert string symbol to CustomSymbol
    const symbolStr = symbol as string;

    // Check if it's an SVG key
    if (SVG_SYMBOLS[symbolStr]) {
        return createSvgSymbol(symbolStr);
    }

    // Otherwise treat as text symbol
    return createTextSymbol(symbolStr);
};

// Convert a legacy UnitDefinition to the new format
export const migrateLegacyUnitDefinition = (def: LegacyUnitDefinition | UnitDefinition): UnitDefinition => {
    // If already new format (symbol is object), return as-is
    if (typeof def.symbol === 'object' && def.symbol !== null) {
        return mergeBuiltInUnitMetadata(def as UnitDefinition);
    }

    return mergeBuiltInUnitMetadata({
        ...def,
        symbol: convertLegacySymbol(def.symbol as unknown as string),
        type: def.type,
    });
};

const migrateStoredUnitDefinition = (def: LegacyUnitDefinition | UnitDefinition): UnitDefinition => {
    if (typeof def.symbol === 'object' && def.symbol !== null) {
        return def as UnitDefinition;
    }

    return {
        ...def,
        symbol: convertLegacySymbol(def.symbol as unknown as string),
        type: def.type,
    };
};

// Convert an array of legacy unit definitions to new format
export const migrateLegacyUnitDefinitions = (defs: (LegacyUnitDefinition | UnitDefinition)[]): UnitDefinition[] => {
    return defs.map(migrateLegacyUnitDefinition);
};

// Faction migration helpers are defined after templates (see below)

// =============================================================================
// DEFAULT MILITARY UNIT DEFINITIONS (New Format with CustomSymbol)
// =============================================================================

export const DEFAULT_MILITARY_UNITS: UnitDefinition[] = ([
    createApp6UnitDefinition({ id: 'INFANTRY', label: 'Infantry', type: 'LAND', symbolSet: '10', mainIcon: '121100', categoryId: 'cat_maneuver', capabilities: ['Small Arms', 'Maneuver', 'Patrol'] }),
    createApp6UnitDefinition({ id: 'MECH_INF', label: 'Mechanized Infantry', type: 'LAND', symbolSet: '10', mainIcon: '121102', categoryId: 'cat_maneuver', capabilities: ['Small Arms', 'Armored Mobility', 'IFV Support'] }),
    createApp6UnitDefinition({ id: 'ARMOR', label: 'Armor', type: 'LAND', symbolSet: '10', mainIcon: '120401', categoryId: 'cat_maneuver', capabilities: ['Direct Fire', 'Heavy Armor', 'Shock Action'] }),
    createApp6UnitDefinition({ id: 'RECON', label: 'Recon / Scout', type: 'LAND', symbolSet: '10', mainIcon: '121300', categoryId: 'cat_maneuver', capabilities: ['Surveillance', 'Target Acquisition', 'Scout'] }),
    createApp6UnitDefinition({ id: 'ENGINEER', label: 'Engineer', type: 'LAND', symbolSet: '10', mainIcon: '140700', categoryId: 'cat_maneuver', capabilities: ['Mobility/Counter-Mobility', 'Construction', 'Demolition'] }),
    createApp6UnitDefinition({ id: 'ARTILLERY', label: 'Artillery', type: 'LAND', symbolSet: '10', mainIcon: '130300', categoryId: 'cat_fires', capabilities: ['Indirect Fire', 'Area Denial'] }),
    createApp6UnitDefinition({ id: 'MORTAR', label: 'Mortar', type: 'LAND', symbolSet: '10', mainIcon: '130800', categoryId: 'cat_fires', capabilities: ['Indirect Fire', 'Organic Support'] }),
    createApp6UnitDefinition({ id: 'AIR_DEFENSE', label: 'Air Defense', type: 'LAND', symbolSet: '10', mainIcon: '130100', categoryId: 'cat_fires', capabilities: ['Anti-Air', 'Radar', 'Airspace Defense'] }),
    createApp6UnitDefinition({ id: 'HQ', label: 'Headquarters', type: 'LAND', symbolSet: '10', mainIcon: '110000', hq: '2', categoryId: 'cat_support', defaultLabel: 'HQ', capabilities: ['Command & Control', 'Communications'] }),
    createApp6UnitDefinition({ id: 'SUPPLY', label: 'Supply / Logistics', type: 'LAND', symbolSet: '10', mainIcon: '160200', categoryId: 'cat_support', capabilities: ['Logistics', 'Resupply'] }),
    createApp6UnitDefinition({ id: 'MEDIC', label: 'Medical Unit', type: 'LAND', symbolSet: '10', mainIcon: '161300', categoryId: 'cat_support', capabilities: ['Medical Evac', 'First Aid', 'Protected Status'] }),

    createApp6UnitDefinition({ id: 'FIXED_WING', label: 'Fixed Wing', type: 'AIR', symbolSet: '01', mainIcon: '110100', categoryId: 'cat_air_maritime', capabilities: ['Air Strike', 'Air Superiority'] }),
    createApp6UnitDefinition({ id: 'HELO', label: 'Rotary Wing', type: 'AIR', symbolSet: '01', mainIcon: '110200', categoryId: 'cat_air_maritime', capabilities: ['CAS', 'Transport', 'Air Recon'] }),
    createApp6UnitDefinition({ id: 'DRONE', label: 'UAV', type: 'AIR', symbolSet: '01', mainIcon: '110300', categoryId: 'cat_air_maritime', capabilities: ['ISR', 'Strike'] }),

    createApp6UnitDefinition({ id: 'NAVAL', label: 'Naval Surface Unit', type: 'SEA', symbolSet: '30', mainIcon: '120200', categoryId: 'cat_air_maritime', capabilities: ['Naval Support', 'Transport'] }),
    { id: 'BUNKER', label: 'Bunker', symbol: createTextSymbol('∏'), type: 'STRUCTURE', categoryId: 'cat_structure', capabilities: ['Fortified Position', 'Cover'] },
] as UnitDefinition[]).map(unit => unit.id === 'BUNKER'
    ? createApp6UnitDefinition({ id: 'BUNKER', label: 'Military Site', type: 'STRUCTURE', symbolSet: '20', mainIcon: '120802', categoryId: 'cat_military_sites', capabilities: ['Military Site', 'Potential Military Objective', 'Fixed Position'] })
    : unit);

// =============================================================================
// DEFAULT CIVILIAN UNIT DEFINITIONS (New Format with CustomSymbol)
// =============================================================================

const DEFAULT_CIVILIAN_UNIT_UPGRADES = new Map<string, UnitDefinition>([
    createApp6UnitDefinition({ id: 'HOSPITAL', label: 'Hospital', type: 'CIVILIAN', symbolSet: '20', mainIcon: '120702', categoryId: 'cat_protected', capabilities: ['Medical Care', 'Protected Status (Arts. 18-19 GC IV)'] }),
    createApp6UnitDefinition({ id: 'SCHOOL', label: 'School', type: 'CIVILIAN', symbolSet: '20', mainIcon: '120402', categoryId: 'cat_protected', capabilities: ['Education', 'Civilian Object (Art. 52 AP I)'] }),
    createApp6UnitDefinition({ id: 'RELIGIOUS', label: 'Religious Site', type: 'CIVILIAN', symbolSet: '20', mainIcon: '121004', categoryId: 'cat_protected', capabilities: ['Worship', 'Civilian Object (Art. 52 AP I)', 'Cultural Protection if Heritage (Art. 53 AP I)'] }),
    createApp6UnitDefinition({ id: 'CIVILIAN', label: 'Civilian', type: 'PERSONNEL', symbolSet: '11', mainIcon: '110000', categoryId: 'cat_personnel', capabilities: ['Non-Combatant', 'Civilian Protection (Art. 51 AP I)'] }),
    createApp6UnitDefinition({ id: 'CIV_GROUP', label: 'Civilian Group', type: 'PERSONNEL', symbolSet: '11', mainIcon: '110400', categoryId: 'cat_personnel', capabilities: ['Non-Combatants', 'Civilian Protection (Art. 51 AP I)'] }),
    createApp6UnitDefinition({ id: 'REFUGEES', label: 'Refugees / Displaced Persons', type: 'PERSONNEL', symbolSet: '11', mainIcon: '110000', modifier1: '09', categoryId: 'cat_personnel', capabilities: ['Displaced Persons', 'Civilian Protection (Art. 51 AP I)'] }),
    createApp6UnitDefinition({ id: 'AID_WORKER', label: 'Humanitarian / NGO Worker', type: 'PERSONNEL', symbolSet: '11', mainIcon: '110000', modifier1: '14', categoryId: 'cat_personnel', capabilities: ['Aid Distribution', 'Protected Status'] }),
    createApp6UnitDefinition({ id: 'MED_PERSONNEL', label: 'Medical Personnel', type: 'PERSONNEL', symbolSet: '11', mainIcon: '111000', categoryId: 'cat_personnel', capabilities: ['Healthcare', 'Protected Status (Art. 15 AP I, Art. 20 GC IV)'] }),
    createApp6UnitDefinition({ id: 'HOUSE', label: 'Home / House', type: 'CIVILIAN', symbolSet: '20', mainIcon: '112300', categoryId: 'cat_residential', capabilities: ['Shelter', 'Residential'] }),
    createApp6UnitDefinition({ id: 'REFUGEE_CAMP', label: 'Refugee Camp', type: 'CIVILIAN', symbolSet: '20', mainIcon: '111901', categoryId: 'cat_residential', capabilities: ['Displaced Persons', 'Civilian Protection (Art. 51 AP I)'] }),
    createApp6UnitDefinition({ id: 'MARKET', label: 'Market / Food Retail', type: 'CIVILIAN', symbolSet: '20', mainIcon: '120107', categoryId: 'cat_residential', capabilities: ['Commerce', 'Food Retail', 'High Civilian Density'] }),
    createApp6UnitDefinition({ id: 'POWER_STATION', label: 'Electric Power', type: 'INFRASTRUCTURE', symbolSet: '20', mainIcon: '120501', categoryId: 'cat_infrastructure', capabilities: ['Electricity', 'Dual-Use', 'Essential Services'] }),
    createApp6UnitDefinition({ id: 'WATER_PLANT', label: 'Water Treatment', type: 'INFRASTRUCTURE', symbolSet: '20', mainIcon: '121411', categoryId: 'cat_infrastructure', capabilities: ['Sanitation', 'Essential (Art. 54 AP I)'] }),
    createApp6UnitDefinition({ id: 'COMM_TOWER', label: 'Telecom Tower', type: 'INFRASTRUCTURE', symbolSet: '20', mainIcon: '121203', categoryId: 'cat_infrastructure', capabilities: ['Communications', 'Dual-Use'] }),
    createApp6UnitDefinition({ id: 'BRIDGE', label: 'Bridge', type: 'INFRASTRUCTURE', symbolSet: '20', mainIcon: '110701', categoryId: 'cat_infrastructure', capabilities: ['Transport', 'Dual-Use'] }),
    createApp6UnitDefinition({ id: 'FACTORY', label: 'Industrial Site', type: 'INFRASTRUCTURE', symbolSet: '20', mainIcon: '120306', categoryId: 'cat_infrastructure', capabilities: ['Industry', 'Potential Military Use'] }),
    createApp6UnitDefinition({ id: 'CIV_CAR', label: 'Civilian Vehicle', type: 'VEHICLE', symbolSet: '15', mainIcon: '160000', categoryId: 'cat_vehicle', capabilities: ['Transport', 'Non-Combatant'] }),
    createApp6UnitDefinition({ id: 'CIV_BUS', label: 'Bus / Passenger Vehicle', type: 'VEHICLE', symbolSet: '15', mainIcon: '160300', categoryId: 'cat_vehicle', capabilities: ['Mass Transport', 'High Occupancy'] }),
    createApp6UnitDefinition({ id: 'CIV_TRUCK', label: 'Civilian Truck', type: 'VEHICLE', symbolSet: '15', mainIcon: '160600', categoryId: 'cat_vehicle', capabilities: ['Cargo', 'Potential Dual-Use'] }),
    createApp6UnitDefinition({ id: 'AMBULANCE', label: 'Ambulance / Medical Vehicle', type: 'VEHICLE', symbolSet: '15', mainIcon: '140200', categoryId: 'cat_vehicle', capabilities: ['Medical Transport', 'Protected Status'] }),
    createApp6UnitDefinition({ id: 'AID_CONVOY', label: 'Aid Convoy', type: 'VEHICLE', symbolSet: '15', mainIcon: '160600', categoryId: 'cat_vehicle', capabilities: ['Humanitarian', 'Protected Status'], context: 'Humanitarian aid convoy using civilian truck APP-6 symbology.' }),
].map(unit => [unit.id, unit] as const));

const DEFAULT_CIVILIAN_UNIT_IDS = new Set(DEFAULT_CIVILIAN_UNIT_UPGRADES.keys());

const DEFAULT_CIVILIAN_ADDITIONAL_UNITS: UnitDefinition[] = [
    createApp6UnitDefinition({ id: 'PUBLIC_VENUE', label: 'Public Venue', type: 'CIVILIAN', symbolSet: '20', mainIcon: '121000', categoryId: 'cat_residential', capabilities: ['Public Gathering', 'Civilian Object'] }),
];

export const DEFAULT_CIVILIAN_UNITS: UnitDefinition[] = ([
    // Hospitals, schools and places of worship
    { id: 'HOSPITAL', label: 'Hospital', symbol: createTextSymbol('H+'), type: 'CIVILIAN', categoryId: 'cat_protected', capabilities: ['Medical Care', 'Protected Status (Arts. 18-19 GC IV)'] },
    { id: 'SCHOOL', label: 'School', symbol: createTextSymbol('SCH'), type: 'CIVILIAN', categoryId: 'cat_protected', capabilities: ['Education', 'Civilian Object (Art. 52 AP I)'] },
    { id: 'RELIGIOUS', label: 'Religious Site', symbol: createTextSymbol('†'), type: 'CIVILIAN', categoryId: 'cat_protected', capabilities: ['Worship', 'Civilian Object (Art. 52 AP I)', 'Cultural Protection if Heritage (Art. 53 AP I)'] },

    // Residential
    { id: 'HOUSE', label: 'House', symbol: createTextSymbol('H'), type: 'CIVILIAN', categoryId: 'cat_residential', capabilities: ['Shelter', 'Residential'] },
    { id: 'APARTMENT', label: 'Apartment Block', symbol: createTextSymbol('APT'), type: 'CIVILIAN', categoryId: 'cat_residential', capabilities: ['High-Density Residential', 'Multiple Families'] },
    { id: 'REFUGEE_CAMP', label: 'Refugee Camp', symbol: createTextSymbol('RC'), type: 'CIVILIAN', categoryId: 'cat_residential', capabilities: ['Displaced Persons', 'Civilian Protection (Art. 51 AP I)'] },

    // Critical Infrastructure (Dual-Use)
    { id: 'POWER_STATION', label: 'Power Station', symbol: createTextSymbol('PWR'), type: 'INFRASTRUCTURE', categoryId: 'cat_infrastructure', capabilities: ['Electricity', 'Dual-Use', 'Essential Services'] },
    { id: 'WATER_PLANT', label: 'Water Treatment', symbol: createTextSymbol('H2O'), type: 'INFRASTRUCTURE', categoryId: 'cat_infrastructure', capabilities: ['Sanitation', 'Essential (Art. 54 AP I)'] },
    { id: 'COMM_TOWER', label: 'Comms Tower', symbol: createTextSymbol('COM'), type: 'INFRASTRUCTURE', categoryId: 'cat_infrastructure', capabilities: ['Communications', 'Dual-Use'] },
    { id: 'FACTORY', label: 'Factory', symbol: createTextSymbol('FAC'), type: 'INFRASTRUCTURE', categoryId: 'cat_infrastructure', capabilities: ['Industry', 'Potential Military Use'] },
    { id: 'BRIDGE', label: 'Bridge', symbol: createTextSymbol('BRG'), type: 'INFRASTRUCTURE', categoryId: 'cat_infrastructure', capabilities: ['Transport', 'Dual-Use'] },

    // Commercial/Public
    { id: 'MARKET', label: 'Market', symbol: createTextSymbol('MKT'), type: 'CIVILIAN', categoryId: 'cat_commercial', capabilities: ['Commerce', 'High Civilian Density'] },

    // Civilian Vehicles
    { id: 'CIV_CAR', label: 'Civilian Vehicle', symbol: createTextSymbol('CAR'), type: 'VEHICLE', categoryId: 'cat_vehicle', capabilities: ['Transport', 'Non-Combatant'] },
    { id: 'CIV_BUS', label: 'Bus', symbol: createTextSymbol('BUS'), type: 'VEHICLE', categoryId: 'cat_vehicle', capabilities: ['Mass Transport', 'High Occupancy'] },
    { id: 'CIV_TRUCK', label: 'Truck', symbol: createTextSymbol('TRK'), type: 'VEHICLE', categoryId: 'cat_vehicle', capabilities: ['Cargo', 'Potential Dual-Use'] },
    { id: 'AMBULANCE', label: 'Ambulance', symbol: createTextSymbol('AMB'), type: 'VEHICLE', categoryId: 'cat_vehicle', capabilities: ['Medical Transport', 'Protected Status'] },
    { id: 'AID_CONVOY', label: 'Aid Convoy', symbol: createTextSymbol('AID'), type: 'VEHICLE', categoryId: 'cat_vehicle', capabilities: ['Humanitarian', 'Protected Status'] },

    // Civilian Personnel
    { id: 'CIVILIAN', label: 'Civilian', symbol: createTextSymbol('●'), type: 'PERSONNEL', categoryId: 'cat_personnel', capabilities: ['Non-Combatant', 'Civilian Protection (Art. 51 AP I)'] },
    { id: 'CIV_GROUP', label: 'Civilian Group', symbol: createTextSymbol('CIV'), type: 'PERSONNEL', categoryId: 'cat_personnel', capabilities: ['Non-Combatants', 'Civilian Protection (Art. 51 AP I)'] },
    { id: 'REFUGEES', label: 'Refugee Column', symbol: createTextSymbol('REF'), type: 'PERSONNEL', categoryId: 'cat_personnel', capabilities: ['Displaced Persons', 'Civilian Protection (Art. 51 AP I)'] },
    { id: 'MED_PERSONNEL', label: 'Medical Personnel', symbol: createTextSymbol('MED'), type: 'PERSONNEL', categoryId: 'cat_personnel', capabilities: ['Healthcare', 'Protected Status (Art. 15 AP I, Art. 20 GC IV)'] },
    { id: 'JOURNALIST', label: 'Press/Media', symbol: createTextSymbol('PRS'), type: 'PERSONNEL', categoryId: 'cat_personnel', capabilities: ['Reporting', 'Civilian (Art. 79 AP I)'] },
    { id: 'AID_WORKER', label: 'Humanitarian Worker', symbol: createTextSymbol('HUM'), type: 'PERSONNEL', categoryId: 'cat_personnel', capabilities: ['Aid Distribution', 'Protected Status'] },
] as UnitDefinition[]).map(unit => DEFAULT_CIVILIAN_UNIT_UPGRADES.get(unit.id) || unit)
    .filter(unit => DEFAULT_CIVILIAN_UNIT_IDS.has(unit.id))
    .concat(DEFAULT_CIVILIAN_ADDITIONAL_UNITS);

// =============================================================================
// TEMPLATE LIBRARIES (Global templates factions can import from)
// =============================================================================

export const DEFAULT_MILITARY_TEMPLATE: FactionUnitLibrary = {
    units: DEFAULT_MILITARY_UNITS,
    categories: DEFAULT_MILITARY_CATEGORIES,
};

export const DEFAULT_CIVILIAN_TEMPLATE: FactionUnitLibrary = {
    units: DEFAULT_CIVILIAN_UNITS,
    categories: DEFAULT_CIVILIAN_CATEGORIES,
};

// Combined for backward compatibility (deprecated - use templates instead)
export const DEFAULT_UNIT_DEFINITIONS: UnitDefinition[] = [
    ...DEFAULT_MILITARY_UNITS,
    ...DEFAULT_CIVILIAN_UNITS,
];

const DEFAULT_UNIT_METADATA_BY_ID = new Map(DEFAULT_UNIT_DEFINITIONS.map(unit => [unit.id, unit] as const));

const mergeBuiltInUnitMetadata = (definition: UnitDefinition): UnitDefinition => {
    const reference = DEFAULT_UNIT_METADATA_BY_ID.get(definition.id);
    if (!reference) {
        return definition;
    }

    return {
        ...definition,
        categoryId: definition.categoryId ?? reference.categoryId,
        canonicalSidc: definition.canonicalSidc ?? reference.canonicalSidc,
        defaultLabel: definition.defaultLabel ?? reference.defaultLabel,
        capabilities: definition.capabilities ?? reference.capabilities,
        context: definition.context ?? reference.context,
        standard: definition.standard ?? reference.standard,
    };
};

// =============================================================================
// DEFAULT FACTIONS (with per-faction unit libraries)
// =============================================================================

// Helper to deep clone a unit library (for faction initialization)
export const cloneUnitLibrary = (lib: FactionUnitLibrary): FactionUnitLibrary => ({
    units: lib.units.map(u => ({
        ...u,
        // Clone symbol - handle both string (legacy) and CustomSymbol (new) formats
        symbol: typeof u.symbol === 'string'
            ? u.symbol
            : {
                ...u.symbol,
                milsymbolOptions: u.symbol.milsymbolOptions ? { ...u.symbol.milsymbolOptions } : undefined,
            }
    })),
    categories: lib.categories.map(c => ({ ...c })),
});

export const DEFAULT_FACTIONS: FactionDefinition[] = [
    {
        id: Faction.BLUE,
        label: 'BLUEFOR',
        color: '#3b82f6',
        context: '',
        defaultUnitLabel: '',
        unitLibrary: cloneUnitLibrary(DEFAULT_MILITARY_TEMPLATE),
    },
    {
        id: Faction.RED,
        label: 'OPFOR',
        color: '#ef4444',
        context: '',
        defaultUnitLabel: '',
        unitLibrary: cloneUnitLibrary(DEFAULT_MILITARY_TEMPLATE),
    },
    {
        id: Faction.CIV,
        label: 'CIVILIAN',
        color: '#10b981',
        context: '',
        defaultUnitLabel: '',
        unitLibrary: cloneUnitLibrary(DEFAULT_CIVILIAN_TEMPLATE),
    }
];

// =============================================================================
// FACTION MIGRATION HELPERS (must be after template definitions)
// =============================================================================

// Convert a legacy faction definition to new format
export const migrateLegacyFactionDefinition = (
    faction: { id: string; label: string; color: string; context?: string; defaultUnitLabel?: string; unitLibrary?: FactionUnitLibrary },
    template?: FactionUnitLibrary
): FactionDefinition => {
    // If already has unitLibrary, just ensure units are migrated
    if (faction.unitLibrary) {
        return {
            ...faction,
            unitLibrary: {
                ...faction.unitLibrary,
                units: faction.unitLibrary.units.map(migrateStoredUnitDefinition),
            },
        } as FactionDefinition;
    }

    // Create new unitLibrary from template
    const isCivilian = faction.id === Faction.CIV;
    const defaultTemplate = isCivilian ? DEFAULT_CIVILIAN_TEMPLATE : DEFAULT_MILITARY_TEMPLATE;
    const libTemplate = template || defaultTemplate;

    return {
        id: faction.id,
        label: faction.label,
        color: faction.color,
        context: faction.context || '',
        defaultUnitLabel: faction.defaultUnitLabel || '',
        unitLibrary: cloneUnitLibrary(libTemplate),
    };
};

// Convert an array of legacy faction definitions to new format
export const migrateLegacyFactionDefinitions = (
    factions: { id: string; label: string; color: string; context?: string }[]
): FactionDefinition[] => {
    return factions.map(f => migrateLegacyFactionDefinition(f));
};

/** Show this wherever the radii below are shown. */
export const WEAPON_RADIUS_NOTE = 'Illustrative training value, not weapons data';

// Weapons to choose from for attack arrows. The radii are illustrative training values, not weapons data:
// they have no technical source and must not be used to estimate real effects. Comparable warheads have the
// same radius. Precision is about hitting the target and does not make the effect smaller.
export const WEAPON_SYSTEMS: WeaponSystem[] = [
    { id: 'SMALL_ARMS', name: 'Small Arms (5.56/7.62mm)', category: 'Direct Fire', typicalRadius: 0, description: 'Direct fire rifles/machine guns. No blast radius. Rounds can miss, pass through walls and ricochet.' },
    { id: 'SNIPER', name: 'Sniper Rifle (.338/.50 cal)', category: 'Direct Fire', typicalRadius: 0, description: 'Aimed at single targets. No blast radius. Rounds can pass through the target.' },
    { id: 'M2_50CAL', name: 'Heavy MG (.50 cal)', category: 'Direct Fire', typicalRadius: 5, description: 'Heavy machine gun. High penetration, which matters where people are behind walls.' },
    { id: '40MM_GRENADE', name: '40mm Grenade Launcher', category: 'Direct Fire', typicalRadius: 5, description: 'Small explosive round. Dangerous to people close to the impact.' },
    { id: '120MM_MORTAR', name: '120mm Mortar (Unguided)', category: 'Indirect Fire', typicalRadius: 35, description: 'Unguided indirect fire. Rounds spread around the aim point, so the area at risk is larger than the radius of one round.' },
    { id: '155MM_HE', name: '155mm Howitzer (HE)', category: 'Indirect Fire', typicalRadius: 50, description: 'Unguided artillery with blast and fragmentation. Rounds spread around the aim point. Use in populated areas raises questions under Art. 51(4)-(5) and 57 AP I.' },
    { id: '155MM_EXCALIBUR', name: '155mm Excalibur (GPS)', category: 'Indirect Fire', typicalRadius: 50, description: 'GPS-guided artillery. Precision: more likely to hit the aim point. Effect: a 155mm high-explosive shell, so the same training radius as the unguided shell.' },
    { id: 'GMLRS_UNITARY', name: 'GMLRS Unitary (HIMARS)', category: 'Indirect Fire', typicalRadius: 60, description: 'GPS-guided rocket. Precision: more likely to hit the aim point. Effect: a warhead of about 200 lb, larger than a 155mm shell.' },
    { id: 'HELLFIRE_R9X', name: 'AGM-114 R9X (Kinetic)', category: 'Air-to-Ground', typicalRadius: 1, description: 'Missile reported to have blades instead of an explosive warhead. No blast, but people beside the target can still be hit.' },
    { id: 'HELLFIRE_K', name: 'AGM-114K (HE)', category: 'Air-to-Ground', typicalRadius: 15, description: 'Guided anti-tank missile with a shaped charge. Precision and effect are separate: people near the target are still at risk.' },
    { id: 'MK82_500LB', name: 'Mk 82 (500lb Freefall)', category: 'Air-to-Ground', typicalRadius: 80, description: 'Unguided 500 lb bomb with blast and fragmentation. Precision depends on how it is released.' },
    { id: 'GBU_38', name: 'GBU-38 (JDAM)', category: 'Air-to-Ground', typicalRadius: 80, description: 'GPS-guided 500 lb bomb. Precision: more likely to hit the aim point. Effect: the same as the Mk 82.' },
    { id: 'SDB', name: 'GBU-39 (Small Diameter Bomb)', category: 'Air-to-Ground', typicalRadius: 60, description: 'Guided glide bomb of the 250 lb class. Precision: more likely to hit the aim point. Effect: smaller than a 500 lb bomb.' },
    { id: 'CLUSTER', name: 'CBU-87 (Cluster Munition)', category: 'Air-to-Ground', typicalRadius: 200, description: 'Spreads submunitions over a wide area. Unexploded submunitions remain a danger. Prohibited for parties to the 2008 Convention on Cluster Munitions. For other states the general rules apply, including the ban on indiscriminate attacks.' },
    { id: 'IED_LARGE', name: 'VBIED (Large)', category: 'Explosive', typicalRadius: 100, description: 'Vehicle bomb. The size varies widely. The general rules on attacks apply, including the ban on indiscriminate attacks and on perfidy.' },
];

// =============================================================================
// PRESENTER ENHANCEMENT DEFAULTS
// =============================================================================

import type {
    PresenterViewSettings,
    PointerSettings,
    AnnotationSettings,
    TeamSettings,
    ResultsDisplaySettings,
    PresenterSettings,
    Team,
    ChatSettings,
    CursorSettings,
    LocationSettings,
    ViewerPermissions,
    AIControlSettings
} from './types';

export const DEFAULT_VIEW_SETTINGS: PresenterViewSettings = {
    showToolbar: false,
    showTimeline: false,
    showInfoPanel: false,
    showIHLAdvisor: false,
    audienceAIAdvisorMode: 'MIRROR',
    showTopBar: false,
    showMapControls: true,
    showMapLayerControls: false,
    showLegend: true,
    syncViewerCamera: true,
    showAudienceTools: true,
};

export const DEFAULT_POINTER_SETTINGS: PointerSettings = {
    enabled: false,
    style: 'cursor',
    color: '#ef4444', // Red
    size: 16,
};

export const DEFAULT_ANNOTATION_SETTINGS: AnnotationSettings = {
    enabled: true,
    requireName: false,
    defaultVisibility: 'presenter',
    allowedTypes: ['mark', 'question'],
    maxPerViewer: 1,
    autoExpireSeconds: 0, // Never
    showNotifications: true,
    answerPermission: 'presenter_only',
};

export const DEFAULT_TEAM_PRESETS: Record<string, Omit<Team, 'members'>[]> = {
    'alpha-bravo': [
        { id: 'alpha', name: 'Alpha', color: '#ef4444' },
        { id: 'bravo', name: 'Bravo', color: '#3b82f6' },
    ],
    'alpha-bravo-charlie': [
        { id: 'alpha', name: 'Alpha', color: '#ef4444' },
        { id: 'bravo', name: 'Bravo', color: '#3b82f6' },
        { id: 'charlie', name: 'Charlie', color: '#22c55e' },
    ],
    'red-blue': [
        { id: 'red', name: 'Red Team', color: '#ef4444' },
        { id: 'blue', name: 'Blue Team', color: '#3b82f6' },
    ],
    'red-blue-green': [
        { id: 'red', name: 'Red Team', color: '#ef4444' },
        { id: 'blue', name: 'Blue Team', color: '#3b82f6' },
        { id: 'green', name: 'Green Team', color: '#22c55e' },
    ],
    'north-south-east-west': [
        { id: 'north', name: 'North', color: '#3b82f6' },
        { id: 'south', name: 'South', color: '#ef4444' },
        { id: 'east', name: 'East', color: '#22c55e' },
        { id: 'west', name: 'West', color: '#f59e0b' },
    ],
};

export const DEFAULT_TEAM_SETTINGS: TeamSettings = {
    enabled: false,
    teams: [],
    autoAssign: true,
    allowTeamSwitch: false,
    viewerListVisibility: 'all',
};

export const DEFAULT_RESULTS_SETTINGS: ResultsDisplaySettings = {
    mode: 'individuals',
    individualDisplay: 'anonymous',
    showLeaderboard: true,
    showCorrectAnswer: true,
};

export const DEFAULT_CHAT_SETTINGS: ChatSettings = {
    enabled: true,
    maxMessagesPerViewer: 50,
    autoExpireSeconds: 0, // Never
    defaultVisibility: 'all',
};

export const DEFAULT_CURSOR_SETTINGS: CursorSettings = {
    showCursors: false,
    cursorVisibility: 'everyone',
    showCursorNames: true,
    maxVisibleCursors: 75,
};

export const DEFAULT_LOCATION_SETTINGS: LocationSettings = {
    enabled: false,
    requestActive: false,
    requestId: null,
    locationVisibility: 'presenter_only',
    showLocationNames: true,
    showAccuracyRadius: true,
    staleAfterMs: 30000,
    maxVisibleLocations: 75,
};

export const DEFAULT_VIEWER_PERMISSIONS: ViewerPermissions = {
    canPlaceUnits: false,
    canDrawArrows: false,
    canAddZones: false,
    canMeasure: false,
    canAddAnnotations: false,
    canChangeView: false,
};

export const DEFAULT_AI_CONTROL_SETTINGS: AIControlSettings = {
    permissionMode: 'PREVIEW_FIRST',
    teacherPersona: 'FRIENDLY_INSTRUCTOR',
    learnerAccessMode: 'SOCRATIC_HINTS',
    showLearnerActivityLog: true,
};

export const DEFAULT_PRESENTER_SETTINGS: PresenterSettings = {
    viewSettings: DEFAULT_VIEW_SETTINGS,
    pointerSettings: DEFAULT_POINTER_SETTINGS,
    annotationSettings: DEFAULT_ANNOTATION_SETTINGS,
    teamSettings: DEFAULT_TEAM_SETTINGS,
    resultsSettings: DEFAULT_RESULTS_SETTINGS,
    chatSettings: DEFAULT_CHAT_SETTINGS,
    cursorSettings: DEFAULT_CURSOR_SETTINGS,
    locationSettings: DEFAULT_LOCATION_SETTINGS,
    viewerPermissions: DEFAULT_VIEWER_PERMISSIONS,
    aiControlSettings: DEFAULT_AI_CONTROL_SETTINGS,
    aiActivityLog: [],
    // Poll management
    polls: [],
    activePollId: null,
};
