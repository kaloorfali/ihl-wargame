import { ScenarioLayer, ScenarioMapItemType, ScenarioState } from '../../types';
import {
    appendScenarioMapItem,
    getScenarioMapItemRegistryEntry,
    removeScenarioMapItems,
    replaceScenarioMapItem,
    ScenarioMapItemTypeMap,
    updateScenarioMapItem,
} from '../map/itemRegistry';
import {
    assignScenarioItemToLayer,
    normalizeScenarioLayerStack,
    withNormalizedLayerStack,
} from './layers';

interface ScenarioCommandBase {
    commandId: string;
    issuedAt?: number;
    issuedBy?: string;
}

type ScenarioItemCreateCommand<TType extends ScenarioMapItemType = ScenarioMapItemType> = ScenarioCommandBase & {
    type: 'item.create';
    itemType: TType;
    item: ScenarioMapItemTypeMap[TType];
    layerId?: string;
};

type ScenarioItemUpdateCommand<TType extends ScenarioMapItemType = ScenarioMapItemType> = ScenarioCommandBase & {
    type: 'item.update';
    itemType: TType;
    itemId: string;
    patch: Partial<ScenarioMapItemTypeMap[TType]>;
};

type ScenarioItemReplaceCommand<TType extends ScenarioMapItemType = ScenarioMapItemType> = ScenarioCommandBase & {
    type: 'item.replace';
    itemType: TType;
    item: ScenarioMapItemTypeMap[TType];
};

type ScenarioItemDeleteCommand<TType extends ScenarioMapItemType = ScenarioMapItemType> = ScenarioCommandBase & {
    type: 'item.delete';
    itemType: TType;
    itemIds: string[];
};

type ScenarioItemReorderCommand<TType extends ScenarioMapItemType = ScenarioMapItemType> = ScenarioCommandBase & {
    type: 'item.reorder';
    itemType: TType;
    itemId: string;
    toIndex: number;
};

type ScenarioLayerUpsertCommand = ScenarioCommandBase & {
    type: 'layer.upsert';
    layer: ScenarioLayer;
};

type ScenarioLayerUpdateCommand = ScenarioCommandBase & {
    type: 'layer.update';
    layerId: string;
    patch: Partial<Omit<ScenarioLayer, 'id'>>;
};

type ScenarioLayerDeleteCommand = ScenarioCommandBase & {
    type: 'layer.delete';
    layerId: string;
    mode?: 'keep-items' | 'delete-items';
};

type ScenarioLayerReorderCommand = ScenarioCommandBase & {
    type: 'layer.reorder';
    layerId: string;
    toIndex: number;
};

type ScenarioBatchCommand = ScenarioCommandBase & {
    type: 'batch';
    commands: ScenarioEditCommand[];
};

export type ScenarioEditCommand =
    | {
        [TType in ScenarioMapItemType]:
            | ScenarioItemCreateCommand<TType>
            | ScenarioItemUpdateCommand<TType>
            | ScenarioItemReplaceCommand<TType>
            | ScenarioItemDeleteCommand<TType>
            | ScenarioItemReorderCommand<TType>;
    }[ScenarioMapItemType]
    | ScenarioLayerUpsertCommand
    | ScenarioLayerUpdateCommand
    | ScenarioLayerDeleteCommand
    | ScenarioLayerReorderCommand
    | ScenarioBatchCommand;

export function createScenarioEditCommandId(prefix = 'cmd'): string {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function reorderById<TItem extends { id: string }>(items: TItem[], itemId: string, toIndex: number): TItem[] {
    const fromIndex = items.findIndex((item) => item.id === itemId);
    if (fromIndex < 0) {
        throw new Error(`Cannot reorder missing item "${itemId}".`);
    }

    const clampedToIndex = Math.max(0, Math.min(items.length - 1, Math.floor(toIndex)));
    const nextItems = [...items];
    const [item] = nextItems.splice(fromIndex, 1);
    nextItems.splice(clampedToIndex, 0, item);
    return nextItems;
}

function reindexLayers(layers: ScenarioLayer[]): ScenarioLayer[] {
    return layers.map((layer, index) => ({
        ...layer,
        zIndex: (index + 1) * 10,
        updatedAt: Date.now(),
    }));
}

function applyItemCreateCommand<TType extends ScenarioMapItemType>(
    state: ScenarioState,
    command: ScenarioItemCreateCommand<TType>,
): ScenarioState {
    let nextState = appendScenarioMapItem(state, command.itemType, command.item);
    if (command.layerId) {
        nextState = assignScenarioItemToLayer(nextState, command.itemType, command.item.id, command.layerId);
    }
    return withNormalizedLayerStack(nextState);
}

function applyItemReplaceCommand<TType extends ScenarioMapItemType>(
    state: ScenarioState,
    command: ScenarioItemReplaceCommand<TType>,
): ScenarioState {
    return withNormalizedLayerStack(replaceScenarioMapItem(state, command.itemType, command.item));
}

function applyItemUpdateCommand<TType extends ScenarioMapItemType>(
    state: ScenarioState,
    command: ScenarioItemUpdateCommand<TType>,
): ScenarioState {
    return withNormalizedLayerStack(updateScenarioMapItem(state, command.itemType, command.itemId, command.patch));
}

function applyItemDeleteCommand<TType extends ScenarioMapItemType>(
    state: ScenarioState,
    command: ScenarioItemDeleteCommand<TType>,
): ScenarioState {
    return withNormalizedLayerStack(removeScenarioMapItems(state, command.itemType, command.itemIds));
}

function applyItemReorderCommand<TType extends ScenarioMapItemType>(
    state: ScenarioState,
    command: ScenarioItemReorderCommand<TType>,
): ScenarioState {
    const entry = getScenarioMapItemRegistryEntry(command.itemType);
    const reorderedItems = reorderById(entry.getItems(state), command.itemId, command.toIndex);
    return withNormalizedLayerStack({
        ...state,
        [entry.stateKey]: reorderedItems,
    });
}

function applyLayerUpsertCommand(state: ScenarioState, command: ScenarioLayerUpsertCommand): ScenarioState {
    const layers = normalizeScenarioLayerStack(state);
    const existingIndex = layers.findIndex((layer) => layer.id === command.layer.id);
    const nextLayers = existingIndex >= 0
        ? layers.map((layer) => (layer.id === command.layer.id ? command.layer : layer))
        : [...layers, command.layer];

    return {
        ...state,
        layerStack: normalizeScenarioLayerStack({
            ...state,
            layerStack: nextLayers,
        }),
    };
}

function applyLayerUpdateCommand(state: ScenarioState, command: ScenarioLayerUpdateCommand): ScenarioState {
    const layers = normalizeScenarioLayerStack(state);
    if (!layers.some((layer) => layer.id === command.layerId)) {
        throw new Error(`Cannot update unknown layer "${command.layerId}".`);
    }

    return {
        ...state,
        layerStack: normalizeScenarioLayerStack({
            ...state,
            layerStack: layers.map((layer) => (
                layer.id === command.layerId
                    ? { ...layer, ...command.patch, id: layer.id, updatedAt: Date.now() }
                    : layer
            )),
        }),
    };
}

function applyLayerDeleteCommand(state: ScenarioState, command: ScenarioLayerDeleteCommand): ScenarioState {
    const layers = normalizeScenarioLayerStack(state);
    const layer = layers.find((candidate) => candidate.id === command.layerId);
    if (!layer) {
        throw new Error(`Cannot delete unknown layer "${command.layerId}".`);
    }

    const stateWithoutLayerItems = command.mode === 'delete-items'
        ? layer.itemTypes.reduce((nextState, itemType) => {
            const itemIds = layer.itemIds
                ?? getScenarioMapItemRegistryEntry(itemType).getItems(nextState).map((item) => item.id);
            return removeScenarioMapItems(nextState, itemType, itemIds);
        }, state)
        : state;

    return {
        ...stateWithoutLayerItems,
        layerStack: normalizeScenarioLayerStack({
            ...stateWithoutLayerItems,
            layerStack: layers.filter((candidate) => candidate.id !== command.layerId),
        }),
    };
}

function applyLayerReorderCommand(state: ScenarioState, command: ScenarioLayerReorderCommand): ScenarioState {
    const layers = normalizeScenarioLayerStack(state);
    const reorderedLayers = reorderById(layers, command.layerId, command.toIndex);

    return {
        ...state,
        layerStack: reindexLayers(reorderedLayers),
    };
}

export function applyScenarioEditCommand(state: ScenarioState, command: ScenarioEditCommand): ScenarioState {
    switch (command.type) {
        case 'item.create':
            return applyItemCreateCommand(state, command);
        case 'item.update':
            return applyItemUpdateCommand(state, command);
        case 'item.replace':
            return applyItemReplaceCommand(state, command);
        case 'item.delete':
            return applyItemDeleteCommand(state, command);
        case 'item.reorder':
            return applyItemReorderCommand(state, command);
        case 'layer.upsert':
            return applyLayerUpsertCommand(state, command);
        case 'layer.update':
            return applyLayerUpdateCommand(state, command);
        case 'layer.delete':
            return applyLayerDeleteCommand(state, command);
        case 'layer.reorder':
            return applyLayerReorderCommand(state, command);
        case 'batch':
            return applyScenarioEditCommands(state, command.commands);
        default: {
            const exhaustive: never = command;
            return exhaustive;
        }
    }
}

export function applyScenarioEditCommands(
    state: ScenarioState,
    commands: readonly ScenarioEditCommand[],
): ScenarioState {
    return commands.reduce((nextState, command) => applyScenarioEditCommand(nextState, command), state);
}
