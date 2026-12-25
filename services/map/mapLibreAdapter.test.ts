import { describe, expect, it, vi } from 'vitest';
import {
    createMapLibreBlankStyle,
    createMapLibreMapEngineAdapter,
    createMapLibreTerrainDemSource,
    createMapLibreTerrainStyle,
    MAPLIBRE_HILLSHADE_LAYER_ID,
    MAPLIBRE_HILLSHADE_SOURCE_ID,
    MAPLIBRE_TERRAIN_DEM_ENCODING,
    MAPLIBRE_TERRAIN_DEM_MAXZOOM,
    MAPLIBRE_TERRAIN_DEM_TILE_SIZE,
    MAPLIBRE_TERRAIN_DEM_TILEJSON_URL,
    MAPLIBRE_TERRAIN_EXAGGERATION,
    MAPLIBRE_TERRAIN_SOURCE_ID,
} from './mapLibreAdapter';

describe('mapLibreAdapter', () => {
    it('builds a blank/raster style with optional tile layers', () => {
        const blankStyle = createMapLibreBlankStyle({
            tileUrl: 'https://tiles.example/{z}/{x}/{y}.png',
            backgroundColor: '#112233',
            showTiles: true,
        });

        expect(blankStyle).toMatchObject({
            version: 8,
            sources: {
                'base-raster': expect.objectContaining({
                    type: 'raster',
                }),
            },
            layers: expect.arrayContaining([
                expect.objectContaining({ id: 'background', type: 'background' }),
                expect.objectContaining({ id: 'base-raster-layer', type: 'raster' }),
            ]),
        });
        expect(blankStyle.sources['base-raster']).toMatchObject({
            tiles: ['https://tiles.example/{z}/{x}/{y}.png'],
        });

        expect(createMapLibreBlankStyle({
            tileUrl: 'https://tiles.example/{z}/{x}/{y}.png',
            backgroundColor: '#112233',
            showTiles: false,
        }).layers).toHaveLength(1);
    });

    it('normalizes raster URL subdomain and retina tokens before using them in MapLibre sources', () => {
        const style = createMapLibreBlankStyle({
            tileUrl: 'https://{s}.tiles.example.com/dark/{z}/{x}/{y}{r}.png',
            backgroundColor: '#112233',
            showTiles: true,
        });

        expect(style.sources['base-raster']).toMatchObject({
            tiles: [
                'https://a.tiles.example.com/dark/{z}/{x}/{y}.png',
                'https://b.tiles.example.com/dark/{z}/{x}/{y}.png',
                'https://c.tiles.example.com/dark/{z}/{x}/{y}.png',
                'https://d.tiles.example.com/dark/{z}/{x}/{y}.png',
            ],
        });
    });

    it('adds optional raster label overlays above base raster layers', () => {
        const style = createMapLibreBlankStyle({
            tileUrl: 'https://tiles.example/base/{z}/{x}/{y}.png',
            labelTileUrl: 'https://tiles.example/labels/{z}/{x}/{y}.png',
            backgroundColor: '#112233',
            showTiles: true,
        });

        expect(style.sources).toMatchObject({
            'base-raster': expect.objectContaining({ type: 'raster' }),
            'label-raster': expect.objectContaining({
                type: 'raster',
                tiles: ['https://tiles.example/labels/{z}/{x}/{y}.png'],
            }),
        });
        expect(style.layers.map((layer: { id: string }) => layer.id)).toEqual([
            'background',
            'base-raster-layer',
            'label-raster-layer',
        ]);
    });

    it('builds a 3D terrain style with DEM terrain and hillshade sources', () => {
        const style = createMapLibreTerrainStyle({
            tileUrl: 'https://tiles.example/{z}/{x}/{y}.png',
            backgroundColor: '#dbeafe',
            showTiles: true,
        });
        const expectedDemSource = {
            type: 'raster-dem',
            url: MAPLIBRE_TERRAIN_DEM_TILEJSON_URL,
            tileSize: MAPLIBRE_TERRAIN_DEM_TILE_SIZE,
            maxzoom: MAPLIBRE_TERRAIN_DEM_MAXZOOM,
            encoding: MAPLIBRE_TERRAIN_DEM_ENCODING,
        };

        expect(style.sources).toMatchObject({
            osm: expect.objectContaining({
                type: 'raster',
                tiles: ['https://tiles.example/{z}/{x}/{y}.png'],
            }),
            [MAPLIBRE_TERRAIN_SOURCE_ID]: expect.objectContaining(expectedDemSource),
            [MAPLIBRE_HILLSHADE_SOURCE_ID]: expect.objectContaining(expectedDemSource),
        });
        expect(style.layers).toEqual(expect.arrayContaining([
            expect.objectContaining({ id: 'osm', type: 'raster' }),
            expect.objectContaining({ id: MAPLIBRE_HILLSHADE_LAYER_ID, type: 'hillshade' }),
        ]));
        expect(style.terrain).toMatchObject({
            source: MAPLIBRE_TERRAIN_SOURCE_ID,
            exaggeration: MAPLIBRE_TERRAIN_EXAGGERATION,
        });
        expect(style.sky).toEqual({});
    });

    it('can build a 3D raster style without baked-in terrain for toggle-controlled layers', () => {
        const style = createMapLibreTerrainStyle({
            tileUrl: 'https://tiles.example/{z}/{x}/{y}.png',
            labelTileUrl: 'https://tiles.example/labels/{z}/{x}/{y}.png',
            backgroundColor: '#dbeafe',
            showTiles: true,
            terrainEnabled: false,
        });

        expect(style.sources).toMatchObject({
            osm: expect.objectContaining({
                type: 'raster',
                tiles: ['https://tiles.example/{z}/{x}/{y}.png'],
            }),
            labels: expect.objectContaining({
                type: 'raster',
                tiles: ['https://tiles.example/labels/{z}/{x}/{y}.png'],
            }),
        });
        expect(style.sources).not.toHaveProperty(MAPLIBRE_TERRAIN_SOURCE_ID);
        expect(style.sources).not.toHaveProperty(MAPLIBRE_HILLSHADE_SOURCE_ID);
        expect(style.layers).toEqual(expect.arrayContaining([
            expect.objectContaining({ id: 'osm', type: 'raster' }),
            expect.objectContaining({ id: 'labels', type: 'raster' }),
        ]));
        expect(style.layers).not.toEqual(expect.arrayContaining([
            expect.objectContaining({ id: MAPLIBRE_HILLSHADE_LAYER_ID }),
        ]));
        expect(style.terrain).toBeUndefined();
        expect(style.sky).toBeUndefined();
    });

    it('creates a capped Terrarium DEM source for Mapterhorn elevation tiles', () => {
        expect(createMapLibreTerrainDemSource()).toMatchObject({
            type: 'raster-dem',
            url: 'https://tiles.mapterhorn.com/tilejson.json',
            tileSize: 512,
            maxzoom: 12,
            encoding: 'terrarium',
        });
    });

    it('creates an AWS Mapzen Terrarium DEM source when selected', () => {
        expect(createMapLibreTerrainDemSource('AWS_MAPZEN')).toMatchObject({
            type: 'raster-dem',
            tiles: ['https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png'],
            tileSize: 256,
            encoding: 'terrarium',
            maxzoom: 15,
        });
    });

    it('translates world and screen coordinates through the adapter', () => {
        const map = {
            getBounds: () => ({
                getNorth: () => 60,
                getSouth: () => 40,
                getEast: () => 25,
                getWest: () => 5,
            }),
            unproject: vi.fn(([x, y]) => ({ lat: y / 10, lng: x / 10 })),
            project: vi.fn(([lng, lat]) => ({ x: lng * 10, y: lat * 10 })),
            getCenter: () => ({ lat: 51.5, lng: -0.09 }),
            getZoom: () => 7,
        };

        const adapter = createMapLibreMapEngineAdapter({
            engineId: 'maplibre',
            getMap: () => map as never,
            getContainerRect: () => ({
                left: 20,
                top: 30,
                width: 200,
                height: 100,
                right: 220,
                bottom: 130,
                x: 20,
                y: 30,
                toJSON: () => '',
            } as DOMRect),
            getCamera: () => ({ center: { lat: 51.5, lng: -0.09 }, zoom: 7 }),
            setCamera: vi.fn(),
        });

        expect(adapter.screenToWorld(40, 60)).toEqual({ lat: 3, lng: 2 });
        expect(adapter.screenToWorld(5, 10)).toBeNull();
        expect(adapter.worldToScreen({ lat: 4, lng: 3 })).toEqual({ x: 50, y: 70 });
        expect(adapter.getViewportBounds()).toEqual({
            north: 60,
            south: 40,
            east: 25,
            west: 5,
        });
    });

    it('queries rendered buildings with point tolerance and stable feature metadata', () => {
        const queryRenderedFeatures = vi.fn(() => [{
            id: 123,
            sourceLayer: 'building',
            layer: { id: 'building-3d', type: 'fill-extrusion' },
            properties: { building: 'yes', render_height: 24, render_min_height: 3 },
            geometry: {
                type: 'Polygon',
                coordinates: [[
                    [10, 50],
                    [11, 50],
                    [11, 51],
                    [10, 51],
                    [10, 50],
                ]],
            },
        }]);
        const map = {
            getBounds: () => ({
                getNorth: () => 60,
                getSouth: () => 40,
                getEast: () => 25,
                getWest: () => 5,
            }),
            getStyle: () => ({
                layers: [{ id: 'building-3d', type: 'fill-extrusion', 'source-layer': 'building' }],
            }),
            queryRenderedFeatures,
            unproject: vi.fn(),
            project: vi.fn(),
            getCenter: () => ({ lat: 51.5, lng: -0.09 }),
        };

        const adapter = createMapLibreMapEngineAdapter({
            engineId: 'maplibre-3d',
            getMap: () => map as never,
            getContainerRect: () => ({
                left: 20,
                top: 30,
                width: 200,
                height: 100,
                right: 220,
                bottom: 130,
                x: 20,
                y: 30,
                toJSON: () => '',
            } as DOMRect),
            getCamera: () => ({ center: { lat: 51.5, lng: -0.09 }, zoom: 7 }),
            setCamera: vi.fn(),
        });

        expect(adapter.queryRenderedBuildingAtScreenPoint?.(40, 60)).toEqual(expect.objectContaining({
            sourceFeatureId: expect.stringContaining('building-3d:building:123:'),
            sourceLayerId: 'building',
            heightMeters: 24,
            baseMeters: 3,
            footprint: [
                { lng: 10, lat: 50 },
                { lng: 11, lat: 50 },
                { lng: 11, lat: 51 },
                { lng: 10, lat: 51 },
            ],
        }));
        expect(queryRenderedFeatures).toHaveBeenCalledWith(
            [[15, 25], [25, 35]],
            { layers: ['building-3d'] },
        );
    });

    it('allows callers to widen rendered building point hit testing for touch input', () => {
        const queryRenderedFeatures = vi.fn(() => []);
        const map = {
            getBounds: vi.fn(),
            getStyle: () => ({
                layers: [{ id: 'building-3d', type: 'fill-extrusion', 'source-layer': 'building' }],
            }),
            queryRenderedFeatures,
            unproject: vi.fn(),
            project: vi.fn(),
            getCenter: () => ({ lat: 51.5, lng: -0.09 }),
        };

        const adapter = createMapLibreMapEngineAdapter({
            engineId: 'maplibre-3d',
            getMap: () => map as never,
            getContainerRect: () => ({
                left: 20,
                top: 30,
                width: 200,
                height: 100,
                right: 220,
                bottom: 130,
                x: 20,
                y: 30,
                toJSON: () => '',
            } as DOMRect),
            getCamera: () => ({ center: { lat: 51.5, lng: -0.09 }, zoom: 7 }),
            setCamera: vi.fn(),
        });

        adapter.queryRenderedBuildingAtScreenPoint?.(40, 60, { hitTolerancePx: 18 });

        expect(queryRenderedFeatures).toHaveBeenCalledWith(
            [[2, 12], [38, 48]],
            { layers: ['building-3d'] },
        );
    });

    it('keeps distinct building candidates separate even when rendered feature ids are shared', () => {
        const firstPart = {
            id: 123,
            sourceLayer: 'building',
            layer: { id: 'building-3d', type: 'fill-extrusion' },
            properties: { building: 'yes', render_height: 18 },
            geometry: {
                type: 'Polygon',
                coordinates: [[
                    [10, 50],
                    [10.1, 50],
                    [10.1, 50.1],
                    [10, 50.1],
                    [10, 50],
                ]],
            },
        };
        const secondPart = {
            ...firstPart,
            properties: { building: 'yes', render_height: 24 },
            geometry: {
                type: 'MultiPolygon',
                coordinates: [
                    [[
                        [11, 51],
                        [11.1, 51],
                        [11.1, 51.1],
                        [11, 51.1],
                        [11, 51],
                    ]],
                    [[
                        [12, 52],
                        [12.2, 52],
                        [12.2, 52.2],
                        [12, 52.2],
                        [12, 52],
                    ]],
                ],
            },
        };
        const queryRenderedFeatures = vi.fn(() => [firstPart, secondPart]);
        const map = {
            getBounds: vi.fn(),
            getStyle: () => ({
                layers: [{ id: 'building-3d', type: 'fill-extrusion', 'source-layer': 'building' }],
            }),
            queryRenderedFeatures,
            unproject: vi.fn(),
            project: vi.fn(),
            getCenter: () => ({ lat: 51.5, lng: -0.09 }),
        };

        const adapter = createMapLibreMapEngineAdapter({
            engineId: 'maplibre-3d',
            getMap: () => map as never,
            getContainerRect: () => ({
                left: 20,
                top: 30,
                width: 200,
                height: 100,
                right: 220,
                bottom: 130,
                x: 20,
                y: 30,
                toJSON: () => '',
            } as DOMRect),
            getCamera: () => ({ center: { lat: 51.5, lng: -0.09 }, zoom: 7 }),
            setCamera: vi.fn(),
        });

        const buildings = adapter.queryRenderedBuildingsInScreenBox?.(40, 60, 140, 120) ?? [];

        expect(buildings).toHaveLength(3);
        expect(new Set(buildings.map((building) => building.sourceFeatureId)).size).toBe(3);
        expect(buildings[0]?.heightMeters).toBe(18);
        expect(buildings[1]?.heightMeters).toBe(24);
        expect(buildings[2]?.heightMeters).toBe(24);
        expect(buildings[1]?.footprints).toBeUndefined();
        expect(buildings[2]?.footprints).toBeUndefined();
        expect(queryRenderedFeatures).toHaveBeenCalledTimes(1);
    });

    it('uses only the clicked footprint from oversized multipolygon building features', () => {
        const feature = {
            id: 123,
            sourceLayer: 'building',
            layer: { id: 'building-3d', type: 'fill-extrusion' },
            properties: { building: 'yes', render_height: 18 },
            geometry: {
                type: 'MultiPolygon',
                coordinates: [
                    [[
                        [10, 10],
                        [20, 10],
                        [20, 20],
                        [10, 20],
                        [10, 10],
                    ]],
                    [[
                        [100, 100],
                        [120, 100],
                        [120, 120],
                        [100, 120],
                        [100, 100],
                    ]],
                ],
            },
        };
        const queryRenderedFeatures = vi.fn(() => [feature]);
        const map = {
            getBounds: vi.fn(),
            getStyle: () => ({
                layers: [{ id: 'building-3d', type: 'fill-extrusion', 'source-layer': 'building' }],
            }),
            queryRenderedFeatures,
            unproject: vi.fn(),
            project: vi.fn(([lng, lat]) => ({ x: lng, y: lat })),
            getCenter: () => ({ lat: 0, lng: 0 }),
        };

        const adapter = createMapLibreMapEngineAdapter({
            engineId: 'maplibre-3d',
            getMap: () => map as never,
            getContainerRect: () => ({
                left: 0,
                top: 0,
                width: 200,
                height: 200,
                right: 200,
                bottom: 200,
                x: 0,
                y: 0,
                toJSON: () => '',
            } as DOMRect),
            getCamera: () => ({ center: { lat: 0, lng: 0 }, zoom: 16 }),
            setCamera: vi.fn(),
        });

        const building = adapter.queryRenderedBuildingAtScreenPoint?.(15, 15);

        expect(building?.footprints).toBeUndefined();
        expect(building?.footprint).toEqual([
            { lng: 10, lat: 10 },
            { lng: 20, lat: 10 },
            { lng: 20, lat: 20 },
            { lng: 10, lat: 20 },
        ]);
        expect(building?.sourceFeatureId).toContain('10.0000000,10.0000000');
        expect(building?.sourceFeatureId).not.toContain('100.0000000,100.0000000');
    });

    it('keeps point hits from rendered 3D buildings even when the 2D footprint projection misses the click pixel', () => {
        const feature = {
            id: 123,
            sourceLayer: 'building',
            layer: { id: 'building-3d', type: 'fill-extrusion' },
            properties: { building: 'yes', render_height: 18 },
            geometry: {
                type: 'Polygon',
                coordinates: [[
                    [10, 10],
                    [20, 10],
                    [20, 20],
                    [10, 20],
                    [10, 10],
                ]],
            },
        };
        const queryRenderedFeatures = vi.fn(() => [feature]);
        const map = {
            getBounds: vi.fn(),
            getStyle: () => ({
                layers: [{ id: 'building-3d', type: 'fill-extrusion', 'source-layer': 'building' }],
            }),
            queryRenderedFeatures,
            unproject: vi.fn(),
            // Simulates a pitched/extruded rendered hit where the roof/wall pixel is offset
            // from the ground footprint projection.
            project: vi.fn(([lng, lat]) => ({ x: lng + 100, y: lat + 100 })),
            getCenter: () => ({ lat: 0, lng: 0 }),
        };

        const adapter = createMapLibreMapEngineAdapter({
            engineId: 'maplibre-3d',
            getMap: () => map as never,
            getContainerRect: () => ({
                left: 0,
                top: 0,
                width: 200,
                height: 200,
                right: 200,
                bottom: 200,
                x: 0,
                y: 0,
                toJSON: () => '',
            } as DOMRect),
            getCamera: () => ({ center: { lat: 0, lng: 0 }, zoom: 16, pitch: 60 }),
            setCamera: vi.fn(),
        });

        expect(adapter.queryRenderedBuildingAtScreenPoint?.(15, 15)).toEqual(expect.objectContaining({
            sourceFeatureId: expect.stringContaining('building-3d:building:123:'),
            footprint: [
                { lng: 10, lat: 10 },
                { lng: 20, lat: 10 },
                { lng: 20, lat: 20 },
                { lng: 10, lat: 20 },
            ],
        }));
    });

    it('filters oversized multipolygon box queries to footprints inside the screen box', () => {
        const feature = {
            id: 123,
            sourceLayer: 'building',
            layer: { id: 'building-3d', type: 'fill-extrusion' },
            properties: { building: 'yes', render_height: 18 },
            geometry: {
                type: 'MultiPolygon',
                coordinates: [
                    [[
                        [10, 10],
                        [20, 10],
                        [20, 20],
                        [10, 20],
                        [10, 10],
                    ]],
                    [[
                        [100, 100],
                        [120, 100],
                        [120, 120],
                        [100, 120],
                        [100, 100],
                    ]],
                ],
            },
        };
        const queryRenderedFeatures = vi.fn(() => [feature]);
        const map = {
            getBounds: vi.fn(),
            getStyle: () => ({
                layers: [{ id: 'building-3d', type: 'fill-extrusion', 'source-layer': 'building' }],
            }),
            queryRenderedFeatures,
            unproject: vi.fn(),
            project: vi.fn(([lng, lat]) => ({ x: lng, y: lat })),
            getCenter: () => ({ lat: 0, lng: 0 }),
        };

        const adapter = createMapLibreMapEngineAdapter({
            engineId: 'maplibre-3d',
            getMap: () => map as never,
            getContainerRect: () => ({
                left: 0,
                top: 0,
                width: 200,
                height: 200,
                right: 200,
                bottom: 200,
                x: 0,
                y: 0,
                toJSON: () => '',
            } as DOMRect),
            getCamera: () => ({ center: { lat: 0, lng: 0 }, zoom: 16 }),
            setCamera: vi.fn(),
        });

        const buildings = adapter.queryRenderedBuildingsInScreenBox?.(0, 0, 30, 30) ?? [];

        expect(buildings).toHaveLength(1);
        expect(buildings[0]?.footprint).toEqual([
            { lng: 10, lat: 10 },
            { lng: 20, lat: 10 },
            { lng: 20, lat: 20 },
            { lng: 10, lat: 20 },
        ]);
    });

    it('queries and deduplicates rendered buildings in a screen box', () => {
        const feature = {
            layer: { id: 'building-fill', type: 'fill' },
            properties: { building: 'yes', levels: 2 },
            geometry: {
                type: 'Polygon',
                coordinates: [[
                    [10, 50],
                    [11, 50],
                    [11, 51],
                    [10, 51],
                    [10, 50],
                ]],
            },
        };
        const queryRenderedFeatures = vi.fn(() => [feature, feature]);
        const map = {
            getBounds: vi.fn(),
            getStyle: () => ({
                layers: [{ id: 'building-fill', type: 'fill', 'source-layer': 'building' }],
            }),
            queryRenderedFeatures,
            unproject: vi.fn(),
            project: vi.fn(),
            getCenter: () => ({ lat: 51.5, lng: -0.09 }),
        };

        const adapter = createMapLibreMapEngineAdapter({
            engineId: 'maplibre',
            getMap: () => map as never,
            getContainerRect: () => ({
                left: 20,
                top: 30,
                width: 200,
                height: 100,
                right: 220,
                bottom: 130,
                x: 20,
                y: 30,
                toJSON: () => '',
            } as DOMRect),
            getCamera: () => ({ center: { lat: 51.5, lng: -0.09 }, zoom: 7 }),
            setCamera: vi.fn(),
        });

        const buildings = adapter.queryRenderedBuildingsInScreenBox?.(100, 80, 40, 60) ?? [];

        expect(buildings).toHaveLength(1);
        expect(buildings[0]).toEqual(expect.objectContaining({
            sourceFeatureId: 'building-fill:50.0000000,10.0000000|50.0000000,11.0000000|51.0000000,11.0000000|51.0000000,10.0000000',
            heightMeters: 6,
        }));
        expect(queryRenderedFeatures).toHaveBeenCalledWith(
            [[20, 30], [80, 50]],
            { layers: ['building-fill'] },
        );
    });

    it('keeps positions on the map when it is panned past the 180th meridian', () => {
        // The view runs from 178 east to 178 west, which MapLibre counts as 182.
        const map = {
            getBounds: () => ({ getNorth: () => 1, getSouth: () => -1, getEast: () => 182, getWest: () => 178 }),
            unproject: ([x, y]: [number, number]) => ({ lat: 1 - y / 50, lng: 178 + x / 50 }),
            project: ([lng, lat]: [number, number]) => ({ x: (lng - 178) * 50, y: (1 - lat) * 50 }),
            getCenter: () => ({ lat: 0, lng: 180 }),
        };
        const adapter = createMapLibreMapEngineAdapter({
            engineId: 'maplibre',
            getMap: () => map as never,
            getContainerRect: () => ({ left: 0, top: 0, width: 200, height: 100 } as DOMRect),
            getCamera: () => ({ center: { lat: 0, lng: 180 }, zoom: 7 }),
            setCamera: vi.fn(),
        });

        const clicked = adapter.screenToWorld(150, 50);
        expect(clicked).toEqual({ lat: 0, lng: -179 });
        expect(adapter.worldToScreen(clicked!)).toEqual({ x: 150, y: 50 });
        expect(adapter.worldToScreen({ lat: 0, lng: 179 })).toEqual({ x: 50, y: 50 });
    });

    it('reports the same bounds whichever copy of the world is in view', () => {
        const map = { getBounds: () => ({ getNorth: () => 1, getSouth: () => -1, getEast: () => 372, getWest: () => 370 }) };
        const adapter = createMapLibreMapEngineAdapter({
            engineId: 'maplibre',
            getMap: () => map as never,
            getContainerRect: () => null,
            getCamera: () => ({ center: { lat: 0, lng: 371 }, zoom: 7 }),
            setCamera: vi.fn(),
        });

        expect(adapter.getViewportBounds()).toEqual({ north: 1, south: -1, east: 12, west: 10 });
    });
});
