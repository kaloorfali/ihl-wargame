import { createEvent, fireEvent, render, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    MAPLIBRE_HILLSHADE_LAYER_ID,
    MAPLIBRE_TERRAIN_SOURCE_ID,
} from '../../services/map/mapLibreAdapter';
import MapLibreMapViewport from './MapLibreMapViewport';

const OPENFREEMAP_3D_SOURCE_ID = 'openfreemap-3d';
const OPENFREEMAP_3D_LAYER_ID = 'openfreemap-3d-buildings';

const maplibreMock = vi.hoisted(() => {
    type Handler = (...args: unknown[]) => void;
    type MockLayer = {
        id: string;
        type?: string;
        source?: string;
        layout?: Record<string, unknown>;
        paint?: Record<string, unknown>;
        [key: string]: unknown;
    };
    type MockStyle = {
        sources?: Record<string, unknown>;
        layers?: MockLayer[];
        terrain?: unknown;
        projection?: unknown;
        sky?: unknown;
    };
    type MockGeoJsonSource = Record<string, unknown> & {
        data?: unknown;
        setData: (data: unknown) => void;
    };

    class MockMap {
        static instances: MockMap[] = [];

        styleLoaded = true;
        sources: Record<string, unknown> = {};
        layers = new globalThis.Map<string, MockLayer>();
        images = new Set<string>();
        terrain: unknown = null;
        projection: unknown = { type: 'mercator' };
        sky: unknown;
        handlers = new globalThis.Map<string, Set<Handler>>();
        canvasContainer = document.createElement('div');
        canvas = document.createElement('canvas');
        dragPan = { enable: vi.fn(), disable: vi.fn() };
        scrollZoom = { enable: vi.fn(), disable: vi.fn() };
        boxZoom = { enable: vi.fn(), disable: vi.fn() };
        doubleClickZoom = { enable: vi.fn(), disable: vi.fn() };
        touchZoomRotate = { enable: vi.fn(), disable: vi.fn() };

        constructor(public options: { style: string | MockStyle; center?: [number, number] }) {
            this.applyStyle(options.style);
            MockMap.instances.push(this);
        }

        applyStyle(style: string | MockStyle): void {
            if (typeof style === 'string') {
                this.sources = {};
                this.layers = new globalThis.Map();
                this.terrain = null;
                this.projection = { type: 'mercator' };
                this.sky = undefined;
                return;
            }

            this.sources = { ...(style.sources ?? {}) };
            this.layers = new globalThis.Map((style.layers ?? []).map((layer) => [layer.id, { ...layer }]));
            this.terrain = style.terrain ?? null;
            this.projection = style.projection ?? { type: 'mercator' };
            this.sky = style.sky;
        }

        isStyleLoaded(): boolean {
            return this.styleLoaded;
        }

        getStyle(): { layers: MockLayer[] } {
            return { layers: Array.from(this.layers.values()) };
        }

        getLayer(id: string): MockLayer | undefined {
            return this.layers.get(id);
        }

        getSource(id: string): unknown {
            return this.sources[id];
        }

        addSource(id: string, source: unknown): void {
            if (
                typeof source === 'object'
                && source !== null
                && 'type' in source
                && source.type === 'geojson'
            ) {
                const stored: MockGeoJsonSource = {
                    ...(source as Record<string, unknown>),
                    setData: vi.fn(),
                };
                stored.setData = vi.fn((data: unknown) => {
                    stored.data = data;
                });
                this.sources[id] = stored;
                return;
            }

            this.sources[id] = source;
        }

        addLayer(layer: MockLayer): void {
            this.layers.set(layer.id, { ...layer });
        }

        setLayoutProperty(id: string, name: string, value: unknown): void {
            const layer = this.layers.get(id);
            if (!layer) {
                return;
            }
            layer.layout = {
                ...(layer.layout ?? {}),
                [name]: value,
            };
        }

        getPaintProperty(id: string, name: string): unknown {
            return this.layers.get(id)?.paint?.[name];
        }

        setPaintProperty(id: string, name: string, value: unknown): void {
            const layer = this.layers.get(id);
            if (!layer) {
                return;
            }
            layer.paint = {
                ...(layer.paint ?? {}),
                [name]: value,
            };
        }

        setFilter(id: string, filter: unknown): void {
            const layer = this.layers.get(id);
            if (!layer) {
                return;
            }
            if (filter === null || typeof filter === 'undefined') {
                delete layer.filter;
                return;
            }
            layer.filter = filter;
        }

        hasImage(id: string): boolean {
            return this.images.has(id);
        }

        addImage(id: string): void {
            this.images.add(id);
        }

        getTerrain(): unknown {
            return this.terrain;
        }

        setTerrain(terrain: unknown): void {
            this.terrain = terrain;
        }

        getProjection(): unknown {
            return this.projection;
        }

        setProjection(projection: unknown): void {
            this.projection = projection;
        }

        getSky(): unknown {
            return this.sky;
        }

        setSky(sky: unknown): void {
            this.sky = sky;
        }

        setStyle(style: string | MockStyle): void {
            this.applyStyle(style);
            this.styleLoaded = false;
        }

        on(eventName: string, handler: Handler): void {
            const handlers = this.handlers.get(eventName) ?? new Set<Handler>();
            handlers.add(handler);
            this.handlers.set(eventName, handlers);
        }

        off(eventName: string, handler: Handler): void {
            this.handlers.get(eventName)?.delete(handler);
        }

        trigger(eventName: string, ...args: unknown[]): void {
            this.handlers.get(eventName)?.forEach((handler) => handler(...args));
        }

        triggerStyleImageMissing(id: string): void {
            this.handlers.get('styleimagemissing')?.forEach((handler) => handler({ type: 'styleimagemissing', id }));
        }

        getCanvasContainer(): HTMLDivElement {
            return this.canvasContainer;
        }

        getCanvas(): HTMLCanvasElement {
            return this.canvas;
        }

        getCenter(): { lat: number; lng: number } {
            return { lat: 50.5, lng: 10 };
        }

        isMoving(): boolean {
            return false;
        }

        getZoom(): number {
            return 12;
        }

        getBearing(): number {
            return 0;
        }

        getPitch(): number {
            return 0;
        }

        getBounds(): { getNorth(): number; getSouth(): number; getEast(): number; getWest(): number } {
            return {
                getNorth: () => 51,
                getSouth: () => 50,
                getEast: () => 11,
                getWest: () => 9,
            };
        }

        easeTo = vi.fn();
        panBy(): void {}
        rotateTo(): void {}
        zoomTo(): void {}
        resize(): void {}
        setBearing(): void {}
        setPitch(): void {}
        getMaxZoom(): number { return 18; }
        getMinZoom(): number { return 2; }
        project(point: [number, number]): { x: number; y: number } {
            return { x: point[0], y: point[1] };
        }
        unproject(point: [number, number]): { lat: number; lng: number } {
            return { lat: point[1], lng: point[0] };
        }
        remove(): void {}
    }

    return { MockMap };
});

vi.mock('maplibre-gl', () => ({
    Map: maplibreMock.MockMap,
}));

function createProps(
    overrides: Partial<ComponentProps<typeof MapLibreMapViewport>> = {},
) {
    return {
        engineId: 'maplibre-3d' as const,
        tileUrl: 'https://tiles.example/{z}/{x}/{y}.png',
        backgroundColor: '#111827',
        mapFilter: 'none',
        mapTheme: 'DARK' as const,
        showTiles: true,
        children: null,
        ...overrides,
    };
}

function createMapTouchEvent(lat: number, lng: number, x: number, y: number) {
    return {
        point: { x, y },
        points: [{ x, y }],
        lngLat: { lat, lng },
        originalEvent: new Event('touchmove'),
        preventDefault: vi.fn(),
    };
}

describe('MapLibreMapViewport', () => {
    beforeEach(() => {
        maplibreMock.MockMap.instances = [];
        vi.clearAllMocks();
    });

    it('does not bake terrain or building layers into the initial 3D raster basemap when toggles are off', async () => {

        render(<MapLibreMapViewport {...createProps({
            mapTerrainEnabled: false,
            mapBuildingsEnabled: false,
        })} />);

        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));

        const map = maplibreMock.MockMap.instances[0];
        map.styleLoaded = true;
        map.trigger('load');

        expect(map.getTerrain()).toBeNull();
        expect(map.getSource(MAPLIBRE_TERRAIN_SOURCE_ID)).toBeUndefined();
        expect(map.getLayer(MAPLIBRE_HILLSHADE_LAYER_ID)).toBeUndefined();
        expect(map.getSource(OPENFREEMAP_3D_SOURCE_ID)).toBeUndefined();
        expect(map.getLayer(OPENFREEMAP_3D_LAYER_ID)).toBeUndefined();
    });

    it('applies terrain and buildings from toggles, then hides them without removing the basemap', async () => {
        const { rerender } = render(<MapLibreMapViewport {...createProps({
            mapTerrainEnabled: false,
            mapBuildingsEnabled: false,
        })} />);

        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));

        const map = maplibreMock.MockMap.instances[0];
        map.styleLoaded = true;
        map.trigger('load');

        rerender(<MapLibreMapViewport {...createProps({
            mapTerrainEnabled: true,
            mapBuildingsEnabled: true,
        })} />);

        await waitFor(() => expect(map.getTerrain()).toEqual(expect.objectContaining({
            source: MAPLIBRE_TERRAIN_SOURCE_ID,
        })));
        expect(map.getLayer(MAPLIBRE_HILLSHADE_LAYER_ID)?.layout?.visibility).toBe('visible');
        expect(map.getSource(OPENFREEMAP_3D_SOURCE_ID)).toBeDefined();
        expect(map.getLayer(OPENFREEMAP_3D_LAYER_ID)?.layout?.visibility).toBe('visible');

        rerender(<MapLibreMapViewport {...createProps({
            mapTerrainEnabled: false,
            mapBuildingsEnabled: false,
        })} />);

        await waitFor(() => expect(map.getTerrain()).toBeNull());
        expect(map.getLayer(MAPLIBRE_HILLSHADE_LAYER_ID)?.layout?.visibility).toBe('none');
        expect(map.getLayer(OPENFREEMAP_3D_LAYER_ID)?.layout?.visibility).toBe('none');
    });

    it('applies globe projection and sky independently from 3D terrain layers', async () => {
        const { rerender } = render(<MapLibreMapViewport {...createProps({
            mapTerrainEnabled: false,
            mapBuildingsEnabled: false,
            mapGlobeEnabled: true,
            mapSkyEnabled: true,
        })} />);

        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));

        const map = maplibreMock.MockMap.instances[0];
        map.styleLoaded = true;
        map.trigger('load');

        expect(map.getProjection()).toEqual({ type: 'globe' });
        expect(map.getSky()).toEqual(expect.objectContaining({
            'atmosphere-blend': 0.85,
        }));
        expect(map.getTerrain()).toBeNull();

        rerender(<MapLibreMapViewport {...createProps({
            mapTerrainEnabled: false,
            mapBuildingsEnabled: false,
            mapGlobeEnabled: false,
            mapSkyEnabled: false,
        })} />);

        await waitFor(() => expect(map.getProjection()).toEqual({ type: 'mercator' }));
        expect(map.getSky()).toBeUndefined();
    });

    it('reapplies enabled 3D layers after a raster basemap style reload finishes', async () => {
        const { rerender } = render(<MapLibreMapViewport {...createProps({
            mapTerrainEnabled: true,
            mapBuildingsEnabled: true,
        })} />);

        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));

        const map = maplibreMock.MockMap.instances[0];
        map.styleLoaded = true;
        map.trigger('load');

        await waitFor(() => expect(map.getLayer(OPENFREEMAP_3D_LAYER_ID)).toBeDefined());

        rerender(<MapLibreMapViewport {...createProps({
            tileUrl: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            mapTheme: 'SATELLITE',
            mapTerrainEnabled: true,
            mapBuildingsEnabled: true,
            mapGlobeEnabled: true,
            mapSkyEnabled: true,
        })} />);

        expect(map.isStyleLoaded()).toBe(false);
        expect(map.getTerrain()).toBeNull();
        expect(map.getLayer(OPENFREEMAP_3D_LAYER_ID)).toBeUndefined();

        map.trigger('styledata');
        expect(map.getLayer(OPENFREEMAP_3D_LAYER_ID)).toBeUndefined();

        map.styleLoaded = true;
        map.trigger('idle');

        expect(map.getTerrain()).toEqual(expect.objectContaining({
            source: MAPLIBRE_TERRAIN_SOURCE_ID,
        }));
        expect(map.getProjection()).toEqual({ type: 'globe' });
        expect(map.getSky()).toEqual(expect.objectContaining({
            'atmosphere-blend': 0.85,
        }));
        expect(map.getLayer(MAPLIBRE_HILLSHADE_LAYER_ID)?.layout?.visibility).toBe('visible');
        expect(map.getSource(OPENFREEMAP_3D_SOURCE_ID)).toBeDefined();
        expect(map.getLayer(OPENFREEMAP_3D_LAYER_ID)?.layout?.visibility).toBe('visible');
    });

    it('does not emit unchanged camera snapshots repeatedly', async () => {
        const onCameraChange = vi.fn();

        render(<MapLibreMapViewport {...createProps({ onCameraChange })} />);

        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));

        const map = maplibreMock.MockMap.instances[0];
        map.trigger('load');
        map.trigger('moveend');

        expect(onCameraChange).toHaveBeenCalledTimes(1);
    });

    it('reports the end of a movement once, when the map has settled', async () => {
        const onBoundsChange = vi.fn();
        render(<MapLibreMapViewport {...createProps({ onBoundsChange })} />);
        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));
        const map = maplibreMock.MockMap.instances[0];
        map.trigger('load');
        onBoundsChange.mockClear();

        // Each step of a mouse wheel ends a movement of its own.
        map.trigger('moveend');
        map.trigger('moveend');
        map.trigger('moveend');
        expect(onBoundsChange).not.toHaveBeenCalled();

        await waitFor(() => expect(onBoundsChange).toHaveBeenCalled());
        await new Promise((resolve) => setTimeout(resolve, 150));
        expect(onBoundsChange).toHaveBeenCalledTimes(1);
    });

    it('patches OpenFreeMap 3D building layers so null heights fall back to numbers', async () => {

        render(<MapLibreMapViewport {...createProps({
            styleUrl: 'https://tiles.openfreemap.org/styles/liberty',
            mapTerrainEnabled: false,
            mapBuildingsEnabled: false,
        })} />);

        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));

        const map = maplibreMock.MockMap.instances[0];
        map.layers.set('building-3d', {
            id: 'building-3d',
            type: 'fill-extrusion',
            paint: {
                'fill-extrusion-base': ['get', 'render_min_height'],
                'fill-extrusion-height': ['get', 'render_height'],
            },
        });

        map.styleLoaded = true;
        map.trigger('styledata');

        expect(map.getPaintProperty('building-3d', 'fill-extrusion-height')).toEqual([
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
        ]);
        expect(map.getPaintProperty('building-3d', 'fill-extrusion-base')).toEqual([
            'max',
            ['to-number', ['get', 'render_min_height'], ['get', 'min_height'], 0],
            0,
        ]);
    });

    it('adds transparent fallback images for missing third-party sprite ids', async () => {

        render(<MapLibreMapViewport {...createProps({})} />);

        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));

        const map = maplibreMock.MockMap.instances[0];
        map.triggerStyleImageMissing('sports_centre');

        expect(map.hasImage('sports_centre')).toBe(true);
    });

    it('renders classified buildings through GeoJSON fill and extrusion layers', async () => {
        render(<MapLibreMapViewport {...createProps({
            classifiedBuildings: [{
                id: 'classified-1',
                color: '#ef4444',
                footprint: [
                    { lat: 51, lng: 10 },
                    { lat: 51, lng: 10.1 },
                    { lat: 50.9, lng: 10.1 },
                    { lat: 50.9, lng: 10 },
                ],
                heightMeters: 30,
                baseMeters: 2,
                extrude: true,
            }],
        })} />);

        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));

        const map = maplibreMock.MockMap.instances[0];
        await waitFor(() => expect(map.getLayer('ihl-classified-buildings-fill')).toBeDefined());

        const source = map.getSource('ihl-classified-buildings') as { data: { features: Array<{ properties: Record<string, unknown> }> } };
        expect(source.data.features[0].properties).toMatchObject({
            id: 'classified-1',
            color: '#ef4444',
            heightMeters: 30,
            baseMeters: 2,
            extrude: true,
        });
        expect(map.getLayer('ihl-classified-buildings-fill')?.type).toBe('fill');
        expect(map.getLayer('ihl-classified-buildings-extrusion')?.type).toBe('fill-extrusion');
        expect(map.getLayer('ihl-classified-buildings-fill')?.filter).toEqual(['!=', ['get', 'extrude'], true]);
        expect(map.getPaintProperty('ihl-classified-buildings-fill', 'fill-opacity')).toBe(0.72);
        expect(map.getPaintProperty('ihl-classified-buildings-extrusion', 'fill-extrusion-height')).toEqual([
            '+',
            ['coalesce', ['get', 'heightMeters'], 18],
            2,
        ]);
        expect(map.getPaintProperty('ihl-classified-buildings-extrusion', 'fill-extrusion-base')).toEqual([
            'max',
            ['-', ['coalesce', ['get', 'baseMeters'], 0], 0.25],
            0,
        ]);
        expect(map.getPaintProperty('ihl-classified-buildings-extrusion', 'fill-extrusion-opacity')).toBe(1);
        expect(map.getPaintProperty('ihl-classified-buildings-extrusion', 'fill-extrusion-vertical-gradient')).toBe(false);
    });

    it('converts browser zoom wheel gestures over the map root into map zoom', async () => {
        const { container } = render(<MapLibreMapViewport {...createProps({
            initialView: { center: { lat: 50.5, lng: 10 }, zoom: 12, bearing: 0, pitch: 0 },
        })} />);

        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));

        const map = maplibreMock.MockMap.instances[0];
        const root = container.firstElementChild as HTMLElement;
        const wheelEvent = createEvent.wheel(root, {
            deltaY: -120,
            ctrlKey: true,
            cancelable: true,
        });

        fireEvent(root, wheelEvent);

        expect(wheelEvent.defaultPrevented).toBe(true);
        expect(map.easeTo).toHaveBeenCalledTimes(1);
        expect(map.easeTo).toHaveBeenCalledWith(expect.objectContaining({
            zoom: expect.any(Number),
            duration: 0,
        }));
        expect(vi.mocked(map.easeTo).mock.calls[0][0].zoom).toBeGreaterThan(12);
    });

    it('renders multi-part classified buildings as one MultiPolygon feature', async () => {
        render(<MapLibreMapViewport {...createProps({
            classifiedBuildings: [{
                id: 'classified-multi',
                color: '#3b82f6',
                footprint: [
                    { lat: 51, lng: 10 },
                    { lat: 51, lng: 10.1 },
                    { lat: 50.9, lng: 10.1 },
                    { lat: 50.9, lng: 10 },
                ],
                footprints: [
                    [
                        { lat: 51, lng: 10 },
                        { lat: 51, lng: 10.1 },
                        { lat: 50.9, lng: 10.1 },
                        { lat: 50.9, lng: 10 },
                    ],
                    [
                        { lat: 51.2, lng: 10.2 },
                        { lat: 51.2, lng: 10.3 },
                        { lat: 51.1, lng: 10.3 },
                        { lat: 51.1, lng: 10.2 },
                    ],
                ],
                heightMeters: 30,
                extrude: true,
            }],
        })} />);

        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));

        const map = maplibreMock.MockMap.instances[0];
        await waitFor(() => expect(map.getSource('ihl-classified-buildings')).toBeDefined());

        const source = map.getSource('ihl-classified-buildings') as { data: { features: Array<{ geometry: { type: string; coordinates: unknown[] } }> } };
        expect(source.data.features[0].geometry.type).toBe('MultiPolygon');
        expect(source.data.features[0].geometry.coordinates).toHaveLength(2);
    });

    it('updates classified building paint data and reapplies it after style reloads', async () => {
        const { rerender } = render(<MapLibreMapViewport {...createProps({
            classifiedBuildings: [{
                id: 'classified-1',
                color: '#3b82f6',
                footprint: [
                    { lat: 51, lng: 10 },
                    { lat: 51, lng: 10.1 },
                    { lat: 50.9, lng: 10.1 },
                    { lat: 50.9, lng: 10 },
                ],
                heightMeters: 18,
                extrude: true,
            }],
        })} />);

        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));
        const map = maplibreMock.MockMap.instances[0];

        await waitFor(() => expect(map.getSource('ihl-classified-buildings')).toBeDefined());
        rerender(<MapLibreMapViewport {...createProps({
            classifiedBuildings: [{
                id: 'classified-1',
                color: '#ef4444',
                footprint: [
                    { lat: 51, lng: 10 },
                    { lat: 51, lng: 10.1 },
                    { lat: 50.9, lng: 10.1 },
                    { lat: 50.9, lng: 10 },
                ],
                heightMeters: 36,
                extrude: true,
            }],
        })} />);

        const source = map.getSource('ihl-classified-buildings') as { data: { features: Array<{ properties: Record<string, unknown> }> } };
        await waitFor(() => expect(source.data.features[0].properties).toMatchObject({
            color: '#ef4444',
            heightMeters: 36,
        }));

        rerender(<MapLibreMapViewport {...createProps({
            styleUrl: 'https://tiles.openfreemap.org/styles/liberty',
            classifiedBuildings: [{
                id: 'classified-1',
                color: '#ef4444',
                footprint: [
                    { lat: 51, lng: 10 },
                    { lat: 51, lng: 10.1 },
                    { lat: 50.9, lng: 10.1 },
                    { lat: 50.9, lng: 10 },
                ],
                heightMeters: 36,
                extrude: true,
            }],
        })} />);

        expect(map.isStyleLoaded()).toBe(false);
        expect(map.getSource('ihl-classified-buildings')).toBeUndefined();

        map.styleLoaded = true;
        map.trigger('idle');

        expect(map.getSource('ihl-classified-buildings')).toBeDefined();
        expect(map.getLayer('ihl-classified-buildings-fill')).toBeDefined();
        expect(map.getLayer('ihl-classified-buildings-extrusion')).toBeDefined();
    });

    it('does not resend unchanged classified building GeoJSON on style events', async () => {
        const { rerender } = render(<MapLibreMapViewport {...createProps({
            classifiedBuildings: [{
                id: 'classified-1',
                color: '#3b82f6',
                footprint: [
                    { lat: 51, lng: 10 },
                    { lat: 51, lng: 10.1 },
                    { lat: 50.9, lng: 10.1 },
                    { lat: 50.9, lng: 10 },
                ],
                heightMeters: 18,
                extrude: true,
            }],
        })} />);

        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));
        const map = maplibreMock.MockMap.instances[0];
        await waitFor(() => expect(map.getSource('ihl-classified-buildings')).toBeDefined());

        const source = map.getSource('ihl-classified-buildings') as { setData: ReturnType<typeof vi.fn> };
        map.trigger('styledata');
        map.trigger('idle');

        expect(source.setData).not.toHaveBeenCalled();

        rerender(<MapLibreMapViewport {...createProps({
            classifiedBuildings: [{
                id: 'classified-1',
                color: '#ef4444',
                footprint: [
                    { lat: 51, lng: 10 },
                    { lat: 51, lng: 10.1 },
                    { lat: 50.9, lng: 10.1 },
                    { lat: 50.9, lng: 10 },
                ],
                heightMeters: 18,
                extrude: true,
            }],
        })} />);

        await waitFor(() => expect(source.setData).toHaveBeenCalledTimes(1));
        map.trigger('idle');

        expect(source.setData).toHaveBeenCalledTimes(1);
    });

    it('forwards captured one-finger touch gestures to world pointer handlers', async () => {
        const onWorldPointerDown = vi.fn(() => true);
        const onWorldPointerMove = vi.fn();
        const onWorldPointerUp = vi.fn();

        render(<MapLibreMapViewport {...createProps({
            onWorldPointerDown,
            onWorldPointerMove,
            onWorldPointerUp,
        })} />);

        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));

        const map = maplibreMock.MockMap.instances[0];
        const touchStart = createMapTouchEvent(10, 20, 100, 200);
        const touchMove = createMapTouchEvent(10.1, 20.2, 120, 240);
        const touchEnd = createMapTouchEvent(10.1, 20.2, 120, 240);

        map.trigger('touchstart', touchStart);
        map.trigger('touchmove', touchMove);
        map.trigger('touchend', touchEnd);

        expect(onWorldPointerDown).toHaveBeenCalledWith(
            { lat: 10, lng: 20 },
            expect.objectContaining({ localX: 100, localY: 200 }),
        );
        expect(onWorldPointerMove).toHaveBeenCalledWith(
            { lat: 10.1, lng: 20.2 },
            expect.objectContaining({ localX: 120, localY: 240 }),
        );
        expect(onWorldPointerUp).toHaveBeenCalledWith(
            { lat: 10.1, lng: 20.2 },
            expect.objectContaining({ localX: 120, localY: 240 }),
        );
        expect(touchStart.preventDefault).toHaveBeenCalled();
        expect(touchMove.preventDefault).toHaveBeenCalled();
        expect(touchEnd.preventDefault).toHaveBeenCalled();
        expect(map.touchZoomRotate.disable).toHaveBeenCalled();
        expect(map.touchZoomRotate.enable).toHaveBeenCalled();
    });

    it('starts with a view that arrived while the map was loading', async () => {
        const forcedView = { center: { lat: 59, lng: 18 }, zoom: 12, bearing: 0, pitch: 0 };
        const { rerender } = render(<MapLibreMapViewport {...createProps()} />);
        rerender(<MapLibreMapViewport {...createProps({ forcedView })} />);

        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));
        const map = maplibreMock.MockMap.instances[0];
        expect(map.options.center).toEqual([18, 59]);
    });

    it('reports a position past the date line with a longitude that exists', async () => {
        const onWorldPointerDown = vi.fn();
        render(<MapLibreMapViewport {...createProps({ onWorldPointerDown })} />);
        await waitFor(() => expect(maplibreMock.MockMap.instances).toHaveLength(1));

        maplibreMock.MockMap.instances[0].trigger('touchstart', createMapTouchEvent(10, 190, 100, 200));

        expect(onWorldPointerDown.mock.calls[0][0]).toEqual({ lat: 10, lng: -170 });
    });
});
