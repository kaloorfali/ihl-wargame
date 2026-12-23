import { useMemo } from 'react';
import { CameraState, GridSnapAnchor, Position, ScenarioState } from '../types';
import { MapEngineId } from '../services/map/contracts';
import { buildMapPlatformV2Runtime } from '../services/map/v2';

interface UseMapPlatformV2Options {
    state: ScenarioState;
    engineId: MapEngineId;
    gridType: 'RECT' | 'HEX';
    gridSize: number;
    gridSnapAnchor?: GridSnapAnchor;
    snapToGrid: boolean;
    camera?: CameraState | null;
    visibleUnitIds: string[];
    visibleArrowIds: string[];
}

const DEFAULT_CAMERA_CENTER: Position = { lat: 0, lng: 0 };

export function useMapPlatformV2(options: UseMapPlatformV2Options) {
    const camera = useMemo(() => {
        const fallbackCenter =
            options.state.units[0]?.position ??
            options.state.zones[0]?.position ??
            DEFAULT_CAMERA_CENTER;

        return options.camera ?? {
            center: fallbackCenter,
            zoom: 4,
        };
    }, [options.camera, options.state.units, options.state.zones]);

    const runtime = useMemo(() => {
        return buildMapPlatformV2Runtime({
            state: options.state,
            camera: {
                center: DEFAULT_CAMERA_CENTER,
                zoom: 4,
            },
            grid: {
                type: options.gridType,
                sizeMeters: options.gridSize,
                snapEnabled: options.snapToGrid,
                snapAnchor: options.gridSnapAnchor,
            },
            engineId: options.engineId,
            visibleUnitIds: options.visibleUnitIds,
            visibleArrowIds: options.visibleArrowIds,
        });
    }, [
        options.engineId,
        options.gridSize,
        options.gridSnapAnchor,
        options.gridType,
        options.snapToGrid,
        options.state,
        options.visibleArrowIds,
        options.visibleUnitIds,
    ]);

    return useMemo(() => ({
        ...runtime,
        document: {
            ...runtime.document,
            camera,
        },
    }), [camera, runtime]);
}
