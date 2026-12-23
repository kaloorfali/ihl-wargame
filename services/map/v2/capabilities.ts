import { MapEngineId } from '../contracts';
import { MapEngineCapabilityMatrix } from './types';

export const MAP_ENGINE_CAPABILITIES: Record<MapEngineId, MapEngineCapabilityMatrix> = {
    maplibre: {
        engineId: 'maplibre',
        camera: {
            bearing: true,
            pitch: true,
            altitude: false,
            animatedTransitions: true,
        },
        sources: {
            raster: true,
            vector: true,
            terrain: false,
            assetOverlays: true,
        },
        interaction: {
            selection: true,
            multiselect: true,
            drag: true,
            resize: true,
            rotate: false,
            contextMenu: true,
        },
        collaboration: {
            presence: true,
            transientAnnotations: true,
            operationBatches: true,
            snapshots: true,
        },
        rendering: {
            sceneGraph: true,
            batchedPrimitives: true,
            labels: true,
            terrain: false,
        },
    },
    'maplibre-3d': {
        engineId: 'maplibre-3d',
        camera: {
            bearing: true,
            pitch: true,
            altitude: false,
            animatedTransitions: true,
        },
        sources: {
            raster: true,
            vector: true,
            terrain: true,
            assetOverlays: true,
        },
        interaction: {
            selection: true,
            multiselect: true,
            drag: true,
            resize: true,
            rotate: true,
            contextMenu: true,
        },
        collaboration: {
            presence: true,
            transientAnnotations: true,
            operationBatches: true,
            snapshots: true,
        },
        rendering: {
            sceneGraph: true,
            batchedPrimitives: true,
            labels: true,
            terrain: true,
        },
    },
    blank: {
        engineId: 'blank',
        camera: {
            bearing: false,
            pitch: false,
            altitude: false,
            animatedTransitions: true,
        },
        sources: {
            raster: false,
            vector: false,
            terrain: false,
            assetOverlays: true,
        },
        interaction: {
            selection: true,
            multiselect: true,
            drag: true,
            resize: true,
            rotate: false,
            contextMenu: true,
        },
        collaboration: {
            presence: true,
            transientAnnotations: true,
            operationBatches: true,
            snapshots: true,
        },
        rendering: {
            sceneGraph: true,
            batchedPrimitives: true,
            labels: true,
            terrain: false,
        },
    },
};

export const getMapEngineCapabilities = (
    engineId: MapEngineId = 'maplibre-3d',
): MapEngineCapabilityMatrix => MAP_ENGINE_CAPABILITIES[engineId] ?? MAP_ENGINE_CAPABILITIES['maplibre-3d'];
