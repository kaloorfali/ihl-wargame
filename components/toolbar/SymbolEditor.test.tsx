import type { ComponentProps } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UnitDefinition, UnitCategory } from '../../types';
import { Faction } from '../../types';
import { DEFAULT_APP6_SYMBOL_OPTIONS } from '../../constants';
import SymbolEditor from './SymbolEditor';
import { loadCountryFlags } from '../../services/milsymbol/countryFlags';

const categories: UnitCategory[] = [
    { id: 'cat_land', label: 'Land Forces', order: 0, isDefault: false },
];

const createProps = (overrides: Partial<ComponentProps<typeof SymbolEditor>> = {}): ComponentProps<typeof SymbolEditor> => ({
    isOpen: true,
    onClose: vi.fn(),
    unitDefinitions: [],
    setUnitDefinitions: vi.fn(),
    selectedFaction: Faction.BLUE,
    categories,
    onAddCategory: vi.fn((label: string) => `cat_${label}`),
    onDeleteCategory: vi.fn(),
    ...overrides,
});

const enableAdvanced = () => {
    fireEvent.click(screen.getByRole('button', { name: /^Advanced$/i }));
};

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(() => {
    window.localStorage.clear();
});

describe('SymbolEditor', () => {
    it('creates standards-backed unit templates from the unified builder', () => {
        const setUnitDefinitions = vi.fn();
        const onClose = vi.fn();

        render(<SymbolEditor {...createProps({ setUnitDefinitions, onClose })} />);

        expect(screen.getByRole('dialog', { name: /create unit template/i })).toBeInTheDocument();
        expect(screen.getByLabelText('Name')).toBeInTheDocument();
        expect(screen.getByText('Symbol Source')).toBeInTheDocument();
        expect(screen.getByLabelText(/catalog search/i)).toBeInTheDocument();
        expect(screen.queryByLabelText(/unit category/i)).not.toBeInTheDocument();
        expect(screen.getByLabelText(/library category/i)).toBeInTheDocument();
        expect(screen.getByRole('option', { name: 'Land Forces' })).toBeInTheDocument();
        expect(screen.getByLabelText(/affiliation/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/battle dimension/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/^status$/i)).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: /^APP-6$/i })).toHaveAttribute('aria-selected', 'true');
        expect(screen.queryByRole('tab', { name: /MIL-STD-2525/i })).not.toBeInTheDocument();
        expect(screen.getByRole('tab', { name: /App Library/i })).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Heavy Armor' } });
        fireEvent.change(screen.getByLabelText(/library category/i), { target: { value: 'cat_land' } });
        fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

        expect(setUnitDefinitions).toHaveBeenCalledTimes(1);
        const createdDefinition = setUnitDefinitions.mock.calls[0][0][0] as UnitDefinition;
        expect(createdDefinition.label).toBe('Heavy Armor');
        expect(createdDefinition.symbol).toMatchObject({
            type: 'MILSYMBOL',
            lastModified: 'MILSYMBOL',
            colorStrategy: 'CUSTOM',
            milsymbolOptions: DEFAULT_APP6_SYMBOL_OPTIONS,
        });
        expect(createdDefinition.canonicalSidc).toBe('130310001412110000000000000000');
        expect(createdDefinition.categoryId).toBe('cat_land');
        expect(createdDefinition.standard).toBe('APP-6');
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('keeps the unit template builder single-column until wide desktop', () => {
        render(<SymbolEditor {...createProps()} />);

        const layout = screen.getByTestId('unit-template-layout');
        expect(layout).toHaveClass('xl:grid-cols-[20rem_minmax(0,1fr)]');
        expect(layout.className).not.toContain('md:grid-cols');
        expect(layout.className).not.toContain('lg:grid-cols');

        const dialogSurface = screen.getByRole('dialog').firstElementChild as HTMLElement;
        expect(dialogSurface).toHaveClass('sm:h-[calc(100dvh-2rem)]');
        expect(dialogSurface).toHaveClass('xl:max-w-7xl');
    });

    it('hides advanced milsymbol options and training metadata by default', () => {
        render(<SymbolEditor {...createProps()} />);

        expect(screen.queryByText('Training Metadata')).not.toBeInTheDocument();
        expect(screen.queryByText('Appearance')).not.toBeInTheDocument();
        expect(screen.queryByLabelText(/manual sidc/i)).not.toBeInTheDocument();
        expect(screen.queryByLabelText(/default label/i)).not.toBeInTheDocument();
        expect(screen.queryByLabelText(/unit category/i)).not.toBeInTheDocument();
        expect(screen.getByLabelText(/library category/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/affiliation/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/battle dimension/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/^status$/i)).toBeInTheDocument();
        expect(screen.queryByLabelText(/function id/i)).not.toBeInTheDocument();
    });

    it('reveals milsymbol options, manual SIDC, and training metadata in Advanced mode', () => {
        const setUnitDefinitions = vi.fn();
        render(<SymbolEditor {...createProps({ setUnitDefinitions })} />);

        enableAdvanced();

        expect(screen.getByRole('button', { name: /Light\s*Light standard palette/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Transparent\s*Old faction-colored translucent style/i })).toBeInTheDocument();
        expect(screen.getByLabelText(/manual sidc/i)).toBeInTheDocument();
        expect(screen.getByText('Guided APP-6 Builder')).toBeInTheDocument();
        expect(screen.getByText('Training Metadata')).toBeInTheDocument();
        expect(
            screen.getByLabelText(/affiliation/i).compareDocumentPosition(screen.getByLabelText(/manual sidc/i))
            & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();

        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Signal Platoon' } });
        fireEvent.change(screen.getByPlaceholderText('Unit Name'), { target: { value: 'RAVEN' } });
        fireEvent.click(screen.getByRole('button', { name: /Custom Color\s*One saved symbol color/i }));
        fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

        expect(setUnitDefinitions).toHaveBeenCalledTimes(1);
        const createdDefinition = setUnitDefinitions.mock.calls[0][0][0] as UnitDefinition;
        expect(createdDefinition.symbol).toMatchObject({
            type: 'MILSYMBOL',
            colorStrategy: 'CUSTOM',
            milsymbolOptions: {
                uniqueDesignation: 'RAVEN',
            },
        });
    });

    it('keeps the old faction-colored transparent style selectable', () => {
        const setUnitDefinitions = vi.fn();
        render(<SymbolEditor {...createProps({ setUnitDefinitions })} />);

        enableAdvanced();
        fireEvent.click(screen.getByRole('button', { name: /Transparent\s*Old faction-colored translucent style/i }));

        const infoTextCard = screen.getByText('Text Color').closest('div');
        expect(infoTextCard).not.toBeNull();
        const infoTextHexInput = within(infoTextCard as HTMLElement).getByRole('textbox');
        expect(infoTextHexInput).not.toBeDisabled();

        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Signal Platoon' } });
        fireEvent.change(screen.getByPlaceholderText('Unit Name'), { target: { value: 'RAVEN' } });
        fireEvent.change(infoTextHexInput, { target: { value: '#ffcc00' } });
        fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

        const createdDefinition = setUnitDefinitions.mock.calls[0][0][0] as UnitDefinition;
        expect(createdDefinition.symbol).toMatchObject({
            type: 'MILSYMBOL',
            colorStrategy: 'FACTION',
            milsymbolOptions: {
                uniqueDesignation: 'RAVEN',
                infoColor: '#ffcc00',
            },
        });
    });

    it('saves one-click standard color scheme presets', () => {
        const setUnitDefinitions = vi.fn();
        render(<SymbolEditor {...createProps({ setUnitDefinitions })} />);

        enableAdvanced();

        fireEvent.click(screen.getByRole('button', { name: /No Fill\s*Frame and icon only/i }));
        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'No Fill Infantry' } });
        fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

        const createdDefinition = setUnitDefinitions.mock.calls[0][0][0] as UnitDefinition;
        expect(createdDefinition.symbol).toMatchObject({
            type: 'MILSYMBOL',
            colorStrategy: 'FACTION',
            milsymbolOptions: {
                fill: false,
                frame: true,
                icon: true,
            },
        });
    });

    it('saves bundled light, medium, and dark color modes as standards-backed styles', () => {
        const setUnitDefinitions = vi.fn();
        render(<SymbolEditor {...createProps({ setUnitDefinitions })} />);

        enableAdvanced();

        fireEvent.click(screen.getByRole('button', { name: /Medium\s*Medium standard palette/i }));
        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Medium Infantry' } });
        fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

        const createdDefinition = setUnitDefinitions.mock.calls[0][0][0] as UnitDefinition;
        expect(createdDefinition.symbol).toMatchObject({
            type: 'MILSYMBOL',
            colorStrategy: 'CUSTOM',
            milsymbolOptions: {
                colorMode: 'Medium',
                fill: true,
                frame: true,
                icon: true,
            },
        });
    });

    it('uses guided symbol-set, main-icon, and modifier choices to resolve the numeric SIDC', () => {
        const setUnitDefinitions = vi.fn();
        render(<SymbolEditor {...createProps({ setUnitDefinitions })} />);

        enableAdvanced();

        fireEvent.change(screen.getByLabelText(/symbol set/i), { target: { value: '01' } });
        expect(screen.getAllByRole('option', { name: /^Fixed Wing$/i }).length).toBeGreaterThan(0);

        fireEvent.change(screen.getByLabelText(/main icon/i), { target: { value: '110100' } });
        fireEvent.change(screen.getByLabelText(/first icon modifier/i), { target: { value: '102' } });
        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Guided Fixed Wing' } });
        fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

        const createdDefinition = setUnitDefinitions.mock.calls[0][0][0] as UnitDefinition;
        expect(createdDefinition.canonicalSidc).toBe('130301001411010002001000000000');
        expect(createdDefinition.symbol).toMatchObject({
            type: 'MILSYMBOL',
            sidc: '130301001411010002001000000000',
        });
    });

    it('uses a concrete main icon when changing symbol set without another icon choice', () => {
        const setUnitDefinitions = vi.fn();
        render(<SymbolEditor {...createProps({ setUnitDefinitions })} />);

        enableAdvanced();

        fireEvent.change(screen.getByLabelText(/symbol set/i), { target: { value: '01' } });
        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Generic Air' } });
        fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

        const createdDefinition = setUnitDefinitions.mock.calls[0][0][0] as UnitDefinition;
        expect(createdDefinition.canonicalSidc).toBe('130301001411000000000000000000');
        expect(createdDefinition.canonicalSidc).not.toBe('130301001400000000000000000000');
    });

    it('saves country flags and full-frame flag color mode', async () => {
        await loadCountryFlags();
        const setUnitDefinitions = vi.fn();
        render(<SymbolEditor {...createProps({ setUnitDefinitions })} />);

        enableAdvanced();

        const fullFrameButton = screen.getByRole('button', { name: /Full Frame Flag\s*Flag-style full frame/i });
        expect(decodeURIComponent(fullFrameButton.querySelector('img')?.getAttribute('src') || '')).toContain('ihl-flag-nato');

        fireEvent.click(fullFrameButton);
        fireEvent.change(screen.getByLabelText(/country/i), { target: { value: 'SWE' } });

        const stackPanel = screen.getByText('Stack').parentElement as HTMLElement;
        const stackPreviews = Array.from(stackPanel.querySelectorAll('img'));
        expect(stackPreviews).toHaveLength(6);
        expect(stackPreviews.every(image => decodeURIComponent(image.getAttribute('src') || '').includes('ihl-flag-swe'))).toBe(true);

        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Swedish Flag Fill' } });
        fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

        const createdDefinition = setUnitDefinitions.mock.calls[0][0][0] as UnitDefinition;
        expect(createdDefinition.symbol).toMatchObject({
            type: 'MILSYMBOL',
            colorStrategy: 'CUSTOM',
            milsymbolOptions: {
                country_flag: 'SWE',
                full_frame_flag: true,
            },
        });
    });

    it('repairs placeholder numeric SIDCs by adding a concrete main icon', async () => {
        const setUnitDefinitions = vi.fn();
        render(<SymbolEditor {...createProps({ setUnitDefinitions })} />);

        enableAdvanced();

        const manualSidcInput = screen.getByLabelText(/manual sidc/i);
        fireEvent.focus(manualSidcInput);
        fireEvent.change(manualSidcInput, { target: { value: '130310000000000000000000000000' } });
        fireEvent.blur(manualSidcInput);

        await waitFor(() => {
            expect(screen.getByText('130310000012110000000000000000')).toBeInTheDocument();
        });

        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Repaired Generic Land' } });
        fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

        const createdDefinition = setUnitDefinitions.mock.calls[0][0][0] as UnitDefinition;
        expect(createdDefinition.canonicalSidc).toBe('130310000012110000000000000000');
        expect(createdDefinition.canonicalSidc).not.toBe('130310000000000000000000000000');
    });

    it('removes the modern numeric example presets from the catalog', () => {
        render(<SymbolEditor {...createProps()} />);

        fireEvent.change(screen.getByLabelText(/catalog search/i), { target: { value: 'modern numeric' } });

        expect(screen.queryByText(/Modern Numeric Land Equipment/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/Modern Numeric Ground Unit/i)).not.toBeInTheDocument();
        expect(screen.getByText('No matching templates.')).toBeInTheDocument();
    });

    it('applies the current SIDC basics to catalog presets', () => {
        const setUnitDefinitions = vi.fn();

        render(<SymbolEditor {...createProps({ setUnitDefinitions })} />);

        fireEvent.change(screen.getByLabelText(/affiliation/i), { target: { value: 'H' } });
        fireEvent.change(screen.getByLabelText(/catalog search/i), { target: { value: 'mortar' } });

        expect(screen.getByText('SHGPUCFM-------')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /Mortar/i }));
        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Hostile Mortar' } });
        fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

        expect(setUnitDefinitions).toHaveBeenCalledTimes(1);
        const createdDefinition = setUnitDefinitions.mock.calls[0][0][0] as UnitDefinition;
        expect(createdDefinition.label).toBe('Hostile Mortar');
        expect(createdDefinition.canonicalSidc).toBe('SHGPUCFM-------');
        expect(createdDefinition.symbol).toMatchObject({
            type: 'MILSYMBOL',
            sidc: 'SHGPUCFM-------',
        });
    });

    it('exposes app library, text, and upload as peer symbol modes', () => {
        render(<SymbolEditor {...createProps()} />);

        fireEvent.click(screen.getByRole('tab', { name: /App Library/i }));
        expect(screen.queryByLabelText(/catalog search/i)).not.toBeInTheDocument();
        expect(screen.getByText('Custom Preview')).toBeInTheDocument();
        expect(screen.getByLabelText(/use infantry app-library symbol/i).querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 100 100');

        fireEvent.click(screen.getByRole('tab', { name: /^Text$/i }));
        expect(screen.getByPlaceholderText(/Enter 1-3 characters/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('tab', { name: /^Upload$/i }));
        expect(screen.getByText(/Upload image/i)).toBeInTheDocument();
    });

    it('saves framed app-library symbols without forcing milsymbol rendering', () => {
        const setUnitDefinitions = vi.fn();
        render(<SymbolEditor {...createProps({ setUnitDefinitions })} />);

        fireEvent.click(screen.getByRole('tab', { name: /App Library/i }));
        fireEvent.click(screen.getByLabelText(/use infantry app-library symbol/i));
        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Framed Infantry' } });
        fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

        const createdDefinition = setUnitDefinitions.mock.calls[0][0][0] as UnitDefinition;
        expect(createdDefinition.symbol).toMatchObject({
            type: 'SVG',
            svgKey: 'INFANTRY',
            lastModified: 'SVG',
        });
        expect(createdDefinition.canonicalSidc).toBeUndefined();
        expect(createdDefinition.standard).toBeUndefined();
    });

    it('saves standards templates as APP-6 from the single standards tab', () => {
        const setUnitDefinitions = vi.fn();
        render(<SymbolEditor {...createProps({ setUnitDefinitions })} />);

        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'APP-6 Team' } });
        expect(screen.getByRole('tab', { name: /^APP-6$/i })).toHaveAttribute('aria-selected', 'true');
        fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

        const createdDefinition = setUnitDefinitions.mock.calls[0][0][0] as UnitDefinition;
        expect(createdDefinition.standard).toBe('APP-6');
    });

    it('adds capabilities on blur without a separate add button (advanced mode)', () => {
        render(<SymbolEditor {...createProps()} />);

        enableAdvanced();

        const capabilityInput = screen.getByPlaceholderText('Add capability (e.g. Direct Fire)');
        fireEvent.change(capabilityInput, { target: { value: 'Direct Fire' } });
        fireEvent.blur(capabilityInput);

        expect(screen.getByText('Direct Fire')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /add capability/i })).not.toBeInTheDocument();
    });

    it('auto-enables Advanced mode when editing a template with advanced fields', () => {
        const editingDef: UnitDefinition = {
            id: 'hq',
            label: 'Forward HQ',
            symbol: {
                type: 'TEXT',
                text: 'HQ',
                lastModified: 'TEXT',
            },
            type: 'STRUCTURE',
            categoryId: 'cat_land',
            capabilities: ['Command'],
            context: 'Shared context',
        };

        render(<SymbolEditor {...createProps({ editingDef })} />);

        expect(screen.getByRole('button', { name: /^Update$/i })).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: /^Text$/i })).toHaveAttribute('aria-selected', 'true');
        expect(screen.getByDisplayValue('Shared context')).toBeInTheDocument();
        expect(screen.getByText('Command')).toBeInTheDocument();
        expect(screen.getByText('Training Metadata')).toBeInTheDocument();
    });

    it('keeps custom symbols in custom mode when stale standards metadata exists', () => {
        const editingDef: UnitDefinition = {
            id: 'stale-custom',
            label: 'Command Post',
            symbol: {
                type: 'TEXT',
                text: 'CP',
                sidc: 'SFGPUCI--------',
                lastModified: 'TEXT',
            },
            type: 'STRUCTURE',
            canonicalSidc: 'SHGPUCI--------',
            standard: 'APP-6',
        };

        render(<SymbolEditor {...createProps({ editingDef })} />);

        expect(screen.queryByLabelText(/catalog search/i)).not.toBeInTheDocument();
        expect(screen.getByRole('tab', { name: /^Text$/i })).toHaveAttribute('aria-selected', 'true');
        expect(screen.getByDisplayValue('CP')).toBeInTheDocument();
    });

    it('stays usable after switching modes repeatedly', () => {
        const setUnitDefinitions = vi.fn();
        const onClose = vi.fn();

        render(<SymbolEditor {...createProps({ setUnitDefinitions, onClose })} />);
        enableAdvanced();

        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Attack Helo' } });
        fireEvent.change(screen.getByLabelText(/manual sidc/i), { target: { value: 'SFAPMHA--------' } });

        fireEvent.click(screen.getByRole('tab', { name: /^Upload$/i }));
        fireEvent.click(screen.getByRole('tab', { name: /^APP-6$/i }));
        fireEvent.click(screen.getByRole('tab', { name: /^Text$/i }));
        fireEvent.click(screen.getByRole('tab', { name: /^APP-6$/i }));

        const manualSidcInput = screen.getByLabelText(/manual sidc/i);
        fireEvent.focus(manualSidcInput);
        fireEvent.change(manualSidcInput, { target: { value: 'SFAPMFQ--------' } });

        expect(screen.getByDisplayValue('SFAPMFQ--------')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

        expect(setUnitDefinitions).toHaveBeenCalledTimes(1);
        const createdDefinition = setUnitDefinitions.mock.calls[0][0][0] as UnitDefinition;
        expect(createdDefinition.standard).toBe('APP-6');
        expect(createdDefinition.canonicalSidc).toBe('SFAPMFQ--------');
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('blocks save when the standards SIDC is invalid', async () => {
        render(<SymbolEditor {...createProps()} />);
        enableAdvanced();

        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Broken SIDC' } });
        fireEvent.focus(screen.getByLabelText(/manual sidc/i));
        fireEvent.change(screen.getByLabelText(/manual sidc/i), { target: { value: 'SFGPUUF--------' } });
        fireEvent.blur(screen.getByLabelText(/manual sidc/i));

        await waitFor(() => {
            expect(screen.getByRole('button', { name: /^Save$/i })).toBeDisabled();
        });
        expect(screen.getByText('Invalid SIDC')).toBeInTheDocument();
    });
});
