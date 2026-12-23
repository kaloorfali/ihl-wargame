import {
    MapAnnotation,
    MapArrow,
    MapBuildingClassification,
    MapDrawing,
    MapEntity,
    MapGeometry,
    MapOverlay,
    MapRuler,
    ScenarioMapItemType,
    MapUnit,
    MapZone,
    Position,
    ScenarioState,
} from '../../types';
import { normalizeGeoBoundsTuple } from '../../utils/spatial';
import { MapItemRegistryEntry } from './contracts';

export type { ScenarioMapItemType } from '../../types';

export type ScenarioMapItem =
    | MapUnit
    | MapArrow
    | MapRuler
    | MapOverlay
    | MapZone
    | MapBuildingClassification
    | MapDrawing
    | MapAnnotation;

export type ScenarioMapItemTypeMap = {
    UNIT: MapUnit;
    ARROW: MapArrow;
    RULER: MapRuler;
    IMAGE: MapOverlay;
    ZONE: MapZone;
    BUILDING: MapBuildingClassification;
    DRAWING: MapDrawing;
    ANNOTATION: MapAnnotation;
};

type ScenarioStateKeyByType = {
    UNIT: 'units';
    ARROW: 'arrows';
    RULER: 'rulers';
    IMAGE: 'mapImages';
    ZONE: 'zones';
    BUILDING: 'buildingClassifications';
    DRAWING: 'drawings';
    ANNOTATION: 'annotations';
};

export interface ScenarioMapItemRegistryEntry<TType extends ScenarioMapItemType>
    extends MapItemRegistryEntry<Record<string, never>> {
    selectionType: TType;
    stateKey: ScenarioStateKeyByType[TType];
    renderOrder: number;
    getItems(state: ScenarioState): ScenarioMapItemTypeMap[TType][];
    find(state: ScenarioState, id: string): ScenarioMapItemTypeMap[TType] | undefined;
    append(state: ScenarioState, item: ScenarioMapItemTypeMap[TType]): ScenarioState;
    replace(state: ScenarioState, item: ScenarioMapItemTypeMap[TType]): ScenarioState;
    update(
        state: ScenarioState,
        id: string,
        updates: Partial<ScenarioMapItemTypeMap[TType]>
    ): ScenarioState;
    remove(state: ScenarioState, ids: Set<string>): ScenarioState;
    getFallbackPosition(
        item: ScenarioMapItemTypeMap[TType],
        state: ScenarioState
    ): Position | undefined;
    toEntity(item: ScenarioMapItemTypeMap[TType], state: ScenarioState): MapEntity<MapGeometry>;
}

const getOverlayCenter = (bounds: MapOverlay['bounds']): Position => {
    const normalizedBounds = normalizeGeoBoundsTuple(bounds);
    return {
        lat: (normalizedBounds[0][0] + normalizedBounds[1][0]) / 2,
        lng: (normalizedBounds[0][1] + normalizedBounds[1][1]) / 2,
    };
};

const createBaseEntry = <
    TType extends ScenarioMapItemType,
>(
    selectionType: TType,
    stateKey: ScenarioStateKeyByType[TType],
    geometryType: MapGeometry['type'],
    renderOrder: number,
): Pick<
    ScenarioMapItemRegistryEntry<TType>,
    'selectionType' | 'stateKey' | 'kind' | 'geometryType' | 'renderOrder' | 'createDefaultProps' | 'validate'
> => ({
    selectionType,
    stateKey,
    kind: selectionType.toLowerCase(),
    geometryType,
    renderOrder,
    createDefaultProps: () => ({}),
    validate: () => ({ valid: true }),
});

const scenarioMapItemRegistry = {
    UNIT: {
        ...createBaseEntry('UNIT', 'units', 'point', 70),
        getItems: (state) => state.units,
        find: (state, id) => state.units.find((unit) => unit.id === id),
        append: (state, item) => ({
            ...state,
            units: [...state.units, item],
        }),
        replace: (state, item) => ({
            ...state,
            units: state.units.map((unit) => (unit.id === item.id ? item : unit)),
        }),
        update: (state, id, updates) => ({
            ...state,
            units: state.units.map((unit) => (unit.id === id ? { ...unit, ...updates } : unit)),
        }),
        remove: (state, ids) => ({
            ...state,
            units: state.units.filter((unit) => !ids.has(unit.id)),
            arrows: state.arrows.filter(
                (arrow) => !ids.has(arrow.sourceUnitId || '') && !ids.has(arrow.targetUnitId || '')
            ),
        }),
        getFallbackPosition: (item) => item.position,
        toEntity: (item) => ({
            id: item.id,
            kind: 'unit',
            geometry: { type: 'point', position: item.position },
            props: {},
            createdAt: item.createdAt,
            createdByViewerId: item.createdByViewerId,
            createdByViewerName: item.createdByViewerName,
            isPresenterCreated: item.isPresenterCreated,
        }),
    } satisfies ScenarioMapItemRegistryEntry<'UNIT'>,
    ARROW: {
        ...createBaseEntry('ARROW', 'arrows', 'polyline', 50),
        getItems: (state) => state.arrows,
        find: (state, id) => state.arrows.find((arrow) => arrow.id === id),
        append: (state, item) => ({
            ...state,
            arrows: [...state.arrows, item],
        }),
        replace: (state, item) => ({
            ...state,
            arrows: state.arrows.map((arrow) => (arrow.id === item.id ? item : arrow)),
        }),
        update: (state, id, updates) => ({
            ...state,
            arrows: state.arrows.map((arrow) => (arrow.id === id ? { ...arrow, ...updates } : arrow)),
        }),
        remove: (state, ids) => ({
            ...state,
            arrows: state.arrows.filter((arrow) => !ids.has(arrow.id)),
        }),
        getFallbackPosition: (item) => item.from,
        toEntity: (item) => ({
            id: item.id,
            kind: 'arrow',
            geometry: { type: 'polyline', points: [item.from, item.to] },
            props: {},
            createdAt: item.createdAt,
            createdByViewerId: item.createdByViewerId,
            createdByViewerName: item.createdByViewerName,
            isPresenterCreated: item.isPresenterCreated,
        }),
    } satisfies ScenarioMapItemRegistryEntry<'ARROW'>,
    RULER: {
        ...createBaseEntry('RULER', 'rulers', 'polyline', 60),
        getItems: (state) => state.rulers,
        find: (state, id) => state.rulers.find((ruler) => ruler.id === id),
        append: (state, item) => ({
            ...state,
            rulers: [...state.rulers, item],
        }),
        replace: (state, item) => ({
            ...state,
            rulers: state.rulers.map((ruler) => (ruler.id === item.id ? item : ruler)),
        }),
        update: (state, id, updates) => ({
            ...state,
            rulers: state.rulers.map((ruler) => (ruler.id === id ? { ...ruler, ...updates } : ruler)),
        }),
        remove: (state, ids) => ({
            ...state,
            rulers: state.rulers.filter((ruler) => !ids.has(ruler.id)),
        }),
        getFallbackPosition: (item) => item.from,
        toEntity: (item) => ({
            id: item.id,
            kind: 'ruler',
            geometry: { type: 'polyline', points: [item.from, item.to] },
            props: {},
            createdAt: item.createdAt,
            createdByViewerId: item.createdByViewerId,
            createdByViewerName: item.createdByViewerName,
            isPresenterCreated: item.isPresenterCreated,
        }),
    } satisfies ScenarioMapItemRegistryEntry<'RULER'>,
    IMAGE: {
        ...createBaseEntry('IMAGE', 'mapImages', 'rasterFootprint', 20),
        getItems: (state) => state.mapImages,
        find: (state, id) => state.mapImages.find((image) => image.id === id),
        append: (state, item) => ({
            ...state,
            mapImages: [
                ...state.mapImages,
                {
                    ...item,
                    bounds: normalizeGeoBoundsTuple(item.bounds),
                },
            ],
        }),
        replace: (state, item) => ({
            ...state,
            mapImages: state.mapImages.map((image) => (image.id === item.id ? {
                ...item,
                bounds: normalizeGeoBoundsTuple(item.bounds),
            } : image)),
        }),
        update: (state, id, updates) => ({
            ...state,
            mapImages: state.mapImages.map((image) => (
                image.id === id
                    ? {
                        ...image,
                        ...updates,
                        bounds: updates.bounds
                            ? normalizeGeoBoundsTuple(updates.bounds)
                            : image.bounds,
                    }
                    : image
            )),
        }),
        remove: (state, ids) => ({
            ...state,
            mapImages: state.mapImages.filter((image) => !ids.has(image.id)),
        }),
        getFallbackPosition: (item) => getOverlayCenter(item.bounds),
        toEntity: (item) => ({
            id: item.id,
            kind: 'image',
            geometry: {
                type: 'rasterFootprint',
                bounds: normalizeGeoBoundsTuple(item.bounds),
                rotationDegrees: item.rotationDegrees,
            },
            props: {},
            createdAt: item.createdAt,
            createdByViewerId: item.createdByViewerId,
            createdByViewerName: item.createdByViewerName,
            isPresenterCreated: item.isPresenterCreated,
        }),
    } satisfies ScenarioMapItemRegistryEntry<'IMAGE'>,
    ZONE: {
        ...createBaseEntry('ZONE', 'zones', 'polygon', 30),
        getItems: (state) => state.zones,
        find: (state, id) => state.zones.find((zone) => zone.id === id),
        append: (state, item) => ({
            ...state,
            zones: [...state.zones, item],
        }),
        replace: (state, item) => ({
            ...state,
            zones: state.zones.map((zone) => (zone.id === item.id ? item : zone)),
        }),
        update: (state, id, updates) => ({
            ...state,
            zones: state.zones.map((zone) => (zone.id === id ? { ...zone, ...updates } : zone)),
        }),
        remove: (state, ids) => ({
            ...state,
            zones: state.zones.filter((zone) => !ids.has(zone.id)),
        }),
        getFallbackPosition: (item) => item.position,
        toEntity: (item) => ({
            id: item.id,
            kind: 'zone',
            geometry: item.type === 'CIRCLE'
                ? { type: 'circle', center: item.position, radiusMeters: item.radius || 0 }
                : item.type === 'RECTANGLE'
                    ? {
                        type: 'rectangle',
                        center: item.position,
                        widthMeters: item.width || 0,
                        heightMeters: item.height || 0,
                    }
                    : {
                        type: 'triangle',
                        center: item.position,
                        radiusMeters: item.radius || 0,
                    },
            props: {},
            createdAt: item.createdAt,
            createdByViewerId: item.createdByViewerId,
            createdByViewerName: item.createdByViewerName,
            isPresenterCreated: item.isPresenterCreated,
        }),
    } satisfies ScenarioMapItemRegistryEntry<'ZONE'>,
    BUILDING: {
        ...createBaseEntry('BUILDING', 'buildingClassifications', 'polygon', 35),
        getItems: (state) => state.buildingClassifications ?? [],
        find: (state, id) => (state.buildingClassifications ?? []).find((building) => building.id === id),
        append: (state, item) => ({
            ...state,
            buildingClassifications: [...(state.buildingClassifications ?? []), item],
        }),
        replace: (state, item) => ({
            ...state,
            buildingClassifications: (state.buildingClassifications ?? []).map((building) => (
                building.id === item.id ? item : building
            )),
        }),
        update: (state, id, updates) => ({
            ...state,
            buildingClassifications: (state.buildingClassifications ?? []).map((building) => (
                building.id === id ? { ...building, ...updates, updatedAt: Date.now() } : building
            )),
        }),
        remove: (state, ids) => ({
            ...state,
            buildingClassifications: (state.buildingClassifications ?? []).filter((building) => !ids.has(building.id)),
            arrows: state.arrows.filter((arrow) => !ids.has(arrow.targetBuildingId || '')),
        }),
        getFallbackPosition: (item) => item.centroid,
        toEntity: (item) => ({
            id: item.id,
            kind: 'building',
            geometry: { type: 'polygon', points: item.footprint },
            props: {},
            createdAt: item.createdAt,
            createdByViewerId: item.createdByViewerId,
            createdByViewerName: item.createdByViewerName,
            isPresenterCreated: item.isPresenterCreated,
        }),
    } satisfies ScenarioMapItemRegistryEntry<'BUILDING'>,
    DRAWING: {
        ...createBaseEntry('DRAWING', 'drawings', 'polyline', 40),
        getItems: (state) => state.drawings,
        find: (state, id) => state.drawings.find((drawing) => drawing.id === id),
        append: (state, item) => ({
            ...state,
            drawings: [...state.drawings, item],
        }),
        replace: (state, item) => ({
            ...state,
            drawings: state.drawings.map((drawing) => (drawing.id === item.id ? item : drawing)),
        }),
        update: (state, id, updates) => ({
            ...state,
            drawings: state.drawings.map((drawing) => (drawing.id === id ? { ...drawing, ...updates } : drawing)),
        }),
        remove: (state, ids) => ({
            ...state,
            drawings: state.drawings.filter((drawing) => !ids.has(drawing.id)),
        }),
        getFallbackPosition: (item) => item.points[0],
        toEntity: (item) => ({
            id: item.id,
            kind: 'drawing',
            geometry: { type: 'polyline', points: item.points },
            props: {},
            createdAt: item.createdAt,
            createdByViewerId: item.createdByViewerId,
            createdByViewerName: item.createdByViewerName,
            isPresenterCreated: item.isPresenterCreated,
        }),
    } satisfies ScenarioMapItemRegistryEntry<'DRAWING'>,
    ANNOTATION: {
        ...createBaseEntry('ANNOTATION', 'annotations', 'point', 80),
        getItems: (state) => state.annotations,
        find: (state, id) => state.annotations.find((annotation) => annotation.id === id),
        append: (state, item) => ({
            ...state,
            annotations: [...state.annotations, item],
        }),
        replace: (state, item) => ({
            ...state,
            annotations: state.annotations.map((annotation) => (annotation.id === item.id ? item : annotation)),
        }),
        update: (state, id, updates) => ({
            ...state,
            annotations: state.annotations.map((annotation) => (annotation.id === id ? { ...annotation, ...updates } : annotation)),
        }),
        remove: (state, ids) => ({
            ...state,
            annotations: state.annotations.filter((annotation) => !ids.has(annotation.id)),
        }),
        getFallbackPosition: (item) => item.position,
        toEntity: (item) => ({
            id: item.id,
            kind: 'annotation',
            geometry: { type: 'point', position: item.position },
            props: {},
            createdAt: item.createdAt,
            createdByViewerId: item.createdByViewerId,
            createdByViewerName: item.createdByViewerName,
            isPresenterCreated: item.isPresenterCreated,
        }),
    } satisfies ScenarioMapItemRegistryEntry<'ANNOTATION'>,
} satisfies {
    [TType in ScenarioMapItemType]: ScenarioMapItemRegistryEntry<TType>;
};

export function getScenarioMapItemRegistryEntry<TType extends ScenarioMapItemType>(
    type: TType
): ScenarioMapItemRegistryEntry<TType> {
    return scenarioMapItemRegistry[type] as unknown as ScenarioMapItemRegistryEntry<TType>;
}

export function getScenarioMapItemRegistryEntries(): ScenarioMapItemRegistryEntry<ScenarioMapItemType>[] {
    return (Object.values(scenarioMapItemRegistry) as ScenarioMapItemRegistryEntry<ScenarioMapItemType>[])
        .slice()
        .sort((left, right) => left.renderOrder - right.renderOrder);
}

export function findScenarioMapItem<TType extends ScenarioMapItemType>(
    state: ScenarioState,
    type: TType,
    id: string
): ScenarioMapItemTypeMap[TType] | undefined {
    return getScenarioMapItemRegistryEntry(type).find(state, id);
}

export function appendScenarioMapItem<TType extends ScenarioMapItemType>(
    state: ScenarioState,
    type: TType,
    item: ScenarioMapItemTypeMap[TType]
): ScenarioState {
    return getScenarioMapItemRegistryEntry(type).append(state, item);
}

export function updateScenarioMapItem<TType extends ScenarioMapItemType>(
    state: ScenarioState,
    type: TType,
    id: string,
    updates: Partial<ScenarioMapItemTypeMap[TType]>
): ScenarioState {
    return getScenarioMapItemRegistryEntry(type).update(state, id, updates);
}

export function replaceScenarioMapItem<TType extends ScenarioMapItemType>(
    state: ScenarioState,
    type: TType,
    item: ScenarioMapItemTypeMap[TType]
): ScenarioState {
    return getScenarioMapItemRegistryEntry(type).replace(state, item);
}

export function removeScenarioMapItems<TType extends ScenarioMapItemType>(
    state: ScenarioState,
    type: TType,
    ids: Iterable<string>
): ScenarioState {
    return getScenarioMapItemRegistryEntry(type).remove(state, new Set(ids));
}

export function getScenarioMapItemFallbackPosition<TType extends ScenarioMapItemType>(
    state: ScenarioState,
    type: TType,
    item: ScenarioMapItemTypeMap[TType]
): Position | undefined {
    return getScenarioMapItemRegistryEntry(type).getFallbackPosition(item, state);
}

export function getScenarioMapItemEntity<TType extends ScenarioMapItemType>(
    state: ScenarioState,
    type: TType,
    item: ScenarioMapItemTypeMap[TType]
): MapEntity<MapGeometry> {
    return getScenarioMapItemRegistryEntry(type).toEntity(item, state);
}
