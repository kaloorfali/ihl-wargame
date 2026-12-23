import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TopBar from './TopBar';
import { IMAGE_FILE_ACCEPT } from '../utils/fileUtils';
import { MOBILE_BREAKPOINT } from '../utils/panelVisibility';

vi.mock('../contexts/AuthContext', () => ({
    useAuth: () => ({
        user: { id: 'user-1', email: 'user@example.com' },
        profile: { display_name: 'Tester' },
        signOut: vi.fn(),
        loading: false,
    }),
}));

function renderTopBar(overrides: Partial<React.ComponentProps<typeof TopBar>> = {}) {
    return render(
        <TopBar
            scenarioName="Operation Test"
            onRename={() => {}}
            onNew={() => {}}
            onExport={() => {}}
            onImport={() => {}}
            onOpenSettings={() => {}}
            uiTheme="DARK"
            colorMode="STANDARD"
            viewMode="STANDARD"
            onSetViewMode={() => {}}
            mapEngine="maplibre-3d"
            onSetMapEngine={() => {}}
            mapTheme="DARK"
            onSetMapTheme={() => {}}
            showMapLabels={true}
            onSetShowMapLabels={() => {}}
            mapGlobeEnabled={false}
            onSetMapGlobeEnabled={() => {}}
            mapSkyEnabled={false}
            onSetMapSkyEnabled={() => {}}
            displaySettingsProps={{
                showGrid: false,
                setShowGrid: vi.fn(),
                snapToGrid: false,
                setSnapToGrid: vi.fn(),
                symbolSize: 32,
                setSymbolSize: vi.fn(),
                arrowThickness: 4,
                setArrowThickness: vi.fn(),
                gridType: 'RECT',
                setGridType: vi.fn(),
                gridSize: 1000,
                setGridSize: vi.fn(),
                gridSnapAnchor: 'JUNCTION',
                setGridSnapAnchor: vi.fn(),
                showLabels: true,
                setShowLabels: vi.fn(),
                showUnitLabels: true,
                setShowUnitLabels: vi.fn(),
                showStatus: true,
                setShowStatus: vi.fn(),
            }}
            {...overrides}
        />
    );
}

function createPngFile(name = 'overlay.png') {
    return new File([
        new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    ], name, { type: 'image/png' });
}

function setViewportWidth(width: number) {
    Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: width,
    });
    window.dispatchEvent(new Event('resize'));
}

describe('TopBar', () => {
    beforeEach(() => {
        setViewportWidth(MOBILE_BREAKPOINT + 180);
    });

    it('exposes cloud saves from the compact/mobile menu', () => {
        const onOpenCloudSaves = vi.fn();

        setViewportWidth(MOBILE_BREAKPOINT - 1);
        renderTopBar({ onOpenCloudSaves });

        fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
        fireEvent.click(screen.getByRole('menuitem', { name: 'Cloud Saves...' }));

        expect(onOpenCloudSaves).toHaveBeenCalledTimes(1);
    });

    it('opens the compact menu as a scrollable modal', () => {
        setViewportWidth(MOBILE_BREAKPOINT - 1);
        renderTopBar();

        fireEvent.click(screen.getByRole('button', { name: 'Menu' }));

        const dialog = screen.getByRole('dialog', { name: 'Menu' });
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(within(dialog).getByRole('menu', { name: 'Compact top bar menu' })).toHaveClass('overflow-y-auto');

        fireEvent.click(within(dialog).getByRole('button', { name: 'Close menu' }));

        expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
    });

    it('uses the compact menu at tablet landscape widths', () => {
        setViewportWidth(MOBILE_BREAKPOINT - 76);
        renderTopBar();

        expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Map' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Open application settings' })).toBeInTheDocument();
    });

    it('switches between MapLibre map engines from the desktop menu', () => {
        const onSetMapEngine = vi.fn();

        renderTopBar({ mapEngine: 'maplibre-3d', onSetMapEngine });

        fireEvent.click(screen.getByRole('button', { name: 'Map' }));
        const menu = within(screen.getByRole('menu', { name: 'Map settings menu' }));
        expect(menu.getByRole('menuitem', { name: '3D' })).toBeInTheDocument();
        fireEvent.click(menu.getByRole('menuitem', { name: '2D' }));

        expect(onSetMapEngine).toHaveBeenCalledWith('maplibre');
    });

    it('filters base layers to the selected map engine', () => {
        const mapLibreRender = renderTopBar({ mapEngine: 'maplibre', mapTheme: 'DARK' });

        fireEvent.click(screen.getByRole('button', { name: 'Map' }));
        let menu = within(screen.getByRole('menu', { name: 'Map settings menu' }));

        expect(menu.getByRole('menuitem', { name: 'Dark Mode' })).toBeInTheDocument();
        expect(menu.getByRole('menuitem', { name: 'OSM' })).toBeInTheDocument();
        expect(menu.getByRole('menuitem', { name: 'Open Topo Map' })).toBeInTheDocument();
        expect(menu.getByRole('menuitem', { name: 'ESRI World Imagery' })).toBeInTheDocument();
        expect(menu.getByRole('menuitem', { name: 'Terrain Map' })).toBeInTheDocument();
        expect(menu.getByRole('menuitem', { name: 'Positron' })).toBeInTheDocument();
        expect(menu.getByRole('menuitem', { name: 'Bright' })).toBeInTheDocument();
        expect(menu.getByRole('menuitem', { name: 'Liberty' })).toBeInTheDocument();
        expect(menu.queryByRole('menuitem', { name: 'OpenFreeMap 3D' })).not.toBeInTheDocument();

        mapLibreRender.unmount();
        const mapLibre3dRender = renderTopBar({ mapEngine: 'maplibre-3d', mapTheme: 'DARK' });
        fireEvent.click(screen.getByRole('button', { name: 'Map' }));
        menu = within(screen.getByRole('menu', { name: 'Map settings menu' }));

        expect(menu.getByRole('menuitem', { name: 'Dark Mode' })).toBeInTheDocument();
        expect(menu.getByRole('menuitem', { name: 'Open Topo Map' })).toBeInTheDocument();
        expect(menu.getByRole('menuitem', { name: 'ESRI World Imagery' })).toBeInTheDocument();
        expect(menu.getByRole('menuitem', { name: 'Terrain Map' })).toBeInTheDocument();
        expect(menu.getByRole('menuitem', { name: 'Positron' })).toBeInTheDocument();
        expect(menu.getByRole('menuitem', { name: 'Bright' })).toBeInTheDocument();
        expect(menu.getByRole('menuitem', { name: 'Liberty' })).toBeInTheDocument();
        expect(menu.queryByRole('menuitem', { name: 'OpenFreeMap 3D' })).not.toBeInTheDocument();

        mapLibre3dRender.unmount();
        renderTopBar({ mapEngine: 'blank', mapTheme: 'DARK' });
        fireEvent.click(screen.getByRole('button', { name: 'Map' }));
        menu = within(screen.getByRole('menu', { name: 'Map settings menu' }));

        expect(menu.queryByText('Base Layer')).not.toBeInTheDocument();
    });

    it('keeps globe and sky controls out of the top-bar map menu', () => {
        const onSetMapGlobeEnabled = vi.fn();
        const onSetMapSkyEnabled = vi.fn();
        renderTopBar({
            mapEngine: 'maplibre-3d',
            mapGlobeEnabled: true,
            onSetMapGlobeEnabled,
            mapSkyEnabled: false,
            onSetMapSkyEnabled,
        });

        fireEvent.click(screen.getByRole('button', { name: 'Map' }));
        const menu = within(screen.getByRole('menu', { name: 'Map settings menu' }));

        expect(menu.queryByText('3D Options')).not.toBeInTheDocument();
        expect(menu.queryByRole('menuitem', { name: 'Globe' })).not.toBeInTheDocument();
        expect(menu.queryByRole('menuitem', { name: 'Sky' })).not.toBeInTheDocument();
        expect(onSetMapGlobeEnabled).not.toHaveBeenCalled();
        expect(onSetMapSkyEnabled).not.toHaveBeenCalled();
    });

    it('toggles location labels from the desktop map menu', () => {
        const onSetShowMapLabels = vi.fn();

        renderTopBar({ showMapLabels: true, onSetShowMapLabels });

        fireEvent.click(screen.getByRole('button', { name: 'Map' }));
        const menu = within(screen.getByRole('menu', { name: 'Map settings menu' }));
        const locationLabels = menu.getByRole('menuitem', { name: 'Location Labels' });
        const checkIcon = locationLabels.querySelector('svg');

        expect(checkIcon).toHaveClass('opacity-100');
        expect(locationLabels.querySelector('.animate-pulse')).not.toBeInTheDocument();

        fireEvent.click(locationLabels);

        expect(onSetShowMapLabels).toHaveBeenCalledWith(false);
    });

    it('places base layers in a separate desktop map menu column', () => {
        renderTopBar({ mapEngine: 'maplibre-3d', mapTheme: 'DARK' });

        fireEvent.click(screen.getByRole('button', { name: 'Map' }));
        const menu = screen.getByRole('menu', { name: 'Map settings menu' });
        const layout = menu.firstElementChild;

        expect(layout).toHaveClass('grid');
        expect(layout).toHaveClass('grid-cols-[13rem_minmax(15rem,1fr)]');
        expect(within(menu).getByRole('group', { name: 'Map engine and utilities' })).toBeInTheDocument();
        expect(within(menu).getByRole('group', { name: 'Base layer' })).toBeInTheDocument();
        expect(within(menu).getByRole('menuitem', { name: 'Upload Custom Map' })).toBeInTheDocument();
        expect(within(menu).getByRole('menuitem', { name: 'Reset Map' })).toBeInTheDocument();
    });

    it('turns the IHL searcher on and off', () => {
        const onSetViewMode = vi.fn();
        const { unmount } = renderTopBar({ onSetViewMode });
        const button = screen.getByRole('button', { name: 'IHL Searcher' });
        expect(button).toHaveAttribute('aria-pressed', 'false');
        fireEvent.click(button);
        expect(onSetViewMode).toHaveBeenLastCalledWith('IHL_SEARCHER');
        unmount();

        renderTopBar({ onSetViewMode, viewMode: 'IHL_SEARCHER' });
        fireEvent.click(screen.getByRole('button', { name: 'IHL Searcher' }));
        expect(onSetViewMode).toHaveBeenLastCalledWith('STANDARD');
    });

    it('opens the ready-made scenarios', () => {
        const onOpenDrills = vi.fn();
        renderTopBar({ onOpenDrills });

        fireEvent.click(screen.getByRole('button', { name: 'Scenarios' }));
        expect(onOpenDrills).toHaveBeenCalledOnce();
    });

    it('uses high-contrast styling for active compact menu options', () => {
        setViewportWidth(MOBILE_BREAKPOINT - 1);
        renderTopBar({ colorMode: 'HIGH_CONTRAST', mapEngine: 'maplibre' });

        fireEvent.click(screen.getByRole('button', { name: 'Menu' }));

        const activeEngine = screen
            .getAllByRole('button', { name: '2D' })
            .find((button) => button.getAttribute('title') === '2D map engine.');
        expect(activeEngine).toBeDefined();
        expect(activeEngine?.className).toContain('bg-yellow-400/20');
    });

    it('opens the display menu and toggles the map grid', () => {
        const setShowGrid = vi.fn();
        const setSnapToGrid = vi.fn();

        renderTopBar({
            displaySettingsProps: {
                showGrid: false,
                setShowGrid,
                snapToGrid: false,
                setSnapToGrid,
                symbolSize: 32,
                setSymbolSize: vi.fn(),
                arrowThickness: 4,
                setArrowThickness: vi.fn(),
                gridType: 'RECT',
                setGridType: vi.fn(),
                gridSize: 1000,
                setGridSize: vi.fn(),
                gridSnapAnchor: 'JUNCTION',
                setGridSnapAnchor: vi.fn(),
                showLabels: true,
                setShowLabels: vi.fn(),
                showUnitLabels: true,
                setShowUnitLabels: vi.fn(),
                showStatus: true,
                setShowStatus: vi.fn(),
            },
        });

        fireEvent.click(screen.getByRole('button', { name: 'Display' }));
        fireEvent.click(screen.getByRole('button', { name: 'Snap to grid' }));

        expect(setShowGrid).toHaveBeenCalledWith(true);
        expect(setSnapToGrid).toHaveBeenCalledWith(true);
    });

    it('supports keyboard open and escape close with focus restoration', async () => {
        renderTopBar();

        const fileButton = screen.getByRole('button', { name: 'File' });
        fileButton.focus();

        fireEvent.keyDown(fileButton, { key: 'ArrowDown' });

        const firstMenuItem = screen.getByRole('menuitem', { name: 'New Scenario' });
        await waitFor(() => expect(firstMenuItem).toHaveFocus());

        fireEvent.keyDown(firstMenuItem, { key: 'Escape' });

        await waitFor(() => expect(fileButton).toHaveFocus());
        expect(screen.queryByRole('menuitem', { name: 'New Scenario' })).not.toBeInTheDocument();
    });

    it('shows the save status chip in the desktop bar', () => {
        renderTopBar({
            activeProjectName: 'Atlas',
            saveStatus: 'saving',
        });

        expect(
            screen.getByRole('button', { name: 'Scenario storage status: Saving' })
        ).toBeInTheDocument();
        expect(screen.queryByText('Atlas')).not.toBeInTheDocument();
    });

    it('shows an active cloud project as cloud saved before the next autosave', () => {
        renderTopBar({
            activeProjectName: 'Atlas',
            saveStatus: 'idle',
            lastSavedAt: null,
        });

        expect(
            screen.getByRole('button', { name: 'Scenario storage status: Autosave active for Atlas' })
        ).toBeInTheDocument();
        expect(screen.getByText('Cloud saved')).toBeInTheDocument();
    });

    it('shows autosave readiness instead of local-only when no project exists yet', () => {
        renderTopBar({
            activeProjectName: null,
            autosaveEnabled: true,
            saveStatus: 'idle',
            hasUnsavedCloudChanges: false,
        });

        expect(
            screen.getByRole('button', {
                name: 'Scenario storage status: Autosave active; the next edit will create a cloud project',
            })
        ).toBeInTheDocument();
        expect(screen.getByText('Autosave ready')).toBeInTheDocument();
    });

    it('uses viewer identity in audience view even when authenticated', () => {
        renderTopBar({
            isAudienceView: true,
            viewerName: 'Observer',
        });

        expect(screen.getByRole('button', { name: 'Viewer profile: Observer' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Account menu for/i })).not.toBeInTheDocument();
    });

    it('locks audience display settings when the presenter disables viewer changes', () => {
        const onOpenSettings = vi.fn();

        renderTopBar({
            isAudienceView: true,
            viewerName: 'Observer',
            canOpenSettings: false,
            onOpenSettings,
        });

        const identityButton = screen.getByRole('button', { name: 'Viewer profile: Observer' });
        const settingsButton = screen.getByRole('button', { name: 'Open application settings' });

        expect(identityButton).toBeDisabled();
        expect(settingsButton).toBeDisabled();

        fireEvent.click(identityButton);
        fireEvent.click(settingsButton);

        expect(onOpenSettings).not.toHaveBeenCalled();
    });

    it('accepts .wargame scenario imports', () => {
        renderTopBar();

        const input = screen.getByLabelText('Import scenario file');
        expect(input).toHaveAttribute('accept', '.json,.wargame');
    });

    it('limits image overlay imports to supported raster formats', () => {
        renderTopBar();

        expect(screen.getByLabelText('Upload custom map image')).toHaveAttribute(
            'accept',
            IMAGE_FILE_ACCEPT
        );
        expect(screen.getByLabelText('Upload picture overlay')).toHaveAttribute(
            'accept',
            IMAGE_FILE_ACCEPT
        );
    });

    it('opens hidden image inputs from the map upload menu actions', () => {
        const inputClickSpy = vi
            .spyOn(HTMLInputElement.prototype, 'click')
            .mockImplementation(() => undefined);

        renderTopBar();

        fireEvent.click(screen.getByRole('button', { name: 'Map' }));
        fireEvent.click(screen.getByRole('menuitem', { name: 'Upload Custom Map' }));
        expect(inputClickSpy).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: 'Map' }));
        fireEvent.click(screen.getByRole('menuitem', { name: 'Upload Picture' }));
        expect(inputClickSpy).toHaveBeenCalledTimes(2);

        inputClickSpy.mockRestore();
    });

    it('adds uploaded custom maps as locked viewport overlays and switches to blank map', async () => {
        const onAddImage = vi.fn();
        const onSetMapEngine = vi.fn();

        renderTopBar({ onAddImage, onSetMapEngine });

        fireEvent.change(screen.getByLabelText('Upload custom map image'), {
            target: { files: [createPngFile('custom-map.png')] },
        });

        await waitFor(() => {
            expect(onAddImage).toHaveBeenCalledWith(
                expect.stringMatching(/^data:image\/png;base64,/),
                expect.objectContaining({
                    fitToViewport: true,
                    label: 'Custom Map',
                    opacity: 1,
                    locked: true,
                })
            );
        });
        expect(onSetMapEngine).toHaveBeenCalledWith('blank');
    });

    it('adds uploaded pictures as editable picture overlays without changing map engine', async () => {
        const onAddImage = vi.fn();
        const onSetMapEngine = vi.fn();

        renderTopBar({ onAddImage, onSetMapEngine });

        fireEvent.change(screen.getByLabelText('Upload picture overlay'), {
            target: { files: [createPngFile('picture.png')] },
        });

        await waitFor(() => {
            expect(onAddImage).toHaveBeenCalledWith(
                expect.stringMatching(/^data:image\/png;base64,/),
                expect.objectContaining({
                    label: 'Picture Overlay',
                    opacity: 0.85,
                    locked: false,
                })
            );
        });
        expect(onSetMapEngine).not.toHaveBeenCalled();
    });

    it('rejects unsupported map image uploads before adding overlays', async () => {
        const onAddImage = vi.fn();
        const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});

        renderTopBar({ onAddImage });

        const svgFile = new File(['<svg onload="alert(1)"></svg>'], 'bad.svg', {
            type: 'image/svg+xml',
        });
        fireEvent.change(screen.getByLabelText('Upload custom map image'), {
            target: { files: [svgFile] },
        });

        await waitFor(() => {
            expect(alertSpy).toHaveBeenCalledWith(expect.stringContaining('Unsupported image type'));
        });
        expect(onAddImage).not.toHaveBeenCalled();

        alertSpy.mockRestore();
    });
});
