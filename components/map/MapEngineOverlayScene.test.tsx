import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FACTIONS, DEFAULT_UNIT_DEFINITIONS } from '../../constants';
import type { LocationSettings, MapArrow, MapUnit, MapZone, ParticipantCursor, ParticipantLocation, PointerStyle } from '../../types';
import { ToolMode } from '../../types';
import type { MapEngineAdapter } from '../../services/map/contracts';
import type { MapDocumentV2, SceneGraphV2 } from '../../services/map/v2';
import { MAP_ITEM_LONG_PRESS_DURATION_MS } from '../../utils/mapItemPointerDrag';
import { setSingleSelection } from '../../utils/selection';
import MapEngineOverlayScene from './MapEngineOverlayScene';
import type { MapInteractionPreviewState, MapInteractionsProps } from './mapInteractionsTypes';

const emptySceneGraph = {
    collections: {
        UNIT: [],
        ARROW: [],
        ANNOTATION: [],
        IMAGE: [],
        RULER: [],
        DRAWING: [],
        ZONE: [],
        BUILDING: [],
    },
    nodesByKind: {
        UNIT: [],
        ARROW: [],
        ANNOTATION: [],
        IMAGE: [],
        RULER: [],
        DRAWING: [],
        ZONE: [],
        BUILDING: [],
    },
} as unknown as SceneGraphV2;

const documentV2 = {
    version: 2,
    sourceVersion: 'bridge-v2',
    engineId: 'maplibre-3d',
    camera: { center: { lat: 0, lng: 0 }, zoom: 10, bearing: 0, pitch: 60 },
} as unknown as MapDocumentV2;

const adapter: MapEngineAdapter = {
    id: 'maplibre-3d',
    project: (point) => ({ x: 500 + point.lng * 1000, y: 400 - point.lat * 1000 }),
    worldToScreen: (point) => ({ x: 500 + point.lng * 1000, y: 400 - point.lat * 1000 }),
    unproject: (point) => ({ lat: (400 - point.y) / 1000, lng: (point.x - 500) / 1000 }),
    screenToWorld: (screenX, screenY) => ({ lat: (400 - screenY) / 1000, lng: (screenX - 500) / 1000 }),
    getCamera: () => ({ center: { lat: 0, lng: 0 }, zoom: 10, bearing: 0, pitch: 60 }),
    setCamera: vi.fn(),
    getViewportBounds: () => ({ north: 1, south: -1, east: 1, west: -1 }),
    distance: () => 1000,
};

const previewState: MapInteractionPreviewState = {
    boxStart: null,
    boxEnd: null,
    dragSelectedIds: [],
    measureStart: null,
    drawStart: null,
    mousePos: null,
    isPenDrawing: false,
    penPoints: [],
};

const interactionProps = {
    toolMode: ToolMode.SELECT,
    onSetToolMode: vi.fn(),
    selectedFaction: 'BLUE',
    selectedUnitType: 'INFANTRY',
    unitDefinitions: DEFAULT_UNIT_DEFINITIONS,
    factions: DEFAULT_FACTIONS,
    units: [],
    selection: null,
    onAddUnit: vi.fn(),
    onAddArrow: vi.fn(),
    onAddRuler: vi.fn(),
    onAddZone: vi.fn(),
    onAddDrawing: vi.fn(),
    onAddAnnotation: vi.fn(),
    onClearSelection: vi.fn(),
    onSetSelectionIds: vi.fn(),
    snapToGrid: false,
    gridType: 'RECT',
    gridSize: 1000,
    symbolSize: 32,
    arrowThickness: 4,
    showLabels: true,
    showUnitLabels: true,
    onCloseContextMenu: vi.fn(),
    isContextMenuOpen: false,
    symbolStandard: 'APP-6',
    onMapRightClick: vi.fn(),
    setShowUnitLabels: vi.fn(),
    colorMode: 'STANDARD',
    mapTheme: 'DARK',
} as unknown as MapInteractionsProps;

const attackArrow: MapArrow = {
    id: 'attack-1',
    from: { lat: 0, lng: 0 },
    to: { lat: 0.1, lng: 0.1 },
    color: '#ef4444',
    arrowType: 'ATTACK',
    burstRadius: 1000,
};

const rangedUnit: MapUnit = {
    id: 'unit-1',
    faction: 'BLUE',
    type: 'INFANTRY',
    position: { lat: 0.05, lng: 0.05 },
    status: 'ACTIVE',
    rangeMeters: 1200,
};

const locationSettings: LocationSettings = {
    enabled: true,
    requestActive: false,
    requestId: null,
    locationVisibility: 'everyone',
    showLocationNames: true,
    showAccuracyRadius: false,
    staleAfterMs: Number.MAX_SAFE_INTEGER,
    maxVisibleLocations: 75,
};

const participantLocation: ParticipantLocation = {
    odUserId: 'viewer-1',
    displayName: 'Alpha',
    position: { lat: 0, lng: 0 },
    timestamp: Date.now(),
    status: 'sharing',
    visible: true,
};

const renderOverlayScene = (
    overrides: Partial<React.ComponentProps<typeof MapEngineOverlayScene>> = {},
) => render(
    <MapEngineOverlayScene
        adapter={adapter}
        documentV2={documentV2}
        sceneGraphV2={emptySceneGraph}
        state={{
            units: [],
            arrows: [],
            annotations: [],
            rulers: [],
            drawings: [],
            mapImages: [],
            zones: [],
            buildingClassifications: [],
        }}
        toolMode={ToolMode.SELECT}
        selection={null}
        tempShapes={[]}
        lintResults={[]}
        protectedSites={[]}
        activeSiteCategoriesSet={new Set()}
        visibleArrows={[]}
        visibleUnits={[]}
        unitsById={new Map()}
        symbolSize={32}
        arrowThickness={4}
        showLabels={true}
        showUnitLabels={true}
        showStatus={false}
        symbolStandard="APP-6"
        colorMode="STANDARD"
        mapTheme="DARK"
        gridType="RECT"
        gridSize={1000}
        showGrid={false}
        factions={DEFAULT_FACTIONS}
        unitDefinitions={DEFAULT_UNIT_DEFINITIONS}
        pendingLink={null}
        participantCursors={[]}
        viewerAnnotations={[]}
        interactionProps={interactionProps}
        previewState={previewState}
        measureDistanceMeters={() => 1000}
        onItemClick={vi.fn()}
        onOpenItemContextMenu={vi.fn()}
        onUpdateZone={vi.fn()}
        onUpdateArrow={vi.fn()}
        onUpdateImage={vi.fn()}
        onUpdateAnnotation={vi.fn()}
        onUpdateUnitPosition={vi.fn()}
        onUpdateRuler={vi.fn()}
        {...overrides}
    />,
);

describe('MapEngineOverlayScene', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
            x: 0,
            y: 0,
            left: 0,
            top: 0,
            right: 1000,
            bottom: 800,
            width: 1000,
            height: 800,
            toJSON: () => ({}),
        });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('renders attack blast and unit range radii as ground-projected paths', async () => {
        const { container } = render(
            <MapEngineOverlayScene
                adapter={adapter}
                documentV2={documentV2}
                sceneGraphV2={emptySceneGraph}
                state={{
                    units: [rangedUnit],
                    arrows: [attackArrow],
                    annotations: [],
                    rulers: [],
                    drawings: [],
                    mapImages: [],
                    zones: [],
                    buildingClassifications: [],
                }}
                toolMode={ToolMode.SELECT}
                selection={null}
                tempShapes={[]}
                lintResults={[]}
                protectedSites={[]}
                activeSiteCategoriesSet={new Set()}
                visibleArrows={[attackArrow]}
                visibleUnits={[rangedUnit]}
                unitsById={new Map([[rangedUnit.id, rangedUnit]])}
                symbolSize={32}
                arrowThickness={4}
                showLabels
                showUnitLabels
                showStatus
                symbolStandard="APP-6"
                colorMode="STANDARD"
                mapTheme="DARK"
                gridType="RECT"
                gridSize={1000}
                showGrid={false}
                factions={DEFAULT_FACTIONS}
                unitDefinitions={DEFAULT_UNIT_DEFINITIONS}
                pendingLink={null}
                participantCursors={[]}
                viewerAnnotations={[]}
                interactionProps={interactionProps}
                previewState={previewState}
                measureDistanceMeters={() => 1000}
                onItemClick={vi.fn()}
                onOpenItemContextMenu={vi.fn()}
                onUpdateZone={vi.fn()}
                onUpdateArrow={vi.fn()}
                onUpdateImage={vi.fn()}
                onUpdateAnnotation={vi.fn()}
                onUpdateUnitPosition={vi.fn()}
                onUpdateRuler={vi.fn()}
            />
        );

        await waitFor(() => {
            expect(container.querySelector('path[stroke-dasharray="4 4"]')).toBeInTheDocument();
            expect(container.querySelector('path[stroke-dasharray="8 6"]')).toBeInTheDocument();
        });

        expect(container.querySelector('circle[stroke-dasharray="4 4"]')).not.toBeInTheDocument();
    });

    it('renders routed movement as a route line without a movement arrow head', async () => {
        const routeArrow: MapArrow = {
            id: 'route-1',
            from: { lat: 0, lng: 0 },
            to: { lat: 0.1, lng: 0.1 },
            color: '#3b82f6',
            arrowType: 'MOVEMENT',
            pathMode: 'ROUTED',
            routePoints: [
                { lat: 0, lng: 0 },
                { lat: 0.05, lng: 0.02 },
                { lat: 0.1, lng: 0.1 },
            ],
        };

        const { container } = renderOverlayScene({
            state: {
                units: [],
                arrows: [routeArrow],
                annotations: [],
                rulers: [],
                drawings: [],
                mapImages: [],
                zones: [],
                buildingClassifications: [],
            },
            visibleArrows: [routeArrow],
        });

        await waitFor(() => {
            expect(container.querySelector('polyline[stroke="#3b82f6"]')).toBeInTheDocument();
        });
        expect(container.querySelector('polygon[fill="#3b82f6"]')).not.toBeInTheDocument();
        expect(container.querySelector('circle[stroke="#3b82f6"]')).toBeInTheDocument();
    });

    it('uses the selected faction color for the Classify drag preview', async () => {
        const { container } = renderOverlayScene({
            interactionProps: {
                ...interactionProps,
                toolMode: ToolMode.CLASSIFY_BUILDING,
                selectedFaction: 'RED',
            },
            previewState: {
                ...previewState,
                boxStart: { lat: 0, lng: 0 },
                boxEnd: { lat: 0.1, lng: 0.1 },
            },
        });

        await waitFor(() => {
            expect(container.querySelector('rect[stroke="#ef4444"]')).toBeInTheDocument();
        });
    });

    it('keeps real building classifications visually clean while manual areas keep visible fill', async () => {
        const { container } = renderOverlayScene({
            state: {
                units: [],
                arrows: [],
                annotations: [],
                rulers: [],
                drawings: [],
                mapImages: [],
                zones: [],
                buildingClassifications: [
                    {
                        id: 'real-building',
                        footprint: [
                            { lat: 0.001, lng: 0 },
                            { lat: 0.001, lng: 0.001 },
                            { lat: 0, lng: 0.001 },
                            { lat: 0, lng: 0 },
                        ],
                        centroid: { lat: 0.0005, lng: 0.0005 },
                        legalStatus: 'UNKNOWN',
                        factionId: 'BLUE',
                        controlStatus: 'CONTROLLED',
                        militaryUse: 'UNKNOWN',
                        source: 'OSM',
                        sourceFeatureId: 'building-layer:1',
                    },
                    {
                        id: 'manual-area',
                        footprint: [
                            { lat: 0.3, lng: 0.2 },
                            { lat: 0.3, lng: 0.3 },
                            { lat: 0.2, lng: 0.3 },
                            { lat: 0.2, lng: 0.2 },
                        ],
                        centroid: { lat: 0.25, lng: 0.25 },
                        legalStatus: 'UNKNOWN',
                        factionId: 'RED',
                        controlStatus: 'CONTROLLED',
                        militaryUse: 'UNKNOWN',
                        source: 'MANUAL',
                    },
                ],
            },
        });

        await waitFor(() => {
            const realBuilding = container.querySelector('polygon[stroke="#3b82f6"]');
            const manualArea = container.querySelector('polygon[stroke="#ef4444"]');

            expect(realBuilding).toHaveAttribute('fill-opacity', '0');
            expect(realBuilding).toHaveAttribute('stroke-opacity', '0');
            expect(manualArea).toHaveAttribute('fill-opacity', '0.32');
            expect(screen.getByText('OPFOR')).toBeInTheDocument();
        });
    });

    it('shows the faction label when a real classified building is selected', async () => {
        renderOverlayScene({
            selection: setSingleSelection('BUILDING', ['real-building']),
            state: {
                units: [],
                arrows: [],
                annotations: [],
                rulers: [],
                drawings: [],
                mapImages: [],
                zones: [],
                buildingClassifications: [{
                    id: 'real-building',
                    footprint: [
                        { lat: 0.001, lng: 0 },
                        { lat: 0.001, lng: 0.001 },
                        { lat: 0, lng: 0.001 },
                        { lat: 0, lng: 0 },
                    ],
                    centroid: { lat: 0.0005, lng: 0.0005 },
                    legalStatus: 'UNKNOWN',
                    factionId: 'BLUE',
                    controlStatus: 'CONTROLLED',
                    militaryUse: 'UNKNOWN',
                    source: 'OSM',
                    sourceFeatureId: 'building-layer:1',
                }],
            },
        });

        expect(await screen.findByText('BLUEFOR')).toBeInTheDocument();
    });

    it('routes wheel events over overlay items to the map camera', async () => {
        const { container } = renderOverlayScene({
            state: {
                units: [],
                arrows: [],
                annotations: [],
                rulers: [],
                drawings: [],
                mapImages: [],
                zones: [],
                buildingClassifications: [{
                    id: 'manual-area',
                    footprint: [
                        { lat: 0.1, lng: 0 },
                        { lat: 0.1, lng: 0.1 },
                        { lat: 0, lng: 0.1 },
                        { lat: 0, lng: 0 },
                    ],
                    centroid: { lat: 0.05, lng: 0.05 },
                    legalStatus: 'UNKNOWN',
                    factionId: 'BLUE',
                    controlStatus: 'CONTROLLED',
                    militaryUse: 'UNKNOWN',
                    source: 'MANUAL',
                }],
            },
        });

        const area = await waitFor(() => {
            const polygon = container.querySelector('polygon[stroke="#3b82f6"]');
            expect(polygon).toBeInTheDocument();
            return polygon as SVGPolygonElement;
        });

        fireEvent.wheel(area, { deltaY: -120 });

        expect(adapter.setCamera).toHaveBeenCalledTimes(1);
        const [nextCamera, options] = vi.mocked(adapter.setCamera).mock.calls[0];
        expect(nextCamera.zoom).toBeGreaterThan(10);
        expect(options).toEqual({ animate: false });
    });

    it('removes a ruler when the distance label is clicked in the map engine overlay', async () => {
        const onDeleteRuler = vi.fn();

        render(
            <MapEngineOverlayScene
                adapter={adapter}
                documentV2={documentV2}
                sceneGraphV2={emptySceneGraph}
                state={{
                    units: [],
                    arrows: [],
                    annotations: [],
                    rulers: [{
                        id: 'ruler-1',
                        from: { lat: 0, lng: 0 },
                        to: { lat: 0, lng: 0.01 },
                    }],
                    drawings: [],
                    mapImages: [],
                    zones: [],
                    buildingClassifications: [],
                }}
                toolMode={ToolMode.SELECT}
                selection={null}
                tempShapes={[]}
                lintResults={[]}
                protectedSites={[]}
                activeSiteCategoriesSet={new Set()}
                visibleArrows={[]}
                visibleUnits={[]}
                unitsById={new Map()}
                symbolSize={32}
                arrowThickness={4}
                showLabels
                showUnitLabels
                showStatus
                symbolStandard="APP-6"
                colorMode="STANDARD"
                mapTheme="DARK"
                gridType="RECT"
                gridSize={1000}
                showGrid={false}
                factions={DEFAULT_FACTIONS}
                unitDefinitions={DEFAULT_UNIT_DEFINITIONS}
                pendingLink={null}
                participantCursors={[]}
                viewerAnnotations={[]}
                interactionProps={interactionProps}
                previewState={previewState}
                measureDistanceMeters={() => 1500}
                onItemClick={vi.fn()}
                onOpenItemContextMenu={vi.fn()}
                onUpdateZone={vi.fn()}
                onUpdateArrow={vi.fn()}
                onUpdateImage={vi.fn()}
                onUpdateAnnotation={vi.fn()}
                onUpdateUnitPosition={vi.fn()}
                onUpdateRuler={vi.fn()}
                onDeleteRuler={onDeleteRuler}
            />
        );

        fireEvent.click(await screen.findByRole('button', { name: 'Remove ruler 1.50 km' }));

        expect(onDeleteRuler).toHaveBeenCalledWith('ruler-1');
    });

    it('reprojects participant locations when the camera changes without a presence update', async () => {
        let cameraOffset = 0;
        const dynamicAdapter: MapEngineAdapter = {
            ...adapter,
            worldToScreen: (point) => ({
                x: 500 + point.lng * 1000 + cameraOffset,
                y: 400 - point.lat * 1000,
            }),
        };
        const stableLocations = [participantLocation];
        const renderScene = (cameraLng: number) => (
            <MapEngineOverlayScene
                adapter={dynamicAdapter}
                documentV2={{
                    ...documentV2,
                    camera: { center: { lat: 0, lng: cameraLng }, zoom: 10, bearing: 0, pitch: 60 },
                } as MapDocumentV2}
                sceneGraphV2={emptySceneGraph}
                state={{
                    units: [],
                    arrows: [],
                    annotations: [],
                    rulers: [],
                    drawings: [],
                    mapImages: [],
                    zones: [],
                    buildingClassifications: [],
                }}
                toolMode={ToolMode.SELECT}
                selection={null}
                tempShapes={[]}
                lintResults={[]}
                protectedSites={[]}
                activeSiteCategoriesSet={new Set()}
                visibleArrows={[]}
                visibleUnits={[]}
                unitsById={new Map()}
                symbolSize={32}
                arrowThickness={4}
                showLabels
                showUnitLabels
                showStatus={false}
                symbolStandard="APP-6"
                colorMode="STANDARD"
                mapTheme="DARK"
                gridType="RECT"
                gridSize={1000}
                showGrid={false}
                factions={DEFAULT_FACTIONS}
                unitDefinitions={DEFAULT_UNIT_DEFINITIONS}
                pendingLink={null}
                participantCursors={[]}
                participantLocations={stableLocations}
                locationSettings={locationSettings}
                viewerAnnotations={[]}
                interactionProps={interactionProps}
                previewState={previewState}
                measureDistanceMeters={() => 1000}
                onItemClick={vi.fn()}
                onOpenItemContextMenu={vi.fn()}
                onUpdateZone={vi.fn()}
                onUpdateArrow={vi.fn()}
                onUpdateImage={vi.fn()}
                onUpdateAnnotation={vi.fn()}
                onUpdateUnitPosition={vi.fn()}
                onUpdateRuler={vi.fn()}
            />
        );

        const { rerender } = render(renderScene(0));

        await waitFor(() => {
            const marker = screen.getByText('Alpha').parentElement as HTMLElement;
            expect(marker.style.left).toBe('500px');
        });

        cameraOffset = 125;
        rerender(renderScene(0.1));

        await waitFor(() => {
            const marker = screen.getByText('Alpha').parentElement as HTMLElement;
            expect(marker.style.left).toBe('625px');
        });
    });

    it('moves a selected unit and its overlays directly during drag, then commits once on release', async () => {
        const onUpdateUnitPosition = vi.fn();
        const { container } = renderOverlayScene({
            state: {
                units: [rangedUnit],
                arrows: [],
                annotations: [],
                rulers: [],
                drawings: [],
                mapImages: [],
                zones: [],
                buildingClassifications: [],
            },
            selection: setSingleSelection('UNIT', [rangedUnit.id]),
            visibleUnits: [rangedUnit],
            unitsById: new Map([[rangedUnit.id, rangedUnit]]),
            onUpdateUnitPosition,
        });

        const unitElement = await waitFor(() => {
            const element = container.querySelector<HTMLElement>(`.cursor-move[data-drag-unit-id="${rangedUnit.id}"]`);
            expect(element).toBeInTheDocument();
            return element!;
        });

        const pointerDown = createEvent.pointerDown(unitElement, {
            pointerId: 31,
            button: 0,
            clientX: 550,
            clientY: 350,
        });
        Object.defineProperties(pointerDown, {
            pointerId: { value: 31 },
            pointerType: { value: 'mouse' },
            button: { value: 0 },
            clientX: { value: 550 },
            clientY: { value: 350 },
        });
        fireEvent(unitElement, pointerDown);

        const pointerMove = createEvent.pointerMove(window, {
            pointerId: 31,
            clientX: 590,
            clientY: 380,
        });
        Object.defineProperties(pointerMove, {
            pointerId: { value: 31 },
            pointerType: { value: 'mouse' },
            clientX: { value: 590 },
            clientY: { value: 380 },
        });
        fireEvent(window, pointerMove);

        const translatedElements = Array.from(container.querySelectorAll<HTMLElement | SVGElement>(
            `[data-drag-unit-id="${rangedUnit.id}"]`,
        ));
        expect(translatedElements.length).toBeGreaterThan(1);
        translatedElements.forEach((element) => {
            expect(element.style.translate).toBe('40px 30px');
        });
        expect(onUpdateUnitPosition).not.toHaveBeenCalled();

        const pointerUp = createEvent.pointerUp(window, {
            pointerId: 31,
            clientX: 590,
            clientY: 380,
        });
        Object.defineProperties(pointerUp, {
            pointerId: { value: 31 },
            pointerType: { value: 'mouse' },
            clientX: { value: 590 },
            clientY: { value: 380 },
        });
        fireEvent(window, pointerUp);

        expect(onUpdateUnitPosition).toHaveBeenCalledTimes(1);
        expect(onUpdateUnitPosition).toHaveBeenCalledWith(rangedUnit.id, {
            lat: 0.02,
            lng: 0.09,
        });
        translatedElements.forEach((element) => {
            expect(element.style.translate).toBe('');
            expect(element.style.willChange).toBe('');
        });
    });

    it('keeps presence overlays anchored after the page scrolls', async () => {
        let sceneLeft = 0;
        let sceneTop = 0;
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({
            x: sceneLeft,
            y: sceneTop,
            left: sceneLeft,
            top: sceneTop,
            right: sceneLeft + 1000,
            bottom: sceneTop + 800,
            width: 1000,
            height: 800,
            toJSON: () => ({}),
        }));
        const scrollingAdapter: MapEngineAdapter = {
            ...adapter,
            worldToScreen: (point) => ({
                x: sceneLeft + 500 + point.lng * 1000,
                y: sceneTop + 400 - point.lat * 1000,
            }),
        };

        const renderScene = (zoom: number) => (
            <MapEngineOverlayScene
                adapter={scrollingAdapter}
                documentV2={{
                    ...documentV2,
                    camera: { ...documentV2.camera, zoom },
                } as MapDocumentV2}
                sceneGraphV2={emptySceneGraph}
                state={{
                    units: [],
                    arrows: [],
                    annotations: [],
                    rulers: [],
                    drawings: [],
                    mapImages: [],
                    zones: [],
                    buildingClassifications: [],
                }}
                toolMode={ToolMode.SELECT}
                selection={null}
                tempShapes={[]}
                lintResults={[]}
                protectedSites={[]}
                activeSiteCategoriesSet={new Set()}
                visibleArrows={[]}
                visibleUnits={[]}
                unitsById={new Map()}
                symbolSize={32}
                arrowThickness={4}
                showLabels
                showUnitLabels
                showStatus={false}
                symbolStandard="APP-6"
                colorMode="STANDARD"
                mapTheme="DARK"
                gridType="RECT"
                gridSize={1000}
                showGrid={false}
                factions={DEFAULT_FACTIONS}
                unitDefinitions={DEFAULT_UNIT_DEFINITIONS}
                pendingLink={null}
                participantCursors={[]}
                participantLocations={[participantLocation]}
                locationSettings={locationSettings}
                viewerAnnotations={[]}
                interactionProps={interactionProps}
                previewState={previewState}
                measureDistanceMeters={() => 1000}
                onItemClick={vi.fn()}
                onOpenItemContextMenu={vi.fn()}
                onUpdateZone={vi.fn()}
                onUpdateArrow={vi.fn()}
                onUpdateImage={vi.fn()}
                onUpdateAnnotation={vi.fn()}
                onUpdateUnitPosition={vi.fn()}
                onUpdateRuler={vi.fn()}
            />
        );

        const { rerender } = render(renderScene(10));

        await waitFor(() => {
            const marker = screen.getByText('Alpha').parentElement as HTMLElement;
            expect(marker.style.left).toBe('500px');
            expect(marker.style.top).toBe('400px');
        });

        sceneLeft = 240;
        sceneTop = 90;
        rerender(renderScene(11));

        await waitFor(() => {
            const marker = screen.getByText('Alpha').parentElement as HTMLElement;
            expect(marker.style.left).toBe('500px');
            expect(marker.style.top).toBe('400px');
        });
    });

    it('continues presenter pointer updates when hovering over a zone overlay', () => {
        const onPointerMove = vi.fn();
        const zone: MapZone = {
            id: 'zone-1',
            type: 'CIRCLE',
            position: { lat: 0, lng: 0 },
            radius: 500,
            color: '#22c55e',
            label: 'Zone 1',
        };
        const { container } = renderOverlayScene({
            state: {
                units: [],
                arrows: [],
                annotations: [],
                rulers: [],
                drawings: [],
                mapImages: [],
                zones: [zone],
                buildingClassifications: [],
            },
            onPointerMove,
        });

        const zoneElement = container.querySelector('svg .cursor-pointer') as SVGElement;
        expect(zoneElement).not.toBeNull();

        const pointerMove = createEvent.pointerMove(zoneElement);
        Object.defineProperties(pointerMove, {
            clientX: { value: 600 },
            clientY: { value: 300 },
        });
        fireEvent(zoneElement, pointerMove);

        expect(onPointerMove).toHaveBeenCalledWith({ lat: 0.1, lng: 0.1 });
    });

    it('renders every presenter pointer style in the map engine overlay', async () => {
        const pointerStyles: PointerStyle[] = ['cursor', 'dot', 'crosshair', 'spotlight'];
        const renderScene = (style: PointerStyle) => (
            <MapEngineOverlayScene
                adapter={adapter}
                documentV2={documentV2}
                sceneGraphV2={emptySceneGraph}
                state={{
                    units: [],
                    arrows: [],
                    annotations: [],
                    rulers: [],
                    drawings: [],
                    mapImages: [],
                    zones: [],
                    buildingClassifications: [],
                }}
                toolMode={ToolMode.SELECT}
                selection={null}
                tempShapes={[]}
                lintResults={[]}
                protectedSites={[]}
                activeSiteCategoriesSet={new Set()}
                visibleArrows={[]}
                visibleUnits={[]}
                unitsById={new Map()}
                symbolSize={32}
                arrowThickness={4}
                showLabels
                showUnitLabels
                showStatus={false}
                symbolStandard="APP-6"
                colorMode="STANDARD"
                mapTheme="DARK"
                gridType="RECT"
                gridSize={1000}
                showGrid={false}
                factions={DEFAULT_FACTIONS}
                unitDefinitions={DEFAULT_UNIT_DEFINITIONS}
                pendingLink={null}
                laserPointer={{
                    position: { lat: 0, lng: 0 },
                    style,
                    color: '#22c55e',
                    visible: true,
                    timestamp: Date.now(),
                }}
                participantCursors={[]}
                viewerAnnotations={[]}
                interactionProps={interactionProps}
                previewState={previewState}
                measureDistanceMeters={() => 1000}
                onItemClick={vi.fn()}
                onOpenItemContextMenu={vi.fn()}
                onUpdateZone={vi.fn()}
                onUpdateArrow={vi.fn()}
                onUpdateImage={vi.fn()}
                onUpdateAnnotation={vi.fn()}
                onUpdateUnitPosition={vi.fn()}
                onUpdateRuler={vi.fn()}
            />
        );

        const { container, rerender } = render(renderScene(pointerStyles[0]));

        for (const style of pointerStyles) {
            rerender(renderScene(style));
            await waitFor(() => {
                expect(container.querySelector(`[data-presenter-pointer-style="${style}"]`)).toBeInTheDocument();
            });
        }
    });

    it('caps rendered participant cursors in the map engine overlay', async () => {
        const now = Date.now();
        const cursors: ParticipantCursor[] = [
            {
                odUserId: 'viewer-old',
                displayName: 'Old Cursor',
                position: { lat: 0, lng: 0 },
                timestamp: now - 2000,
                visible: true,
            },
            {
                odUserId: 'viewer-new',
                displayName: 'New Cursor',
                position: { lat: 0.01, lng: 0 },
                timestamp: now - 100,
                visible: true,
            },
            {
                odUserId: 'viewer-newest',
                displayName: 'Newest Cursor',
                position: { lat: 0.02, lng: 0 },
                timestamp: now,
                visible: true,
            },
        ];

        render(
            <MapEngineOverlayScene
                adapter={adapter}
                documentV2={documentV2}
                sceneGraphV2={emptySceneGraph}
                state={{
                    units: [],
                    arrows: [],
                    annotations: [],
                    rulers: [],
                    drawings: [],
                    mapImages: [],
                    zones: [],
                    buildingClassifications: [],
                }}
                toolMode={ToolMode.SELECT}
                selection={null}
                tempShapes={[]}
                lintResults={[]}
                protectedSites={[]}
                activeSiteCategoriesSet={new Set()}
                visibleArrows={[]}
                visibleUnits={[]}
                unitsById={new Map()}
                symbolSize={32}
                arrowThickness={4}
                showLabels
                showUnitLabels
                showStatus={false}
                symbolStandard="APP-6"
                colorMode="STANDARD"
                mapTheme="DARK"
                gridType="RECT"
                gridSize={1000}
                showGrid={false}
                factions={DEFAULT_FACTIONS}
                unitDefinitions={DEFAULT_UNIT_DEFINITIONS}
                pendingLink={null}
                participantCursors={cursors}
                cursorSettings={{
                    showCursors: true,
                    cursorVisibility: 'everyone',
                    showCursorNames: true,
                    maxVisibleCursors: 2,
                }}
                viewerAnnotations={[]}
                interactionProps={interactionProps}
                previewState={previewState}
                measureDistanceMeters={() => 1000}
                onItemClick={vi.fn()}
                onOpenItemContextMenu={vi.fn()}
                onUpdateZone={vi.fn()}
                onUpdateArrow={vi.fn()}
                onUpdateImage={vi.fn()}
                onUpdateAnnotation={vi.fn()}
                onUpdateUnitPosition={vi.fn()}
                onUpdateRuler={vi.fn()}
            />
        );

        await waitFor(() => {
            expect(screen.getByText('Newest Cursor')).toBeInTheDocument();
            expect(screen.getByText('New Cursor')).toBeInTheDocument();
            expect(screen.queryByText('Old Cursor')).not.toBeInTheDocument();
        });
    });

    it('shows touch-friendly resize controls for locked image overlays', () => {
        const onUpdateImage = vi.fn();

        render(
            <MapEngineOverlayScene
                adapter={adapter}
                documentV2={documentV2}
                sceneGraphV2={emptySceneGraph}
                state={{
                    units: [],
                    arrows: [],
                    annotations: [],
                    rulers: [],
                    drawings: [],
                    mapImages: [{
                        id: 'image-1',
                        url: 'data:image/png;base64,iVBORw0KGgo=',
                        bounds: [[-0.02, -0.03], [0.02, 0.03]],
                        opacity: 1,
                        locked: true,
                        label: 'Custom Map',
                    }],
                    zones: [],
                    buildingClassifications: [],
                }}
                toolMode={ToolMode.SELECT}
                selection={{ groups: { IMAGE: ['image-1'] } }}
                tempShapes={[]}
                lintResults={[]}
                protectedSites={[]}
                activeSiteCategoriesSet={new Set()}
                visibleArrows={[]}
                visibleUnits={[]}
                unitsById={new Map()}
                symbolSize={32}
                arrowThickness={4}
                showLabels
                showUnitLabels
                showStatus
                symbolStandard="APP-6"
                colorMode="STANDARD"
                mapTheme="DARK"
                gridType="RECT"
                gridSize={1000}
                showGrid={false}
                factions={DEFAULT_FACTIONS}
                unitDefinitions={DEFAULT_UNIT_DEFINITIONS}
                pendingLink={null}
                participantCursors={[]}
                viewerAnnotations={[]}
                interactionProps={interactionProps}
                previewState={previewState}
                measureDistanceMeters={() => 1000}
                onItemClick={vi.fn()}
                onOpenItemContextMenu={vi.fn()}
                onUpdateZone={vi.fn()}
                onUpdateArrow={vi.fn()}
                onUpdateImage={onUpdateImage}
                onUpdateAnnotation={vi.fn()}
                onUpdateUnitPosition={vi.fn()}
                onUpdateRuler={vi.fn()}
            />
        );

        expect(screen.getByRole('button', { name: 'Resize image overlay' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Move image overlay' })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Make image bigger' }));

        expect(onUpdateImage).toHaveBeenCalledTimes(1);
        const update = onUpdateImage.mock.calls[0][1];
        expect(update.bounds[0][0]).toBeCloseTo(-0.023);
        expect(update.bounds[0][1]).toBeCloseTo(-0.0345);
        expect(update.bounds[1][0]).toBeCloseTo(0.023);
        expect(update.bounds[1][1]).toBeCloseTo(0.0345);
    });

    it('opens the image context menu from a touch long press in the map engine overlay', () => {
        vi.useFakeTimers();
        const onOpenItemContextMenu = vi.fn();
        const { container } = render(
            <MapEngineOverlayScene
                adapter={adapter}
                documentV2={documentV2}
                sceneGraphV2={emptySceneGraph}
                state={{
                    units: [],
                    arrows: [],
                    annotations: [],
                    rulers: [],
                    drawings: [],
                    mapImages: [{
                        id: 'image-1',
                        url: 'data:image/png;base64,iVBORw0KGgo=',
                        bounds: [[-0.02, -0.03], [0.02, 0.03]],
                        opacity: 1,
                        locked: true,
                    }],
                    zones: [],
                    buildingClassifications: [],
                }}
                toolMode={ToolMode.SELECT}
                selection={null}
                tempShapes={[]}
                lintResults={[]}
                protectedSites={[]}
                activeSiteCategoriesSet={new Set()}
                visibleArrows={[]}
                visibleUnits={[]}
                unitsById={new Map()}
                symbolSize={32}
                arrowThickness={4}
                showLabels
                showUnitLabels
                showStatus={false}
                symbolStandard="APP-6"
                colorMode="STANDARD"
                mapTheme="DARK"
                gridType="RECT"
                gridSize={1000}
                showGrid={false}
                factions={DEFAULT_FACTIONS}
                unitDefinitions={DEFAULT_UNIT_DEFINITIONS}
                pendingLink={null}
                participantCursors={[]}
                viewerAnnotations={[]}
                interactionProps={interactionProps}
                previewState={previewState}
                measureDistanceMeters={() => 1000}
                onItemClick={vi.fn()}
                onOpenItemContextMenu={onOpenItemContextMenu}
                onUpdateZone={vi.fn()}
                onUpdateArrow={vi.fn()}
                onUpdateImage={vi.fn()}
                onUpdateAnnotation={vi.fn()}
                onUpdateUnitPosition={vi.fn()}
                onUpdateRuler={vi.fn()}
            />
        );

        const imageElement = container.querySelector('img') as HTMLElement;
        expect(imageElement).toBeInTheDocument();

        const pointerDown = createEvent.pointerDown(imageElement, {
            pointerId: 23,
            button: 0,
            clientX: 520,
            clientY: 380,
        });
        Object.defineProperties(pointerDown, {
            pointerId: { value: 23 },
            pointerType: { value: 'touch' },
            button: { value: 0 },
            clientX: { value: 520 },
            clientY: { value: 380 },
        });
        fireEvent(imageElement, pointerDown);

        act(() => {
            vi.advanceTimersByTime(MAP_ITEM_LONG_PRESS_DURATION_MS);
        });

        expect(onOpenItemContextMenu).toHaveBeenCalledWith(
            520,
            380,
            'IMAGE',
            'image-1',
            { lat: 0, lng: 0 },
        );
    });

    it('opens the unit context menu from a touch long press in the map engine overlay', () => {
        vi.useFakeTimers();
        const onOpenItemContextMenu = vi.fn();
        const { container } = render(
            <MapEngineOverlayScene
                adapter={adapter}
                documentV2={documentV2}
                sceneGraphV2={emptySceneGraph}
                state={{
                    units: [rangedUnit],
                    arrows: [],
                    annotations: [],
                    rulers: [],
                    drawings: [],
                    mapImages: [],
                    zones: [],
                    buildingClassifications: [],
                }}
                toolMode={ToolMode.SELECT}
                selection={null}
                tempShapes={[]}
                lintResults={[]}
                protectedSites={[]}
                activeSiteCategoriesSet={new Set()}
                visibleArrows={[]}
                visibleUnits={[rangedUnit]}
                unitsById={new Map([[rangedUnit.id, rangedUnit]])}
                symbolSize={32}
                arrowThickness={4}
                showLabels
                showUnitLabels
                showStatus={false}
                symbolStandard="APP-6"
                colorMode="STANDARD"
                mapTheme="DARK"
                gridType="RECT"
                gridSize={1000}
                showGrid={false}
                factions={DEFAULT_FACTIONS}
                unitDefinitions={DEFAULT_UNIT_DEFINITIONS}
                pendingLink={null}
                participantCursors={[]}
                viewerAnnotations={[]}
                interactionProps={interactionProps}
                previewState={previewState}
                measureDistanceMeters={() => 1000}
                onItemClick={vi.fn()}
                onOpenItemContextMenu={onOpenItemContextMenu}
                onUpdateZone={vi.fn()}
                onUpdateArrow={vi.fn()}
                onUpdateImage={vi.fn()}
                onUpdateAnnotation={vi.fn()}
                onUpdateUnitPosition={vi.fn()}
                onUpdateRuler={vi.fn()}
            />
        );

        const unitElement = container.querySelector('.cursor-move') as HTMLElement;
        expect(unitElement).toBeInTheDocument();

        const pointerDown = createEvent.pointerDown(unitElement, {
            pointerId: 22,
            button: 0,
            clientX: 550,
            clientY: 350,
        });
        Object.defineProperties(pointerDown, {
            pointerId: { value: 22 },
            pointerType: { value: 'touch' },
            button: { value: 0 },
            clientX: { value: 550 },
            clientY: { value: 350 },
        });
        fireEvent(unitElement, pointerDown);

        act(() => {
            vi.advanceTimersByTime(MAP_ITEM_LONG_PRESS_DURATION_MS - 1);
        });
        expect(onOpenItemContextMenu).not.toHaveBeenCalled();

        act(() => {
            vi.advanceTimersByTime(1);
        });
        expect(onOpenItemContextMenu).toHaveBeenCalledWith(
            550,
            350,
            'UNIT',
            rangedUnit.id,
            rangedUnit.position,
        );
    });

    describe('handles of a zone', () => {
        const zone: MapZone = {
            id: 'zone-1', type: 'RECTANGLE', position: { lat: 0.05, lng: 0.05 }, width: 4000, height: 4000, color: '#ff0000',
        };
        const drag = async (moveTo?: { x: number; y: number }) => {
            const onUpdateZone = vi.fn();
            const { container } = renderOverlayScene({
                state: {
                    units: [], arrows: [], annotations: [], rulers: [], drawings: [], mapImages: [],
                    zones: [zone], buildingClassifications: [],
                },
                selection: setSingleSelection('ZONE', [zone.id]),
                onUpdateZone,
            });
            const handle = await waitFor(() => {
                const element = container.querySelector<SVGElement>('circle.cursor-grab');
                expect(element).toBeInTheDocument();
                return element!;
            });
            const send = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', target: Element | Window, x: number, y: number) => {
                const event = createEvent[type](target, { pointerId: 7, clientX: x, clientY: y });
                Object.defineProperties(event, {
                    pointerId: { value: 7 }, pointerType: { value: 'mouse' }, button: { value: 0 },
                    clientX: { value: x }, clientY: { value: y },
                });
                fireEvent(target, event);
            };
            send('pointerDown', handle, 550, 350);
            if (moveTo) send('pointerMove', window, moveTo.x, moveTo.y);
            send('pointerUp', window, moveTo?.x ?? 550, moveTo?.y ?? 350);
            return onUpdateZone;
        };

        it('changes nothing when a handle is only clicked', async () => {
            expect(await drag()).not.toHaveBeenCalled();
        });

        it('moves the zone when the handle is dragged', async () => {
            expect(await drag({ x: 600, y: 300 })).toHaveBeenCalledTimes(1);
        });
    });
});
