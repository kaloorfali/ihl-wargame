import { AppSymbolStandard, ColorMode, GridSnapAnchor, MarkPersistence, UiTheme, MapTheme, TerrainDemProvider, ZoneShape } from '../types';
import { MaritimeZoneKey, normalizeMaritimeZoneKeys } from '../components/map/maritimeZones';
import { MAP_ENGINE_IDS, MapEngineId } from '../services/map/contracts';
import { GridSizeUnit, normalizeGridSizeMeters } from './spatial';
import { sanitizeColor, sanitizePlainText } from './sanitize';

export interface DisplaySettings {
    symbolSize: number;
    arrowThickness: number;
    showLabels: boolean;
    showMapLabels: boolean;
    showUnitLabels: boolean;
    showStatus: boolean;
    gridType: 'RECT' | 'HEX';
    gridSize: number; // Stored internally as meters
    gridSizeUnit?: GridSizeUnit;
    gridSnapAnchor: GridSnapAnchor;
    symbolStandard: AppSymbolStandard;
    colorMode: ColorMode;
    uiTheme: UiTheme;
    mapTheme: MapTheme;
    mapEngine: MapEngineId;
    mapTerrainEnabled: boolean;
    mapTerrainDemProvider: TerrainDemProvider;
    mapBuildingsEnabled: boolean;
    mapGlobeEnabled: boolean;
    mapSkyEnabled: boolean;
    mapMaritimeZones: MaritimeZoneKey[];
    uiScale: number;
    selectedZoneShape: ZoneShape;
    selectedZoneColor: string;
    selectedZoneLabel: string;
    selectedPenColor: string;
    markPersistence: MarkPersistence;
    selectedArrowColor: string;
    selectedArrowLabel: string;
}

export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = {
    symbolSize: 32,
    arrowThickness: 4,
    showLabels: true,
    showMapLabels: true,
    showUnitLabels: true,
    showStatus: false,
    gridType: 'RECT',
    gridSize: 1000,
    gridSizeUnit: 'meters',
    gridSnapAnchor: 'JUNCTION',
    symbolStandard: 'APP-6',
    colorMode: 'STANDARD',
    uiTheme: 'DARK',
    mapTheme: 'DARK',
    mapEngine: 'maplibre-3d',
    mapTerrainEnabled: false,
    mapTerrainDemProvider: 'MAPTERHORN',
    mapBuildingsEnabled: false,
    mapGlobeEnabled: false,
    mapSkyEnabled: false,
    mapMaritimeZones: [],
    uiScale: 100,
    selectedZoneShape: 'CIRCLE',
    selectedZoneColor: '#ef4444',
    selectedZoneLabel: '',
    selectedPenColor: '#ef4444',
    markPersistence: 'PERMANENT',
    selectedArrowColor: '',
    selectedArrowLabel: '',
};

const DISPLAY_LIMITS = {
    symbolSize: { min: 6, max: 64 },
    arrowThickness: { min: 2, max: 20 },
    gridSizeMeters: { min: 500, max: 500_000 },
    uiScale: { min: 75, max: 125 },
} as const;

const COLOR_MODES = new Set<ColorMode>([
    'STANDARD',
    'PROTANOPIA',
    'DEUTERANOPIA',
    'TRITANOPIA',
    'HIGH_CONTRAST',
]);

const UI_THEMES = new Set<UiTheme>(['DARK', 'LIGHT']);
const MARK_PERSISTENCE_OPTIONS = new Set<MarkPersistence>(['TEMPORARY', 'PERMANENT']);
const TERRAIN_DEM_PROVIDERS = new Set<TerrainDemProvider>(['MAPTERHORN', 'AWS_MAPZEN']);
const MAP_THEMES = new Set<MapTheme>([
    'DARK',
    'LIGHT',
    'OSM',
    'GRAY',
    'OPEN_TOPO',
    'SATELLITE',
    'TERRAIN',
    'POSITRON',
    'BRIGHT',
    'LIBERTY',
    'LIBERTY_3D',
]);
const ZONE_SHAPES = new Set<ZoneShape>(['CIRCLE', 'RECTANGLE', 'TRIANGLE']);

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampNumber(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

function normalizeNumber(
    value: unknown,
    fallback: number,
    min: number,
    max: number,
    round = true
): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        return fallback;
    }

    const bounded = clampNumber(value, min, max);
    return round ? Math.round(bounded) : bounded;
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
}

function normalizeString(value: unknown, fallback: string, maxLength = 80): string {
    if (typeof value !== 'string') {
        return fallback;
    }

    return sanitizePlainText(value, { maxLength });
}

function normalizeColorValue(value: unknown, fallback: string, allowEmpty = false): string {
    if (typeof value !== 'string') {
        return fallback;
    }

    const trimmed = sanitizePlainText(value, { maxLength: 64 });
    if (allowEmpty && !trimmed) {
        return '';
    }

    return sanitizeColor(trimmed, fallback);
}

function normalizeGridType(value: unknown): DisplaySettings['gridType'] {
    return value === 'HEX' || value === 'RECT'
        ? value
        : DEFAULT_DISPLAY_SETTINGS.gridType;
}

function normalizeGridSnapAnchor(
    value: unknown,
    gridType: DisplaySettings['gridType'],
): GridSnapAnchor {
    if (value === 'JUNCTION' || value === 'CENTER') {
        return value;
    }

    return gridType === 'HEX' ? 'CENTER' : DEFAULT_DISPLAY_SETTINGS.gridSnapAnchor;
}

function normalizeColorMode(value: unknown): ColorMode {
    return typeof value === 'string' && COLOR_MODES.has(value as ColorMode)
        ? value as ColorMode
        : DEFAULT_DISPLAY_SETTINGS.colorMode;
}

function normalizeUiTheme(value: unknown): UiTheme {
    return typeof value === 'string' && UI_THEMES.has(value as UiTheme)
        ? value as UiTheme
        : DEFAULT_DISPLAY_SETTINGS.uiTheme;
}

function normalizeMapTheme(value: unknown): MapTheme {
    if (value === 'BLANK') {
        return DEFAULT_DISPLAY_SETTINGS.mapTheme;
    }

    return typeof value === 'string' && MAP_THEMES.has(value as MapTheme)
        ? value as MapTheme
        : DEFAULT_DISPLAY_SETTINGS.mapTheme;
}

function normalizeZoneShape(value: unknown): ZoneShape {
    return typeof value === 'string' && ZONE_SHAPES.has(value as ZoneShape)
        ? value as ZoneShape
        : DEFAULT_DISPLAY_SETTINGS.selectedZoneShape;
}

function normalizeMarkPersistence(value: unknown): MarkPersistence {
    return typeof value === 'string' && MARK_PERSISTENCE_OPTIONS.has(value as MarkPersistence)
        ? value as MarkPersistence
        : DEFAULT_DISPLAY_SETTINGS.markPersistence;
}

export const serializeSettings = (settings: DisplaySettings): DisplaySettings => {
    return deserializeSettings({
        ...settings,
        mapEngine: normalizeMapEngine(settings.mapEngine),
        gridSize: normalizeGridSizeMeters(settings.gridSize, settings.gridSizeUnit ?? 'meters'),
        gridSizeUnit: 'meters',
        gridSnapAnchor: normalizeGridSnapAnchor(settings.gridSnapAnchor, settings.gridType),
    });
};

const normalizeMapEngine = (value: unknown): MapEngineId => {
    if (value === 'auto') {
        return DEFAULT_DISPLAY_SETTINGS.mapEngine;
    }

    return typeof value === 'string' && (MAP_ENGINE_IDS as readonly string[]).includes(value)
        ? value as MapEngineId
        : DEFAULT_DISPLAY_SETTINGS.mapEngine;
};

const normalizeTerrainDemProvider = (value: unknown): TerrainDemProvider => {
    if (value === 'AUTO') {
        return DEFAULT_DISPLAY_SETTINGS.mapTerrainDemProvider;
    }

    return typeof value === 'string' && TERRAIN_DEM_PROVIDERS.has(value as TerrainDemProvider)
        ? value as TerrainDemProvider
        : DEFAULT_DISPLAY_SETTINGS.mapTerrainDemProvider;
};

const normalizeAppSymbolStandard = (value: unknown): AppSymbolStandard => (
    value === 'MIL-STD-2525'
        ? 'MIL-STD-2525'
        : DEFAULT_DISPLAY_SETTINGS.symbolStandard
);

export const deserializeSettings = (data: unknown): DisplaySettings => {
    if (!isRecord(data)) {
        return { ...DEFAULT_DISPLAY_SETTINGS };
    }

    const settings = data as Partial<DisplaySettings>;
    const normalizedGridType = normalizeGridType(settings.gridType);
    const normalizedGridSize = clampNumber(
        normalizeGridSizeMeters(settings.gridSize, settings.gridSizeUnit ?? null),
        DISPLAY_LIMITS.gridSizeMeters.min,
        DISPLAY_LIMITS.gridSizeMeters.max
    );

    return {
        symbolSize: normalizeNumber(
            settings.symbolSize,
            DEFAULT_DISPLAY_SETTINGS.symbolSize,
            DISPLAY_LIMITS.symbolSize.min,
            DISPLAY_LIMITS.symbolSize.max
        ),
        arrowThickness: normalizeNumber(
            settings.arrowThickness,
            DEFAULT_DISPLAY_SETTINGS.arrowThickness,
            DISPLAY_LIMITS.arrowThickness.min,
            DISPLAY_LIMITS.arrowThickness.max
        ),
        showLabels: normalizeBoolean(settings.showLabels, DEFAULT_DISPLAY_SETTINGS.showLabels),
        showMapLabels: normalizeBoolean(settings.showMapLabels, DEFAULT_DISPLAY_SETTINGS.showMapLabels),
        showUnitLabels: normalizeBoolean(settings.showUnitLabels, DEFAULT_DISPLAY_SETTINGS.showUnitLabels),
        showStatus: normalizeBoolean(settings.showStatus, DEFAULT_DISPLAY_SETTINGS.showStatus),
        gridType: normalizedGridType,
        gridSize: normalizedGridSize,
        gridSizeUnit: 'meters',
        gridSnapAnchor: normalizeGridSnapAnchor(settings.gridSnapAnchor, normalizedGridType),
        symbolStandard: normalizeAppSymbolStandard(settings.symbolStandard),
        colorMode: normalizeColorMode(settings.colorMode),
        uiTheme: normalizeUiTheme(settings.uiTheme),
        mapTheme: normalizeMapTheme(settings.mapTheme),
        mapEngine: normalizeMapEngine(settings.mapEngine),
        mapTerrainEnabled: normalizeBoolean(
            settings.mapTerrainEnabled,
            DEFAULT_DISPLAY_SETTINGS.mapTerrainEnabled
        ),
        mapTerrainDemProvider: normalizeTerrainDemProvider(settings.mapTerrainDemProvider),
        mapBuildingsEnabled: normalizeBoolean(
            settings.mapBuildingsEnabled,
            DEFAULT_DISPLAY_SETTINGS.mapBuildingsEnabled
        ),
        mapGlobeEnabled: normalizeBoolean(
            settings.mapGlobeEnabled,
            DEFAULT_DISPLAY_SETTINGS.mapGlobeEnabled
        ),
        mapSkyEnabled: normalizeBoolean(
            settings.mapSkyEnabled,
            DEFAULT_DISPLAY_SETTINGS.mapSkyEnabled
        ),
        mapMaritimeZones: normalizeMaritimeZoneKeys(settings.mapMaritimeZones),
        uiScale: normalizeNumber(
            settings.uiScale,
            DEFAULT_DISPLAY_SETTINGS.uiScale,
            DISPLAY_LIMITS.uiScale.min,
            DISPLAY_LIMITS.uiScale.max
        ),
        selectedZoneShape: normalizeZoneShape(settings.selectedZoneShape),
        selectedZoneColor: normalizeColorValue(
            settings.selectedZoneColor,
            DEFAULT_DISPLAY_SETTINGS.selectedZoneColor
        ),
        selectedZoneLabel: normalizeString(
            settings.selectedZoneLabel,
            DEFAULT_DISPLAY_SETTINGS.selectedZoneLabel
        ),
        selectedPenColor: normalizeColorValue(
            settings.selectedPenColor,
            DEFAULT_DISPLAY_SETTINGS.selectedPenColor
        ),
        markPersistence: normalizeMarkPersistence(settings.markPersistence),
        selectedArrowColor: normalizeColorValue(
            settings.selectedArrowColor,
            DEFAULT_DISPLAY_SETTINGS.selectedArrowColor,
            true
        ),
        selectedArrowLabel: normalizeString(
            settings.selectedArrowLabel,
            DEFAULT_DISPLAY_SETTINGS.selectedArrowLabel
        ),
    };
};
