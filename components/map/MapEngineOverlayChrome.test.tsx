import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapEngineAdapter } from '../../services/map/contracts';
import MapEngineOverlayChrome from './MapEngineOverlayChrome';

const baseAdapter: MapEngineAdapter = {
    id: 'maplibre-3d',
    project: (point) => ({ x: point.lng, y: point.lat }),
    unproject: (point) => ({ lat: point.y, lng: point.x }),
    screenToWorld: () => ({ lat: 59.12345, lng: 10.54321 }),
    worldToScreen: (point) => ({ x: point.lng * 100, y: point.lat * 100 }),
    getCamera: () => ({ center: { lat: 59, lng: 10 }, zoom: 14, bearing: 0, pitch: 70 }),
    setCamera: vi.fn(),
    getViewportBounds: () => ({ north: 60, south: 58, east: 11, west: 9 }),
    distance: () => 1000,
};

function renderOverlay(overrides: Partial<React.ComponentProps<typeof MapEngineOverlayChrome>> = {}) {
    return render(
        <MapEngineOverlayChrome
            adapter={baseAdapter}
            currentCamera={{ center: { lat: 59, lng: 10 }, zoom: 14, bearing: 0, pitch: 70 }}
            currentBounds={{ north: 60, south: 58, east: 11, west: 9 }}
            uiTheme="DARK"
            showMapControls={true}
            showLegend={false}
            colorMode="STANDARD"
            mapTheme="DARK"
            factions={[]}
            hiddenFactions={[]}
            onToggleFactionVisibility={vi.fn()}
            activeSiteCategories={[]}
            {...overrides}
        />
    );
}

function dispatchPointerEvent(target: EventTarget, type: string, props: Partial<PointerEvent>) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperties(event, Object.fromEntries(
        Object.entries(props).map(([key, value]) => [key, { configurable: true, value }]),
    ));
    target.dispatchEvent(event);
}

describe('MapEngineOverlayChrome', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        const store = new Map<string, string>();
        vi.mocked(localStorage.getItem).mockImplementation((key) => store.get(key) ?? null);
        vi.mocked(localStorage.setItem).mockImplementation((key, value) => { store.set(key, value); });
        Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', {
            configurable: true,
            value: vi.fn(),
        });
        Object.defineProperty(HTMLElement.prototype, 'releasePointerCapture', {
            configurable: true,
            value: vi.fn(),
        });
        Object.defineProperty(HTMLElement.prototype, 'hasPointerCapture', {
            configurable: true,
            value: vi.fn(() => true),
        });
    });

    afterEach(() => {
        cleanup();
    });

    it('renders layer, zoom, and reset north controls as four visual columns', () => {
        const onSetMapTerrainEnabled = vi.fn();
        const onSetMapBuildingsEnabled = vi.fn();
        const onSetMapGlobeEnabled = vi.fn();
        const onSetMapSkyEnabled = vi.fn();

        renderOverlay({
            showLegend: true,
            mapTerrainEnabled: true,
            onSetMapTerrainEnabled,
            mapBuildingsEnabled: false,
            onSetMapBuildingsEnabled,
            mapGlobeEnabled: true,
            onSetMapGlobeEnabled,
            mapSkyEnabled: false,
            onSetMapSkyEnabled,
        });

        const terrain = screen.getByRole('button', { name: 'Toggle 3D terrain' });
        const buildings = screen.getByRole('button', { name: 'Toggle 3D buildings' });
        const globe = screen.getByRole('button', { name: 'Toggle globe projection' });
        const sky = screen.getByRole('button', { name: 'Toggle sky' });
        const mapControls = screen.getByLabelText('Map controls');
        const zoomControls = screen.getByLabelText('Map zoom controls');
        const primaryLayerControls = screen.getByLabelText('Map primary layer controls');
        const secondaryLayerControls = screen.getByLabelText('Map secondary layer controls');
        const resetNorth = screen.getByRole('button', { name: /Reset map north/ });
        const mapControlsSecondaryColumn = mapControls.children[1];
        const mapControlsTopRow = mapControlsSecondaryColumn.children[0];

        expect(mapControls.className).not.toContain('bg-[#1c1c1e]/95');
        expect(mapControls.children[0]).toBe(primaryLayerControls);
        expect(mapControlsTopRow.children[0]).toBe(secondaryLayerControls);
        const cameraControls = mapControlsTopRow.children[1].children[0];
        expect(cameraControls.children[0]).toBe(zoomControls);
        expect(cameraControls.children[1]).toBe(resetNorth);
        expect(primaryLayerControls.children).toHaveLength(3);
        expect(secondaryLayerControls.children).toHaveLength(2);
        expect(primaryLayerControls).toContainElement(terrain);
        expect(primaryLayerControls).toContainElement(buildings);
        expect(primaryLayerControls).toContainElement(globe);
        expect(secondaryLayerControls).toContainElement(sky);
        expect(primaryLayerControls).not.toContainElement(screen.getByRole('button', { name: 'Zoom in' }));
        expect(secondaryLayerControls).not.toContainElement(screen.getByRole('button', { name: 'Zoom in' }));
        expect(screen.queryByRole('button', { name: 'Rotate map left' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Rotate map right' })).not.toBeInTheDocument();
        expect(zoomControls).toContainElement(screen.getByRole('button', { name: 'Zoom in' }));
        expect(screen.getByRole('button', { name: 'Zoom in' }).className).toContain('bg-[#1c1c1e]/95');
        const legend = within(secondaryLayerControls).getByRole('button', { name: 'Open map legend' });
        expect(secondaryLayerControls).toContainElement(legend);
        expect(terrain).toHaveAttribute('aria-pressed', 'true');
        expect(buildings).toHaveAttribute('aria-pressed', 'false');
        expect(globe).toHaveAttribute('aria-pressed', 'true');
        expect(sky).toHaveAttribute('aria-pressed', 'false');

        fireEvent.click(terrain);
        fireEvent.click(buildings);
        fireEvent.click(globe);
        fireEvent.click(sky);

        expect(onSetMapTerrainEnabled).toHaveBeenCalledWith(false);
        expect(onSetMapBuildingsEnabled).toHaveBeenCalledWith(true);
        expect(onSetMapGlobeEnabled).toHaveBeenCalledWith(false);
        expect(onSetMapSkyEnabled).toHaveBeenCalledWith(true);
    });

    it('minimizes to one button, keeps the phases, and remembers the choice', () => {
        const props = { showLegend: true, onNavigatePhase: vi.fn(), currentPhaseIndex: 0, phaseCount: 2 };
        renderOverlay(props);
        fireEvent.click(screen.getByRole('button', { name: 'Minimize map controls' }));

        const names = () => screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'));
        expect(names()).toEqual(['Show map controls', 'Previous phase', 'Next phase']);

        cleanup();
        renderOverlay(props);
        expect(names()).toHaveLength(3);
        fireEvent.click(screen.getByRole('button', { name: 'Show map controls' }));
        expect(screen.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Toggle 3D terrain' })).toBeInTheDocument();
    });

    it('hides globe and sky layer controls outside the 3D engine', () => {
        renderOverlay({
            adapter: { ...baseAdapter, id: 'maplibre' },
            showLegend: true,
        });

        expect(screen.queryByRole('button', { name: 'Toggle globe projection' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Toggle sky' })).not.toBeInTheDocument();
    });

    it('can show viewer navigation controls without 3D layer buttons', () => {
        renderOverlay({
            showLegend: true,
            showMapLayerControls: false,
        });

        expect(screen.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Reset map north/ })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Open map legend' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Toggle 3D terrain' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Toggle 3D buildings' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Toggle globe projection' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Toggle sky' })).not.toBeInTheDocument();
    });

    it('locks viewer camera controls while the viewer camera is synced', () => {
        const setCamera = vi.fn();

        renderOverlay({
            adapter: { ...baseAdapter, setCamera },
            forcedView: { center: { lat: 59, lng: 10 }, zoom: 14, bearing: 20, pitch: 45 },
            currentCamera: { center: { lat: 59, lng: 10 }, zoom: 14, bearing: 20, pitch: 45 },
            showLegend: true,
        });

        expect(screen.queryByRole('button', { name: 'Zoom in' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Reset map north/ })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Toggle 3D terrain' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Open map legend' })).toBeInTheDocument();
        expect(setCamera).not.toHaveBeenCalled();
    });

    it('shows the right scale when zoomed out and when the map is turned', () => {
        // One degree is 10 pixels, so 100 pixels are ten degrees: about 570 km at 59 degrees north.
        const { unmount } = renderOverlay({
            adapter: { ...baseAdapter, worldToScreen: (point) => ({ x: point.lng * 10, y: point.lat * 10 }) },
        });
        expect(screen.getByLabelText('Map scale: 500 km')).toBeInTheDocument();
        unmount();

        renderOverlay({
            adapter: { ...baseAdapter, worldToScreen: (point) => ({ x: point.lat * 10, y: point.lng * 10 }) },
        });
        expect(screen.getByLabelText('Map scale: 500 km')).toBeInTheDocument();
    });

    it('uses a grey panel for the scale and coordinate readout', () => {
        renderOverlay();

        expect(screen.getByLabelText(/Map scale:/).className).toContain('bg-neutral-800/80');
        expect(screen.getByText('Move cursor for coordinates')).toBeInTheDocument();
    });

    it('skips coordinate projection while a panel drag or resize handle owns the pointer', () => {
        const screenToWorld = vi.fn(() => ({ lat: 59.12345, lng: 10.54321 }));
        renderOverlay({
            adapter: {
                ...baseAdapter,
                screenToWorld,
            },
        });
        const dragHandle = document.createElement('button');
        dragHandle.dataset.dragHandle = 'true';
        document.body.appendChild(dragHandle);

        dispatchPointerEvent(dragHandle, 'pointermove', {
            pointerId: 4,
            clientX: 120,
            clientY: 80,
        });

        expect(screenToWorld).not.toHaveBeenCalled();
        dragHandle.remove();
    });

    it('uses accessibility palette colors for active protected-site legend controls', () => {
        renderOverlay({
            showLegend: true,
            colorMode: 'DEUTERANOPIA',
            activeSiteCategories: ['HOSPITAL'],
        });

        fireEvent.click(screen.getByRole('button', { name: 'Open map legend' }));

        const medicalButton = screen.getByRole('button', { name: 'Hide medical sites' });
        expect(medicalButton).toHaveStyle({ color: 'rgb(249, 115, 22)' });
        expect(medicalButton.className).not.toContain('text-red-400');
    });

    it('keeps reset north drag control without explicit rotate buttons', () => {
        const setCamera = vi.fn();

        renderOverlay({
            adapter: { ...baseAdapter, setCamera },
            currentCamera: { center: { lat: 59, lng: 10 }, zoom: 14, bearing: 30, pitch: 0 },
        });

        expect(screen.queryByRole('button', { name: 'Rotate map left' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Rotate map right' })).not.toBeInTheDocument();
        const resetNorth = screen.getByRole('button', { name: /Reset map north/ });

        expect(resetNorth).toHaveAttribute('title', 'Reset north. Drag to rotate and tilt.');

        fireEvent.click(resetNorth);

        expect(setCamera).toHaveBeenCalledWith({
            center: { lat: 59, lng: 10 },
            zoom: 14,
            bearing: 0,
            pitch: 0,
        });
    });

    it('rotates and tilts from the first touch drag even when the pointer leaves the button', () => {
        const setCamera = vi.fn();
        renderOverlay({
            adapter: { ...baseAdapter, setCamera },
            currentCamera: { center: { lat: 59, lng: 10 }, zoom: 14, bearing: 10, pitch: 40 },
        });

        const resetNorth = screen.getByRole('button', { name: /Reset map north/ });

        dispatchPointerEvent(resetNorth, 'pointerdown', {
            pointerId: 5,
            pointerType: 'touch',
            button: -1,
            clientX: 100,
            clientY: 100,
        });
        dispatchPointerEvent(window, 'pointermove', {
            pointerId: 5,
            pointerType: 'touch',
            clientX: 120,
            clientY: 80,
        });

        expect(setCamera).toHaveBeenCalledWith({
            center: { lat: 59, lng: 10 },
            zoom: 14,
            bearing: 19,
            pitch: 50,
        }, { animate: false });

        dispatchPointerEvent(window, 'pointerup', {
            pointerId: 5,
            pointerType: 'touch',
            clientX: 120,
            clientY: 80,
        });
        fireEvent.click(resetNorth);

        expect(setCamera).toHaveBeenCalledTimes(1);
    });
});
