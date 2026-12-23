import type { MapTheme } from '../types';
import type { MapEngineId } from '../services/map/contracts';

const SHARED_RASTER_BASE_LAYERS: readonly MapTheme[] = [
    'DARK',
    'LIGHT',
    'OSM',
    'GRAY',
    'OPEN_TOPO',
    'SATELLITE',
    'TERRAIN',
] as const;

export const MAPLIBRE_BASE_LAYERS: readonly MapTheme[] = [
    ...SHARED_RASTER_BASE_LAYERS,
    'POSITRON',
    'BRIGHT',
    'LIBERTY',
] as const;

export const MAPLIBRE_3D_BASE_LAYERS: readonly MapTheme[] = [
    ...MAPLIBRE_BASE_LAYERS,
    'LIBERTY_3D',
] as const;

export const getBaseLayersForEngine = (engineId: MapEngineId): readonly MapTheme[] => {
    switch (engineId) {
        case 'maplibre':
            return MAPLIBRE_BASE_LAYERS;
        case 'maplibre-3d':
            return MAPLIBRE_3D_BASE_LAYERS;
        case 'blank':
            return [];
        default:
            return MAPLIBRE_3D_BASE_LAYERS;
    }
};

export const getDefaultBaseLayerForEngine = (engineId: MapEngineId): MapTheme => {
    switch (engineId) {
        case 'maplibre':
            return 'DARK';
        case 'maplibre-3d':
            return 'DARK';
        case 'blank':
        default:
            return 'DARK';
    }
};

export const isBaseLayerCompatibleWithEngine = (
    engineId: MapEngineId,
    baseLayer: MapTheme,
): boolean => getBaseLayersForEngine(engineId).includes(baseLayer);
