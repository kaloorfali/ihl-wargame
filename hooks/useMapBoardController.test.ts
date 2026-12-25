// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
    INITIAL_STATE,
    MAP_TILE_LAYER_URL_SATELLITE,
    MAP_TILE_LAYER_URL_SATELLITE_LABELS,
    MAP_TILE_LAYER_URL_TERRAIN_NO_LABELS,
    migrateLegacyFactionDefinition,
} from '../constants';
import { TIME_OF_DAY_CONFIG } from '../config/map.config';
import { ToolMode, type MapBuildingClassification, type MapUnit } from '../types';
import { getSmartGridPosition } from '../utils/mapUtils';
import { normalizeSelectionGroups, setSingleSelection } from '../utils/selection';
import { useMapBoardController } from './useMapBoardController';
import type { MapBoardProps } from '../components/map/mapBoardTypes';

const unitDefinitions = [{
    id: 'infantry',
    label: 'Infantry',
    symbol: 'I',
    type: 'GROUND' as never,
    defaultLabel: 'INF',
}];

const factions = [
    migrateLegacyFactionDefinition({ id: 'BLUE', label: 'Blue', color: '#3b82f6' }),
    migrateLegacyFactionDefinition({ id: 'RED', label: 'Red', color: '#ef4444' }),
];

const createUnit = (id: string, faction: 'BLUE' | 'RED', position: { lat: number; lng: number }): MapUnit => ({
    id,
    faction,
    type: 'infantry',
    position,
});

const createBuilding = (
    id: string,
    color: string,
    centroid = { lat: 0.5, lng: 0.5 },
): MapBuildingClassification => ({
    id,
    footprint: [
        { lat: centroid.lat + 0.001, lng: centroid.lng - 0.001 },
        { lat: centroid.lat + 0.001, lng: centroid.lng + 0.001 },
        { lat: centroid.lat - 0.001, lng: centroid.lng + 0.001 },
        { lat: centroid.lat - 0.001, lng: centroid.lng - 0.001 },
    ],
    centroid,
    legalStatus: 'UNKNOWN',
    controlStatus: 'UNKNOWN',
    militaryUse: 'UNKNOWN',
    source: 'MANUAL',
    color,
    updatedAt: 1000,
});

const createProps = (overrides: Partial<MapBoardProps> = {}): MapBoardProps => ({
    state: INITIAL_STATE,
    toolMode: ToolMode.SELECT,
    onSetToolMode: vi.fn(),
    selectedFaction: 'BLUE',
    selectedUnitType: 'infantry',
    unitDefinitions,
    factions,
    selection: null,
    onSelect: vi.fn(),
    onUpdateState: vi.fn(),
    symbolSize: 32,
    arrowThickness: 4,
    showLabels: true,
    showUnitLabels: false,
    setShowUnitLabels: vi.fn(),
    showStatus: false,
    showGrid: false,
    snapToGrid: false,
    gridType: 'RECT',
    gridSize: 1000,
    symbolStandard: 'MIL-STD-2525',
    colorMode: 'STANDARD',
    mapTheme: 'DARK',
    uiTheme: 'DARK',
    activeSiteCategories: [],
    ...overrides,
});

describe('useMapBoardController', () => {
    it('does not apply the night filter to the dark basemap', () => {
        const { result } = renderHook(() => useMapBoardController(createProps({
            state: {
                ...INITIAL_STATE,
                environment: {
                    ...INITIAL_STATE.environment,
                    time: '0600',
                },
            },
            mapTheme: 'DARK',
        })));

        expect(result.current.mapFilter).toBe('none');
    });

    it('keeps the night filter for non-dark basemaps', () => {
        const { result } = renderHook(() => useMapBoardController(createProps({
            state: {
                ...INITIAL_STATE,
                environment: {
                    ...INITIAL_STATE.environment,
                    time: '0600',
                },
            },
            mapTheme: 'LIGHT',
        })));

        expect(result.current.mapFilter).toBe(TIME_OF_DAY_CONFIG.nightFilter);
    });

    it('uses label-free and overlay map tiles from the map label setting', () => {
        const hiddenLabels = renderHook(() => useMapBoardController(createProps({
            mapTheme: 'TERRAIN',
            showMapLabels: false,
        })));
        expect(hiddenLabels.result.current.tileUrl).toBe(MAP_TILE_LAYER_URL_TERRAIN_NO_LABELS);
        expect(hiddenLabels.result.current.labelTileUrl).toBeUndefined();

        const satelliteLabels = renderHook(() => useMapBoardController(createProps({
            mapTheme: 'SATELLITE',
            showMapLabels: true,
        })));
        expect(satelliteLabels.result.current.tileUrl).toBe(MAP_TILE_LAYER_URL_SATELLITE);
        expect(satelliteLabels.result.current.labelTileUrl).toBe(MAP_TILE_LAYER_URL_SATELLITE_LABELS);
    });

    it('snaps single-unit dragging when snap to grid is enabled', () => {
        const unit = createUnit('u1', 'BLUE', { lat: 0, lng: 0 });
        const onUpdateState = vi.fn();
        const props = createProps({
            state: { ...INITIAL_STATE, units: [unit] },
            selection: setSingleSelection('UNIT', ['u1']),
            onUpdateState,
            snapToGrid: true,
        });
        const { result } = renderHook(() => useMapBoardController(props));
        const draggedTo = { lat: 0.0032, lng: 0.0048 };

        act(() => {
            result.current.handleUpdateUnitPosition('u1', draggedTo);
        });

        const nextState = onUpdateState.mock.calls[0][0];
        expect(nextState.units[0].position).toEqual(
            getSmartGridPosition(draggedTo, [unit], 'RECT', 1000)
        );
    });

    it('places additional units on the exact snapped grid point', () => {
        const existingUnit = createUnit('u1', 'BLUE', { lat: 0, lng: 0 });
        const onUpdateState = vi.fn();
        const props = createProps({
            state: { ...INITIAL_STATE, units: [existingUnit] },
            onUpdateState,
            snapToGrid: true,
        });
        const { result } = renderHook(() => useMapBoardController(props));
        const droppedPosition = { lat: 0.0008, lng: 0.0008 };

        act(() => {
            result.current.handleAddUnit(createUnit('u2', 'BLUE', droppedPosition));
        });

        const nextState = onUpdateState.mock.calls[0][0];
        const addedUnit = nextState.units.find((unit: MapUnit) => unit.id === 'u2');
        expect(addedUnit).toBeDefined();
        if (!addedUnit) {
            throw new Error('Expected the added unit to exist in the updated state.');
        }
        expect(addedUnit.position).toEqual(
            getSmartGridPosition(droppedPosition, nextState.units, 'RECT', 1000)
        );
        expect(addedUnit.position).toEqual(existingUnit.position);
    });

    it('updates an existing building classification with the same source feature instead of duplicating it', () => {
        const existingBuilding: MapBuildingClassification = {
            id: 'existing-building',
            footprint: [
                { lat: 1, lng: 1 },
                { lat: 1, lng: 2 },
                { lat: 0, lng: 2 },
                { lat: 0, lng: 1 },
            ],
            centroid: { lat: 0.5, lng: 1.5 },
            legalStatus: 'UNKNOWN',
            factionId: 'BLUE',
            controlStatus: 'CONTROLLED',
            militaryUse: 'UNKNOWN',
            source: 'OSM',
            sourceFeatureId: 'building-layer:123',
            updatedAt: 1000,
        };
        const onUpdateState = vi.fn();
        const props = createProps({
            state: {
                ...INITIAL_STATE,
                buildingClassifications: [existingBuilding],
            },
            onUpdateState,
        });
        const { result } = renderHook(() => useMapBoardController(props));

        act(() => {
            result.current.handleUpsertBuildingClassifications([{
                ...existingBuilding,
                id: 'new-building',
                factionId: 'RED',
                heightMeters: 30,
                updatedAt: 2000,
            }]);
        });

        const nextState = onUpdateState.mock.calls[0][0];
        expect(nextState.buildingClassifications).toHaveLength(1);
        expect(nextState.buildingClassifications[0]).toEqual(expect.objectContaining({
            id: 'existing-building',
            factionId: 'RED',
            heightMeters: 30,
            sourceFeatureId: 'building-layer:123',
        }));
    });

    it('replaces legacy weak-id building classifications when the new footprint-keyed feature is classified', () => {
        const legacyBuilding: MapBuildingClassification = {
            id: 'legacy-building',
            footprint: [
                { lat: 1, lng: 1 },
                { lat: 1, lng: 2 },
                { lat: 0, lng: 2 },
                { lat: 0, lng: 1 },
            ],
            centroid: { lat: 0.5, lng: 1.5 },
            legalStatus: 'UNKNOWN',
            factionId: 'BLUE',
            controlStatus: 'CONTROLLED',
            militaryUse: 'UNKNOWN',
            source: 'OSM',
            sourceFeatureId: 'building-3d:building:123',
            updatedAt: 1000,
        };
        const footprintKeyedBuilding: MapBuildingClassification = {
            ...legacyBuilding,
            id: 'new-building',
            factionId: 'RED',
            sourceFeatureId: 'building-3d:building:123:50.0000000,10.0000000|50.0000000,10.1000000|50.1000000,10.1000000',
        };
        const onUpdateState = vi.fn();
        const props = createProps({
            state: {
                ...INITIAL_STATE,
                buildingClassifications: [legacyBuilding],
            },
            onUpdateState,
        });
        const { result } = renderHook(() => useMapBoardController(props));

        act(() => {
            result.current.handleUpsertBuildingClassifications([footprintKeyedBuilding]);
        });

        const nextState = onUpdateState.mock.calls[0][0];
        expect(nextState.buildingClassifications).toHaveLength(1);
        expect(nextState.buildingClassifications[0]).toEqual(expect.objectContaining({
            id: 'legacy-building',
            factionId: 'RED',
            sourceFeatureId: footprintKeyedBuilding.sourceFeatureId,
        }));
    });

    it('keeps multi-unit dragging freeform even when snap to grid is enabled', () => {
        const unitA = createUnit('u1', 'BLUE', { lat: 1, lng: 1 });
        const unitB = createUnit('u2', 'BLUE', { lat: 2, lng: 2 });
        const onUpdateState = vi.fn();
        const props = createProps({
            state: { ...INITIAL_STATE, units: [unitA, unitB] },
            selection: setSingleSelection('UNIT', ['u1', 'u2']),
            onUpdateState,
            snapToGrid: true,
        });
        const { result } = renderHook(() => useMapBoardController(props));
        const draggedTo = { lat: 1.0032, lng: 1.0048 };

        act(() => {
            result.current.handleUpdateUnitPosition('u1', draggedTo);
        });

        const nextState = onUpdateState.mock.calls[0][0];
        expect(nextState.units[0].position).toEqual(draggedTo);
        expect(nextState.units[1].position).toEqual({
            lat: unitB.position.lat + (draggedTo.lat - unitA.position.lat),
            lng: unitB.position.lng + (draggedTo.lng - unitA.position.lng),
        });
    });

    it('creates a direct movement link with Alt-click', () => {
        const sourceUnit = createUnit('u1', 'BLUE', { lat: 0, lng: 0 });
        const targetUnit = createUnit('u2', 'RED', { lat: 1, lng: 1 });
        const onUpdateState = vi.fn();
        const props = createProps({
            state: { ...INITIAL_STATE, units: [sourceUnit, targetUnit] },
            selection: setSingleSelection('UNIT', ['u1']),
            onUpdateState,
        });
        const { result } = renderHook(() => useMapBoardController(props));

        act(() => {
            result.current.handleSceneItemClick('UNIT', 'u2', new MouseEvent('click', { altKey: true }));
        });

        const nextState = onUpdateState.mock.calls[0][0];
        expect(nextState.arrows).toHaveLength(1);
        expect(nextState.arrows[0]).toEqual(expect.objectContaining({
            arrowType: 'MOVEMENT',
            sourceUnitId: 'u1',
            targetUnitId: 'u2',
        }));
    });

    it('creates a direct attack link with Ctrl-click', () => {
        const sourceUnit = createUnit('u1', 'BLUE', { lat: 0, lng: 0 });
        const targetUnit = createUnit('u2', 'RED', { lat: 1, lng: 1 });
        const onUpdateState = vi.fn();
        const props = createProps({
            state: { ...INITIAL_STATE, units: [sourceUnit, targetUnit] },
            selection: setSingleSelection('UNIT', ['u1']),
            onUpdateState,
        });
        const { result } = renderHook(() => useMapBoardController(props));

        act(() => {
            result.current.handleSceneItemClick('UNIT', 'u2', new MouseEvent('click', { ctrlKey: true }));
        });

        const nextState = onUpdateState.mock.calls[0][0];
        expect(nextState.arrows).toHaveLength(1);
        expect(nextState.arrows[0]).toEqual(expect.objectContaining({
            arrowType: 'ATTACK',
            sourceUnitId: 'u1',
            targetUnitId: 'u2',
        }));
    });

    it('creates a direct attack link from a selected unit to a building with Ctrl-click', () => {
        const sourceUnit = createUnit('u1', 'BLUE', { lat: 0, lng: 0 });
        const targetBuilding = createBuilding('b1', '#ef4444', { lat: 1, lng: 1 });
        const onUpdateState = vi.fn();
        const props = createProps({
            state: { ...INITIAL_STATE, units: [sourceUnit], buildingClassifications: [targetBuilding] },
            selection: setSingleSelection('UNIT', ['u1']),
            onUpdateState,
        });
        const { result } = renderHook(() => useMapBoardController(props));

        act(() => {
            result.current.handleSceneItemClick('BUILDING', 'b1', new MouseEvent('click', { ctrlKey: true }));
        });

        const nextState = onUpdateState.mock.calls[0][0];
        expect(nextState.arrows).toHaveLength(1);
        expect(nextState.arrows[0]).toEqual(expect.objectContaining({
            arrowType: 'ATTACK',
            sourceUnitId: 'u1',
            targetBuildingId: 'b1',
            to: targetBuilding.centroid,
        }));
    });

    it('links a pending unit attack to a clicked building', () => {
        const sourceUnit = createUnit('u1', 'BLUE', { lat: 0, lng: 0 });
        const targetBuilding = createBuilding('b1', '#ef4444', { lat: 1, lng: 1 });
        const onUpdateState = vi.fn();
        const props = createProps({
            state: { ...INITIAL_STATE, units: [sourceUnit], buildingClassifications: [targetBuilding] },
            onUpdateState,
        });
        const { result } = renderHook(() => useMapBoardController(props));

        act(() => {
            result.current.handleEnterPendingLink('u1', 'ATTACK');
        });
        act(() => {
            result.current.handleSceneItemClick('BUILDING', 'b1', new MouseEvent('click'));
        });

        const nextState = onUpdateState.mock.calls[0][0];
        expect(nextState.arrows).toHaveLength(1);
        expect(nextState.arrows[0]).toEqual(expect.objectContaining({
            arrowType: 'ATTACK',
            sourceUnitId: 'u1',
            targetBuildingId: 'b1',
            to: targetBuilding.centroid,
        }));
    });

    it('uses Shift-click for additive selection instead of linking units', () => {
        const sourceUnit = createUnit('u1', 'BLUE', { lat: 0, lng: 0 });
        const targetUnit = createUnit('u2', 'RED', { lat: 1, lng: 1 });
        const onSelect = vi.fn();
        const onUpdateState = vi.fn();
        const props = createProps({
            state: { ...INITIAL_STATE, units: [sourceUnit, targetUnit] },
            selection: setSingleSelection('UNIT', ['u1']),
            onSelect,
            onUpdateState,
        });
        const { result } = renderHook(() => useMapBoardController(props));

        act(() => {
            result.current.handleSceneItemClick('UNIT', 'u2', new MouseEvent('click', { shiftKey: true }));
        });

        expect(onSelect).toHaveBeenCalledWith(setSingleSelection('UNIT', ['u1', 'u2']));
        expect(onUpdateState).not.toHaveBeenCalled();
    });

    it('allows additive mixed-type selection', () => {
        const sourceUnit = createUnit('u1', 'BLUE', { lat: 0, lng: 0 });
        const onSelect = vi.fn();
        const props = createProps({
            state: {
                ...INITIAL_STATE,
                units: [sourceUnit],
                annotations: [{ id: 'note-1', position: { lat: 1, lng: 1 }, text: 'Note' }],
            },
            selection: setSingleSelection('UNIT', ['u1']),
            onSelect,
        });
        const { result } = renderHook(() => useMapBoardController(props));

        act(() => {
            result.current.handleSceneItemClick('ANNOTATION', 'note-1', new MouseEvent('click', { shiftKey: true }));
        });

        expect(onSelect).toHaveBeenCalledWith(normalizeSelectionGroups({
            UNIT: ['u1'],
            ANNOTATION: ['note-1'],
        }));
    });

    it('adds same-color buildings to a shift selection', () => {
        const buildingA = createBuilding('building-a', '#ef4444', { lat: 1, lng: 1 });
        const buildingB = createBuilding('building-b', '#ef4444', { lat: 2, lng: 2 });
        const onSelect = vi.fn();
        const props = createProps({
            state: {
                ...INITIAL_STATE,
                buildingClassifications: [buildingA, buildingB],
            },
            selection: setSingleSelection('BUILDING', ['building-a']),
            onSelect,
        });
        const { result } = renderHook(() => useMapBoardController(props));

        act(() => {
            result.current.handleSceneItemClick('BUILDING', 'building-b', new MouseEvent('click', { shiftKey: true }));
        });

        expect(onSelect).toHaveBeenCalledWith(setSingleSelection('BUILDING', ['building-a', 'building-b']));
    });

    it('restarts building shift selection when the clicked building color differs', () => {
        const buildingA = createBuilding('building-a', '#ef4444', { lat: 1, lng: 1 });
        const buildingB = createBuilding('building-b', '#3b82f6', { lat: 2, lng: 2 });
        const onSelect = vi.fn();
        const props = createProps({
            state: {
                ...INITIAL_STATE,
                buildingClassifications: [buildingA, buildingB],
            },
            selection: setSingleSelection('BUILDING', ['building-a']),
            onSelect,
        });
        const { result } = renderHook(() => useMapBoardController(props));

        act(() => {
            result.current.handleSceneItemClick('BUILDING', 'building-b', new MouseEvent('click', { shiftKey: true }));
        });

        expect(onSelect).toHaveBeenCalledWith(setSingleSelection('BUILDING', ['building-b']));
    });

    it('opens the clipboard chooser for mixed selections', () => {
        const props = createProps({
            selection: normalizeSelectionGroups({
                UNIT: ['u1'],
                ANNOTATION: ['note-1'],
            }),
        });
        const { result } = renderHook(() => useMapBoardController(props));

        act(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', ctrlKey: true }));
        });

        expect(result.current.clipboardDialog).toEqual(expect.objectContaining({
            action: 'copy',
            selectedTypes: ['UNIT', 'ANNOTATION'],
        }));
    });

    it('copies and pastes selected units at the current map center', () => {
        const unit = createUnit('u1', 'BLUE', { lat: 1, lng: 2 });
        const onUpdateState = vi.fn();
        const onSelect = vi.fn();
        const props = createProps({
            state: { ...INITIAL_STATE, units: [unit] },
            selection: setSingleSelection('UNIT', ['u1']),
            onUpdateState,
            onSelect,
        });
        const { result } = renderHook(() => useMapBoardController(props));

        act(() => {
            result.current.handleCameraMove({ lat: 10, lng: 20 }, 6);
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', ctrlKey: true }));
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true }));
        });

        const nextState = onUpdateState.mock.calls[0][0];
        expect(nextState.units).toHaveLength(2);
        expect(nextState.units[1]).toEqual(expect.objectContaining({
            faction: 'BLUE',
            type: 'infantry',
            position: { lat: 10, lng: 20 },
        }));
        expect(onSelect).toHaveBeenCalledWith(setSingleSelection('UNIT', [nextState.units[1].id]));
    });

    it('stores full camera state while forwarding the public camera move callback', () => {
        const onCameraMove = vi.fn();
        const props = createProps({ onCameraMove });
        const { result } = renderHook(() => useMapBoardController(props));

        act(() => {
            result.current.handleCameraMove({ lat: 52, lng: 13 }, 8, {
                center: { lat: 52, lng: 13 },
                zoom: 8,
                bearing: 45,
                pitch: 60,
            });
        });

        expect(result.current.currentCamera).toEqual({
            center: { lat: 52, lng: 13 },
            zoom: 8,
            bearing: 45,
            pitch: 60,
        });
        expect(onCameraMove).toHaveBeenCalledWith({ lat: 52, lng: 13 }, 8, {
            center: { lat: 52, lng: 13 },
            zoom: 8,
            bearing: 45,
            pitch: 60,
        });
    });

    it('updates the local camera without forwarding the public camera move callback', () => {
        const onCameraMove = vi.fn();
        const props = createProps({ onCameraMove });
        const { result } = renderHook(() => useMapBoardController(props));

        act(() => {
            result.current.handleCameraChange({
                center: { lat: 52, lng: 13 },
                zoom: 8,
                bearing: 45,
                pitch: 60,
            });
        });

        expect(result.current.currentCamera).toEqual({
            center: { lat: 52, lng: 13 },
            zoom: 8,
            bearing: 45,
            pitch: 60,
        });
        expect(onCameraMove).not.toHaveBeenCalled();
    });

    it('ignores duplicate camera snapshots', () => {
        const onCameraMove = vi.fn();
        const props = createProps({ onCameraMove });
        const { result } = renderHook(() => useMapBoardController(props));
        const camera = {
            center: { lat: 52, lng: 13 },
            zoom: 8,
            bearing: 45,
            pitch: 60,
        };

        act(() => {
            result.current.handleCameraChange(camera);
            result.current.handleCameraChange({
                center: { lat: 52, lng: 13 },
                zoom: 8,
                bearing: 405,
                pitch: 60,
            });
        });

        expect(result.current.currentCamera).toEqual(camera);
    });

    it.each([
        ['in its own grid cell', { lat: 0.0005, lng: 0.0004 }, 1],
        ['on the unit itself', { lat: 0, lng: 0 }, 0],
    ])('does not save an arrow without length when the target is clicked %s', (_, clicked, arrowCount) => {
        const onUpdateState = vi.fn();
        const { result } = renderHook(() => useMapBoardController(createProps({
            state: { ...INITIAL_STATE, units: [createUnit('u1', 'BLUE', { lat: 0, lng: 0 })] },
            onUpdateState,
            snapToGrid: true,
        })));

        act(() => result.current.handleEnterPendingLink('u1', 'ATTACK'));
        act(() => result.current.handleCompletePendingLinkToLocation(clicked));

        expect(onUpdateState).toHaveBeenCalledTimes(arrowCount);
        if (arrowCount > 0) {
            expect(onUpdateState.mock.calls[0][0].arrows[0].to).toEqual(clicked);
        }
    });

    it('keeps units on the map when a group is moved over the 180th meridian', () => {
        const onUpdateState = vi.fn();
        const units = [
            createUnit('u1', 'BLUE', { lat: 0, lng: 179 }),
            createUnit('u2', 'BLUE', { lat: 0, lng: 179.5 }),
        ];
        const { result } = renderHook(() => useMapBoardController(createProps({
            state: { ...INITIAL_STATE, units },
            selection: setSingleSelection('UNIT', ['u1', 'u2']),
            onUpdateState,
        })));

        act(() => result.current.handleUpdateUnitPosition('u1', { lat: 0, lng: -179.5 }));

        const moved: MapUnit[] = onUpdateState.mock.calls[0][0].units;
        expect(moved.map((unit) => unit.position.lng)).toEqual([-179.5, -179]);
    });
});
