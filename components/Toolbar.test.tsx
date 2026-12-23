import type { ComponentProps } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FACTIONS, DEFAULT_UNIT_DEFINITIONS, migrateLegacyFactionDefinition } from '../constants';
import { ToolMode, type UnitDefinition } from '../types';
import Toolbar from './Toolbar';

const unitDefinitions: UnitDefinition[] = [
    { id: 'alpha', label: 'Alpha Team', symbol: 'A', type: 'LAND', canonicalSidc: 'SFGPUCI--------', categoryId: 'cat_land' },
    { id: 'bravo', label: 'Bravo Medics', symbol: 'B', type: 'LAND', defaultLabel: 'Medic Squad', categoryId: 'cat_land' },
    { id: 'hq', label: 'Forward HQ', symbol: 'H', type: 'STRUCTURE', categoryId: 'cat_structure' },
];

const libraryCategories = [
    { id: 'cat_land', label: 'Land Forces', order: 0, isDefault: true },
    { id: 'cat_air', label: 'Air', order: 1, isDefault: true },
    { id: 'cat_sea', label: 'Naval', order: 2, isDefault: true },
    { id: 'cat_structure', label: 'Structures', order: 3, isDefault: true },
];

const createTestFaction = (id: string, label: string, color: string) => migrateLegacyFactionDefinition({
    id,
    label,
    color,
    unitLibrary: {
        units: unitDefinitions,
        categories: libraryCategories,
    },
});

const createProps = (overrides: Partial<ComponentProps<typeof Toolbar>> = {}): ComponentProps<typeof Toolbar> => ({
    toolMode: ToolMode.SELECT,
    setToolMode: vi.fn(),
    selectedFaction: 'BLUE',
    setSelectedFaction: vi.fn(),
    selectedUnitType: '',
    setSelectedUnitType: vi.fn(),
    unitDefinitions,
    setUnitDefinitions: vi.fn(),
    factions: [
        createTestFaction('BLUE', 'Blue', '#3b82f6'),
        createTestFaction('RED', 'Red', '#ef4444'),
    ],
    setFactions: vi.fn(),
    arrowThickness: 3,
    setArrowThickness: vi.fn(),
    colorMode: 'STANDARD',
    symbolStandard: 'MIL-STD-2525',
    selectedZoneShape: 'CIRCLE',
    setSelectedZoneShape: vi.fn(),
    selectedZoneColor: '#fff',
    setSelectedZoneColor: vi.fn(),
    selectedZoneLabel: '',
    setSelectedZoneLabel: vi.fn(),
    selectedPenColor: '#fff',
    setSelectedPenColor: vi.fn(),
    markPersistence: 'PERMANENT',
    setMarkPersistence: vi.fn(),
    selectedArrowColor: '#fff',
    setSelectedArrowColor: vi.fn(),
    selectedArrowLabel: '',
    setSelectedArrowLabel: vi.fn(),
    uiTheme: 'DARK',
    activeArrowType: 'MOVEMENT',
    setActiveArrowType: vi.fn(),
    activeArrowPathMode: 'STRAIGHT',
    setActiveArrowPathMode: vi.fn(),
    ...overrides,
});

describe('Toolbar', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        (window.localStorage.getItem as unknown as ReturnType<typeof vi.fn>).mockReturnValue(null);
    });

    it('filters the library with the search input', () => {
        render(<Toolbar {...createProps()} />);

        fireEvent.change(screen.getByLabelText(/search library/i), { target: { value: 'bravo' } });

        expect(screen.getByText('Bravo Medics')).toBeInTheDocument();
        expect(screen.queryByText('Alpha Team')).not.toBeInTheDocument();
        expect(screen.queryByText('Forward HQ')).not.toBeInTheDocument();
        expect(screen.queryByRole('listbox', { name: /recently used units/i })).not.toBeInTheDocument();
    });

    it('keeps the left toolbar scrollable without showing the custom scrollbar', () => {
        render(<Toolbar {...createProps()} />);

        const toolbar = screen.getByRole('navigation', { name: /sandbox toolbar/i });

        expect(toolbar).toHaveClass('overflow-y-auto');
        expect(toolbar).toHaveClass('scrollbar-none');
        expect(toolbar).not.toHaveClass('custom-scrollbar');
    });

    it('lets pen and ruler tools choose temporary or permanent marks', () => {
        const setMarkPersistence = vi.fn();
        const { rerender } = render(<Toolbar {...createProps({
            toolMode: ToolMode.PEN,
            markPersistence: 'PERMANENT',
            setMarkPersistence,
        })} />);

        expect(screen.getByText(/pen color/i)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('radio', { name: /temporary marks/i }));
        expect(setMarkPersistence).toHaveBeenCalledWith('TEMPORARY');

        rerender(<Toolbar {...createProps({
            toolMode: ToolMode.MEASURE,
            markPersistence: 'TEMPORARY',
            setMarkPersistence,
        })} />);

        expect(screen.getByText(/ruler duration/i)).toBeInTheDocument();
        expect(screen.getByRole('radio', { name: /temporary marks/i })).toHaveAttribute('aria-checked', 'true');
    });

    it('matches standards metadata in library search', () => {
        render(<Toolbar {...createProps()} />);

        fireEvent.change(screen.getByLabelText(/search library/i), { target: { value: 'sfgpuci' } });

        expect(screen.getByText('Alpha Team')).toBeInTheDocument();
        expect(screen.queryByText('Bravo Medics')).not.toBeInTheDocument();
    });

    it('applies the active color profile to faction swatches', () => {
        render(<Toolbar {...createProps({ colorMode: 'PROTANOPIA' })} />);

        const redFactionButton = screen.getByRole('radio', { name: 'Select Red faction' });
        const swatch = redFactionButton.querySelector('[aria-hidden="true"]');

        expect(swatch).not.toBeNull();
        expect(window.getComputedStyle(swatch as HTMLElement).backgroundColor).toBe('rgb(234, 179, 8)');
    });

    it('supports the high-contrast faction palette', () => {
        render(<Toolbar {...createProps({ colorMode: 'HIGH_CONTRAST' })} />);

        const civilianFactionButton = screen.getByRole('radio', { name: 'Select Red faction' });
        const swatch = civilianFactionButton.querySelector('[aria-hidden="true"]');

        expect(swatch).not.toBeNull();
        expect(window.getComputedStyle(swatch as HTMLElement).backgroundColor).toBe('rgb(245, 158, 11)');
    });

    it('keeps milsymbol previews stable when the accessibility mode changes', () => {
        const { rerender } = render(<Toolbar {...createProps({ symbolStandard: 'MIL-STD-2525', colorMode: 'STANDARD' })} />);

        const standardSrc = (screen.getByAltText('Alpha Team') as HTMLImageElement).src;

        rerender(<Toolbar {...createProps({ symbolStandard: 'MIL-STD-2525', colorMode: 'HIGH_CONTRAST' })} />);

        const highContrastSrc = (screen.getByAltText('Alpha Team') as HTMLImageElement).src;

        expect(highContrastSrc).toBe(standardSrc);
    });

    it('tracks recently used units in most-recent-first order', () => {
        render(<Toolbar {...createProps()} />);

        fireEvent.click(screen.getByText('Bravo Medics'));
        fireEvent.click(screen.getByText('Alpha Team'));

        const recentList = screen.getByRole('listbox', { name: /recently used units/i });
        const recentOptions = within(recentList).getAllByRole('option');

        expect(recentOptions[0]).toHaveTextContent('Alpha Team');
        expect(recentOptions[1]).toHaveTextContent('Bravo Medics');
    });

    it('renders library categories from category assignments instead of generic type buckets', () => {
        render(<Toolbar {...createProps()} />);

        expect(screen.getByRole('button', { name: /land forces/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /structures/i })).toBeInTheDocument();
        expect(screen.queryByText('Units')).not.toBeInTheDocument();
    });

    it('uses the owning faction APP-6 library for BLUE/RED and CIV menus', () => {
        const { rerender } = render(<Toolbar {...createProps({
            factions: DEFAULT_FACTIONS,
            unitDefinitions: DEFAULT_UNIT_DEFINITIONS,
            selectedFaction: 'BLUE',
            symbolStandard: 'APP-6',
        })} />);

        expect(screen.getByText('Mechanized Infantry')).toBeInTheDocument();
        expect(screen.getByText('Air Defense')).toBeInTheDocument();
        expect(screen.queryByText('Hospital')).not.toBeInTheDocument();

        rerender(<Toolbar {...createProps({
            factions: DEFAULT_FACTIONS,
            unitDefinitions: DEFAULT_UNIT_DEFINITIONS,
            selectedFaction: 'CIV',
            symbolStandard: 'APP-6',
        })} />);

        expect(screen.getByText('Hospital')).toBeInTheDocument();
        expect(screen.getByText('Aid Convoy')).toBeInTheDocument();
        expect(screen.queryByText('Mechanized Infantry')).not.toBeInTheDocument();
    });

    it('allows the recent section to be collapsed', () => {
        render(<Toolbar {...createProps()} />);

        fireEvent.click(screen.getByText('Bravo Medics'));
        const recentToggle = screen.getByRole('button', { name: /recent/i });

        fireEvent.click(recentToggle);

        expect(screen.queryByRole('listbox', { name: /recently used units/i })).not.toBeInTheDocument();
    });

    it('allows library categories to be moved up and down in edit mode', () => {
        const setFactions = vi.fn();
        render(<Toolbar {...createProps({ setFactions })} />);

        fireEvent.click(screen.getByRole('button', { name: /edit library/i }));
        fireEvent.click(screen.getByRole('button', { name: /move land forces category down/i }));

        const nextFactions = setFactions.mock.calls[0][0];
        expect(nextFactions[0].unitLibrary.categories.map((category: { id: string }) => category.id).slice(0, 3)).toEqual([
            'cat_air',
            'cat_land',
            'cat_sea',
        ]);
    });

    it('allows library categories to be renamed inline in edit mode', () => {
        const setFactions = vi.fn();
        render(<Toolbar {...createProps({ setFactions })} />);

        fireEvent.click(screen.getByRole('button', { name: /edit library/i }));
        fireEvent.click(screen.getByRole('button', { name: /rename land forces category/i }));

        const renameInput = screen.getByRole('textbox', { name: /rename land forces category/i });
        fireEvent.change(renameInput, { target: { value: 'Ground Units' } });
        fireEvent.keyDown(renameInput, { key: 'Enter' });

        const nextFactions = setFactions.mock.calls[0][0];
        expect(nextFactions[0].unitLibrary.categories.find((category: { id: string }) => category.id === 'cat_land')?.label).toBe('Ground Units');
        expect(screen.queryByRole('textbox', { name: /rename land forces category/i })).not.toBeInTheDocument();
    });

    it('uncategorizes symbols when deleting a library category', () => {
        const setFactions = vi.fn();
        const setUnitDefinitions = vi.fn();
        const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);

        render(<Toolbar {...createProps({ setFactions, setUnitDefinitions })} />);

        fireEvent.click(screen.getByRole('button', { name: /edit library/i }));
        fireEvent.click(screen.getByRole('button', { name: /delete land forces category/i }));

        const nextFaction = setFactions.mock.calls[0][0][0];
        const nextDefinitions = nextFaction.unitLibrary.units;
        expect(nextDefinitions.find((definition: UnitDefinition) => definition.id === 'alpha')?.categoryId).toBeUndefined();
        expect(nextDefinitions.find((definition: UnitDefinition) => definition.id === 'bravo')?.categoryId).toBeUndefined();
        expect(nextDefinitions.find((definition: UnitDefinition) => definition.id === 'hq')?.categoryId).toBe('cat_structure');
        expect(nextFaction.unitLibrary.categories.some((category: { id: string }) => category.id === 'cat_land')).toBe(false);
        expect(setUnitDefinitions).not.toHaveBeenCalled();
        expect(confirmSpy).toHaveBeenCalled();
        confirmSpy.mockRestore();
    });

    it('disables tool buttons that are not in the allowed mode list', () => {
        const setToolMode = vi.fn();
        render(<Toolbar {...createProps({
            setToolMode,
            allowedToolModes: [ToolMode.SELECT, ToolMode.MEASURE],
        })} />);

        const addUnitButton = screen.getByRole('button', { name: /add unit tool/i });
        expect(addUnitButton).toBeDisabled();

        fireEvent.click(addUnitButton);
        expect(setToolMode).not.toHaveBeenCalledWith(ToolMode.PLACE_UNIT);

        fireEvent.click(screen.getByRole('button', { name: /measure tool/i }));
        expect(setToolMode).toHaveBeenCalledWith(ToolMode.MEASURE);
    });

    it('notifies the parent when a tool mode is selected', () => {
        const setToolMode = vi.fn();
        const onToolModeSelect = vi.fn();
        render(<Toolbar {...createProps({ setToolMode, onToolModeSelect })} />);

        fireEvent.click(screen.getByRole('button', { name: /classify tool/i }));

        expect(setToolMode).toHaveBeenCalledWith(ToolMode.CLASSIFY_BUILDING);
        expect(onToolModeSelect).toHaveBeenCalledWith(ToolMode.CLASSIFY_BUILDING);
    });

    it('can allow placement without exposing library or faction editing', () => {
        render(<Toolbar {...createProps({
            allowedToolModes: [ToolMode.SELECT, ToolMode.PLACE_UNIT],
            canEditLibrary: false,
            canEditFactions: false,
        })} />);

        expect(screen.queryByRole('button', { name: /edit library/i })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /create new symbol/i })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /add new faction/i })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /edit selected faction/i })).not.toBeInTheDocument();
    });

    it('sanitizes tool labels before storing them in placement state', () => {
        const setSelectedArrowLabel = vi.fn();
        render(<Toolbar {...createProps({
            toolMode: ToolMode.DRAW_ARROW,
            setSelectedArrowLabel,
        })} />);

        fireEvent.change(screen.getByPlaceholderText(/main effort/i), {
            target: { value: '<script>alert(1)</script>'.repeat(10) },
        });

        const [nextLabel] = setSelectedArrowLabel.mock.calls.at(-1) ?? [''];
        expect(nextLabel).not.toContain('<');
        expect(nextLabel).not.toContain('>');
        expect(nextLabel.length).toBeLessThanOrEqual(80);
    });
});
