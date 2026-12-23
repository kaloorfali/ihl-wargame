import { convertLegacySymbol } from '../constants';
import { generateSymbolDataUrl } from '../services/milsymbol';
import { areCountryFlagsLoaded } from '../services/milsymbol/countryFlags';
import { factionToAffiliation } from '../services/milsymbol';
import type { SymbolColorSet, SymbolOptions } from '../services/milsymbol';
import { getFactionColor, hexToRgb } from './colors';
import type { ColorMode, CustomSymbol, FactionDefinition, MapTheme, MilSymbolColorStrategy, MilSymbolStyleOptions, SymbolSourceType, SymbolStandard, UnitDefinition } from '../types';

const STANDARD_MILSYMBOL_OPTIONS = {
    'MIL-STD-2525': '2525',
    'APP-6': 'APP6',
    'SIMPLIFIED': undefined,
} as const;

const MILSYMBOL_DATA_URL_CACHE = new Map<string, string>();
const DEFAULT_STANDARD = 'APP-6' as const;
const DEFAULT_SIDC = '130310001412110000000000000000';
const LEGACY_SIDC_LENGTH = 15;
const MODERN_NUMERIC_SIDC_MIN_LENGTH = 20;
const MILSYMBOL_COLOR_ROLES = ['Civilian', 'Friend', 'Hostile', 'Neutral', 'Suspect', 'Unknown'] as const;
const FACTION_IGNORED_MILSYMBOL_KEYS = new Set<keyof MilSymbolStyleOptions>([
    'monoColor',
    'fillColor',
    'frameColor',
    'iconColor',
    'outlineColor',
    'colorMode',
]);

const NUMERIC_AFFILIATION_BY_LEGACY: Record<string, string> = {
    P: '00',
    U: '01',
    A: '02',
    F: '03',
    N: '04',
    S: '05',
    H: '06',
};

export interface UnitSymbologyMetadata {
    sourceType: SymbolSourceType;
    explicitSidc?: string;
    canonicalSidc?: string;
    factionSidc?: string;
    standardsCapable: boolean;
    preferredStandard?: SymbolStandard;
}

export interface LegacySymbolAsset {
    type: SymbolSourceType;
    svgKey?: string;
    text?: string;
    customData?: string;
    sidc?: string;
    milsymbolOptions?: MilSymbolStyleOptions;
    colorStrategy?: MilSymbolColorStrategy;
}

export interface UnitSymbolPalette {
    accentColor: string;
    fillColor: string;
    foregroundColor: string;
    milsymbolOptions: Pick<SymbolOptions, 'civilianColor' | 'colorMode' | 'frameColor' | 'iconColor' | 'infoColor' | 'infoBackground' | 'infoBackgroundFrame' | 'outlineColor'>;
    cacheKey: string;
}

export type SidcFormat = 'LEGACY' | 'NUMERIC' | 'UNKNOWN';

const createMilSymbolColorSet = (color: string): SymbolColorSet => (
    MILSYMBOL_COLOR_ROLES.reduce((palette, role) => {
        palette[role] = color;
        return palette;
    }, {} as SymbolColorSet)
);

const toRgba = (hexColor: string, alpha: number): string => {
    const rgb = hexToRgb(hexColor);
    if (!rgb) {
        return hexColor;
    }

    return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
};

const getReadableSymbolForeground = (accentColor: string): string => {
    const rgb = hexToRgb(accentColor);
    if (!rgb) {
        return '#f8fafc';
    }

    const luminance = ((0.299 * rgb.r) + (0.587 * rgb.g) + (0.114 * rgb.b)) / 255;
    return luminance > 0.62 ? '#0f172a' : '#f8fafc';
};

export const normalizeSidc = (sidc?: string | null): string | undefined => {
    if (!sidc) {
        return undefined;
    }

    const compact = sidc.toUpperCase().replace(/\s+/g, '').trim();
    if (!compact) {
        return undefined;
    }

    const numericCandidate = compact.replace(/[-_]/g, '');
    if (/^\d+$/.test(numericCandidate) && !/[A-Z]/.test(compact)) {
        return numericCandidate;
    }

    const sanitized = compact.replace(/[^A-Z0-9-]/g, '');
    if (!sanitized) {
        return undefined;
    }

    if (sanitized.length <= LEGACY_SIDC_LENGTH) {
        return sanitized.padEnd(LEGACY_SIDC_LENGTH, '-');
    }

    return sanitized;
};

export const getSidcFormat = (sidc?: string | null): SidcFormat => {
    const normalized = normalizeSidc(sidc);
    if (!normalized) {
        return 'UNKNOWN';
    }

    if (/^\d+$/.test(normalized) && normalized.length >= MODERN_NUMERIC_SIDC_MIN_LENGTH) {
        return 'NUMERIC';
    }

    if (/^[A-Z][A-Z0-9-]{14}$/.test(normalized)) {
        return 'LEGACY';
    }

    return 'UNKNOWN';
};

export const isLegacySidc = (sidc?: string | null): boolean => getSidcFormat(sidc) === 'LEGACY';

export const isNumericSidc = (sidc?: string | null): boolean => getSidcFormat(sidc) === 'NUMERIC';

export const hasCompleteSidc = (sidc?: string | null): boolean => {
    if (!sidc) {
        return false;
    }

    const compact = sidc.toUpperCase().replace(/\s+/g, '').trim();
    if (!compact) {
        return false;
    }

    const numericCandidate = compact.replace(/[-_]/g, '');
    if (/^\d+$/.test(numericCandidate) && !/[A-Z]/.test(compact)) {
        return numericCandidate.length >= MODERN_NUMERIC_SIDC_MIN_LENGTH;
    }

    const sanitized = compact.replace(/[^A-Z0-9-]/g, '');
    return sanitized.length >= LEGACY_SIDC_LENGTH && isLegacySidc(normalizeSidc(sanitized));
};

export const getEffectiveCustomSymbol = (symbol: string | CustomSymbol): CustomSymbol => {
    if (typeof symbol === 'string') {
        return convertLegacySymbol(symbol);
    }

    return symbol;
};

export const getActiveSymbolSourceType = (symbol: string | CustomSymbol): SymbolSourceType => {
    const effectiveSymbol = getEffectiveCustomSymbol(symbol);
    return effectiveSymbol.lastModified || effectiveSymbol.type;
};

export const getLegacySymbolAsset = (symbol: string | CustomSymbol): LegacySymbolAsset => {
    const effectiveSymbol = getEffectiveCustomSymbol(symbol);
    const activeType = getActiveSymbolSourceType(symbol);

    return {
        type: activeType,
        svgKey: effectiveSymbol.svgKey,
        text: effectiveSymbol.text,
        customData: effectiveSymbol.customData,
        sidc: normalizeSidc(effectiveSymbol.sidc),
        milsymbolOptions: effectiveSymbol.milsymbolOptions,
        colorStrategy: effectiveSymbol.colorStrategy,
    };
};

export const sanitizeMilSymbolOptions = (
    options?: MilSymbolStyleOptions | null,
): MilSymbolStyleOptions | undefined => {
    if (!options) {
        return undefined;
    }

    const sanitizedEntries = Object.entries(options).filter(([, value]) => {
        if (value === undefined || value === null) {
            return false;
        }

        if (typeof value === 'string') {
            return value.trim().length > 0;
        }

        return true;
    });

    if (sanitizedEntries.length === 0) {
        return undefined;
    }

    return Object.fromEntries(sanitizedEntries) as MilSymbolStyleOptions;
};

export const getMilSymbolStyleOptions = (
    definition?: Pick<UnitDefinition, 'symbol'> | null,
): MilSymbolStyleOptions | undefined => {
    if (!definition) {
        return undefined;
    }

    const asset = getLegacySymbolAsset(definition.symbol);
    if (asset.type !== 'MILSYMBOL') {
        return undefined;
    }

    return sanitizeMilSymbolOptions(asset.milsymbolOptions);
};

export const getMilSymbolColorStrategy = (
    definition?: Pick<UnitDefinition, 'symbol'> | null,
): MilSymbolColorStrategy => {
    if (!definition) {
        return 'FACTION';
    }

    const asset = getLegacySymbolAsset(definition.symbol);
    return asset.type === 'MILSYMBOL' ? asset.colorStrategy || 'FACTION' : 'FACTION';
};

export const getUnitSymbolPalette = (
    factionId: string,
    factions: FactionDefinition[],
    colorMode: ColorMode,
    mapTheme: MapTheme,
): UnitSymbolPalette => {
    const accentColor = getFactionColor(factionId, factions, colorMode, mapTheme);
    const fillColor = toRgba(accentColor, mapTheme !== 'DARK' && mapTheme !== 'SATELLITE' ? 0.24 : 0.18);
    const foregroundColor = getReadableSymbolForeground(accentColor);

    return {
        accentColor,
        fillColor,
        foregroundColor,
        milsymbolOptions: {
            civilianColor: false,
            colorMode: createMilSymbolColorSet(fillColor),
            frameColor: createMilSymbolColorSet(accentColor),
            iconColor: createMilSymbolColorSet(foregroundColor),
            infoColor: createMilSymbolColorSet(foregroundColor),
            infoBackground: createMilSymbolColorSet(fillColor),
            infoBackgroundFrame: createMilSymbolColorSet(accentColor),
            outlineColor: createMilSymbolColorSet(accentColor),
        },
        cacheKey: `${accentColor}|${fillColor}|${foregroundColor}`,
    };
};

export const getExplicitMilSymbolSidc = (definition?: Pick<UnitDefinition, 'symbol'> | null): string | undefined => {
    if (!definition) {
        return undefined;
    }

    const asset = getLegacySymbolAsset(definition.symbol);
    if (asset.type !== 'MILSYMBOL') {
        return undefined;
    }

    return asset.sidc;
};

export const applyFactionAffiliationToSidc = (sidc: string | undefined, factionId: string): string | undefined => {
    const normalized = normalizeSidc(sidc);
    if (!normalized) {
        return normalized;
    }

    const affiliation = factionToAffiliation(factionId);

    if (isNumericSidc(normalized)) {
        const numericAffiliation = NUMERIC_AFFILIATION_BY_LEGACY[affiliation] || NUMERIC_AFFILIATION_BY_LEGACY.U;
        return `${normalized.slice(0, 2)}${numericAffiliation}${normalized.slice(4)}`;
    }

    if (!isLegacySidc(normalized)) {
        return normalized;
    }

    return `${normalized[0]}${affiliation}${normalized.slice(2)}`;
};

export const resolveMilsymbolStandardOption = (
    definition: Pick<UnitDefinition, 'symbol' | 'standard' | 'canonicalSidc'>,
    symbolStandard: SymbolStandard,
): '2525' | 'APP6' => {
    if (definition.standard === 'APP-6') {
        return 'APP6';
    }

    if (definition.standard === 'MIL-STD-2525') {
        return '2525';
    }

    const sharedStandard = STANDARD_MILSYMBOL_OPTIONS[symbolStandard];
    if (sharedStandard) {
        return sharedStandard;
    }

    return '2525';
};

export const getRenderableSidc = (
    definition: Pick<UnitDefinition, 'symbol' | 'canonicalSidc'> | undefined,
    _factionId: string,
    _symbolStandard: SymbolStandard,
): string | undefined => {
    void _factionId;
    void _symbolStandard;

    if (!definition) {
        return undefined;
    }

    const explicitSidc = getExplicitMilSymbolSidc(definition);
    if (explicitSidc) {
        return explicitSidc;
    }

    return normalizeSidc(definition.canonicalSidc);
};

export const shouldRenderWithMilsymbol = (
    definition: Pick<UnitDefinition, 'symbol' | 'canonicalSidc'> | undefined,
    _symbolStandard: SymbolStandard,
): boolean => {
    void _symbolStandard;

    if (!definition) {
        return false;
    }

    return Boolean(getExplicitMilSymbolSidc(definition) || normalizeSidc(definition.canonicalSidc));
};

export const buildMilsymbolDataUrl = (
    definition: Pick<UnitDefinition, 'symbol' | 'standard' | 'canonicalSidc'> | undefined,
    factionId: string,
    symbolStandard: SymbolStandard,
    size: number,
    colorMode: ColorMode,
    mapTheme: MapTheme,
    factions: FactionDefinition[] = [],
): string | undefined => {
    if (!definition) {
        return undefined;
    }

    const sidc = getRenderableSidc(definition, factionId, symbolStandard);
    if (!sidc) {
        return undefined;
    }

    const standard = resolveMilsymbolStandardOption(definition, symbolStandard);
    const renderSidc = applyFactionAffiliationToSidc(sidc, factionId) || sidc;
    const symbolPalette = getUnitSymbolPalette(factionId, factions, colorMode, mapTheme);
    const colorStrategy = getMilSymbolColorStrategy(definition);
    const savedOptions = getMilSymbolStyleOptions(definition);
    const savedOptionsWithoutExplicitColors = savedOptions
        ? Object.fromEntries(
            Object.entries(savedOptions).filter(([key]) => !FACTION_IGNORED_MILSYMBOL_KEYS.has(key as keyof MilSymbolStyleOptions)),
        ) as MilSymbolStyleOptions
        : undefined;
    const renderOptions: SymbolOptions = colorStrategy === 'FACTION'
        ? {
            ...symbolPalette.milsymbolOptions,
            ...savedOptionsWithoutExplicitColors,
            size,
            standard,
        }
        : {
            ...savedOptions,
            size,
            standard,
        };

    const cacheKey = `${renderSidc}|${standard}|${Math.round(size)}|${colorStrategy}|${symbolPalette.cacheKey}|${JSON.stringify(renderOptions)}${renderOptions.country_flag && !areCountryFlagsLoaded() ? '|flag-pending' : ''}`;
    const cached = MILSYMBOL_DATA_URL_CACHE.get(cacheKey);
    if (cached) {
        return cached;
    }

    try {
        const dataUrl = generateSymbolDataUrl(renderSidc, renderOptions);
        MILSYMBOL_DATA_URL_CACHE.set(cacheKey, dataUrl);
        return dataUrl;
    } catch {
        return undefined;
    }
};

export const buildUnitSymbologyMetadata = (
    definition?: Pick<UnitDefinition, 'symbol' | 'standard' | 'canonicalSidc'> | null,
    factionId?: string,
): UnitSymbologyMetadata => {
    if (!definition) {
        return {
            sourceType: 'TEXT',
            standardsCapable: false,
        };
    }

    const sourceType = getActiveSymbolSourceType(definition.symbol);
    const explicitSidc = getExplicitMilSymbolSidc(definition);
    const canonicalSidc = normalizeSidc(definition.canonicalSidc);
    const factionSidcSource = explicitSidc || canonicalSidc;

    return {
        sourceType,
        explicitSidc,
        canonicalSidc,
        factionSidc: factionId ? applyFactionAffiliationToSidc(factionSidcSource, factionId) : factionSidcSource,
        standardsCapable: Boolean(explicitSidc || canonicalSidc),
        preferredStandard: definition.standard || (factionSidcSource ? DEFAULT_STANDARD : undefined),
    };
};

export const getDefaultSidc = (): string => DEFAULT_SIDC;
