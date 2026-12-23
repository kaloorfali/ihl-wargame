import React from 'react';
import { BoundingBox, CameraState, MapTheme, Position, TerrainDemProvider } from '../../types';
import { MapEngineAdapter, MapEngineId } from '../../services/map/contracts';
import { MaritimeZoneKey } from './maritimeZones';

export interface ClassifiedBuildingRenderItem {
    id: string;
    footprint: Position[];
    footprints?: Position[][];
    color: string;
    heightMeters?: number;
    baseMeters?: number;
    extrude: boolean;
}

export interface WorldPointerDetail {
    localX: number;
    localY: number;
    originalEvent: MouseEvent | TouchEvent;
}

export interface SharedMapViewportProps {
    engineId?: MapEngineId;
    tileUrl: string;
    labelTileUrl?: string;
    styleUrl?: string;
    backgroundColor: string;
    mapFilter: string;
    showTiles: boolean;
    showMapLabels?: boolean;
    mapTheme: MapTheme;
    mapTerrainEnabled?: boolean;
    mapTerrainDemProvider?: TerrainDemProvider;
    mapBuildingsEnabled?: boolean;
    classifiedBuildings?: ClassifiedBuildingRenderItem[];
    mapGlobeEnabled?: boolean;
    mapSkyEnabled?: boolean;
    mapMaritimeZones?: readonly MaritimeZoneKey[];
    onCameraMove?: (center: Position, zoom: number, camera?: CameraState) => void;
    onCameraChange?: (camera: CameraState) => void;
    onBoundsChange?: (bounds: BoundingBox) => void;
    initialView?: CameraState;
    forcedView?: CameraState;
    onNavigateSlide?: (direction: -1 | 1) => void;
    onPointerMove?: (position: { lat: number; lng: number } | null) => void;
    onWorldPointerMove?: (
        position: Position | null,
        detail?: WorldPointerDetail
    ) => void;
    onWorldPointerDown?: (
        position: Position,
        detail: WorldPointerDetail
    ) => boolean | void;
    onWorldPointerUp?: (
        position: Position | null,
        detail?: WorldPointerDetail
    ) => void;
    onWorldClick?: (
        position: Position,
        detail: WorldPointerDetail
    ) => void;
    onWorldContextMenu?: (
        position: Position,
        detail: WorldPointerDetail
    ) => void;
    isPresenting?: boolean;
    onEngineReady?: (adapter: MapEngineAdapter | null, nativeMap: unknown | null) => void;
    children?: React.ReactNode;
}
