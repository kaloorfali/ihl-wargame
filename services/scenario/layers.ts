import { ScenarioLayer, ScenarioMapItemType, ScenarioState } from '../../types';
import {
    getScenarioMapItemRegistryEntries,
    getScenarioMapItemRegistryEntry,
} from '../map/itemRegistry';

export const SCENARIO_VECTOR_SOURCE_ID = 'scenario-vector';

export const getOverlaySourceId = (imageId: string): string => `overlay:${imageId}`;

const DEFAULT_LAYER_BY_TYPE: Record<ScenarioMapItemType, ScenarioLayer> = {
    IMAGE: {
        id: 'layer-images',
        label: 'Raster Overlays',
        kind: 'OVERLAY',
        sourceType: 'RASTER_IMAGE',
        itemTypes: ['IMAGE'],
        zIndex: 20,
        visible: true,
        locked: false,
    },
    ZONE: {
        id: 'layer-zones',
        label: 'Zones',
        kind: 'SYSTEM',
        sourceType: 'SCENARIO_VECTOR',
        itemTypes: ['ZONE'],
        sourceIds: [SCENARIO_VECTOR_SOURCE_ID],
        zIndex: 30,
        visible: true,
        locked: false,
    },
    BUILDING: {
        id: 'layer-building-classifications',
        label: 'Building Classifications',
        kind: 'DATA',
        sourceType: 'SCENARIO_VECTOR',
        itemTypes: ['BUILDING'],
        sourceIds: [SCENARIO_VECTOR_SOURCE_ID],
        zIndex: 35,
        visible: true,
        locked: false,
    },
    DRAWING: {
        id: 'layer-drawings',
        label: 'Drawings',
        kind: 'SYSTEM',
        sourceType: 'SCENARIO_VECTOR',
        itemTypes: ['DRAWING'],
        sourceIds: [SCENARIO_VECTOR_SOURCE_ID],
        zIndex: 40,
        visible: true,
        locked: false,
    },
    ARROW: {
        id: 'layer-arrows',
        label: 'Arrows',
        kind: 'SYSTEM',
        sourceType: 'SCENARIO_VECTOR',
        itemTypes: ['ARROW'],
        sourceIds: [SCENARIO_VECTOR_SOURCE_ID],
        zIndex: 50,
        visible: true,
        locked: false,
    },
    RULER: {
        id: 'layer-rulers',
        label: 'Rulers',
        kind: 'SYSTEM',
        sourceType: 'SCENARIO_VECTOR',
        itemTypes: ['RULER'],
        sourceIds: [SCENARIO_VECTOR_SOURCE_ID],
        zIndex: 60,
        visible: true,
        locked: false,
    },
    UNIT: {
        id: 'layer-units',
        label: 'Units',
        kind: 'SYSTEM',
        sourceType: 'SCENARIO_VECTOR',
        itemTypes: ['UNIT'],
        sourceIds: [SCENARIO_VECTOR_SOURCE_ID],
        zIndex: 70,
        visible: true,
        locked: false,
    },
    ANNOTATION: {
        id: 'layer-annotations',
        label: 'Annotations',
        kind: 'SYSTEM',
        sourceType: 'SCENARIO_VECTOR',
        itemTypes: ['ANNOTATION'],
        sourceIds: [SCENARIO_VECTOR_SOURCE_ID],
        zIndex: 80,
        visible: true,
        locked: false,
    },
};

const SCENARIO_MAP_ITEM_TYPES = new Set<ScenarioMapItemType>(
    Object.keys(DEFAULT_LAYER_BY_TYPE) as ScenarioMapItemType[],
);

const unique = <T>(items: Iterable<T>): T[] => Array.from(new Set(items));

const cloneLayer = (layer: ScenarioLayer): ScenarioLayer => ({
    ...layer,
    itemTypes: [...layer.itemTypes],
    itemIds: layer.itemIds ? [...layer.itemIds] : undefined,
    sourceIds: layer.sourceIds ? [...layer.sourceIds] : undefined,
});

const isScenarioMapItemType = (value: unknown): value is ScenarioMapItemType => (
    typeof value === 'string' && SCENARIO_MAP_ITEM_TYPES.has(value as ScenarioMapItemType)
);

export function getDefaultScenarioLayerStack(): ScenarioLayer[] {
    return getScenarioMapItemRegistryEntries().map((entry) => cloneLayer(DEFAULT_LAYER_BY_TYPE[entry.selectionType]));
}

function getExistingItemIds(state: ScenarioState, itemTypes: ScenarioMapItemType[]): Set<string> {
    const ids = new Set<string>();
    itemTypes.forEach((itemType) => {
        getScenarioMapItemRegistryEntry(itemType)
            .getItems(state)
            .forEach((item) => ids.add(item.id));
    });
    return ids;
}

export function getLayerSourceIds(state: ScenarioState, layer: ScenarioLayer): string[] {
    if (layer.sourceType === 'RASTER_IMAGE' || layer.itemTypes.includes('IMAGE')) {
        const imageIds = layer.itemIds
            ? layer.itemIds.filter((id) => state.mapImages.some((image) => image.id === id))
            : state.mapImages.map((image) => image.id);
        return unique([
            ...(layer.sourceIds ?? []),
            ...imageIds.map(getOverlaySourceId),
        ]);
    }

    if (layer.sourceType === 'SCENARIO_VECTOR' || layer.itemTypes.length > 0) {
        return unique([
            ...(layer.sourceIds ?? []),
            SCENARIO_VECTOR_SOURCE_ID,
        ]);
    }

    return layer.sourceIds ? [...layer.sourceIds] : [];
}

function sanitizeLayer(state: ScenarioState, layer: ScenarioLayer): ScenarioLayer | null {
    const itemTypes = unique(layer.itemTypes.filter(isScenarioMapItemType));
    if (itemTypes.length === 0) return null;

    const fallback = DEFAULT_LAYER_BY_TYPE[itemTypes[0]];
    const itemIds = layer.itemIds
        ? layer.itemIds.filter((id) => getExistingItemIds(state, itemTypes).has(id))
        : undefined;

    const sanitized: ScenarioLayer = {
        ...fallback,
        ...layer,
        itemTypes,
        itemIds,
        zIndex: Number.isFinite(layer.zIndex) ? layer.zIndex : fallback.zIndex,
        visible: typeof layer.visible === 'boolean' ? layer.visible : fallback.visible,
        locked: typeof layer.locked === 'boolean' ? layer.locked : fallback.locked,
        opacity: typeof layer.opacity === 'number'
            ? Math.max(0, Math.min(1, layer.opacity))
            : layer.opacity,
    };

    return {
        ...sanitized,
        sourceIds: getLayerSourceIds(state, sanitized),
    };
}

export function normalizeScenarioLayerStack(state: ScenarioState): ScenarioLayer[] {
    const incomingLayers = Array.isArray(state.layerStack) ? state.layerStack : [];
    const layersById = new Map<string, ScenarioLayer>();
    const coveredTypes = new Set<ScenarioMapItemType>();

    incomingLayers.forEach((layer) => {
        const sanitized = sanitizeLayer(state, layer);
        if (!sanitized) return;
        layersById.set(sanitized.id, sanitized);
        if (!sanitized.itemIds) {
            sanitized.itemTypes.forEach((itemType) => coveredTypes.add(itemType));
        }
    });

    getDefaultScenarioLayerStack().forEach((layer) => {
        const hasCoveredType = layer.itemTypes.some((itemType) => coveredTypes.has(itemType));
        if (!hasCoveredType && !layersById.has(layer.id)) {
            const sanitized = sanitizeLayer(state, layer);
            if (sanitized) {
                layersById.set(sanitized.id, sanitized);
            }
        }
    });

    return Array.from(layersById.values())
        .sort((left, right) => left.zIndex - right.zIndex || left.id.localeCompare(right.id))
        .map(cloneLayer);
}

export function withNormalizedLayerStack(state: ScenarioState): ScenarioState {
    return {
        ...state,
        layerStack: normalizeScenarioLayerStack(state),
    };
}

export function getLayerForScenarioMapItem(
    state: ScenarioState,
    layers: ScenarioLayer[],
    itemType: ScenarioMapItemType,
    itemId: string,
): ScenarioLayer {
    const explicitLayer = layers.find((layer) => (
        layer.itemTypes.includes(itemType)
        && Array.isArray(layer.itemIds)
        && layer.itemIds.includes(itemId)
    ));
    if (explicitLayer) return explicitLayer;

    const defaultLayer = layers.find((layer) => (
        layer.itemTypes.includes(itemType)
        && !layer.itemIds
    ));
    if (defaultLayer) return defaultLayer;

    return sanitizeLayer(state, DEFAULT_LAYER_BY_TYPE[itemType]) ?? DEFAULT_LAYER_BY_TYPE[itemType];
}

export function assignScenarioItemToLayer(
    state: ScenarioState,
    itemType: ScenarioMapItemType,
    itemId: string,
    layerId: string,
): ScenarioState {
    const layers = normalizeScenarioLayerStack(state);
    if (!layers.some((layer) => layer.id === layerId)) {
        throw new Error(`Cannot assign ${itemType} ${itemId} to unknown layer "${layerId}".`);
    }

    return {
        ...state,
        layerStack: layers.map((layer) => {
            const filteredItemIds = (layer.itemIds ?? []).filter((id) => id !== itemId);
            if (layer.id !== layerId) {
                return layer.itemIds ? { ...layer, itemIds: filteredItemIds } : layer;
            }

            return {
                ...layer,
                itemTypes: unique([...layer.itemTypes, itemType]),
                itemIds: unique([...filteredItemIds, itemId]),
            };
        }),
    };
}
