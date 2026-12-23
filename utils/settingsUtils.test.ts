import { describe, expect, it } from 'vitest';
import { deserializeSettings, serializeSettings } from './settingsUtils';

describe('settingsUtils', () => {
    it('migrates legacy grid settings stored in kilometers', () => {
        const settings = deserializeSettings({ gridSize: 2, gridType: 'HEX' });

        expect(settings.gridSize).toBe(2000);
        expect(settings.gridSizeUnit).toBe('meters');
        expect(settings.gridType).toBe('HEX');
    });

    it('preserves already-normalized meter-based grid settings', () => {
        const settings = deserializeSettings({ gridSize: 750, gridSizeUnit: 'meters' });

        expect(settings.gridSize).toBe(750);
        expect(settings.gridSizeUnit).toBe('meters');
    });

    it('serializes settings with explicit meter units', () => {
        const settings = serializeSettings(deserializeSettings({ gridSize: 1.5, gridSizeUnit: 'kilometers' }));

        expect(settings.gridSize).toBe(1500);
        expect(settings.gridSizeUnit).toBe('meters');
    });

    it('preserves and migrates grid snap anchor settings', () => {
        expect(deserializeSettings({ gridSnapAnchor: 'CENTER' }).gridSnapAnchor).toBe('CENTER');
        expect(deserializeSettings({ gridSnapAnchor: 'JUNCTION' }).gridSnapAnchor).toBe('JUNCTION');
        expect(deserializeSettings({ gridType: 'RECT' }).gridSnapAnchor).toBe('JUNCTION');
        expect(deserializeSettings({ gridType: 'HEX' }).gridSnapAnchor).toBe('CENTER');
        expect(deserializeSettings({ gridSnapAnchor: 'EDGE' }).gridSnapAnchor).toBe('JUNCTION');
    });

    it('normalizes legacy simplified app standards to the APP-6 default', () => {
        const settings = deserializeSettings({ symbolStandard: 'SIMPLIFIED' });

        expect(settings.symbolStandard).toBe('APP-6');
    });

    it('preserves explicitly saved MIL-STD-2525 display settings', () => {
        const settings = deserializeSettings({ symbolStandard: 'MIL-STD-2525' });

        expect(settings.symbolStandard).toBe('MIL-STD-2525');
    });

    it('normalizes persisted map engine values and falls back safely', () => {
        expect(deserializeSettings({ mapEngine: 'auto' }).mapEngine).toBe('maplibre-3d');
        expect(deserializeSettings({ mapEngine: 'maplibre-3d' }).mapEngine).toBe('maplibre-3d');
        expect(deserializeSettings({ mapEngine: 'legacy-3d' }).mapEngine).toBe('maplibre-3d');
        expect(deserializeSettings({ mapEngine: 'not-a-real-engine' }).mapEngine).toBe('maplibre-3d');
        expect(serializeSettings(deserializeSettings({ mapEngine: 'auto' })).mapEngine).toBe('maplibre-3d');
        expect(serializeSettings(deserializeSettings({ mapEngine: 'maplibre' })).mapEngine).toBe('maplibre');
    });

    it('preserves 3D layer visibility settings and defaults invalid values off', () => {
        const disabled = deserializeSettings({
            mapTerrainEnabled: false,
            mapBuildingsEnabled: false,
            mapGlobeEnabled: false,
            mapSkyEnabled: false,
        });
        const enabled = deserializeSettings({
            mapGlobeEnabled: true,
            mapSkyEnabled: true,
        });
        const invalid = deserializeSettings({
            mapTerrainEnabled: 'off',
            mapBuildingsEnabled: 0,
            mapGlobeEnabled: 'yes',
            mapSkyEnabled: 1,
        });

        expect(disabled.mapTerrainEnabled).toBe(false);
        expect(disabled.mapBuildingsEnabled).toBe(false);
        expect(disabled.mapGlobeEnabled).toBe(false);
        expect(disabled.mapSkyEnabled).toBe(false);
        expect(enabled.mapGlobeEnabled).toBe(true);
        expect(enabled.mapSkyEnabled).toBe(true);
        expect(invalid.mapTerrainEnabled).toBe(false);
        expect(invalid.mapBuildingsEnabled).toBe(false);
        expect(invalid.mapGlobeEnabled).toBe(false);
        expect(invalid.mapSkyEnabled).toBe(false);
    });

    it('normalizes terrain DEM provider settings', () => {
        expect(deserializeSettings({ mapTerrainDemProvider: 'AWS_MAPZEN' }).mapTerrainDemProvider).toBe('AWS_MAPZEN');
        expect(deserializeSettings({ mapTerrainDemProvider: 'MAPTERHORN' }).mapTerrainDemProvider).toBe('MAPTERHORN');
        expect(deserializeSettings({ mapTerrainDemProvider: 'AUTO' }).mapTerrainDemProvider).toBe('MAPTERHORN');
        expect(deserializeSettings({ mapTerrainDemProvider: 'bad-provider' }).mapTerrainDemProvider).toBe('MAPTERHORN');
        expect(serializeSettings(deserializeSettings({ mapTerrainDemProvider: 'AWS_MAPZEN' })).mapTerrainDemProvider).toBe('AWS_MAPZEN');
    });

    it('clamps numeric display settings to UI-supported ranges', () => {
        const settings = deserializeSettings({
            symbolSize: 999,
            arrowThickness: -4,
            gridSize: 999_999_999,
            gridSizeUnit: 'meters',
            uiScale: 1,
        });

        expect(settings.symbolSize).toBe(64);
        expect(settings.arrowThickness).toBe(2);
        expect(settings.gridSize).toBe(500000);
        expect(settings.uiScale).toBe(75);
    });

    it('falls back from invalid enum and non-boolean values', () => {
        const settings = deserializeSettings({
            showLabels: 'yes',
            showMapLabels: 'no',
            gridType: 'TRIANGLE',
            colorMode: 'MONOCHROME',
            uiTheme: 'SOLARIZED',
            mapTheme: 'STREETS',
            selectedZoneShape: 'POLYGON',
        });

        expect(settings.showLabels).toBe(true);
        expect(settings.showMapLabels).toBe(true);
        expect(settings.gridType).toBe('RECT');
        expect(settings.colorMode).toBe('STANDARD');
        expect(settings.uiTheme).toBe('DARK');
        expect(settings.mapTheme).toBe('DARK');
        expect(settings.selectedZoneShape).toBe('CIRCLE');
    });

    it('persists map label visibility with labels on by default', () => {
        expect(deserializeSettings({}).showMapLabels).toBe(true);
        expect(deserializeSettings({ showMapLabels: false }).showMapLabels).toBe(false);
        expect(serializeSettings(deserializeSettings({ showMapLabels: false })).showMapLabels).toBe(false);
    });

    it('migrates retired map themes to the default map theme', () => {
        expect(deserializeSettings({ mapTheme: 'OSM_DE' }).mapTheme).toBe('DARK');
        expect(deserializeSettings({ mapTheme: 'NORWAY_TOPO' }).mapTheme).toBe('DARK');
    });

    it('sanitizes persisted color and label settings', () => {
        const settings = deserializeSettings({
            selectedZoneColor: 'url(javascript:alert(1))',
            selectedPenColor: '#14b8a6',
            markPersistence: 'TEMPORARY',
            selectedArrowColor: '   ',
            selectedArrowLabel: '  Main effort\u0000  ',
        });

        expect(settings.selectedZoneColor).toBe('#ef4444');
        expect(settings.selectedPenColor).toBe('#14b8a6');
        expect(settings.markPersistence).toBe('TEMPORARY');
        expect(settings.selectedArrowColor).toBe('');
        expect(settings.selectedArrowLabel).toBe('Main effort');
    });

    it('defaults invalid mark persistence settings to permanent', () => {
        expect(deserializeSettings({ markPersistence: 'FLASH' }).markPersistence).toBe('PERMANENT');
        expect(deserializeSettings({}).markPersistence).toBe('PERMANENT');
    });
});
