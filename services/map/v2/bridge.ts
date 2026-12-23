import { CameraState, GridSpec, ScenarioState } from '../../../types';
import { normalizeScenarioState } from '../../scenario/normalized';
import {
    getOverlaySourceId,
    SCENARIO_VECTOR_SOURCE_ID,
} from '../../scenario/layers';
import { MapEngineId } from '../contracts';
import {
    getScenarioMapItemRegistryEntries,
    ScenarioMapItem,
    ScenarioMapItemType,
} from '../itemRegistry';
import {
    MapDocumentV2,
    MapEntityRecordV2,
    MapLayerV2,
    MapSourceDefinition,
    SceneGraphCollectionsV2,
    SceneGraphV2,
    SceneNodeRecordV2,
} from './types';

interface CreateMapDocumentV2Options {
    state: ScenarioState;
    camera: CameraState;
    grid: GridSpec;
    engineId: MapEngineId;
    title?: string;
    visibleUnitIds?: string[];
    visibleArrowIds?: string[];
}

const createEmptySceneCollections = (): SceneGraphCollectionsV2 => ({
    UNIT: [],
    ARROW: [],
    RULER: [],
    IMAGE: [],
    ZONE: [],
    BUILDING: [],
    DRAWING: [],
    ANNOTATION: [],
});

const createEmptyNodesByKind = (): SceneGraphV2['nodesByKind'] => ({
    UNIT: [],
    ARROW: [],
    RULER: [],
    IMAGE: [],
    ZONE: [],
    BUILDING: [],
    DRAWING: [],
    ANNOTATION: [],
});

const getItemLockedState = (item: ScenarioMapItem): boolean => (
    'locked' in item && typeof item.locked === 'boolean'
        ? item.locked
        : false
);

const getSourceIdForItem = (itemType: ScenarioMapItemType, item: ScenarioMapItem): string => {
    if (itemType === 'IMAGE') {
        return getOverlaySourceId(item.id);
    }

    return SCENARIO_VECTOR_SOURCE_ID;
};

const getItemVisibility = (
    itemType: ScenarioMapItemType,
    item: ScenarioMapItem,
    visibleUnitIds: Set<string>,
    visibleArrowIds: Set<string>,
): boolean => {
    if (itemType === 'UNIT') {
        return visibleUnitIds.has(item.id);
    }

    if (itemType === 'ARROW') {
        return visibleArrowIds.has(item.id);
    }

    return true;
};

const createSourceDefinitions = (state: ScenarioState): MapSourceDefinition[] => ([
    {
        id: SCENARIO_VECTOR_SOURCE_ID,
        type: 'vector',
        label: 'Scenario Data',
        entityKinds: ['UNIT', 'ARROW', 'RULER', 'ZONE', 'BUILDING', 'DRAWING', 'ANNOTATION'],
    },
    ...state.mapImages.map((image) => ({
        id: getOverlaySourceId(image.id),
        type: 'raster' as const,
        label: image.label || `Overlay ${image.id}`,
        url: image.url,
    })),
]);

const createLayerDefinitions = (state: ScenarioState): MapLayerV2[] => (
    normalizeScenarioState(state).layers.map((layer) => ({
        id: layer.id,
        label: layer.label,
        kind: layer.kind,
        sourceType: layer.sourceType,
        zIndex: layer.zIndex,
        visible: layer.visible,
        locked: layer.locked,
        opacity: layer.opacity,
        entityKinds: layer.itemTypes,
        sourceIds: layer.sourceIds ?? [],
    }))
);

export function createMapDocumentV2(options: CreateMapDocumentV2Options): MapDocumentV2 {
    const visibleUnitIds = new Set(options.visibleUnitIds ?? options.state.units.map((unit) => unit.id));
    const visibleArrowIds = new Set(options.visibleArrowIds ?? options.state.arrows.map((arrow) => arrow.id));
    const normalizedState = normalizeScenarioState(options.state);
    const layersById = new Map(normalizedState.layers.map((layer) => [layer.id, layer]));

    const entities = getScenarioMapItemRegistryEntries().flatMap((entry) => {
        return entry.getItems(options.state).map((item) => {
            const baseEntity = entry.toEntity(item, options.state);
            const layerId = normalizedState.itemLayerIds[entry.selectionType][item.id];
            const layer = layersById.get(layerId);

            return {
                id: item.id,
                kind: entry.selectionType,
                geometry: baseEntity.geometry,
                data: item as never,
                layerId: layer?.id ?? layerId,
                sourceId: getSourceIdForItem(entry.selectionType, item),
                renderOrder: ((layer?.zIndex ?? entry.renderOrder) * 100) + entry.renderOrder,
                visible: Boolean(layer?.visible ?? true)
                    && getItemVisibility(entry.selectionType, item, visibleUnitIds, visibleArrowIds),
                locked: Boolean(layer?.locked) || getItemLockedState(item),
                createdAt: item.createdAt,
                createdByViewerId: item.createdByViewerId,
                createdByViewerName: item.createdByViewerName,
                isPresenterCreated: item.isPresenterCreated,
            } as MapEntityRecordV2;
        });
    });

    return {
        version: 2,
        sourceVersion: 'bridge-v2',
        engineId: options.engineId,
        camera: options.camera,
        grid: options.grid,
        layers: createLayerDefinitions(options.state),
        sources: createSourceDefinitions(options.state),
        entities,
        state: options.state,
        metadata: {
            generatedAt: Date.now(),
            source: 'scenario-state-bridge',
            engineId: options.engineId,
            title: options.title,
        },
    };
}

export function createSceneGraphV2(document: MapDocumentV2): SceneGraphV2 {
    const nodesByKind = createEmptyNodesByKind();
    const collections = createEmptySceneCollections();
    const nodes = document.entities
        .map((entity) => ({
            id: `node:${entity.kind}:${entity.id}`,
            entityId: entity.id,
            kind: entity.kind,
            geometry: entity.geometry,
            layerId: entity.layerId,
            sourceId: entity.sourceId,
            renderOrder: entity.renderOrder,
            visible: entity.visible,
            locked: entity.locked,
            data: entity.data,
        }) as SceneNodeRecordV2)
        .sort((left, right) => left.renderOrder - right.renderOrder || left.id.localeCompare(right.id));

    nodes.forEach((node) => {
        nodesByKind[node.kind].push(node as never);
        collections[node.kind].push(node.data as never);
    });

    return {
        nodes,
        nodesById: new Map(nodes.map((node) => [node.id, node])),
        nodesByKind,
        collections,
    };
}

export function buildMapPlatformV2Runtime(options: CreateMapDocumentV2Options): {
    document: MapDocumentV2;
    sceneGraph: SceneGraphV2;
} {
    const document = createMapDocumentV2(options);
    const sceneGraph = createSceneGraphV2(document);

    return {
        document,
        sceneGraph,
    };
}
