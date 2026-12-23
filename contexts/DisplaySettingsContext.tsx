'use client';

import React, { createContext, useContext, useState, useCallback, useMemo, ReactNode } from 'react';
import { AppSymbolStandard, ColorMode, GridSnapAnchor, MarkPersistence, UiTheme, MapTheme, TerrainDemProvider, ZoneShape } from '../types';
import type { MapEngineId } from '../services/map/contracts';
import { DisplaySettings, DEFAULT_DISPLAY_SETTINGS, deserializeSettings } from '../utils/settingsUtils';
import { getThemeColors, ThemeColors } from '../utils/themeColors';
import type { MaritimeZoneKey } from '../components/map/maritimeZones';

interface DisplaySettingsContextType {
    // Symbol & Display
    symbolSize: number;
    setSymbolSize: React.Dispatch<React.SetStateAction<number>>;
    arrowThickness: number;
    setArrowThickness: React.Dispatch<React.SetStateAction<number>>;
    showLabels: boolean;
    setShowLabels: React.Dispatch<React.SetStateAction<boolean>>;
    showMapLabels: boolean;
    setShowMapLabels: React.Dispatch<React.SetStateAction<boolean>>;
    showUnitLabels: boolean;
    setShowUnitLabels: React.Dispatch<React.SetStateAction<boolean>>;
    showStatus: boolean;
    setShowStatus: React.Dispatch<React.SetStateAction<boolean>>;
    symbolStandard: AppSymbolStandard;
    setSymbolStandard: React.Dispatch<React.SetStateAction<AppSymbolStandard>>;

    // Color & Theme
    colorMode: ColorMode;
    setColorMode: React.Dispatch<React.SetStateAction<ColorMode>>;
    uiTheme: UiTheme;
    setUiTheme: React.Dispatch<React.SetStateAction<UiTheme>>;
    mapTheme: MapTheme;
    setMapTheme: React.Dispatch<React.SetStateAction<MapTheme>>;
    mapEngine: MapEngineId;
    setMapEngine: React.Dispatch<React.SetStateAction<MapEngineId>>;
    mapTerrainEnabled: boolean;
    setMapTerrainEnabled: React.Dispatch<React.SetStateAction<boolean>>;
    mapTerrainDemProvider: TerrainDemProvider;
    setMapTerrainDemProvider: React.Dispatch<React.SetStateAction<TerrainDemProvider>>;
    mapBuildingsEnabled: boolean;
    setMapBuildingsEnabled: React.Dispatch<React.SetStateAction<boolean>>;
    mapGlobeEnabled: boolean;
    setMapGlobeEnabled: React.Dispatch<React.SetStateAction<boolean>>;
    mapSkyEnabled: boolean;
    setMapSkyEnabled: React.Dispatch<React.SetStateAction<boolean>>;
    mapMaritimeZones: MaritimeZoneKey[];
    setMapMaritimeZones: React.Dispatch<React.SetStateAction<MaritimeZoneKey[]>>;
    uiScale: number;
    setUiScale: React.Dispatch<React.SetStateAction<number>>;

    // Grid Settings
    gridType: 'RECT' | 'HEX';
    setGridType: React.Dispatch<React.SetStateAction<'RECT' | 'HEX'>>;
    gridSize: number;
    setGridSize: React.Dispatch<React.SetStateAction<number>>;
    gridSnapAnchor: GridSnapAnchor;
    setGridSnapAnchor: React.Dispatch<React.SetStateAction<GridSnapAnchor>>;

    // Zone Settings
    selectedZoneShape: ZoneShape;
    setSelectedZoneShape: React.Dispatch<React.SetStateAction<ZoneShape>>;
    selectedZoneColor: string;
    setSelectedZoneColor: React.Dispatch<React.SetStateAction<string>>;
    selectedZoneLabel: string;
    setSelectedZoneLabel: React.Dispatch<React.SetStateAction<string>>;

    // Pen Settings
    selectedPenColor: string;
    setSelectedPenColor: React.Dispatch<React.SetStateAction<string>>;
    markPersistence: MarkPersistence;
    setMarkPersistence: React.Dispatch<React.SetStateAction<MarkPersistence>>;

    // Arrow Settings
    selectedArrowColor: string;
    setSelectedArrowColor: React.Dispatch<React.SetStateAction<string>>;
    selectedArrowLabel: string;
    setSelectedArrowLabel: React.Dispatch<React.SetStateAction<string>>;

    // Computed
    themeColors: ThemeColors;

    // Actions
    getCurrentSettings: () => DisplaySettings;
    applySettings: (data: unknown) => void;
}

const DisplaySettingsContext = createContext<DisplaySettingsContextType | null>(null);

interface DisplaySettingsProviderProps {
    children: ReactNode;
}

export const DisplaySettingsProvider: React.FC<DisplaySettingsProviderProps> = ({ children }) => {
    // Symbol & Display Settings
    const [symbolSize, setSymbolSize] = useState<number>(DEFAULT_DISPLAY_SETTINGS.symbolSize);
    const [arrowThickness, setArrowThickness] = useState<number>(DEFAULT_DISPLAY_SETTINGS.arrowThickness);
    const [showLabels, setShowLabels] = useState<boolean>(DEFAULT_DISPLAY_SETTINGS.showLabels);
    const [showMapLabels, setShowMapLabels] = useState<boolean>(DEFAULT_DISPLAY_SETTINGS.showMapLabels);
    const [showUnitLabels, setShowUnitLabels] = useState<boolean>(DEFAULT_DISPLAY_SETTINGS.showUnitLabels);
    const [showStatus, setShowStatus] = useState<boolean>(DEFAULT_DISPLAY_SETTINGS.showStatus);
    const [symbolStandard, setSymbolStandard] = useState<AppSymbolStandard>(DEFAULT_DISPLAY_SETTINGS.symbolStandard);
    const [colorMode, setColorMode] = useState<ColorMode>(DEFAULT_DISPLAY_SETTINGS.colorMode);
    const [uiTheme, setUiTheme] = useState<UiTheme>(DEFAULT_DISPLAY_SETTINGS.uiTheme);
    const [mapTheme, setMapTheme] = useState<MapTheme>(DEFAULT_DISPLAY_SETTINGS.mapTheme);
    const [mapEngine, setMapEngine] = useState<MapEngineId>(DEFAULT_DISPLAY_SETTINGS.mapEngine);
    const [mapTerrainEnabled, setMapTerrainEnabled] = useState<boolean>(DEFAULT_DISPLAY_SETTINGS.mapTerrainEnabled);
    const [mapTerrainDemProvider, setMapTerrainDemProvider] = useState<TerrainDemProvider>(DEFAULT_DISPLAY_SETTINGS.mapTerrainDemProvider);
    const [mapBuildingsEnabled, setMapBuildingsEnabled] = useState<boolean>(DEFAULT_DISPLAY_SETTINGS.mapBuildingsEnabled);
    const [mapGlobeEnabled, setMapGlobeEnabled] = useState<boolean>(DEFAULT_DISPLAY_SETTINGS.mapGlobeEnabled);
    const [mapSkyEnabled, setMapSkyEnabled] = useState<boolean>(DEFAULT_DISPLAY_SETTINGS.mapSkyEnabled);
    const [mapMaritimeZones, setMapMaritimeZones] = useState<MaritimeZoneKey[]>(DEFAULT_DISPLAY_SETTINGS.mapMaritimeZones);
    const [uiScale, setUiScale] = useState<number>(DEFAULT_DISPLAY_SETTINGS.uiScale);

    // Grid Settings
    const [gridType, setGridType] = useState<'RECT' | 'HEX'>(DEFAULT_DISPLAY_SETTINGS.gridType);
    const [gridSize, setGridSize] = useState<number>(DEFAULT_DISPLAY_SETTINGS.gridSize);
    const [gridSnapAnchor, setGridSnapAnchor] = useState<GridSnapAnchor>(DEFAULT_DISPLAY_SETTINGS.gridSnapAnchor);

    // Zone Settings
    const [selectedZoneShape, setSelectedZoneShape] = useState<ZoneShape>(DEFAULT_DISPLAY_SETTINGS.selectedZoneShape);
    const [selectedZoneColor, setSelectedZoneColor] = useState<string>(DEFAULT_DISPLAY_SETTINGS.selectedZoneColor);
    const [selectedZoneLabel, setSelectedZoneLabel] = useState<string>(DEFAULT_DISPLAY_SETTINGS.selectedZoneLabel);

    // Pen Settings
    const [selectedPenColor, setSelectedPenColor] = useState<string>(DEFAULT_DISPLAY_SETTINGS.selectedPenColor);
    const [markPersistence, setMarkPersistence] = useState<MarkPersistence>(DEFAULT_DISPLAY_SETTINGS.markPersistence);

    // Arrow Settings
    const [selectedArrowColor, setSelectedArrowColor] = useState<string>(DEFAULT_DISPLAY_SETTINGS.selectedArrowColor);  // Empty = faction color
    const [selectedArrowLabel, setSelectedArrowLabel] = useState<string>(DEFAULT_DISPLAY_SETTINGS.selectedArrowLabel);

    // Memoized theme colors
    const themeColors = useMemo(() => getThemeColors(uiTheme, colorMode), [uiTheme, colorMode]);

    // Memoize the settings object to avoid creating new object on each call
    const memoizedSettings = useMemo<DisplaySettings>(() => ({
        symbolSize,
        arrowThickness,
        showLabels,
        showMapLabels,
        showUnitLabels,
        showStatus,
        gridType,
        gridSize,
        gridSizeUnit: 'meters',
        gridSnapAnchor,
        symbolStandard,
        colorMode,
        uiTheme,
        mapTheme,
        mapEngine,
        mapTerrainEnabled,
        mapTerrainDemProvider,
        mapBuildingsEnabled,
        mapGlobeEnabled,
        mapSkyEnabled,
        mapMaritimeZones,
        uiScale,
        selectedZoneShape,
        selectedZoneColor,
        selectedZoneLabel,
        selectedPenColor,
        markPersistence,
        selectedArrowColor,
        selectedArrowLabel,
    }), [
        symbolSize,
        arrowThickness,
        showLabels,
        showMapLabels,
        showUnitLabels,
        showStatus,
        gridType,
        gridSize,
        gridSnapAnchor,
        symbolStandard,
        colorMode,
        uiTheme,
        mapTheme,
        mapEngine,
        mapTerrainEnabled,
        mapTerrainDemProvider,
        mapBuildingsEnabled,
        mapGlobeEnabled,
        mapSkyEnabled,
        mapMaritimeZones,
        uiScale,
        selectedZoneShape,
        selectedZoneColor,
        selectedZoneLabel,
        selectedPenColor,
        markPersistence,
        selectedArrowColor,
        selectedArrowLabel,
    ]);

    // Get current settings - returns the memoized object
    const getCurrentSettings = useCallback((): DisplaySettings => memoizedSettings, [memoizedSettings]);

    // Apply settings from object (used for load/import)
    const applySettings = useCallback((data: unknown) => {
        const settings = deserializeSettings(data);
        setSymbolSize(settings.symbolSize);
        setArrowThickness(settings.arrowThickness);
        setShowLabels(settings.showLabels);
        setShowMapLabels(settings.showMapLabels);
        setShowUnitLabels(settings.showUnitLabels);
        setShowStatus(settings.showStatus);
        setGridType(settings.gridType);
        setGridSize(settings.gridSize);
        setGridSnapAnchor(settings.gridSnapAnchor);
        setSymbolStandard(settings.symbolStandard);
        setColorMode(settings.colorMode);
        setUiTheme(settings.uiTheme);
        setMapTheme(settings.mapTheme);
        setMapEngine(settings.mapEngine);
        setMapTerrainEnabled(settings.mapTerrainEnabled);
        setMapTerrainDemProvider(settings.mapTerrainDemProvider);
        setMapBuildingsEnabled(settings.mapBuildingsEnabled);
        setMapGlobeEnabled(settings.mapGlobeEnabled);
        setMapSkyEnabled(settings.mapSkyEnabled);
        setMapMaritimeZones(settings.mapMaritimeZones);
        setUiScale(settings.uiScale);
        setSelectedZoneShape(settings.selectedZoneShape);
        setSelectedZoneColor(settings.selectedZoneColor);
        setSelectedZoneLabel(settings.selectedZoneLabel);
        setSelectedPenColor(settings.selectedPenColor);
        setMarkPersistence(settings.markPersistence);
        setSelectedArrowColor(settings.selectedArrowColor);
        setSelectedArrowLabel(settings.selectedArrowLabel);
    }, []);

    // Memoize context value to prevent unnecessary re-renders of consumers
    const value = useMemo<DisplaySettingsContextType>(() => ({
        symbolSize,
        setSymbolSize,
        arrowThickness,
        setArrowThickness,
        showLabels,
        setShowLabels,
        showMapLabels,
        setShowMapLabels,
        showUnitLabels,
        setShowUnitLabels,
        showStatus,
        setShowStatus,
        symbolStandard,
        setSymbolStandard,
        colorMode,
        setColorMode,
        uiTheme,
        setUiTheme,
        mapTheme,
        setMapTheme,
        mapEngine,
        setMapEngine,
        mapTerrainEnabled,
        setMapTerrainEnabled,
        mapTerrainDemProvider,
        setMapTerrainDemProvider,
        mapBuildingsEnabled,
        setMapBuildingsEnabled,
        mapGlobeEnabled,
        setMapGlobeEnabled,
        mapSkyEnabled,
        setMapSkyEnabled,
        mapMaritimeZones,
        setMapMaritimeZones,
        uiScale,
        setUiScale,
        gridType,
        setGridType,
        gridSize,
        setGridSize,
        gridSnapAnchor,
        setGridSnapAnchor,
        selectedZoneShape,
        setSelectedZoneShape,
        selectedZoneColor,
        setSelectedZoneColor,
        selectedZoneLabel,
        setSelectedZoneLabel,
        selectedPenColor,
        setSelectedPenColor,
        markPersistence,
        setMarkPersistence,
        selectedArrowColor,
        setSelectedArrowColor,
        selectedArrowLabel,
        setSelectedArrowLabel,
        themeColors,
        getCurrentSettings,
        applySettings,
    }), [
        symbolSize, arrowThickness, showLabels, showMapLabels, showUnitLabels, showStatus,
        symbolStandard, colorMode, uiTheme, mapTheme, mapEngine, mapTerrainEnabled, mapTerrainDemProvider, mapBuildingsEnabled, mapGlobeEnabled, mapSkyEnabled, mapMaritimeZones, uiScale,
        gridType, gridSize, gridSnapAnchor, selectedZoneShape, selectedZoneColor, selectedZoneLabel,
        selectedPenColor, markPersistence, selectedArrowColor, selectedArrowLabel,
        themeColors, getCurrentSettings, applySettings
    ]);

    return (
        <DisplaySettingsContext.Provider value={value}>
            {children}
        </DisplaySettingsContext.Provider>
    );
};

export const useDisplaySettingsContext = (): DisplaySettingsContextType => {
    const context = useContext(DisplaySettingsContext);
    if (!context) {
        throw new Error('useDisplaySettingsContext must be used within a DisplaySettingsProvider');
    }
    return context;
};

export { DisplaySettingsContext };
