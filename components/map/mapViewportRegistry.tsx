import React from 'react';
import { MapEngineId } from '../../services/map/contracts';
import { getMapEngineCapabilities, MapEngineCapabilityMatrix } from '../../services/map/v2';
import MapLibreMapViewport from './MapLibreMapViewport';
import type { SharedMapViewportProps } from './mapViewportTypes';

export interface MapViewportRegistryEntry {
    id: MapEngineId;
    label: string;
    experimental?: boolean;
    capabilities: MapEngineCapabilityMatrix;
    Component: React.FC<SharedMapViewportProps>;
}

export const MAP_VIEWPORT_REGISTRY: Record<MapEngineId, MapViewportRegistryEntry> = {
    maplibre: {
        id: 'maplibre',
        label: '2D',
        capabilities: getMapEngineCapabilities('maplibre'),
        Component: MapLibreMapViewport,
    },
    'maplibre-3d': {
        id: 'maplibre-3d',
        label: '3D',
        capabilities: getMapEngineCapabilities('maplibre-3d'),
        Component: MapLibreMapViewport,
    },
    blank: {
        id: 'blank',
        label: 'Blank Canvas',
        capabilities: getMapEngineCapabilities('blank'),
        Component: MapLibreMapViewport,
    },
};

export function getMapViewportRegistryEntry(engineId: MapEngineId = 'maplibre-3d'): MapViewportRegistryEntry {
    return MAP_VIEWPORT_REGISTRY[engineId] ?? MAP_VIEWPORT_REGISTRY['maplibre-3d'];
}
