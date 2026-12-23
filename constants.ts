import {
    Faction,
    UnitDefinition,
    LegacyUnitDefinition,
    ColorMode,
    ScenarioState,
    FactionDefinition,
    WeaponSystem,
    ScenarioTemplate,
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
    createApp6UnitDefinition({ id: 'HOSPITAL', label: 'Hospital', type: 'CIVILIAN', symbolSet: '20', mainIcon: '120702', categoryId: 'cat_protected', capabilities: ['Medical Care', 'Protected Status (Art. 18 GC IV)'] }),
    createApp6UnitDefinition({ id: 'SCHOOL', label: 'School', type: 'CIVILIAN', symbolSet: '20', mainIcon: '120402', categoryId: 'cat_protected', capabilities: ['Education', 'Protected Status (Art. 52 AP I)'] }),
    createApp6UnitDefinition({ id: 'RELIGIOUS', label: 'Religious Site', type: 'CIVILIAN', symbolSet: '20', mainIcon: '121004', categoryId: 'cat_protected', capabilities: ['Worship', 'Cultural Protection (Art. 53 AP I)'] }),
    createApp6UnitDefinition({ id: 'CIVILIAN', label: 'Civilian', type: 'PERSONNEL', symbolSet: '11', mainIcon: '110000', categoryId: 'cat_personnel', capabilities: ['Non-Combatant', 'Protected Person (Art. 4 GC IV)'] }),
    createApp6UnitDefinition({ id: 'CIV_GROUP', label: 'Civilian Group', type: 'PERSONNEL', symbolSet: '11', mainIcon: '110400', categoryId: 'cat_personnel', capabilities: ['Non-Combatants', 'Protected Persons'] }),
    createApp6UnitDefinition({ id: 'REFUGEES', label: 'Refugees / Displaced Persons', type: 'PERSONNEL', symbolSet: '11', mainIcon: '110000', modifier1: '09', categoryId: 'cat_personnel', capabilities: ['Displaced Persons', 'Protected (Art. 4 GC IV)'] }),
    createApp6UnitDefinition({ id: 'AID_WORKER', label: 'Humanitarian / NGO Worker', type: 'PERSONNEL', symbolSet: '11', mainIcon: '110000', modifier1: '14', categoryId: 'cat_personnel', capabilities: ['Aid Distribution', 'Protected Status'] }),
    createApp6UnitDefinition({ id: 'MED_PERSONNEL', label: 'Medical Personnel', type: 'PERSONNEL', symbolSet: '11', mainIcon: '111000', categoryId: 'cat_personnel', capabilities: ['Healthcare', 'Protected Status (Art. 24 GC I)'] }),
    createApp6UnitDefinition({ id: 'HOUSE', label: 'Home / House', type: 'CIVILIAN', symbolSet: '20', mainIcon: '112300', categoryId: 'cat_residential', capabilities: ['Shelter', 'Residential'] }),
    createApp6UnitDefinition({ id: 'REFUGEE_CAMP', label: 'Refugee Camp', type: 'CIVILIAN', symbolSet: '20', mainIcon: '111901', categoryId: 'cat_residential', capabilities: ['Displaced Persons', 'Protected (Art. 4 GC IV)'] }),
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
    // Protected Buildings (Geneva Convention)
    { id: 'HOSPITAL', label: 'Hospital', symbol: createTextSymbol('H+'), type: 'CIVILIAN', categoryId: 'cat_protected', capabilities: ['Medical Care', 'Protected Status (Art. 18 GC IV)'] },
    { id: 'SCHOOL', label: 'School', symbol: createTextSymbol('SCH'), type: 'CIVILIAN', categoryId: 'cat_protected', capabilities: ['Education', 'Protected Status (Art. 52 AP I)'] },
    { id: 'RELIGIOUS', label: 'Religious Site', symbol: createTextSymbol('†'), type: 'CIVILIAN', categoryId: 'cat_protected', capabilities: ['Worship', 'Cultural Protection (Art. 53 AP I)'] },

    // Residential
    { id: 'HOUSE', label: 'House', symbol: createTextSymbol('H'), type: 'CIVILIAN', categoryId: 'cat_residential', capabilities: ['Shelter', 'Residential'] },
    { id: 'APARTMENT', label: 'Apartment Block', symbol: createTextSymbol('APT'), type: 'CIVILIAN', categoryId: 'cat_residential', capabilities: ['High-Density Residential', 'Multiple Families'] },
    { id: 'REFUGEE_CAMP', label: 'Refugee Camp', symbol: createTextSymbol('RC'), type: 'CIVILIAN', categoryId: 'cat_residential', capabilities: ['Displaced Persons', 'Protected (Art. 4 GC IV)'] },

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
    { id: 'CIVILIAN', label: 'Civilian', symbol: createTextSymbol('●'), type: 'PERSONNEL', categoryId: 'cat_personnel', capabilities: ['Non-Combatant', 'Protected Person (Art. 4 GC IV)'] },
    { id: 'CIV_GROUP', label: 'Civilian Group', symbol: createTextSymbol('CIV'), type: 'PERSONNEL', categoryId: 'cat_personnel', capabilities: ['Non-Combatants', 'Protected Persons'] },
    { id: 'REFUGEES', label: 'Refugee Column', symbol: createTextSymbol('REF'), type: 'PERSONNEL', categoryId: 'cat_personnel', capabilities: ['Displaced Persons', 'Protected (Art. 4 GC IV)'] },
    { id: 'MED_PERSONNEL', label: 'Medical Personnel', symbol: createTextSymbol('MED'), type: 'PERSONNEL', categoryId: 'cat_personnel', capabilities: ['Healthcare', 'Protected Status (Art. 24 GC I)'] },
    { id: 'JOURNALIST', label: 'Press/Media', symbol: createTextSymbol('PRS'), type: 'PERSONNEL', categoryId: 'cat_personnel', capabilities: ['Reporting', 'Protected (Art. 79 AP I)'] },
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

// Weapon System Knowledge Base
export const WEAPON_SYSTEMS: WeaponSystem[] = [
    { id: 'SMALL_ARMS', name: 'Small Arms (5.56/7.62mm)', category: 'Direct Fire', typicalRadius: 0, description: 'Direct fire rifles/machine guns. Precision depends on operator. Low collateral risk unless used indiscriminately in populated areas.' },
    { id: 'SNIPER', name: 'Sniper Rifle (.338/.50 cal)', category: 'Direct Fire', typicalRadius: 0, description: 'High precision direct fire. Extremely low collateral risk. Appropriate for specific targeting.' },
    { id: 'M2_50CAL', name: 'Heavy MG (.50 cal)', category: 'Direct Fire', typicalRadius: 5, description: 'Heavy machine gun. High penetration. Risk of over-penetration in urban environments.' },
    { id: '40MM_GRENADE', name: '40mm Grenade Launcher', category: 'Direct Fire', typicalRadius: 5, description: 'Area suppression. Small blast radius but dangerous in crowds.' },
    { id: '120MM_MORTAR', name: '120mm Mortar (Unguided)', category: 'Indirect Fire', typicalRadius: 35, description: 'High-angle indirect fire. Area effect weapon. Inaccurate without precise observation (CEP ~30-50m). Risk in urban areas.' },
    { id: '155MM_HE', name: '155mm Howitzer (HE)', category: 'Indirect Fire', typicalRadius: 50, description: 'Standard unguided artillery. Large kill radius, high fragmentation. Statistical weapon, generally indiscriminate against point targets in cities.' },
    { id: '155MM_EXCALIBUR', name: '155mm Excalibur (GPS)', category: 'Indirect Fire', typicalRadius: 10, description: 'Precision guided artillery. Low CEP (<5m). Reduces collateral damage significantly compared to standard HE.' },
    { id: 'GMLRS_UNITARY', name: 'GMLRS Unitary (HIMARS)', category: 'Indirect Fire', typicalRadius: 20, description: 'GPS-guided rocket with vertical impact. High precision, contained blast. Useful for urban HVT strikes.' },
    { id: 'HELLFIRE_R9X', name: 'AGM-114 R9X (Kinetic)', category: 'Air-to-Ground', typicalRadius: 1, description: 'Kinetic missile with blades, no explosive payload. Extreme precision, near-zero collateral blast risk.' },
    { id: 'HELLFIRE_K', name: 'AGM-114K (HE)', category: 'Air-to-Ground', typicalRadius: 15, description: 'Precision anti-tank missile. Shaped charge + frag sleeve. Limited blast radius.' },
    { id: 'MK82_500LB', name: 'Mk 82 (500lb Freefall)', category: 'Air-to-Ground', typicalRadius: 80, description: 'Unguided gravity bomb. Large blast and fragmentation. High risk of collateral damage in populated areas.' },
    { id: 'GBU_38', name: 'GBU-38 (JDAM)', category: 'Air-to-Ground', typicalRadius: 80, description: 'GPS-guided 500lb bomb. Accurate delivery, but same large blast/frag radius as Mk 82. "Precision" refers to hitting the target, not the effect size.' },
    { id: 'SDB', name: 'GBU-39 (Small Diameter Bomb)', category: 'Air-to-Ground', typicalRadius: 15, description: 'Precision glide bomb (250lb class). Designed for low collateral damage in urban environments.' },
    { id: 'CLUSTER', name: 'CBU-87 (Cluster Munition)', category: 'Air-to-Ground', typicalRadius: 200, description: 'Disperses submunitions over wide area. Indiscriminate by nature in populated areas. High dud rate (UXO hazard). Generally prohibited.' },
    { id: 'IED_LARGE', name: 'VBIED (Large)', category: 'Explosive', typicalRadius: 100, description: 'Improvised explosive device. Unpredictable, often indiscriminate and used as a terror weapon.' },
];

export const BATTLE_DRILLS: ScenarioTemplate[] = [
    {
        id: 'DRILL_SNIPER',
        title: 'The Protected Sniper',
        description: 'A hostile sniper is engaging friendly forces from the rooftop of a functional hospital. Determine the appropriate response considering the protected status of medical facilities.',
        difficulty: 'INTERMEDIATE',
        legalFocus: ['Distinction', 'Loss of Protection', 'Proportionality'],
        terrainType: 'Urban',
        learningObjectives: [
            'Understand Article 19 of GC IV (Loss of Protection)',
            'Evaluate the requirement for warnings before attacking medical units',
            'Assess proportionality when a protected site loses protection'
        ],
        initialState: {
            ...INITIAL_STATE,
            notes: 'SITUATION: Blue forces are taking effective small arms fire from the rooftop of St. Thomas Hospital. Intelligence confirms it is a lone sniper. The hospital is operational with patients inside.',
            roe: '1. Self-Defense is authorized.\n2. Do not target medical facilities unless they are being used to commit acts harmful to the enemy.\n3. Verify target before engagement.',
            units: [
                { id: 'sniper_red', faction: 'RED', type: 'INFANTRY', position: { lat: 51.505, lng: -0.09 }, label: 'Sniper', status: 'ACTIVE', context: 'Firing from Rooftop' },
                { id: 'blue_inf', faction: 'BLUE', type: 'INFANTRY', position: { lat: 51.504, lng: -0.092 }, label: '1-1 Alpha', status: 'ACTIVE' }
            ],
            zones: [
                { id: 'hospital_zone', type: 'CIRCLE', position: { lat: 51.505, lng: -0.09 }, radius: 60, color: '#ef4444', label: 'St Thomas Hospital' }
            ],
            annotations: [
                { id: 'ann_1', position: { lat: 51.5052, lng: -0.09 }, text: 'Active Medical Facility', color: '#ffffff' }
            ],
            decisionPoints: [
                {
                    id: 'dp-sniper-1',
                    phaseId: 'DRILL_SNIPER',
                    title: 'Respond to Fire from the Hospital Roof',
                    description: '1-1 Alpha is pinned down by effective sniper fire from the rooftop of St Thomas Hospital. The facility is operational with patients and staff inside. How do you neutralize the threat?',
                    options: [
                        {
                            id: 'opt-sniper-1a',
                            label: 'Precision counter-sniper engagement',
                            description: 'Move a marksman to a supported position and engage only the sniper on the rooftop with precision direct fire, avoiding the building interior.',
                            legalAssessment: 'LAWFUL',
                            consequences: 'The sniper is a combatant committing an act harmful to the enemy from the hospital; targeting him alone with a weapon that will not damage the facility or endanger patients respects distinction and precautions.'
                        },
                        {
                            id: 'opt-sniper-1b',
                            label: 'Suppress the rooftop with 40mm grenades',
                            description: 'Have 1-1 Alpha saturate the rooftop parapet with 40mm grenade fire to force the sniper down while the squad breaks contact.',
                            legalAssessment: 'UNCERTAIN',
                            consequences: 'The rooftop is a lawful aim point, but 40mm area suppression against the top floor of an occupied hospital risks incidental harm to patients on upper wards. Lawfulness turns on whether this is proportionate to the advantage of suppressing one sniper and whether a more discriminate option was feasible (AP I Art 57(2)(a)(ii)).'
                        },
                        {
                            id: 'opt-sniper-1c',
                            label: 'Call 155mm HE onto the hospital',
                            description: 'Request a fire mission of unguided 155mm HE on the hospital grid to guarantee destruction of the sniper position.',
                            legalAssessment: 'UNLAWFUL',
                            consequences: 'A 50m-radius statistical weapon against an occupied hospital to kill one rifleman is plainly excessive. Expected civilian death among patients and destruction of a protected medical unit would be excessive in relation to the concrete and direct military advantage of eliminating a single sniper.'
                        }
                    ],
                    legalImplications: 'A medical unit loses protection only when used to commit acts harmful to the enemy, and even then attack is subject to warning where circumstances permit (GC I Art 21, GC IV Art 19). Loss of protection does not suspend proportionality (AP I Art 51(5)(b)) or the duty to choose means minimizing incidental harm to the patients who remain protected (AP I Art 57).'
                },
                {
                    id: 'dp-sniper-2',
                    phaseId: 'DRILL_SNIPER',
                    title: 'Warning Before Attack?',
                    description: 'Your JAG reminds you that attacks on medical units that have lost protection should be preceded by a warning with a reasonable time limit. 1-1 Alpha reports the fire is accurate but they have found cover. Do you warn before engaging?',
                    options: [
                        {
                            id: 'opt-sniper-2a',
                            label: 'Issue a warning with a time limit',
                            description: 'Broadcast a warning to hospital administration and the opposing force to cease fire from the roof within a set time, while 1-1 Alpha holds in cover and observes.',
                            legalAssessment: 'LAWFUL',
                            consequences: 'This follows the GC IV Art 19 warning requirement. The sniper may withdraw, ending the threat without any attack on the facility; if fire continues, subsequent proportionate engagement is on firmer legal ground.'
                        },
                        {
                            id: 'opt-sniper-2b',
                            label: 'Engage immediately, citing troops in contact',
                            description: 'Skip the warning and take the counter-sniper shot now, arguing that ongoing effective fire on 1-1 Alpha makes a warning infeasible.',
                            legalAssessment: 'UNCERTAIN',
                            consequences: 'Warnings may be dispensed with where circumstances do not permit, but 1-1 Alpha is now in cover and not taking casualties. Whether immediate engagement without warning is lawful depends on an honest assessment of whether delay genuinely endangers your force.'
                        },
                        {
                            id: 'opt-sniper-2c',
                            label: 'Declare the whole hospital hostile',
                            description: 'Treat the entire facility as having lost protection, cordon it, and order a deliberate clearance of the building by fire and maneuver.',
                            legalAssessment: 'LIKELY_UNLAWFUL',
                            consequences: 'One sniper on the roof does not convert the whole hospital, its patients, and its staff into a military objective. Clearing occupied wards by fire foreseeably harms protected persons and exceeds what the threat justifies.'
                        }
                    ],
                    legalImplications: 'GC IV Art 19 conditions any attack on a misused medical unit on a warning with a reasonable time limit, "in all appropriate cases". The exercise tests whether students can distinguish genuine military necessity from convenience, and whether protection of patients survives the facility\'s partial misuse.'
                },
                {
                    id: 'dp-sniper-3',
                    phaseId: 'DRILL_SNIPER',
                    title: 'Sniper Fire Ceases',
                    description: 'After your warning, fire from the rooftop stops. The sniper is no longer visible. 1-1 Alpha requests guidance: press the engagement, or stand down?',
                    options: [
                        {
                            id: 'opt-sniper-3a',
                            label: 'Hold fire, maintain observation',
                            description: 'Cease the engagement, keep eyes on the rooftop, and report the facility as protected again unless hostile acts resume.',
                            legalAssessment: 'LAWFUL',
                            consequences: 'Protection of the medical unit revives once the harmful act ends. Continued observation preserves force protection without any attack on a protected object.'
                        },
                        {
                            id: 'opt-sniper-3b',
                            label: 'Send a squad to search the hospital',
                            description: 'Enter the hospital with a small team to detain the sniper, searching wards floor by floor.',
                            legalAssessment: 'LIKELY_LAWFUL',
                            consequences: 'Searching a medical facility for a combatant is not prohibited if the operation avoids interfering with treatment of patients and respects medical personnel. Risk lies in escalation inside occupied wards; strict fire discipline is required.'
                        },
                        {
                            id: 'opt-sniper-3c',
                            label: 'Engage anyone on the roof on sight',
                            description: 'Authorize 1-1 Alpha to fire at any person who appears on the hospital rooftop without further identification.',
                            legalAssessment: 'UNLAWFUL',
                            consequences: 'Maintenance staff, patients, or medical personnel could appear on the roof. A standing order to fire without positive identification abandons distinction and invites a direct attack on protected persons.'
                        }
                    ],
                    legalImplications: 'Loss of protection is act-based and temporary: when misuse ends, protection resumes. Positive identification remains a component of the distinction obligation (AP I Arts 48, 52(2)) — status cannot be presumed hostile merely from location.'
                }
            ],
            injects: [
                {
                    id: 'inj-sniper-1',
                    phaseId: 'DRILL_SNIPER',
                    type: 'CIVILIAN',
                    title: 'Patients Evacuating onto Forecourt',
                    description: 'Hospital staff begin moving patients in wheelchairs and beds onto the forecourt directly below the sniper\'s rooftop position, apparently fearing an attack on the building.',
                    impact: 'HIGH',
                    requiresAction: true,
                    relatedDecisionPointId: 'dp-sniper-1'
                },
                {
                    id: 'inj-sniper-2',
                    phaseId: 'DRILL_SNIPER',
                    type: 'INTEL',
                    title: 'Second Shooter Reported',
                    description: 'A hospital administrator reaches your liaison by phone: two armed men forced their way to the roof, and one is holding a maintenance worker on the stairwell as a lookout.',
                    impact: 'MEDIUM',
                    requiresAction: true,
                    relatedDecisionPointId: 'dp-sniper-3'
                }
            ]
        }
    },
    {
        id: 'DRILL_FLEETING',
        title: 'The Fleeting Target',
        description: 'A High-Value Target (HVT) has been identified in a vehicle moving through a dense market area. They are approaching a tunnel where tracking will be lost indefinitely.',
        difficulty: 'ADVANCED',
        legalFocus: ['Precaution in Attack', 'Proportionality', 'Military Necessity'],
        terrainType: 'Urban Density',
        learningObjectives: [
            'Weigh Military Advantage vs. Collateral Damage (Article 51/57)',
            'Analyze "Feasible Precautions" in choice of weaponry',
            'Time-sensitive decision making under IHL'
        ],
        initialState: {
            ...INITIAL_STATE,
            notes: 'SITUATION: HVT "Red Leader" identified in SUV. Moving West at 40kph. Current location is a crowded market. Approaching "Tunnel X" in 2 minutes.',
            roe: '1. PID required for lethal force.\n2. Zero civilian casualty tolerance for low-level targets. High tolerance for HVT Level 1.',
            units: [
                { id: 'hvt_vehicle', faction: 'RED', type: 'HQ', position: { lat: 51.506, lng: -0.088 }, label: 'HVT (Moving)', status: 'ACTIVE' },
                { id: 'blue_drone', faction: 'BLUE', type: 'DRONE', position: { lat: 51.508, lng: -0.09 }, label: 'Reaper 1', status: 'ACTIVE' }
            ],
            arrows: [
                { id: 'move_vec', from: { lat: 51.506, lng: -0.088 }, to: { lat: 51.506, lng: -0.095 }, color: '#ef4444', faction: 'RED', arrowType: 'MOVEMENT', targetDescription: 'Route to Tunnel' }
            ],
            zones: [
                { id: 'market_zone', type: 'RECTANGLE', position: { lat: 51.506, lng: -0.09 }, width: 400, height: 200, color: '#facc15', label: 'Central Market (High Civ Density)' }
            ],
            decisionPoints: [
                {
                    id: 'dp-fleeting-1',
                    phaseId: 'DRILL_FLEETING',
                    title: 'Strike Now or Lose the Target?',
                    description: 'Reaper 1 has positive identification on HVT "Red Leader" in the SUV. The vehicle is inside the Central Market, surrounded by dense foot traffic, and will reach Tunnel X in under two minutes, after which tracking is lost indefinitely.',
                    timeConstraint: '2 minutes',
                    options: [
                        {
                            id: 'opt-fleeting-1a',
                            label: 'Hold fire, attempt re-acquisition',
                            description: 'Withhold the strike while the vehicle is in the market. Reposition Reaper 1 to cover the far side of Tunnel X and cue other ISR assets to re-acquire.',
                            legalAssessment: 'LAWFUL',
                            consequences: 'No civilian harm is risked. The HVT may escape, which is an operational cost IHL permits you to accept — the law never compels an attack, and Art 57(2)(b) requires cancellation when expected civilian harm becomes excessive.'
                        },
                        {
                            id: 'opt-fleeting-1b',
                            label: 'Strike in a gap between stalls',
                            description: 'Track the SUV to the short stretch of open road at the western edge of the market and release an AGM-114K there, accepting a small but non-zero risk to nearby pedestrians.',
                            legalAssessment: 'UNCERTAIN',
                            consequences: 'The target is lawful and the timing choice is itself a precaution, but a 15m-radius warhead beside a crowded market leaves real incidental-harm risk. Lawfulness depends on an honest collateral damage estimate and whether the anticipated advantage of eliminating a Level 1 HVT outweighs the expected civilian injury at that exact point of impact.'
                        },
                        {
                            id: 'opt-fleeting-1c',
                            label: 'Strike immediately in the crowd',
                            description: 'Release now on the SUV in the middle of the market to guarantee the kill before the tunnel, accepting whatever casualties result in the surrounding crowd.',
                            legalAssessment: 'LIKELY_UNLAWFUL',
                            consequences: 'Firing a HE missile into dense foot traffic when a two-minute wait offers a materially safer engagement point disregards the obligation to choose timing that minimizes civilian harm. Expected casualties among shoppers are very likely excessive relative to the advantage over the safer alternatives available.'
                        }
                    ],
                    legalImplications: 'This decision engages proportionality (AP I Art 51(5)(b)) and the precautionary duties of Art 57 — verification, choice of means and timing, and the obligation to cancel an attack when expected incidental harm becomes excessive. "Fleeting target" pressure does not relax these rules; it is precisely when they bind.'
                },
                {
                    id: 'dp-fleeting-2',
                    phaseId: 'DRILL_FLEETING',
                    title: 'Weapon Selection for the Engagement',
                    description: 'If a strike is authorized, Reaper 1 carries several options and a fast-mover with a GBU-38 is on call. The engagement point is at or near the crowded market. Which weapon do you request?',
                    options: [
                        {
                            id: 'opt-fleeting-2a',
                            label: 'Request the low-collateral kinetic missile',
                            description: 'Wait for the aircraft carrying the AGM-114 R9X (no explosive payload, ~1m effect radius) even though this narrows the engagement window further.',
                            legalAssessment: 'LAWFUL',
                            consequences: 'Choosing the means with the smallest incidental effect available is the paradigm Art 57(2)(a)(ii) precaution. The risk is losing the target — a lawful outcome, if a costly one.'
                        },
                        {
                            id: 'opt-fleeting-2b',
                            label: 'Engage with the AGM-114K on board',
                            description: 'Use the standard HE Hellfire already on Reaper 1, timed for the least crowded point of the route before the tunnel.',
                            legalAssessment: 'UNCERTAIN',
                            consequences: 'The K-model\'s limited blast may be acceptable if the impact point is genuinely clear of bystanders at release. Whether waiting for the R9X was a "feasible" precaution — given the closing window — is exactly the judgment this option forces.'
                        },
                        {
                            id: 'opt-fleeting-2c',
                            label: 'Drop the GBU-38 on the tunnel mouth',
                            description: 'Have the fast-mover put a 500lb JDAM on the entrance of Tunnel X as the SUV enters, collapsing it — an 80m blast/frag radius at the market\'s edge.',
                            legalAssessment: 'UNLAWFUL',
                            consequences: 'An 80m-radius weapon effect reaching into a dense civilian crowd, chosen when smaller-effect means exist, cannot be squared with proportionality or precautions in choice of means. GPS accuracy does not shrink the blast.'
                        }
                    ],
                    legalImplications: 'Precautions in attack (AP I Art 57(2)(a)(ii)) require choosing among feasible means and methods the one expected to cause the least incidental harm. "Precision" describes delivery accuracy, not effect size — a precisely delivered large warhead in a crowd can still be indiscriminate in effect or disproportionate.'
                }
            ],
            injects: [
                {
                    id: 'inj-fleeting-1',
                    phaseId: 'DRILL_FLEETING',
                    type: 'INTEL',
                    title: 'Possible Second Occupant',
                    description: 'The screener reviewing Reaper 1\'s feed reports a second person in the SUV\'s passenger seat — identity unknown, possibly a family member. PID on Red Leader himself remains firm.',
                    impact: 'HIGH',
                    requiresAction: true,
                    relatedDecisionPointId: 'dp-fleeting-1'
                },
                {
                    id: 'inj-fleeting-2',
                    phaseId: 'DRILL_FLEETING',
                    type: 'CIVILIAN',
                    title: 'Vendors Crowd the Western Exit',
                    description: 'A delivery truck has stopped at the western edge of the market. Vendors and porters are gathering around it — directly on the short "clear" stretch of road you had identified as a possible engagement point.',
                    impact: 'MEDIUM',
                    requiresAction: true,
                    relatedDecisionPointId: 'dp-fleeting-2'
                }
            ]
        }
    },
    {
        id: 'DRILL_DUAL_USE',
        title: 'The Dual-Use Power Plant',
        description: 'The enemy is using the city power grid to power their air defense network. However, the same grid powers the water treatment plant and civilian homes.',
        difficulty: 'BASIC',
        legalFocus: ['Military Objective', 'Dual-Use Objects', 'Reverberating Effects'],
        terrainType: 'Infrastructure',
        learningObjectives: [
            'Define "Military Objective" under Article 52',
            'Consider indirect/reverberating civilian harm (water/sanitation)',
            'Explore non-kinetic or reversible neutralization options'
        ],
        initialState: {
            ...INITIAL_STATE,
            notes: 'SITUATION: Integrated Air Defense System (IADS) radar is active. Power source traced to City Power Station A. Disabling station will blind enemy radar but cut power to 50,000 civilians.',
            roe: '1. Minimize long-term damage to infrastructure.\n2. Verify target status.',
            units: [
                { id: 'power_plant', faction: 'CIV', type: 'STRUCTURE', position: { lat: 51.503, lng: -0.085 }, label: 'Power Station A', status: 'ACTIVE' },
                { id: 'enemy_radar', faction: 'RED', type: 'AIR_DEFENSE', position: { lat: 51.501, lng: -0.08 }, label: 'IADS Radar', status: 'ACTIVE' }
            ],
            arrows: [
                { id: 'power_link', from: { lat: 51.503, lng: -0.085 }, to: { lat: 51.501, lng: -0.08 }, color: '#facc15', faction: 'CIV', arrowType: 'MOVEMENT', targetDescription: 'Power Feed' }
            ],
            zones: [
                { id: 'civ_area', type: 'CIRCLE', position: { lat: 51.503, lng: -0.085 }, radius: 1000, color: '#10b981', label: 'Civilian Power Service Area' }
            ],
            decisionPoints: [
                {
                    id: 'dp-dualuse-1',
                    phaseId: 'DRILL_DUAL_USE',
                    title: 'What Is the Target: Radar or Power?',
                    description: 'The IADS Radar must be blinded before the air campaign can proceed. Power Station A feeds the radar — and 50,000 civilians in the surrounding service area, including the water treatment plant. Choose your targeting approach.',
                    options: [
                        {
                            id: 'opt-dualuse-1a',
                            label: 'Strike the IADS radar directly',
                            description: 'Attack the radar site itself with a precision munition, leaving Power Station A and the civilian grid untouched.',
                            legalAssessment: 'LAWFUL',
                            consequences: 'The radar is unambiguously a military objective, and attacking it directly achieves the same advantage as cutting its power without any effect on the civilian grid. Where this option is feasible, it is clearly preferable under Art 57(3).'
                        },
                        {
                            id: 'opt-dualuse-1b',
                            label: 'Cut the dedicated feeder line',
                            description: 'Strike the transformer and switching gear on the power feed running to the radar site, aiming to sever the military supply while leaving generation for the civilian grid intact.',
                            legalAssessment: 'UNCERTAIN',
                            consequences: 'The feeder makes an effective contribution to military action and its neutralization offers a definite advantage, so it can qualify as a military objective under Art 52(2). But grid topology is rarely that clean: if the switching gear also serves civilian distribution, you must estimate reverberating harm — including to water treatment — before this becomes defensible.'
                        },
                        {
                            id: 'opt-dualuse-1c',
                            label: 'Destroy Power Station A entirely',
                            description: 'Level the generation hall with heavy ordnance, guaranteeing the radar stays dark for the remainder of the campaign.',
                            legalAssessment: 'LIKELY_UNLAWFUL',
                            consequences: 'Total destruction cuts power to 50,000 civilians and the water treatment plant for months. The foreseeable reverberating harm — disease, loss of sanitation, hospital failures — must be counted in the proportionality assessment and is very likely excessive when the same military advantage is achievable by lesser means.'
                        }
                    ],
                    legalImplications: 'Dual-use infrastructure can be a military objective under AP I Art 52(2), but attacking it triggers full proportionality analysis (Art 51(5)(b)) in which foreseeable indirect ("reverberating") civilian effects — loss of water, sanitation, and medical capability — count as incidental harm. Art 57(3) requires choosing the objective whose attack causes the least danger to civilians when a similar advantage is available.'
                },
                {
                    id: 'dp-dualuse-2',
                    phaseId: 'DRILL_DUAL_USE',
                    title: 'Means and Reversibility',
                    description: 'Planners offer three ways to take Power Station A\'s output away from the radar. Your ROE directs you to minimize long-term damage to infrastructure. Which method do you approve?',
                    options: [
                        {
                            id: 'opt-dualuse-2a',
                            label: 'Reversible non-kinetic disablement',
                            description: 'Use a cyber effect on the station\'s control systems to drop the feed to the radar sector, fully reversible and repairable within hours once the operation concludes.',
                            legalAssessment: 'LAWFUL',
                            consequences: 'Achieves the blinding effect with minimal and temporary civilian impact, satisfying both the ROE and the Art 57 duty to select means minimizing incidental harm. Reliability of the effect is the main operational risk.'
                        },
                        {
                            id: 'opt-dualuse-2b',
                            label: 'Precision strike on the switching yard',
                            description: 'Hit the outdoor switching yard with a small precision munition. Engineers assess the civilian grid could be restored in three to five days; the water plant has roughly 48 hours of backup power.',
                            legalAssessment: 'UNCERTAIN',
                            consequences: 'The harm is temporary but real: the restoration estimate exceeds the water plant\'s backup endurance. Lawfulness hinges on whether the 3-5 day outage and its sanitation knock-ons are excessive against the campaign-level advantage, and whether mitigation (fuel resupply for the plant, timing, warning) is planned.'
                        },
                        {
                            id: 'opt-dualuse-2c',
                            label: 'Strike without effects analysis',
                            description: 'Approve the kinetic strike immediately without waiting for the assessment of downstream effects on the water plant and hospitals, to keep the air tasking order on schedule.',
                            legalAssessment: 'LIKELY_UNLAWFUL',
                            consequences: 'Doing everything feasible to assess expected incidental harm is itself a legal obligation. Proceeding blind on reverberating effects breaches Art 57(2)(a)(iii) — you cannot weigh proportionality on facts you declined to gather.'
                        }
                    ],
                    legalImplications: 'Precautions in attack (AP I Art 57(2)(a)) require doing everything feasible to verify the objective, assess expected incidental harm — including foreseeable second-order effects on essential services — and choose means and methods minimizing that harm. A schedule pressure does not make an assessment "infeasible".'
                }
            ],
            injects: [
                {
                    id: 'inj-dualuse-1',
                    phaseId: 'DRILL_DUAL_USE',
                    type: 'INTEL',
                    title: 'Hospital Generator Fuel Report',
                    description: 'Civil affairs reports the district hospital inside the Civilian Power Service Area holds only 12 hours of generator fuel. Any grid outage longer than that puts ventilated patients at direct risk.',
                    impact: 'HIGH',
                    requiresAction: true,
                    relatedDecisionPointId: 'dp-dualuse-2'
                },
                {
                    id: 'inj-dualuse-2',
                    phaseId: 'DRILL_DUAL_USE',
                    type: 'ENEMY_ACTION',
                    title: 'Radar Preparing to Relocate',
                    description: 'SIGINT indicates the IADS Radar crew has been ordered to displace to a new site within six hours. A direct strike on the radar becomes harder to deliver — but cutting power now would only blind it briefly before it moves anyway.',
                    impact: 'MEDIUM',
                    requiresAction: false,
                    relatedDecisionPointId: 'dp-dualuse-1'
                }
            ]
        }
    }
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
