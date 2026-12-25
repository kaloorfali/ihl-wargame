import React, { useEffect, useMemo, useRef } from 'react';
import type {
    ExpressionSpecification,
    LayerSpecification,
    Map as MapLibreMap,
    MapMouseEvent,
    MapStyleImageMissingEvent,
    MapTouchEvent,
    ProjectionSpecification,
    SkySpecification,
    StyleSpecification,
    VectorSourceSpecification,
} from 'maplibre-gl';
import {
    createMapLibreBlankStyle,
    createMapLibreMapEngineAdapter,
    createMapLibreTerrainDemSource,
    createMapLibreTerrainStyle,
    MAPLIBRE_HILLSHADE_LAYER_ID,
    MAPLIBRE_HILLSHADE_SOURCE_ID,
    MAPLIBRE_TERRAIN_EXAGGERATION,
    MAPLIBRE_TERRAIN_SOURCE_ID,
} from '../../services/map/mapLibreAdapter';
import { INITIAL_MAP_VIEW } from '../../config/map.config';
import { normalizeLongitude } from '../../utils/spatial';
import type { SharedMapViewportProps, WorldPointerDetail } from './mapViewportTypes';
import type { CameraState, MapTheme, Position, TerrainDemProvider } from '../../types';
import { applyMaritimeZonesLayerState, type MaritimeZoneKey } from './maritimeZones';

const DEFAULT_CAMERA: CameraState = {
    center: { lat: INITIAL_MAP_VIEW.position[0], lng: INITIAL_MAP_VIEW.position[1] },
    zoom: INITIAL_MAP_VIEW.zoom,
    bearing: 0,
    pitch: 0,
};

const DEFAULT_3D_CAMERA: CameraState = {
    center: { lat: INITIAL_MAP_VIEW.position[0], lng: INITIAL_MAP_VIEW.position[1] },
    zoom: INITIAL_MAP_VIEW.zoom,
    bearing: 0,
    pitch: 0,
};
const KEYBOARD_PAN_STEP_PIXELS = 80;
const KEYBOARD_FAST_PAN_STEP_PIXELS = 240;
const KEYBOARD_ROTATION_STEP_DEGREES = 15;
const KEYBOARD_ZOOM_STEP = 0.5;
const KEYBOARD_CAMERA_DURATION_MS = 160;
const CAMERA_MOVE_SYNC_INTERVAL_MS = 32;
/** How long the map must stand still before a movement counts as ended. */
const CAMERA_SETTLE_MS = 100;
/** The same for scenarios so large that a redraw takes longer than the pause between two wheel steps. */
const CAMERA_MAX_SETTLE_MS = 600;
const MIDDLE_DRAG_ROTATION_DEGREES_PER_PIXEL = 0.4;
const MIDDLE_DRAG_PITCH_DEGREES_PER_PIXEL = 0.5;
const MAX_2D_PITCH = 60;
const MAX_3D_PITCH = 85;
const MAPLIBRE_MERCATOR_PROJECTION: ProjectionSpecification = { type: 'mercator' };
const MAPLIBRE_GLOBE_PROJECTION: ProjectionSpecification = { type: 'globe' };
const MAPLIBRE_SKY_STYLE: SkySpecification = {
    'sky-color': '#79aee3',
    'horizon-color': '#dbeafe',
    'fog-color': '#f8fafc',
    'fog-ground-blend': 0.35,
    'horizon-fog-blend': 0.65,
    'sky-horizon-blend': 0.55,
    'atmosphere-blend': 0.85,
};

const OPENFREEMAP_3D_SOURCE_ID = 'openfreemap-3d';
const OPENFREEMAP_3D_LAYER_ID = 'openfreemap-3d-buildings';
const OPENFREEMAP_STYLE_BUILDING_3D_LAYER_ID = 'building-3d';
const CLASSIFIED_BUILDINGS_SOURCE_ID = 'ihl-classified-buildings';
const CLASSIFIED_BUILDINGS_FILL_LAYER_ID = 'ihl-classified-buildings-fill';
const CLASSIFIED_BUILDINGS_EXTRUSION_LAYER_ID = 'ihl-classified-buildings-extrusion';
const CLASSIFIED_BUILDING_EXTRUSION_HEIGHT_OFFSET_METERS = 2;
const CLASSIFIED_BUILDING_EXTRUSION_BASE_OVERLAP_METERS = 0.25;
const MAP_WHEEL_MIN_ZOOM = 0;
const MAP_WHEEL_MAX_ZOOM = 22;
const OPENFREEMAP_3D_SOURCE: VectorSourceSpecification = {
    type: 'vector',
    url: 'https://tiles.openfreemap.org/planet',
};
const SAFE_OPENFREEMAP_3D_BUILDING_HEIGHT_EXPRESSION: ExpressionSpecification = [
    'max',
    [
        'to-number',
        ['get', 'render_height'],
        ['get', 'height'],
        ['*', ['to-number', ['get', 'levels'], 6], 3],
        ['*', ['to-number', ['get', 'building:levels'], 6], 3],
        18,
    ],
    0,
];
const SAFE_OPENFREEMAP_3D_BUILDING_BASE_EXPRESSION: ExpressionSpecification = [
    'max',
    ['to-number', ['get', 'render_min_height'], ['get', 'min_height'], 0],
    0,
];
const OPENFREEMAP_3D_LAYER: LayerSpecification = {
    id: OPENFREEMAP_3D_LAYER_ID,
    source: OPENFREEMAP_3D_SOURCE_ID,
    'source-layer': 'building',
    type: 'fill-extrusion',
    minzoom: 14,
    filter: ['!=', ['get', 'hide_3d'], true],
    layout: { visibility: 'visible' },
    paint: {
        'fill-extrusion-color': '#aeb7c4',
        'fill-extrusion-height': [
            'interpolate',
            ['linear'],
            ['zoom'],
            14,
            0,
            15,
            SAFE_OPENFREEMAP_3D_BUILDING_HEIGHT_EXPRESSION,
        ],
        'fill-extrusion-base': SAFE_OPENFREEMAP_3D_BUILDING_BASE_EXPRESSION,
        'fill-extrusion-opacity': 0.86,
        'fill-extrusion-vertical-gradient': true,
    },
};

const MAPLIBRE_HILLSHADE_LAYER: LayerSpecification = {
    id: MAPLIBRE_HILLSHADE_LAYER_ID,
    type: 'hillshade',
    source: MAPLIBRE_HILLSHADE_SOURCE_ID,
    layout: { visibility: 'visible' },
    paint: {
        'hillshade-shadow-color': '#473B24',
        'hillshade-highlight-color': '#f3e7c6',
        'hillshade-accent-color': '#6b8f71',
    },
};

/** MapLibre counts on past 180 degrees when the map is moved over the edge of the world. */
const toPosition = ({ lat, lng }: { lat: number; lng: number }): Position => ({ lat, lng: normalizeLongitude(lng) });

const normalizeBearing = (bearing: number): number => ((bearing % 360) + 360) % 360;
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const CAMERA_EPSILON = 0.000001;

const resolveWheelZoomDelta = (deltaY: number): number | null => {
    const rawDelta = -deltaY / 300;
    if (!Number.isFinite(rawDelta) || rawDelta === 0) {
        return null;
    }

    return Math.sign(rawDelta) * clamp(Math.abs(rawDelta), 0.08, 1.2);
};

const nearlyEqual = (left: number, right: number): boolean => Math.abs(left - right) < CAMERA_EPSILON;

const areCameraStatesEqual = (left: CameraState, right: CameraState): boolean => (
    nearlyEqual(left.center.lat, right.center.lat)
    && nearlyEqual(left.center.lng, right.center.lng)
    && nearlyEqual(left.zoom, right.zoom)
    && nearlyEqual(normalizeBearing(left.bearing ?? 0), normalizeBearing(right.bearing ?? 0))
    && nearlyEqual(left.pitch ?? 0, right.pitch ?? 0)
);

const resolveInitialMapLibreCamera = (
    is3d: boolean,
    forcedView?: CameraState,
    initialView?: CameraState,
): CameraState => {
    const defaultCamera = is3d ? DEFAULT_3D_CAMERA : DEFAULT_CAMERA;
    const camera = forcedView ?? initialView;

    if (!camera) {
        return defaultCamera;
    }

    const pitch = is3d && !camera.pitch
        ? DEFAULT_3D_CAMERA.pitch ?? 70
        : camera.pitch ?? defaultCamera.pitch ?? 0;

    return {
        ...camera,
        bearing: normalizeBearing(camera.bearing ?? defaultCamera.bearing ?? 0),
        pitch: clamp(
            pitch,
            0,
            is3d ? MAX_3D_PITCH : MAX_2D_PITCH,
        ),
    };
};

const getFirstSymbolLayerId = (map: MapLibreMap): string | undefined => (
    map.getStyle().layers?.find((layer: LayerSpecification) => (
        layer.type === 'symbol'
        && typeof layer.layout?.['text-field'] !== 'undefined'
    ))?.id
);

const isTextSymbolLayer = (layer: LayerSpecification): boolean => (
    layer.type === 'symbol'
    && typeof layer.layout?.['text-field'] !== 'undefined'
);

const setLayerVisibilityIfChanged = (
    map: MapLibreMap,
    layerId: string,
    visible: boolean,
): void => {
    const layer = map.getLayer(layerId);
    if (!layer) {
        return;
    }

    const layout = layer.layout as { visibility?: string } | undefined;
    const currentVisible = layout?.visibility !== 'none';
    if (currentVisible !== visible) {
        map.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none');
    }
};

const applyMapLabelVisibility = (map: MapLibreMap, showMapLabels: boolean): void => {
    const layers: LayerSpecification[] = map.getStyle().layers ?? [];
    layers
        .filter(isTextSymbolLayer)
        .forEach((layer: LayerSpecification) => {
            if (map.getLayer(layer.id)) {
                setLayerVisibilityIfChanged(map, layer.id, showMapLabels);
            }
        });
};

const createTransparentStyleImage = () => ({
    width: 1,
    height: 1,
    data: new Uint8Array([0, 0, 0, 0]),
});

const areStyleValuesEqual = (left: unknown, right: unknown): boolean => (
    JSON.stringify(left) === JSON.stringify(right)
);

const patchOpenFreeMapStyle3dBuildings = (map: MapLibreMap): void => {
    const layer = map.getLayer(OPENFREEMAP_STYLE_BUILDING_3D_LAYER_ID);
    if (!layer || layer.type !== 'fill-extrusion') {
        return;
    }

    if (!areStyleValuesEqual(
        map.getPaintProperty(OPENFREEMAP_STYLE_BUILDING_3D_LAYER_ID, 'fill-extrusion-height'),
        SAFE_OPENFREEMAP_3D_BUILDING_HEIGHT_EXPRESSION,
    )) {
        map.setPaintProperty(
            OPENFREEMAP_STYLE_BUILDING_3D_LAYER_ID,
            'fill-extrusion-height',
            SAFE_OPENFREEMAP_3D_BUILDING_HEIGHT_EXPRESSION,
        );
    }

    if (!areStyleValuesEqual(
        map.getPaintProperty(OPENFREEMAP_STYLE_BUILDING_3D_LAYER_ID, 'fill-extrusion-base'),
        SAFE_OPENFREEMAP_3D_BUILDING_BASE_EXPRESSION,
    )) {
        map.setPaintProperty(
            OPENFREEMAP_STYLE_BUILDING_3D_LAYER_ID,
            'fill-extrusion-base',
            SAFE_OPENFREEMAP_3D_BUILDING_BASE_EXPRESSION,
        );
    }
};

type GeoJsonSourceLike = {
    __ihlDataSignature?: string;
    setData(data: unknown): void;
};

const isGeoJsonSourceLike = (source: unknown): source is GeoJsonSourceLike => (
    typeof source === 'object'
    && source !== null
    && 'setData' in source
    && typeof (source as GeoJsonSourceLike).setData === 'function'
);

const closeFootprintRing = (footprint: Position[]): [number, number][] => {
    const coordinates = footprint
        .filter((point) => Number.isFinite(point.lat) && Number.isFinite(point.lng))
        .map((point): [number, number] => [point.lng, point.lat]);

    if (coordinates.length === 0) {
        return [];
    }

    const first = coordinates[0];
    const last = coordinates[coordinates.length - 1];
    return first[0] === last[0] && first[1] === last[1]
        ? coordinates
        : [...coordinates, first];
};

const getBuildingFootprints = (building: NonNullable<SharedMapViewportProps['classifiedBuildings']>[number]): Position[][] => {
    const footprints = building.footprints?.length ? building.footprints : [building.footprint];
    return footprints.filter((footprint) => footprint.length >= 3);
};

const createClassifiedBuildingsGeoJson = (
    buildings: NonNullable<SharedMapViewportProps['classifiedBuildings']>,
) => ({
    type: 'FeatureCollection' as const,
    features: buildings
        .map((building) => {
            const rings = getBuildingFootprints(building)
                .map(closeFootprintRing)
                .filter((ring) => ring.length >= 4);
            if (rings.length === 0) {
                return null;
            }

            return {
                type: 'Feature' as const,
                id: building.id,
                properties: {
                    id: building.id,
                    color: building.color,
                    heightMeters: Math.max(0, building.heightMeters ?? 18),
                    baseMeters: Math.max(0, building.baseMeters ?? 0),
                    extrude: building.extrude,
                },
                geometry: rings.length > 1
                    ? { type: 'MultiPolygon' as const, coordinates: rings.map((ring) => [ring]) }
                    : { type: 'Polygon' as const, coordinates: [rings[0]] },
            };
        })
        .filter((feature) => feature !== null),
});

type ClassifiedBuildingsLayerData = {
    data: ReturnType<typeof createClassifiedBuildingsGeoJson>;
    signature: string;
};

const createClassifiedBuildingsLayerData = (
    buildings: NonNullable<SharedMapViewportProps['classifiedBuildings']>,
): ClassifiedBuildingsLayerData => {
    const data = createClassifiedBuildingsGeoJson(buildings);
    return {
        data,
        signature: JSON.stringify(data),
    };
};

const CLASSIFIED_BUILDINGS_FILL_LAYER: LayerSpecification = {
    id: CLASSIFIED_BUILDINGS_FILL_LAYER_ID,
    type: 'fill',
    source: CLASSIFIED_BUILDINGS_SOURCE_ID,
    filter: ['!=', ['get', 'extrude'], true],
    layout: { visibility: 'visible' },
    paint: {
        'fill-color': ['coalesce', ['get', 'color'], '#94a3b8'],
        'fill-opacity': 0.72,
        'fill-outline-color': ['coalesce', ['get', 'color'], '#94a3b8'],
    },
};

const CLASSIFIED_BUILDINGS_EXTRUSION_LAYER: LayerSpecification = {
    id: CLASSIFIED_BUILDINGS_EXTRUSION_LAYER_ID,
    type: 'fill-extrusion',
    source: CLASSIFIED_BUILDINGS_SOURCE_ID,
    filter: ['==', ['get', 'extrude'], true],
    layout: { visibility: 'visible' },
    paint: {
        'fill-extrusion-color': ['coalesce', ['get', 'color'], '#94a3b8'],
        'fill-extrusion-height': [
            '+',
            ['coalesce', ['get', 'heightMeters'], 18],
            CLASSIFIED_BUILDING_EXTRUSION_HEIGHT_OFFSET_METERS,
        ],
        'fill-extrusion-base': [
            'max',
            ['-', ['coalesce', ['get', 'baseMeters'], 0], CLASSIFIED_BUILDING_EXTRUSION_BASE_OVERLAP_METERS],
            0,
        ],
        'fill-extrusion-opacity': 1,
        'fill-extrusion-vertical-gradient': false,
    },
};

const createClassifiedBuildingsFillLayer = (is3d: boolean): LayerSpecification => {
    const layer: LayerSpecification = { ...CLASSIFIED_BUILDINGS_FILL_LAYER };
    if (!is3d) {
        delete (layer as { filter?: unknown }).filter;
    }
    return layer;
};

const syncLayerPaintProperties = (
    map: MapLibreMap,
    layerId: string,
    paint: LayerSpecification['paint'],
): void => {
    Object.entries(paint ?? {}).forEach(([property, value]) => {
        if (!areStyleValuesEqual(map.getPaintProperty(layerId, property), value)) {
            map.setPaintProperty(layerId, property, value);
        }
    });
};

const syncClassifiedBuildingsLayerStyles = (map: MapLibreMap, is3d: boolean): void => {
    if (map.getLayer(CLASSIFIED_BUILDINGS_FILL_LAYER_ID)) {
        syncLayerPaintProperties(map, CLASSIFIED_BUILDINGS_FILL_LAYER_ID, CLASSIFIED_BUILDINGS_FILL_LAYER.paint);
        map.setFilter(
            CLASSIFIED_BUILDINGS_FILL_LAYER_ID,
            is3d ? CLASSIFIED_BUILDINGS_FILL_LAYER.filter : null,
        );
    }

    if (map.getLayer(CLASSIFIED_BUILDINGS_EXTRUSION_LAYER_ID)) {
        syncLayerPaintProperties(
            map,
            CLASSIFIED_BUILDINGS_EXTRUSION_LAYER_ID,
            CLASSIFIED_BUILDINGS_EXTRUSION_LAYER.paint,
        );
    }
};

const setOpenFreeMap3dBuildingsVisible = (map: MapLibreMap, enabled: boolean): boolean => {
    if (!map.isStyleLoaded()) {
        return false;
    }

    if (!enabled) {
        if (map.getLayer(OPENFREEMAP_3D_LAYER_ID)) {
            setLayerVisibilityIfChanged(map, OPENFREEMAP_3D_LAYER_ID, false);
        }
        return true;
    }

    if (map.getLayer(OPENFREEMAP_3D_LAYER_ID)) {
        setLayerVisibilityIfChanged(map, OPENFREEMAP_3D_LAYER_ID, true);
        return true;
    }

    if (!map.getSource(OPENFREEMAP_3D_SOURCE_ID)) {
        map.addSource(OPENFREEMAP_3D_SOURCE_ID, OPENFREEMAP_3D_SOURCE);
    }

    map.addLayer(OPENFREEMAP_3D_LAYER, getFirstSymbolLayerId(map));
    return true;
};

const removeTerrainEnhancements = (map: MapLibreMap): boolean => {
    if (!map.isStyleLoaded()) {
        return false;
    }

    if (map.getTerrain()) {
        map.setTerrain(null);
    }
    if (map.getLayer(MAPLIBRE_HILLSHADE_LAYER_ID)) {
        map.removeLayer(MAPLIBRE_HILLSHADE_LAYER_ID);
    }
    if (map.getSource(MAPLIBRE_HILLSHADE_SOURCE_ID)) {
        map.removeSource(MAPLIBRE_HILLSHADE_SOURCE_ID);
    }
    if (map.getSource(MAPLIBRE_TERRAIN_SOURCE_ID)) {
        map.removeSource(MAPLIBRE_TERRAIN_SOURCE_ID);
    }

    return true;
};

const ensureTerrainEnhancements = (
    map: MapLibreMap,
    terrainEnabled: boolean,
    terrainDemProvider: TerrainDemProvider,
): boolean => {
    if (!map.isStyleLoaded()) {
        return false;
    }

    if (!terrainEnabled) {
        if (map.getTerrain()) {
            map.setTerrain(null);
        }
        if (map.getLayer(MAPLIBRE_HILLSHADE_LAYER_ID)) {
            setLayerVisibilityIfChanged(map, MAPLIBRE_HILLSHADE_LAYER_ID, false);
        }
        return true;
    }

    if (!map.getSource(MAPLIBRE_TERRAIN_SOURCE_ID)) {
        map.addSource(MAPLIBRE_TERRAIN_SOURCE_ID, createMapLibreTerrainDemSource(terrainDemProvider));
    }

    if (!map.getSource(MAPLIBRE_HILLSHADE_SOURCE_ID)) {
        map.addSource(MAPLIBRE_HILLSHADE_SOURCE_ID, createMapLibreTerrainDemSource(terrainDemProvider));
    }

    if (!map.getLayer(MAPLIBRE_HILLSHADE_LAYER_ID)) {
        map.addLayer(MAPLIBRE_HILLSHADE_LAYER, map.getLayer('labels') ? 'labels' : getFirstSymbolLayerId(map));
    } else {
        setLayerVisibilityIfChanged(map, MAPLIBRE_HILLSHADE_LAYER_ID, true);
    }

    const currentTerrain = map.getTerrain();
    if (!currentTerrain) {
        map.setTerrain({
            source: MAPLIBRE_TERRAIN_SOURCE_ID,
            exaggeration: MAPLIBRE_TERRAIN_EXAGGERATION,
        });
    }

    return true;
};

const applyMapLibre3dLayerState = (
    map: MapLibreMap,
    terrainEnabled: boolean,
    buildingsEnabled: boolean,
    terrainDemProvider: TerrainDemProvider,
): boolean => {
    if (!map.isStyleLoaded()) {
        return false;
    }

    const terrainReady = ensureTerrainEnhancements(map, terrainEnabled, terrainDemProvider);
    const buildingsReady = setOpenFreeMap3dBuildingsVisible(map, buildingsEnabled);
    return terrainReady && buildingsReady;
};

const EMPTY_MARITIME_ZONES: readonly MaritimeZoneKey[] = [];

const applyMaritimeZones = (
    map: MapLibreMap,
    enabledKeys: readonly MaritimeZoneKey[],
    mapTheme: MapTheme,
): boolean => {
    if (!map.isStyleLoaded()) {
        return false;
    }
    return applyMaritimeZonesLayerState(map, enabledKeys, mapTheme, getFirstSymbolLayerId(map));
};

const areProjectionSpecificationsEqual = (
    left: ProjectionSpecification | null | undefined,
    right: ProjectionSpecification,
): boolean => left?.type === right.type;

const setMapLibreSky = (map: MapLibreMap, sky?: SkySpecification): void => {
    (map as unknown as { setSky: (sky?: SkySpecification) => void }).setSky(sky);
};

const applyMapLibreAtmosphereState = (
    map: MapLibreMap,
    globeEnabled: boolean,
    skyEnabled: boolean,
): boolean => {
    if (!map.isStyleLoaded()) {
        return false;
    }

    const nextProjection = globeEnabled ? MAPLIBRE_GLOBE_PROJECTION : MAPLIBRE_MERCATOR_PROJECTION;
    if (!areProjectionSpecificationsEqual(map.getProjection(), nextProjection)) {
        map.setProjection(nextProjection);
    }

    const currentSky = map.getSky();
    if (skyEnabled) {
        if (!areStyleValuesEqual(currentSky, MAPLIBRE_SKY_STYLE)) {
            map.setSky(MAPLIBRE_SKY_STYLE);
        }
    } else if (currentSky) {
        setMapLibreSky(map, undefined);
    }

    return true;
};

const applyClassifiedBuildingsLayerState = (
    map: MapLibreMap,
    layerData: ClassifiedBuildingsLayerData,
    is3d: boolean,
): boolean => {
    if (!map.isStyleLoaded()) {
        return false;
    }

    const source = map.getSource(CLASSIFIED_BUILDINGS_SOURCE_ID);
    if (isGeoJsonSourceLike(source)) {
        if (source.__ihlDataSignature !== layerData.signature) {
            source.setData(layerData.data);
            source.__ihlDataSignature = layerData.signature;
        }
    } else if (!source) {
        map.addSource(CLASSIFIED_BUILDINGS_SOURCE_ID, {
            type: 'geojson',
            data: layerData.data,
        });
        const addedSource = map.getSource(CLASSIFIED_BUILDINGS_SOURCE_ID);
        if (isGeoJsonSourceLike(addedSource)) {
            addedSource.__ihlDataSignature = layerData.signature;
        }
    }

    const beforeLayerId = getFirstSymbolLayerId(map);
    if (!map.getLayer(CLASSIFIED_BUILDINGS_FILL_LAYER_ID)) {
        map.addLayer(createClassifiedBuildingsFillLayer(is3d), beforeLayerId);
    }

    if (is3d && !map.getLayer(CLASSIFIED_BUILDINGS_EXTRUSION_LAYER_ID)) {
        map.addLayer(CLASSIFIED_BUILDINGS_EXTRUSION_LAYER, beforeLayerId);
    }

    syncClassifiedBuildingsLayerStyles(map, is3d);
    return true;
};

interface CallbackRefs {
    onCameraMove: SharedMapViewportProps['onCameraMove'];
    onCameraChange: SharedMapViewportProps['onCameraChange'];
    onBoundsChange: SharedMapViewportProps['onBoundsChange'];
    onPointerMove: SharedMapViewportProps['onPointerMove'];
    onWorldPointerMove: SharedMapViewportProps['onWorldPointerMove'];
    onWorldPointerDown: SharedMapViewportProps['onWorldPointerDown'];
    onWorldPointerUp: SharedMapViewportProps['onWorldPointerUp'];
    onWorldClick: SharedMapViewportProps['onWorldClick'];
    onWorldContextMenu: SharedMapViewportProps['onWorldContextMenu'];
    onEngineReady: SharedMapViewportProps['onEngineReady'];
    onNavigateSlide: SharedMapViewportProps['onNavigateSlide'];
    isPresenting: SharedMapViewportProps['isPresenting'];
}

const MapLibreMapViewport: React.FC<SharedMapViewportProps> = ({
    engineId = 'maplibre',
    tileUrl,
    labelTileUrl,
    styleUrl,
    backgroundColor,
    mapFilter,
    showTiles,
    showMapLabels = true,
    mapTerrainEnabled = false,
    mapTerrainDemProvider = 'MAPTERHORN',
    mapBuildingsEnabled = false,
    classifiedBuildings = [],
    mapGlobeEnabled = false,
    mapSkyEnabled = false,
    mapMaritimeZones = EMPTY_MARITIME_ZONES,
    mapTheme,
    initialView,
    forcedView,
    onCameraMove,
    onCameraChange,
    onBoundsChange,
    onNavigateSlide,
    onPointerMove,
    onWorldPointerMove,
    onWorldPointerDown,
    onWorldPointerUp,
    onWorldClick,
    onWorldContextMenu,
    isPresenting,
    onEngineReady,
}) => {
    const rootRef = useRef<HTMLDivElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapLibreMapRef = useRef<MapLibreMap | null>(null);
    const adapterRef = useRef<ReturnType<typeof createMapLibreMapEngineAdapter> | null>(null);
    const is3d = engineId === 'maplibre-3d';
    const adapterEngineId = engineId === 'blank'
        ? 'blank'
        : is3d
            ? 'maplibre-3d'
            : 'maplibre';
    const cameraRef = useRef<CameraState>(resolveInitialMapLibreCamera(is3d, forcedView, initialView));
    const forcedViewRef = useRef(forcedView);
    const terrainEnabledRef = useRef(is3d && mapTerrainEnabled);
    const terrainDemProviderRef = useRef<TerrainDemProvider>(mapTerrainDemProvider);
    const terrainSourceRefreshPendingRef = useRef(false);
    const buildingsEnabledRef = useRef(is3d && mapBuildingsEnabled);
    const classifiedBuildingsLayerDataRef = useRef(createClassifiedBuildingsLayerData(classifiedBuildings));
    const showMapLabelsRef = useRef(showMapLabels);
    const globeEnabledRef = useRef(is3d && mapGlobeEnabled);
    const skyEnabledRef = useRef(is3d && mapSkyEnabled);
    const maritimeZonesRef = useRef<readonly MaritimeZoneKey[]>(mapMaritimeZones);
    const mapThemeRef = useRef<MapTheme>(mapTheme);
    const interactionCaptureRef = useRef(false);
    const suppressClickRef = useRef(false);
    const callbacksRef = useRef<CallbackRefs>({
        onCameraMove,
        onCameraChange,
        onBoundsChange,
        onPointerMove,
        onWorldPointerMove,
        onWorldPointerDown,
        onWorldPointerUp,
        onWorldClick,
        onWorldContextMenu,
        onEngineReady,
        onNavigateSlide,
        isPresenting,
    });

    const mapStyle = useMemo<string | StyleSpecification>(() => {
        if (is3d && showTiles && styleUrl) {
            return styleUrl;
        }

        if (is3d) {
            return createMapLibreTerrainStyle({
                tileUrl,
                labelTileUrl,
                backgroundColor,
                showTiles,
                terrainEnabled: false,
            });
        }

        return showTiles && styleUrl
            ? styleUrl
            : createMapLibreBlankStyle({
                tileUrl,
                labelTileUrl,
                backgroundColor,
                showTiles,
            });
    }, [backgroundColor, is3d, labelTileUrl, showTiles, styleUrl, tileUrl]);
    const styleRef = useRef(mapStyle);

    useEffect(() => {
        forcedViewRef.current = forcedView;
    }, [forcedView]);

    useEffect(() => {
        styleRef.current = mapStyle;
    }, [mapStyle]);

    useEffect(() => {
        classifiedBuildingsLayerDataRef.current = createClassifiedBuildingsLayerData(classifiedBuildings);
        const map = mapLibreMapRef.current;
        if (!map) {
            return;
        }

        applyClassifiedBuildingsLayerState(map, classifiedBuildingsLayerDataRef.current, is3d);
    }, [classifiedBuildings, is3d]);

    useEffect(() => {
        showMapLabelsRef.current = showMapLabels;
        const map = mapLibreMapRef.current;
        if (!map || !map.isStyleLoaded()) {
            return;
        }

        applyMapLabelVisibility(map, showMapLabelsRef.current);
    }, [showMapLabels]);

    useEffect(() => {
        terrainEnabledRef.current = is3d && mapTerrainEnabled;
        const map = mapLibreMapRef.current;
        if (!map || !is3d) {
            return;
        }

        applyMapLibre3dLayerState(map, terrainEnabledRef.current, buildingsEnabledRef.current, terrainDemProviderRef.current);
    }, [is3d, mapTerrainEnabled]);

    useEffect(() => {
        const providerChanged = terrainDemProviderRef.current !== mapTerrainDemProvider;
        terrainDemProviderRef.current = mapTerrainDemProvider;

        const map = mapLibreMapRef.current;
        if (!map || !is3d || !providerChanged) {
            return;
        }

        terrainSourceRefreshPendingRef.current = true;
        if (removeTerrainEnhancements(map)) {
            terrainSourceRefreshPendingRef.current = false;
        }
        applyMapLibre3dLayerState(map, terrainEnabledRef.current, buildingsEnabledRef.current, terrainDemProviderRef.current);
    }, [is3d, mapTerrainDemProvider]);

    useEffect(() => {
        buildingsEnabledRef.current = is3d && mapBuildingsEnabled;
        const map = mapLibreMapRef.current;
        if (!map || !is3d) {
            return;
        }

        applyMapLibre3dLayerState(map, terrainEnabledRef.current, buildingsEnabledRef.current, terrainDemProviderRef.current);
    }, [is3d, mapBuildingsEnabled]);

    useEffect(() => {
        globeEnabledRef.current = is3d && mapGlobeEnabled;
        const map = mapLibreMapRef.current;
        if (!map || !is3d) {
            return;
        }

        applyMapLibreAtmosphereState(map, globeEnabledRef.current, skyEnabledRef.current);
    }, [is3d, mapGlobeEnabled]);

    useEffect(() => {
        maritimeZonesRef.current = mapMaritimeZones;
        mapThemeRef.current = mapTheme;
        const map = mapLibreMapRef.current;
        if (!map) {
            return;
        }

        applyMaritimeZones(map, mapMaritimeZones, mapTheme);
    }, [mapMaritimeZones, mapTheme]);

    useEffect(() => {
        skyEnabledRef.current = is3d && mapSkyEnabled;
        const map = mapLibreMapRef.current;
        if (!map || !is3d) {
            return;
        }

        applyMapLibreAtmosphereState(map, globeEnabledRef.current, skyEnabledRef.current);
    }, [is3d, mapSkyEnabled]);

    useEffect(() => {
        callbacksRef.current = {
            onCameraMove,
            onCameraChange,
            onBoundsChange,
            onPointerMove,
            onWorldPointerMove,
            onWorldPointerDown,
            onWorldPointerUp,
            onWorldClick,
            onWorldContextMenu,
            onEngineReady,
            onNavigateSlide,
            isPresenting,
        };
    }, [
        isPresenting,
        onBoundsChange,
        onCameraChange,
        onCameraMove,
        onEngineReady,
        onNavigateSlide,
        onPointerMove,
        onWorldClick,
        onWorldContextMenu,
        onWorldPointerDown,
        onWorldPointerMove,
        onWorldPointerUp,
    ]);

    useEffect(() => {
        let disposed = false;
        let cleanup: (() => void) | undefined;

        void (async () => {
            const maplibregl = await import('maplibre-gl');
            if (disposed || !containerRef.current) {
                return;
            }

            const map = new maplibregl.Map({
                container: containerRef.current,
                style: styleRef.current,
                center: [cameraRef.current.center.lng, cameraRef.current.center.lat],
                zoom: cameraRef.current.zoom,
                bearing: cameraRef.current.bearing ?? 0,
                pitch: cameraRef.current.pitch ?? 0,
                attributionControl: { compact: true },
                keyboard: false,
                maxPitch: is3d ? MAX_3D_PITCH : MAX_2D_PITCH,
                dragRotate: true,
                touchPitch: is3d,
            });

            mapLibreMapRef.current = map;

            const adapter = createMapLibreMapEngineAdapter({
                engineId: adapterEngineId,
                getMap: () => mapLibreMapRef.current,
                getContainerRect: () => rootRef.current?.getBoundingClientRect() ?? null,
                getCamera: () => cameraRef.current,
                setCamera: (nextCamera, options) => {
                    const nextBearing = nextCamera.bearing ?? 0;
                    const nextPitch = nextCamera.pitch ?? 0;
                    // Offline there may be no map style, and MapLibre then never runs the animation.
                    const canAnimate = options?.animate !== false && Boolean(map.getStyle());

                    map.easeTo({
                        center: [nextCamera.center.lng, nextCamera.center.lat],
                        zoom: nextCamera.zoom,
                        bearing: nextBearing,
                        pitch: nextPitch,
                        duration: canAnimate ? options?.durationMs ?? 180 : 0,
                        essential: true,
                    });
                },
            });

            adapterRef.current = adapter;
            callbacksRef.current.onEngineReady?.(adapter, map);
            applyClassifiedBuildingsLayerState(map, classifiedBuildingsLayerDataRef.current, is3d);

            const applyInteractionMode = () => {
                if (forcedViewRef.current || interactionCaptureRef.current) {
                    map.dragPan.disable();
                    map.scrollZoom.disable();
                    map.boxZoom.disable();
                    map.doubleClickZoom.disable();
                    map.touchZoomRotate.disable();
                    return;
                }

                map.dragPan.enable();
                map.scrollZoom.enable();
                map.boxZoom.enable();
                map.doubleClickZoom.enable();
                map.touchZoomRotate.enable();
            };

            let cameraFrame: number | null = null;
            let settleTimer: number | null = null;
            let settleMs = CAMERA_SETTLE_MS;
            let lastEmittedCamera: CameraState | null = null;
            let lastRenderedCamera: CameraState | null = null;
            let lastCameraMoveSyncAt = 0;
            let cameraRenderSyncQueued = false;
            let cameraSyncDisposed = false;

            const readCameraState = (): CameraState => {
                const center = map.getCenter();
                return {
                    center: { lat: center.lat, lng: center.lng },
                    zoom: map.getZoom(),
                    bearing: map.getBearing(),
                    pitch: map.getPitch(),
                };
            };

            // Drives the React overlay (units, arrows, zones) so it re-anchors with the
            // transform MapLibre will paint this frame. Must run on every move event;
            // any throttling here makes overlay items visibly swim against the basemap.
            const emitCameraRenderSync = () => {
                const nextCamera = readCameraState();
                cameraRef.current = nextCamera;
                if (!lastRenderedCamera || !areCameraStatesEqual(lastRenderedCamera, nextCamera)) {
                    lastRenderedCamera = nextCamera;
                    callbacksRef.current.onCameraChange?.(nextCamera);
                }
            };

            // Microtask (not rAF) so the overlay commits before this frame's paint;
            // a rAF callback would land one frame behind the canvas.
            const scheduleCameraRenderSync = () => {
                if (cameraRenderSyncQueued) {
                    return;
                }

                cameraRenderSyncQueued = true;
                queueMicrotask(() => {
                    cameraRenderSyncQueued = false;
                    if (cameraSyncDisposed) {
                        return;
                    }
                    emitCameraRenderSync();
                });
            };

            const syncCameraState = (options: { includeBounds?: boolean } = {}) => {
                emitCameraRenderSync();
                const nextCamera = cameraRef.current;
                if (!lastEmittedCamera || !areCameraStatesEqual(lastEmittedCamera, nextCamera)) {
                    lastEmittedCamera = nextCamera;
                    callbacksRef.current.onCameraMove?.(nextCamera.center, nextCamera.zoom, nextCamera);
                }
                if (options.includeBounds !== false) {
                    callbacksRef.current.onBoundsChange?.(adapter.getViewportBounds());
                }
            };

            // onCameraMove can fan out to the network (presenter camera broadcast),
            // so it stays on the throttled cadence while onCameraChange runs per frame.
            const scheduleCameraStateSync = () => {
                const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
                if (cameraFrame !== null) {
                    return;
                }

                if (now - lastCameraMoveSyncAt < CAMERA_MOVE_SYNC_INTERVAL_MS) {
                    return;
                }

                cameraFrame = window.requestAnimationFrame(() => {
                    cameraFrame = null;
                    lastCameraMoveSyncAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
                    syncCameraState({ includeBounds: false });
                });
            };

            const flushCameraStateSync = () => {
                if (cameraFrame !== null) {
                    window.cancelAnimationFrame(cameraFrame);
                    cameraFrame = null;
                }
                lastCameraMoveSyncAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
                syncCameraState({ includeBounds: true });
            };

            // Every step of a mouse wheel or a held key ends a movement of its own, and
            // the end of a movement redraws the overlay and the panels. Wait for the last one.
            const scheduleSettledSync = () => {
                if (settleTimer !== null) window.clearTimeout(settleTimer);
                settleTimer = window.setTimeout(() => {
                    settleTimer = null;
                    // A movement that has started since then reports its own end.
                    if (map.isMoving()) return;
                    const startedAt = performance.now();
                    flushCameraStateSync();
                    // The timer after the next frame has waited for the painting as well.
                    window.requestAnimationFrame(() => window.setTimeout(() => {
                        settleMs = clamp((performance.now() - startedAt) * 2, CAMERA_SETTLE_MS, CAMERA_MAX_SETTLE_MS);
                    }, 0));
                }, settleMs);
            };

            const handleMapMove = () => {
                scheduleCameraRenderSync();
                scheduleCameraStateSync();
            };

            const handleStyleData = () => {
                if (map.isStyleLoaded()) {
                    patchOpenFreeMapStyle3dBuildings(map);
                    applyMapLabelVisibility(map, showMapLabelsRef.current);
                    applyClassifiedBuildingsLayerState(map, classifiedBuildingsLayerDataRef.current, is3d);
                    applyMaritimeZones(map, maritimeZonesRef.current, mapThemeRef.current);
                }
                if (is3d) {
                    applyMapLibreAtmosphereState(map, globeEnabledRef.current, skyEnabledRef.current);
                    if (terrainSourceRefreshPendingRef.current && removeTerrainEnhancements(map)) {
                        terrainSourceRefreshPendingRef.current = false;
                    }
                    applyMapLibre3dLayerState(map, terrainEnabledRef.current, buildingsEnabledRef.current, terrainDemProviderRef.current);
                }
            };

            const handleStyleImageMissing = (event: MapStyleImageMissingEvent) => {
                if (event.id && !map.hasImage(event.id)) {
                    map.addImage(event.id, createTransparentStyleImage());
                }
            };

            const buildWorldPointerDetail = (event: MapMouseEvent | MapTouchEvent): WorldPointerDetail => ({
                localX: event.point.x,
                localY: event.point.y,
                originalEvent: event.originalEvent,
            });

            const emitWorldPointerMove = (position: Position | null, detail?: WorldPointerDetail) => {
                if (callbacksRef.current.isPresenting && callbacksRef.current.onPointerMove) {
                    callbacksRef.current.onPointerMove(position);
                }

                callbacksRef.current.onWorldPointerMove?.(position, detail);
            };

            const handleMove = (event: MapMouseEvent) => {
                emitWorldPointerMove(
                    toPosition(event.lngLat),
                    buildWorldPointerDetail(event),
                );
            };

            const handleMouseDown = (event: MapMouseEvent) => {
                suppressClickRef.current = false;
                const shouldCapture = callbacksRef.current.onWorldPointerDown?.(
                    toPosition(event.lngLat),
                    buildWorldPointerDetail(event),
                ) === true;

                if (shouldCapture) {
                    interactionCaptureRef.current = true;
                    suppressClickRef.current = true;
                    applyInteractionMode();
                }
            };

            const handleMouseUp = (event: MapMouseEvent) => {
                callbacksRef.current.onWorldPointerUp?.(
                    toPosition(event.lngLat),
                    buildWorldPointerDetail(event),
                );
                if (interactionCaptureRef.current) {
                    interactionCaptureRef.current = false;
                    applyInteractionMode();
                }
            };

            const handleTouchStart = (event: MapTouchEvent) => {
                if (event.points.length !== 1) {
                    return;
                }

                suppressClickRef.current = false;
                const shouldCapture = callbacksRef.current.onWorldPointerDown?.(
                    toPosition(event.lngLat),
                    buildWorldPointerDetail(event),
                ) === true;

                if (shouldCapture) {
                    event.preventDefault();
                    interactionCaptureRef.current = true;
                    suppressClickRef.current = true;
                    applyInteractionMode();
                }
            };

            const handleTouchMove = (event: MapTouchEvent) => {
                if (event.points.length !== 1 && !interactionCaptureRef.current) {
                    return;
                }

                if (interactionCaptureRef.current) {
                    event.preventDefault();
                }

                emitWorldPointerMove(
                    toPosition(event.lngLat),
                    buildWorldPointerDetail(event),
                );
            };

            const handleTouchEnd = (event: MapTouchEvent) => {
                callbacksRef.current.onWorldPointerUp?.(
                    toPosition(event.lngLat),
                    buildWorldPointerDetail(event),
                );
                if (interactionCaptureRef.current) {
                    event.preventDefault();
                    interactionCaptureRef.current = false;
                    applyInteractionMode();
                }
            };

            const handleTouchCancel = (event: MapTouchEvent) => {
                emitWorldPointerMove(null);
                callbacksRef.current.onWorldPointerUp?.(null, buildWorldPointerDetail(event));
                if (interactionCaptureRef.current) {
                    event.preventDefault();
                    interactionCaptureRef.current = false;
                    applyInteractionMode();
                }
            };

            const handleClick = (event: MapMouseEvent) => {
                if (suppressClickRef.current) {
                    suppressClickRef.current = false;
                    return;
                }

                callbacksRef.current.onWorldClick?.(
                    toPosition(event.lngLat),
                    buildWorldPointerDetail(event),
                );
            };

            const handleContextMenu = (event: MapMouseEvent) => {
                event.preventDefault();
                callbacksRef.current.onWorldContextMenu?.(
                    toPosition(event.lngLat),
                    buildWorldPointerDetail(event),
                );
            };

            const handleMouseLeave = () => {
                emitWorldPointerMove(null);
                callbacksRef.current.onWorldPointerUp?.(null);
                if (interactionCaptureRef.current) {
                    interactionCaptureRef.current = false;
                    applyInteractionMode();
                }
            };

            let middleDragState: { x: number; y: number } | null = null;
            function endMiddleDrag() {
                if (!middleDragState) {
                    return;
                }

                middleDragState = null;
                map.getCanvas().style.cursor = '';
                window.removeEventListener('mousemove', handleMiddleDragMove);
                window.removeEventListener('mouseup', handleMiddleDragEnd);
            }

            function handleMiddleDragMove(event: MouseEvent) {
                if (!middleDragState) {
                    return;
                }

                event.preventDefault();
                const dx = event.clientX - middleDragState.x;
                const dy = event.clientY - middleDragState.y;
                middleDragState = { x: event.clientX, y: event.clientY };

                map.setBearing(normalizeBearing(map.getBearing() + (dx * MIDDLE_DRAG_ROTATION_DEGREES_PER_PIXEL)));
                if (is3d) {
                    map.setPitch(clamp(
                        map.getPitch() - (dy * MIDDLE_DRAG_PITCH_DEGREES_PER_PIXEL),
                        0,
                        MAX_3D_PITCH,
                    ));
                }
            }

            function handleMiddleDragEnd(event: MouseEvent) {
                if (event.button === 1 || !middleDragState) {
                    endMiddleDrag();
                }
            }

            const handleCanvasMouseDown = (event: MouseEvent) => {
                if (event.button !== 1 || forcedViewRef.current || interactionCaptureRef.current) {
                    return;
                }

                event.preventDefault();
                event.stopImmediatePropagation();
                middleDragState = { x: event.clientX, y: event.clientY };
                map.getCanvas().style.cursor = 'grabbing';
                window.addEventListener('mousemove', handleMiddleDragMove);
                window.addEventListener('mouseup', handleMiddleDragEnd);
            };

            const handleCanvasAuxClick = (event: MouseEvent) => {
                if (event.button !== 1) {
                    return;
                }

                event.preventDefault();
                event.stopImmediatePropagation();
            };

            const keyboardTarget = rootRef.current;
            const rootWheelTarget = rootRef.current;
            const handleRootWheel = (event: WheelEvent) => {
                if (!event.ctrlKey && !event.metaKey) {
                    return;
                }

                event.preventDefault();
                event.stopImmediatePropagation();

                if (forcedViewRef.current || interactionCaptureRef.current) {
                    return;
                }

                const zoomDelta = resolveWheelZoomDelta(event.deltaY);
                if (zoomDelta === null) {
                    return;
                }

                const camera = cameraRef.current;
                const minZoom = Math.max(MAP_WHEEL_MIN_ZOOM, map.getMinZoom());
                const maxZoom = Math.min(MAP_WHEEL_MAX_ZOOM, map.getMaxZoom());
                const nextCamera = {
                    ...camera,
                    zoom: clamp(camera.zoom + zoomDelta, minZoom, maxZoom),
                };

                cameraRef.current = nextCamera;
                adapter.setCamera(nextCamera, { animate: false });
            };
            const handleKeyDown = (event: KeyboardEvent) => {
                if (forcedViewRef.current) {
                    return;
                }

                const target = event.target as HTMLElement | null;
                if (!target || ['INPUT', 'TEXTAREA'].includes(target.tagName) || event.metaKey || event.ctrlKey || event.altKey) {
                    return;
                }

                const activeAdapter = adapterRef.current;
                if (!activeAdapter) {
                    return;
                }

                const step = event.shiftKey ? KEYBOARD_FAST_PAN_STEP_PIXELS : KEYBOARD_PAN_STEP_PIXELS;

                switch (event.key.toLowerCase()) {
                    case 'w':
                        event.preventDefault();
                        map.panBy([0, -step], { duration: KEYBOARD_CAMERA_DURATION_MS, essential: true });
                        break;
                    case 's':
                        event.preventDefault();
                        map.panBy([0, step], { duration: KEYBOARD_CAMERA_DURATION_MS, essential: true });
                        break;
                    case 'a':
                        event.preventDefault();
                        map.panBy([-step, 0], { duration: KEYBOARD_CAMERA_DURATION_MS, essential: true });
                        break;
                    case 'd':
                        event.preventDefault();
                        map.panBy([step, 0], { duration: KEYBOARD_CAMERA_DURATION_MS, essential: true });
                        break;
                    case 'q':
                        event.preventDefault();
                        map.rotateTo(normalizeBearing(map.getBearing() - KEYBOARD_ROTATION_STEP_DEGREES), {
                            duration: KEYBOARD_CAMERA_DURATION_MS,
                            essential: true,
                        });
                        break;
                    case 'e':
                        event.preventDefault();
                        map.rotateTo(normalizeBearing(map.getBearing() + KEYBOARD_ROTATION_STEP_DEGREES), {
                            duration: KEYBOARD_CAMERA_DURATION_MS,
                            essential: true,
                        });
                        break;
                    case 'arrowup':
                        event.preventDefault();
                        map.zoomTo(Math.min(map.getMaxZoom(), map.getZoom() + KEYBOARD_ZOOM_STEP), {
                            duration: KEYBOARD_CAMERA_DURATION_MS,
                            essential: true,
                        });
                        break;
                    case 'arrowdown':
                        event.preventDefault();
                        map.zoomTo(Math.max(map.getMinZoom(), map.getZoom() - KEYBOARD_ZOOM_STEP), {
                            duration: KEYBOARD_CAMERA_DURATION_MS,
                            essential: true,
                        });
                        break;
                    case 'arrowleft':
                        event.preventDefault();
                        callbacksRef.current.onNavigateSlide?.(-1);
                        break;
                    case 'arrowright':
                        event.preventDefault();
                        callbacksRef.current.onNavigateSlide?.(1);
                        break;
                    default:
                        break;
                }
            };

            map.on('load', flushCameraStateSync);
            map.on('load', handleStyleData);
            map.on('styledata', handleStyleData);
            map.on('styleimagemissing', handleStyleImageMissing);
            map.on('idle', handleStyleData);
            map.on('move', handleMapMove);
            map.on('moveend', scheduleSettledSync);
            map.on('mousemove', handleMove);
            map.on('mousedown', handleMouseDown);
            map.on('mouseup', handleMouseUp);
            map.on('touchstart', handleTouchStart);
            map.on('touchmove', handleTouchMove);
            map.on('touchend', handleTouchEnd);
            map.on('touchcancel', handleTouchCancel);
            map.on('click', handleClick);
            map.on('contextmenu', handleContextMenu);
            map.getCanvasContainer().addEventListener('mouseleave', handleMouseLeave);
            map.getCanvasContainer().addEventListener('mousedown', handleCanvasMouseDown, { capture: true });
            map.getCanvasContainer().addEventListener('auxclick', handleCanvasAuxClick, { capture: true });
            rootWheelTarget?.addEventListener('wheel', handleRootWheel, { passive: false, capture: true });
            keyboardTarget?.addEventListener('keydown', handleKeyDown);
            applyInteractionMode();

            cleanup = () => {
                endMiddleDrag();
                cameraSyncDisposed = true;
                if (settleTimer !== null) window.clearTimeout(settleTimer);
                if (cameraFrame !== null) {
                    window.cancelAnimationFrame(cameraFrame);
                    cameraFrame = null;
                }
                keyboardTarget?.removeEventListener('keydown', handleKeyDown);
                rootWheelTarget?.removeEventListener('wheel', handleRootWheel, { capture: true });
                map.getCanvasContainer().removeEventListener('auxclick', handleCanvasAuxClick, { capture: true });
                map.getCanvasContainer().removeEventListener('mousedown', handleCanvasMouseDown, { capture: true });
                map.getCanvasContainer().removeEventListener('mouseleave', handleMouseLeave);
                map.off('load', flushCameraStateSync);
                map.off('load', handleStyleData);
                map.off('styledata', handleStyleData);
                map.off('styleimagemissing', handleStyleImageMissing);
                map.off('idle', handleStyleData);
                map.off('move', handleMapMove);
                map.off('moveend', scheduleSettledSync);
                map.off('mousemove', handleMove);
                map.off('mousedown', handleMouseDown);
                map.off('mouseup', handleMouseUp);
                map.off('touchstart', handleTouchStart);
                map.off('touchmove', handleTouchMove);
                map.off('touchend', handleTouchEnd);
                map.off('touchcancel', handleTouchCancel);
                map.off('click', handleClick);
                map.off('contextmenu', handleContextMenu);
                callbacksRef.current.onEngineReady?.(null, null);
                adapterRef.current = null;
                map.remove();
                mapLibreMapRef.current = null;
            };
        })();

        return () => {
            disposed = true;
            cleanup?.();
        };
    }, [adapterEngineId, is3d]);

    useEffect(() => {
        const root = rootRef.current;
        if (!root || typeof ResizeObserver === 'undefined') {
            return undefined;
        }

        const observer = new ResizeObserver(() => {
            mapLibreMapRef.current?.resize?.();
        });
        observer.observe(root);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const map = mapLibreMapRef.current;
        if (!map) {
            return;
        }

        map.setStyle(mapStyle);
    }, [is3d, mapStyle]);

    useEffect(() => {
        const map = mapLibreMapRef.current;
        if (!map) {
            return;
        }

        const disableInputs = !!forcedView || interactionCaptureRef.current;
        if (disableInputs) {
            map.dragPan.disable();
            map.scrollZoom.disable();
            map.boxZoom.disable();
            map.doubleClickZoom.disable();
            map.touchZoomRotate.disable();
            return;
        }

        map.dragPan.enable();
        map.scrollZoom.enable();
        map.boxZoom.enable();
        map.doubleClickZoom.enable();
        map.touchZoomRotate.enable();
    }, [forcedView]);

    useEffect(() => {
        if (!forcedView) {
            return;
        }

        // The map may still be loading. It then starts with this view.
        cameraRef.current = forcedView;
        adapterRef.current?.setCamera(forcedView, { animate: false });
    }, [forcedView]);

    return (
        <div
            ref={rootRef}
            className="absolute inset-0 outline-none"
            tabIndex={0}
            style={{
                backgroundColor,
                filter: mapFilter,
            }}
            onClickCapture={(event) => {
                (event.currentTarget as HTMLDivElement).focus();
            }}
        >
            <div ref={containerRef} className="absolute inset-0 maplibre-engine-host" />
        </div>
    );
};

export default MapLibreMapViewport;
