import {
    CameraState,
    GridSpec,
    MapGeometry,
    MapItemOwnership,
    ScenarioLayerKind,
    ScenarioLayerSourceType,
    ScenarioState,
} from '../../../types';
import { MapEngineId } from '../contracts';
import { ScenarioMapItemType, ScenarioMapItemTypeMap } from '../itemRegistry';

export type MapEntityKindV2 = ScenarioMapItemType;

export interface VectorSourceDefinition {
    id: string;
    type: 'vector';
    label: string;
    entityKinds: MapEntityKindV2[];
}

export interface RasterSourceDefinition {
    id: string;
    type: 'raster';
    label: string;
    url: string;
}

export interface TerrainSourceDefinition {
    id: string;
    type: 'terrain';
    label: string;
    elevationEncoding: 'none' | 'mapbox-terrain-rgb' | 'meters';
}

export interface AssetSourceDefinition {
    id: string;
    type: 'asset';
    label: string;
    assetKind: 'icon' | 'image' | 'model';
}

export type MapSourceDefinition =
    | VectorSourceDefinition
    | RasterSourceDefinition
    | TerrainSourceDefinition
    | AssetSourceDefinition;

export interface MapLayerV2 {
    id: string;
    label: string;
    kind?: ScenarioLayerKind;
    sourceType?: ScenarioLayerSourceType;
    zIndex: number;
    visible: boolean;
    locked: boolean;
    opacity?: number;
    entityKinds: MapEntityKindV2[];
    sourceIds: string[];
}

export interface MapEntityV2<TKind extends MapEntityKindV2 = MapEntityKindV2> extends MapItemOwnership {
    id: string;
    kind: TKind;
    geometry: MapGeometry;
    data: ScenarioMapItemTypeMap[TKind];
    layerId: string;
    sourceId: string;
    renderOrder: number;
    visible: boolean;
    locked: boolean;
}

export type MapEntityRecordV2 = {
    [TKind in MapEntityKindV2]: MapEntityV2<TKind>;
}[MapEntityKindV2];

export interface SceneNodeV2<TKind extends MapEntityKindV2 = MapEntityKindV2> {
    id: string;
    entityId: string;
    kind: TKind;
    geometry: MapGeometry;
    layerId: string;
    sourceId: string;
    renderOrder: number;
    visible: boolean;
    locked: boolean;
    data: ScenarioMapItemTypeMap[TKind];
}

export type SceneNodeRecordV2 = {
    [TKind in MapEntityKindV2]: SceneNodeV2<TKind>;
}[MapEntityKindV2];

export interface SceneGraphCollectionsV2 {
    UNIT: ScenarioMapItemTypeMap['UNIT'][];
    ARROW: ScenarioMapItemTypeMap['ARROW'][];
    RULER: ScenarioMapItemTypeMap['RULER'][];
    IMAGE: ScenarioMapItemTypeMap['IMAGE'][];
    ZONE: ScenarioMapItemTypeMap['ZONE'][];
    BUILDING: ScenarioMapItemTypeMap['BUILDING'][];
    DRAWING: ScenarioMapItemTypeMap['DRAWING'][];
    ANNOTATION: ScenarioMapItemTypeMap['ANNOTATION'][];
}

export interface SceneGraphV2 {
    nodes: SceneNodeRecordV2[];
    nodesById: Map<string, SceneNodeRecordV2>;
    nodesByKind: {
        [TKind in MapEntityKindV2]: SceneNodeV2<TKind>[];
    };
    collections: SceneGraphCollectionsV2;
}

export interface MapDocumentMetadataV2 {
    generatedAt: number;
    source: 'scenario-state-bridge';
    engineId: MapEngineId;
    title?: string;
}

export interface MapDocumentV2 {
    version: 2;
    sourceVersion: 'bridge-v2';
    engineId: MapEngineId;
    camera: CameraState;
    grid: GridSpec;
    layers: MapLayerV2[];
    sources: MapSourceDefinition[];
    entities: MapEntityRecordV2[];
    state: ScenarioState;
    metadata: MapDocumentMetadataV2;
}

export interface MapEngineCapabilityMatrix {
    engineId: MapEngineId;
    camera: {
        bearing: boolean;
        pitch: boolean;
        altitude: boolean;
        animatedTransitions: boolean;
    };
    sources: {
        raster: boolean;
        vector: boolean;
        terrain: boolean;
        assetOverlays: boolean;
    };
    interaction: {
        selection: boolean;
        multiselect: boolean;
        drag: boolean;
        resize: boolean;
        rotate: boolean;
        contextMenu: boolean;
    };
    collaboration: {
        presence: boolean;
        transientAnnotations: boolean;
        operationBatches: boolean;
        snapshots: boolean;
    };
    rendering: {
        sceneGraph: boolean;
        batchedPrimitives: boolean;
        labels: boolean;
        terrain: boolean;
    };
}

export type EditCommandActionV2 =
    | 'create'
    | 'update'
    | 'delete'
    | 'move'
    | 'resize'
    | 'rotate'
    | 'batch';
