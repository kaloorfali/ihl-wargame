// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToolMode, type Position, type UnitDefinition } from '../types';
import { useMapEngineOverlayInteractionsController } from './useMapEngineOverlayInteractionsController';
import type { MapEngineAdapter, MapEngineId } from '../services/map/contracts';
import type { MapInteractionsProps } from '../components/map/mapInteractionsTypes';
import type { WorldPointerDetail } from '../components/map/mapViewportTypes';
import { getSmartGridPosition } from '../utils/mapUtils';
import { TEMPORARY_MARK_LIFETIME_MS } from '../utils/temporaryMarks';

const unitDefinitions: UnitDefinition[] = [{
    id: 'infantry',
    label: 'Infantry',
    symbol: 'I',
    type: 'GROUND' as never,
    defaultLabel: 'INF',
}];

function createDetail(overrides: Partial<MouseEvent> = {}, coords?: { x: number; y: number }): WorldPointerDetail {
    const event = new MouseEvent('click', {
        clientX: coords?.x ?? 0,
        clientY: coords?.y ?? 0,
        shiftKey: overrides.shiftKey,
        ctrlKey: overrides.ctrlKey,
        altKey: overrides.altKey,
        metaKey: overrides.metaKey,
    });
    return {
        localX: coords?.x ?? 0,
        localY: coords?.y ?? 0,
        originalEvent: event,
    };
}

function createTouchDetail(coords: { x: number; y: number }): WorldPointerDetail {
    const touch = { clientX: coords.x, clientY: coords.y } as Touch;
    const touchList = { item: (index: number) => (index === 0 ? touch : null), length: 1 } as TouchList;
    return {
        localX: coords.x,
        localY: coords.y,
        originalEvent: { changedTouches: touchList, touches: touchList } as TouchEvent,
    };
}

function createAdapter(id: Extract<MapEngineId, 'maplibre' | 'maplibre-3d'> = 'maplibre'): MapEngineAdapter {
    return {
        id,
        project: (point) => ({ x: point.lng, y: point.lat }),
        unproject: (point) => ({ lat: point.y, lng: point.x }),
        screenToWorld: () => null,
        worldToScreen: (point) => ({ x: point.lng, y: point.lat }),
        getCamera: () => ({ center: { lat: 0, lng: 0 }, zoom: 4 }),
        setCamera: vi.fn(),
        getViewportBounds: () => ({ north: 20, south: -20, east: 20, west: -20 }),
        distance: () => 1000,
    };
}

function createProps(overrides: Partial<MapInteractionsProps> = {}): MapInteractionsProps {
    return {
        toolMode: ToolMode.SELECT,
        onSetToolMode: vi.fn(),
        selectedFaction: 'BLUE',
        selectedUnitType: 'infantry',
        unitDefinitions,
        factions: [],
        units: [],
        selection: null,
        onAddUnit: vi.fn(),
        onAddArrow: vi.fn(),
        onAddRuler: vi.fn(),
        onAddZone: vi.fn(),
        onAddDrawing: vi.fn(),
        onAddAnnotation: vi.fn(),
        onUpdateTempShapes: vi.fn(),
        tempShapes: [],
        onClearSelection: vi.fn(),
        onSetSelectionIds: vi.fn(),
        snapToGrid: false,
        gridType: 'RECT',
        gridSize: 1000,
        symbolSize: 32,
        arrowThickness: 4,
        showLabels: true,
        showUnitLabels: false,
        showStatus: false,
        onCloseContextMenu: vi.fn(),
        isContextMenuOpen: false,
        symbolStandard: 'MIL-STD-2525',
        onMapRightClick: vi.fn(),
        setShowUnitLabels: vi.fn(),
        colorMode: 'STANDARD',
        mapTheme: 'DARK',
        ...overrides,
    };
}

describe('useMapEngineOverlayInteractionsController', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it.each(['maplibre', 'maplibre-3d'] as const)('places units with the %s overlay click flow', (engineId) => {
        const props = createProps({ toolMode: ToolMode.PLACE_UNIT });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(createAdapter(engineId), props));

        act(() => {
            result.current.handleClick({ lat: 10, lng: 20 }, createDetail());
        });

        expect(props.onAddUnit).toHaveBeenCalledWith(expect.objectContaining({
            faction: 'BLUE',
            type: 'infantry',
            position: { lat: 10, lng: 20 },
            label: 'INF',
        }));
        expect(props.setShowUnitLabels).toHaveBeenCalledWith(true);
    });

    it('ignores placement when the selected unit type is not in the library', () => {
        const props = createProps({
            toolMode: ToolMode.PLACE_UNIT,
            selectedUnitType: 'missing',
        });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(createAdapter(), props));

        act(() => {
            result.current.handleClick({ lat: 10, lng: 20 }, createDetail());
        });

        expect(props.onAddUnit).not.toHaveBeenCalled();
    });

    it("places a unit that is only in the faction's own library", () => {
        const props = createProps({
            toolMode: ToolMode.PLACE_UNIT,
            selectedUnitType: 'own-tank',
            factions: [{
                id: 'BLUE',
                label: 'Blue',
                color: '#3b82f6',
                unitLibrary: { categories: [], units: [{ id: 'own-tank', label: 'Own tank', symbol: 'T', type: 'LAND' }] },
            }],
        });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(createAdapter(), props));

        act(() => {
            result.current.handleClick({ lat: 10, lng: 20 }, createDetail());
        });

        expect(props.onAddUnit).toHaveBeenCalledWith(expect.objectContaining({ faction: 'BLUE', type: 'own-tank' }));
    });

    it('snaps unit placement when snap to grid is enabled', () => {
        const props = createProps({
            toolMode: ToolMode.PLACE_UNIT,
            snapToGrid: true,
        });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(createAdapter(), props));
        const clickedPosition = { lat: 0.0032, lng: 0.0048 };

        act(() => {
            result.current.handleClick(clickedPosition, createDetail());
        });

        expect(props.onAddUnit).toHaveBeenCalledWith(expect.objectContaining({
            position: getSmartGridPosition(clickedPosition, [], 'RECT', 1000),
        }));
    });

    it('captures shift-drag box selection without relying on native map context', () => {
        const inside: Position = { lat: 5, lng: 5 };
        const outside: Position = { lat: 30, lng: 30 };
        const props = createProps({
            toolMode: ToolMode.SELECT,
            units: [
                { id: 'inside', faction: 'BLUE', type: 'infantry', position: inside },
                { id: 'outside', faction: 'BLUE', type: 'infantry', position: outside },
            ] as MapInteractionsProps['units'],
        });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(createAdapter(), props));

        let captured = false;
        act(() => {
            captured = result.current.handlePointerDown(
                { lat: 0, lng: 0 },
                createDetail({ shiftKey: true }, { x: 0, y: 0 }),
            );
            result.current.handlePointerMove({ lat: 10, lng: 10 });
            result.current.handlePointerUp(
                { lat: 10, lng: 10 },
                createDetail({ shiftKey: true }, { x: 20, y: 20 }),
            );
        });

        expect(captured).toBe(true);
        expect(props.onSetSelectionIds).toHaveBeenCalledWith('UNIT', ['inside']);
    });

    it('does not track idle select pointer movement as overlay preview state', () => {
        const props = createProps({
            toolMode: ToolMode.SELECT,
            snapToGrid: true,
        });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(createAdapter(), props));

        act(() => {
            result.current.handlePointerMove({ lat: 0.0032, lng: 0.0048 });
        });

        expect(result.current.previewState.mousePos).toBeNull();
    });

    it('tracks pointer preview only for tools that need hover feedback', async () => {
        const props = createProps({ toolMode: ToolMode.PLACE_UNIT });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(createAdapter(), props));

        act(() => {
            result.current.handlePointerMove({ lat: 10, lng: 20 });
        });

        await waitFor(() => {
            expect(result.current.previewState.mousePos).toEqual({ lat: 10, lng: 20 });
        });
    });

    it('coalesces pointer previews to the latest position in one animation frame', () => {
        const frames: FrameRequestCallback[] = [];
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
            frames.push(callback);
            return frames.length;
        });
        vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
        const props = createProps({ toolMode: ToolMode.PLACE_UNIT });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(createAdapter(), props));

        act(() => {
            result.current.handlePointerMove({ lat: 1, lng: 1 });
            result.current.handlePointerMove({ lat: 2, lng: 2 });
            result.current.handlePointerMove({ lat: 3, lng: 3 });
        });

        expect(frames).toHaveLength(1);
        expect(result.current.previewState.mousePos).toBeNull();

        act(() => {
            frames[0](0);
        });

        expect(result.current.previewState.mousePos).toEqual({ lat: 3, lng: 3 });
    });

    it('classifies a clicked rendered building through the upsert flow', () => {
        const onUpsertBuildingClassifications = vi.fn();
        const adapter = {
            ...createAdapter(),
            queryRenderedBuildingAtScreenPoint: vi.fn(() => ({
                sourceFeatureId: 'building-layer:123',
                footprint: [
                    { lat: 1, lng: 1 },
                    { lat: 1, lng: 2 },
                    { lat: 0, lng: 2 },
                    { lat: 0, lng: 1 },
                ],
                heightMeters: 24,
                baseMeters: 3,
            })),
        };
        const props = createProps({
            toolMode: ToolMode.CLASSIFY_BUILDING,
            onUpsertBuildingClassifications,
        });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(adapter, props));

        let captured = false;
        act(() => {
            captured = result.current.handlePointerDown(
                { lat: 0.5, lng: 1.5 },
                createDetail({}, { x: 100, y: 200 }),
            );
            result.current.handlePointerUp(
                { lat: 0.5, lng: 1.5 },
                createDetail({}, { x: 100, y: 200 }),
            );
        });

        expect(captured).toBe(true);
        expect(adapter.queryRenderedBuildingAtScreenPoint).toHaveBeenCalledWith(100, 200);
        expect(onUpsertBuildingClassifications).toHaveBeenCalledWith([
            expect.objectContaining({
                source: 'OSM',
                sourceFeatureId: 'building-layer:123',
                factionId: 'BLUE',
                heightMeters: 24,
                baseMeters: 3,
            }),
        ]);
    });

    it('uses a larger rendered-building hit target for touch classification taps', () => {
        const onUpsertBuildingClassifications = vi.fn();
        const adapter = {
            ...createAdapter(),
            queryRenderedBuildingAtScreenPoint: vi.fn(() => ({
                sourceFeatureId: 'building-layer:touch',
                footprint: [
                    { lat: 1, lng: 1 },
                    { lat: 1, lng: 2 },
                    { lat: 0, lng: 2 },
                    { lat: 0, lng: 1 },
                ],
            })),
        };
        const props = createProps({
            toolMode: ToolMode.CLASSIFY_BUILDING,
            onUpsertBuildingClassifications,
        });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(adapter, props));

        act(() => {
            result.current.handlePointerDown(
                { lat: 0.5, lng: 1.5 },
                createTouchDetail({ x: 100, y: 200 }),
            );
            result.current.handlePointerUp(
                { lat: 0.5, lng: 1.5 },
                createTouchDetail({ x: 100, y: 200 }),
            );
        });

        expect(adapter.queryRenderedBuildingAtScreenPoint).toHaveBeenCalledWith(100, 200, { hitTolerancePx: 18 });
        expect(onUpsertBuildingClassifications).toHaveBeenCalledWith([
            expect.objectContaining({
                source: 'OSM',
                sourceFeatureId: 'building-layer:touch',
            }),
        ]);
    });

    it('creates a manual rectangular classification when dragging on ground without Shift', () => {
        const onUpsertBuildingClassifications = vi.fn();
        const adapter = {
            ...createAdapter(),
            queryRenderedBuildingsInScreenBox: vi.fn(),
        };
        const props = createProps({
            toolMode: ToolMode.CLASSIFY_BUILDING,
            onUpsertBuildingClassifications,
        });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(adapter, props));

        act(() => {
            result.current.handlePointerDown(
                { lat: 0, lng: 0 },
                createDetail({}, { x: 0, y: 0 }),
            );
            result.current.handlePointerMove({ lat: 2, lng: 3 });
            result.current.handlePointerUp(
                { lat: 2, lng: 3 },
                createDetail({}, { x: 30, y: 20 }),
            );
        });

        expect(adapter.queryRenderedBuildingsInScreenBox).not.toHaveBeenCalled();
        expect(onUpsertBuildingClassifications).toHaveBeenCalledWith([
            expect.objectContaining({
                source: 'MANUAL',
                factionId: 'BLUE',
                footprint: [
                    { lat: 2, lng: 0 },
                    { lat: 2, lng: 3 },
                    { lat: 0, lng: 3 },
                    { lat: 0, lng: 0 },
                ],
            }),
        ]);
    });

    it('bulk-classifies rendered buildings in a Shift-drag box without creating a manual area', () => {
        const onUpsertBuildingClassifications = vi.fn();
        const adapter = {
            ...createAdapter(),
            queryRenderedBuildingsInScreenBox: vi.fn(() => [
                {
                    sourceFeatureId: 'building-layer:one',
                    footprint: [
                        { lat: 1, lng: 1 },
                        { lat: 1, lng: 2 },
                        { lat: 0, lng: 2 },
                        { lat: 0, lng: 1 },
                    ],
                },
                {
                    sourceFeatureId: 'building-layer:two',
                    footprint: [
                        { lat: 3, lng: 3 },
                        { lat: 3, lng: 4 },
                        { lat: 2, lng: 4 },
                        { lat: 2, lng: 3 },
                    ],
                },
            ]),
        };
        const props = createProps({
            toolMode: ToolMode.CLASSIFY_BUILDING,
            onUpsertBuildingClassifications,
        });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(adapter, props));

        act(() => {
            result.current.handlePointerDown(
                { lat: 0, lng: 0 },
                createDetail({ shiftKey: true }, { x: 10, y: 20 }),
            );
            result.current.handlePointerMove({ lat: 3, lng: 4 });
            result.current.handlePointerUp(
                { lat: 3, lng: 4 },
                createDetail({ shiftKey: true }, { x: 90, y: 120 }),
            );
        });

        expect(adapter.queryRenderedBuildingsInScreenBox).toHaveBeenCalledWith(10, 20, 90, 120);
        expect(onUpsertBuildingClassifications).toHaveBeenCalledWith([
            expect.objectContaining({ source: 'OSM', sourceFeatureId: 'building-layer:one' }),
            expect.objectContaining({ source: 'OSM', sourceFeatureId: 'building-layer:two' }),
        ]);
        expect(onUpsertBuildingClassifications.mock.calls[0][0]).not.toEqual(
            expect.arrayContaining([expect.objectContaining({ source: 'MANUAL' })]),
        );
    });

    it('persists pen strokes through the overlay pointer flow', () => {
        const props = createProps({
            toolMode: ToolMode.PEN,
            selectedPenColor: '#10b981',
        });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(createAdapter(), props));

        let captured = false;
        act(() => {
            captured = result.current.handlePointerDown(
                { lat: 0, lng: 0 },
                createDetail({}, { x: 0, y: 0 }),
            );
            result.current.handlePointerMove({ lat: 1, lng: 1 });
            result.current.handlePointerMove({ lat: 2, lng: 2 });
            result.current.handlePointerUp(
                { lat: 2, lng: 2 },
                createDetail({}, { x: 20, y: 20 }),
            );
        });

        expect(captured).toBe(true);
        expect(props.onAddDrawing).toHaveBeenCalledWith(expect.objectContaining({
            color: '#10b981',
            points: [
                { lat: 0, lng: 0 },
                { lat: 1, lng: 1 },
                { lat: 2, lng: 2 },
            ],
        }));
        expect(props.onAddDrawing).toHaveBeenCalledWith(expect.not.objectContaining({
            expiresAt: expect.any(Number),
        }));
    });

    it('adds an expiry timestamp to temporary overlay pen strokes', () => {
        vi.spyOn(Date, 'now').mockReturnValue(2000);
        const props = createProps({
            toolMode: ToolMode.PEN,
            selectedPenColor: '#10b981',
            markPersistence: 'TEMPORARY',
        });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(createAdapter(), props));

        act(() => {
            result.current.handlePointerDown(
                { lat: 0, lng: 0 },
                createDetail({}, { x: 0, y: 0 }),
            );
            result.current.handlePointerMove({ lat: 1, lng: 1 });
            result.current.handlePointerUp(
                { lat: 1, lng: 1 },
                createDetail({}, { x: 10, y: 10 }),
            );
        });

        expect(props.onAddDrawing).toHaveBeenCalledWith(expect.objectContaining({
            expiresAt: 2000 + TEMPORARY_MARK_LIFETIME_MS,
        }));
    });

    it('adds a persistent ruler on the second overlay measure click without keyboard modifiers', () => {
        const props = createProps({ toolMode: ToolMode.MEASURE });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(createAdapter(), props));

        act(() => {
            result.current.handleClick({ lat: 10, lng: 20 }, createDetail());
            result.current.handleClick({ lat: 11, lng: 21 }, createDetail());
        });

        expect(props.onAddRuler).toHaveBeenCalledWith(expect.objectContaining({
            from: { lat: 10, lng: 20 },
            to: { lat: 11, lng: 21 },
        }));
        expect(props.onAddRuler).toHaveBeenCalledWith(expect.not.objectContaining({
            expiresAt: expect.any(Number),
        }));
        expect(props.onUpdateTempShapes).toHaveBeenLastCalledWith([]);
    });

    it('does not draw an arrow without length when both clicks snap to the same grid point', () => {
        const props = createProps({ toolMode: ToolMode.DRAW_ARROW, snapToGrid: true, factions: [] });
        const { result } = renderHook(() => useMapEngineOverlayInteractionsController(createAdapter(), props));

        act(() => result.current.handleClick({ lat: 0.0001, lng: 0.0001 }, createDetail()));
        act(() => result.current.handleClick({ lat: 0.0002, lng: 0.0002 }, createDetail()));
        expect(props.onAddArrow).not.toHaveBeenCalled();

        act(() => result.current.handleClick({ lat: 0.02, lng: 0.02 }, createDetail()));
        expect(props.onAddArrow).toHaveBeenCalledTimes(1);
    });
});
