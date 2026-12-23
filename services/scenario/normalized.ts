import { ScenarioLayer, ScenarioMapItemType, ScenarioState } from '../../types';
import {
    getScenarioMapItemRegistryEntries,
    ScenarioMapItemTypeMap,
} from '../map/itemRegistry';
import {
    getLayerForScenarioMapItem,
    normalizeScenarioLayerStack,
} from './layers';

export type ScenarioItemsByType = {
    [TType in ScenarioMapItemType]: ScenarioMapItemTypeMap[TType][];
};

export type ScenarioIdsByType = {
    [TType in ScenarioMapItemType]: string[];
};

export type ScenarioItemLayerIds = {
    [TType in ScenarioMapItemType]: Record<string, string>;
};

export interface NormalizedScenarioState {
    source: ScenarioState;
    layers: ScenarioLayer[];
    idsByType: ScenarioIdsByType;
    itemsByType: ScenarioItemsByType;
    itemsByLayerId: Record<string, string[]>;
    itemLayerIds: ScenarioItemLayerIds;
}

const createEmptyItemsByType = (): ScenarioItemsByType => ({
    UNIT: [],
    ARROW: [],
    RULER: [],
    IMAGE: [],
    ZONE: [],
    BUILDING: [],
    DRAWING: [],
    ANNOTATION: [],
});

const createEmptyIdsByType = (): ScenarioIdsByType => ({
    UNIT: [],
    ARROW: [],
    RULER: [],
    IMAGE: [],
    ZONE: [],
    BUILDING: [],
    DRAWING: [],
    ANNOTATION: [],
});

const createEmptyLayerIdsByType = (): ScenarioItemLayerIds => ({
    UNIT: {},
    ARROW: {},
    RULER: {},
    IMAGE: {},
    ZONE: {},
    BUILDING: {},
    DRAWING: {},
    ANNOTATION: {},
});

export function normalizeScenarioState(state: ScenarioState): NormalizedScenarioState {
    const layers = normalizeScenarioLayerStack(state);
    const itemsByType = createEmptyItemsByType();
    const idsByType = createEmptyIdsByType();
    const itemLayerIds = createEmptyLayerIdsByType();
    const itemsByLayerId = Object.fromEntries(layers.map((layer) => [layer.id, [] as string[]]));

    getScenarioMapItemRegistryEntries().forEach((entry) => {
        const itemType = entry.selectionType;
        const items = entry.getItems(state);
        itemsByType[itemType] = items as never;
        idsByType[itemType] = items.map((item) => item.id);

        items.forEach((item) => {
            const layer = getLayerForScenarioMapItem(state, layers, itemType, item.id);
            if (!itemsByLayerId[layer.id]) {
                itemsByLayerId[layer.id] = [];
            }
            itemsByLayerId[layer.id].push(item.id);
            itemLayerIds[itemType][item.id] = layer.id;
        });
    });

    return {
        source: state,
        layers,
        idsByType,
        itemsByType,
        itemsByLayerId,
        itemLayerIds,
    };
}

export function denormalizeScenarioState(normalized: NormalizedScenarioState): ScenarioState {
    let state: ScenarioState = {
        ...normalized.source,
        layerStack: normalized.layers,
    };

    getScenarioMapItemRegistryEntries().forEach((entry) => {
        state = {
            ...state,
            [entry.stateKey]: normalized.itemsByType[entry.selectionType],
        };
    });

    return state;
}
