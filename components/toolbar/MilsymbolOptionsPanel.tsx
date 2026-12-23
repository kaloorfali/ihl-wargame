import React, { useCallback, useId, useMemo, useState } from 'react';
import { ChevronDown, CircleDot, Palette, Search, Type } from 'lucide-react';
import type { MilSymbolColorMode, MilSymbolColorStrategy, MilSymbolStyleOptions, SymbolStandard } from '../../types';
import { generateSymbolDataUrl, type SymbolOptions } from '../../services/milsymbol';
import { useCountryFlagsLoaded } from '../../services/milsymbol/countryFlags';
import {
    findGuidedSymbolSet,
    GUIDED_COUNTRY_OPTIONS,
    GUIDED_SYMBOL_SETS,
    type GuidedSymbolSet,
    type GuidedSymbolOption,
} from '../../services/guidedMilsymbolCatalog';
import { getDefaultSidc, isNumericSidc, normalizeSidc } from '../../utils/symbology';

interface MilsymbolOptionsPanelProps {
    sidc: string;
    onSidcChange: (sidc: string) => void;
    standard?: Exclude<SymbolStandard, 'SIMPLIFIED'>;
    options: MilSymbolStyleOptions;
    onOptionsChange: React.Dispatch<React.SetStateAction<MilSymbolStyleOptions>>;
    colorStrategy: MilSymbolColorStrategy;
    onColorStrategyChange: (strategy: MilSymbolColorStrategy) => void;
}

type ColorSchemeId = 'APP' | 'NO_FILL' | 'FULL_FRAME' | 'LIGHT' | 'MEDIUM' | 'DARK' | 'CUSTOM';

const COLOR_SCHEMES: ReadonlyArray<{ value: ColorSchemeId; label: string; description: string }> = [
    { value: 'APP', label: 'Transparent', description: 'Old faction-colored translucent style' },
    { value: 'NO_FILL', label: 'No Fill', description: 'Frame and icon only' },
    { value: 'FULL_FRAME', label: 'Full Frame Flag', description: 'Flag-style full frame' },
    { value: 'LIGHT', label: 'Light', description: 'Light standard palette' },
    { value: 'MEDIUM', label: 'Medium', description: 'Medium standard palette' },
    { value: 'DARK', label: 'Dark', description: 'Dark standard palette' },
    { value: 'CUSTOM', label: 'Custom Color', description: 'One saved symbol color' },
];

const AFFILIATION_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
    { value: '00', label: 'Pending' },
    { value: '01', label: 'Unknown' },
    { value: '02', label: 'Assumed Friend' },
    { value: '03', label: 'Friend' },
    { value: '04', label: 'Neutral' },
    { value: '05', label: 'Suspect/Joker' },
    { value: '06', label: 'Hostile/Faker' },
];

const STATUS_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
    { value: '0', label: 'Present' },
    { value: '1', label: 'Planned' },
    { value: '2', label: 'Fully capable' },
    { value: '3', label: 'Damaged' },
    { value: '4', label: 'Destroyed' },
    { value: '5', label: 'Full to capacity' },
];

const ECHELON_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
    { value: '00', label: 'Unspecified' },
    { value: '11', label: 'Team/Crew' },
    { value: '12', label: 'Squad' },
    { value: '13', label: 'Section' },
    { value: '14', label: 'Platoon/Detachment' },
    { value: '15', label: 'Company/Battery/Troop' },
    { value: '16', label: 'Battalion/Squadron' },
    { value: '17', label: 'Regiment/Group' },
    { value: '18', label: 'Brigade' },
    { value: '21', label: 'Division' },
    { value: '22', label: 'Corps/MEF' },
    { value: '23', label: 'Army' },
    { value: '24', label: 'Army Group/Front' },
    { value: '25', label: 'Region/Theater' },
    { value: '26', label: 'Command' },
];

const HQ_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
    { value: '0', label: 'Unspecified' },
    { value: '1', label: 'Feint / Dummy' },
    { value: '2', label: 'Headquarters' },
    { value: '3', label: 'Feint / Dummy HQ' },
    { value: '4', label: 'Task Force' },
    { value: '5', label: 'Feint / Dummy Task Force' },
    { value: '6', label: 'Task Force HQ' },
    { value: '7', label: 'Feint / Dummy Task Force HQ' },
];

const REINFORCED_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
    { value: '', label: 'Not applicable' },
    { value: '(+)', label: 'Reinforced' },
    { value: '(-)', label: 'Reduced' },
    { value: '(+/-)', label: 'Reinforced and Reduced' },
];

const STACK_OPTIONS = [0, 1, 2, 3, 4, 5] as const;
const GENERAL_STARS_OPTIONS = [0, 1, 2, 3, 4, 5] as const;

const TEXT_COLOR_KEYS = new Set<keyof MilSymbolStyleOptions>([
    'infoColor',
    'infoBackground',
    'infoBackgroundFrame',
    'infoOutlineColor',
]);

const SYMBOL_COLOR_KEYS = new Set<keyof MilSymbolStyleOptions>([
    'monoColor',
    'fillColor',
    'frameColor',
    'iconColor',
    'outlineColor',
    'colorMode',
    'color',
    'full_frame_flag',
]);

const EXPLICIT_SYMBOL_COLOR_KEYS = new Set<keyof MilSymbolStyleOptions>([
    'monoColor',
    'fillColor',
    'frameColor',
    'iconColor',
    'outlineColor',
]);

const COLOR_FIELDS: ReadonlyArray<readonly [keyof MilSymbolStyleOptions, string, string]> = [
    ['fillColor', 'Custom Symbol Color', '#80e0ff'],
    ['infoColor', 'Text Color', '#f8fafc'],
];

const EXTRA_TEXT_FIELDS: ReadonlyArray<readonly [keyof MilSymbolStyleOptions, string, string, string]> = [
    ['higherFormation', 'Higher Formation', 'III Corps, TF NORTH', 'Parent formation shown near the symbol.'],
    ['staffComments', 'Staff Comments', 'Holding phase line', 'Short instructor or operator comment.'],
    ['commonIdentifier', 'Common Identifier', 'HAWK, PATRIOT', 'Common system or platform name.'],
    ['quantity', 'Quantity', '12', 'Number represented by an equipment symbol.'],
    ['combatEffectiveness', 'Combat Effectiveness', 'GREEN, 80%', 'Unit effectiveness or capability note.'],
    ['dtg', 'Date Time Group', '091430ZMAR2026', 'Date-time group or O/O marker.'],
    ['altitudeDepth', 'Altitude / Depth', 'FL180, 25M', 'Altitude, depth, or height.'],
    ['location', 'Location', '31U DQ 48251 11932', 'Coordinate or location string.'],
    ['speed', 'Speed', '45 KT, 60 KPH', 'Displayed velocity text.'],
];

const stripSymbolColorOptions = (options: MilSymbolStyleOptions): MilSymbolStyleOptions => {
    const nextOptions: MilSymbolStyleOptions = { ...options };
    SYMBOL_COLOR_KEYS.forEach((key) => {
        delete nextOptions[key];
    });
    return nextOptions;
};

export const stripFactionPreviewColors = (options: MilSymbolStyleOptions): MilSymbolStyleOptions => {
    const nextOptions: MilSymbolStyleOptions = { ...options };
    SYMBOL_COLOR_KEYS.forEach((key) => {
        if (!TEXT_COLOR_KEYS.has(key)) {
            delete nextOptions[key];
        }
    });
    return nextOptions;
};

const hasExplicitSymbolColors = (options: MilSymbolStyleOptions): boolean => (
    [...EXPLICIT_SYMBOL_COLOR_KEYS].some(key => typeof options[key] === 'string' && Boolean((options[key] as string).trim()))
);

const resolveActiveColorScheme = (
    options: MilSymbolStyleOptions,
    colorStrategy: MilSymbolColorStrategy,
): ColorSchemeId => {
    if (colorStrategy === 'FACTION') {
        return options.fill === false ? 'NO_FILL' : 'APP';
    }

    if (options.full_frame_flag || options.color === 'Full Frame Flag') {
        return 'FULL_FRAME';
    }

    if (hasExplicitSymbolColors(options)) {
        return 'CUSTOM';
    }

    if (options.colorMode === 'Light' || options.colorMode === 'Medium' || options.colorMode === 'Dark') {
        return options.colorMode.toUpperCase() as ColorSchemeId;
    }

    return 'CUSTOM';
};

const padNumericSidc = (sidc: string | undefined): string => {
    const normalized = normalizeSidc(sidc);
    const source = normalized && isNumericSidc(normalized) ? normalized : getDefaultSidc();
    return source.padEnd(30, '0').slice(0, 30);
};

const decodeModifier = (high: string | undefined, low: string | undefined): string => {
    const normalizedHigh = high && /^\d$/.test(high) ? high : '0';
    const normalizedLow = (low || '00').padStart(2, '0').slice(0, 2);
    return normalizedHigh === '0' ? normalizedLow : `${normalizedHigh}${normalizedLow}`;
};

const writeModifier = (digits: string[], modifier: 'modifier1' | 'modifier2', value: string): void => {
    const normalized = (value || '00').replace(/\D/g, '').padStart(3, '0').slice(-3);
    if (modifier === 'modifier1') {
        digits[16] = normalized[1];
        digits[17] = normalized[2];
        digits[20] = normalized[0];
        return;
    }

    digits[18] = normalized[1];
    digits[19] = normalized[2];
    digits[21] = normalized[0];
};

const writeMainIcon = (digits: string[], value: string): void => {
    value.padEnd(6, '0').slice(0, 6).split('').forEach((digit, index) => {
        digits[10 + index] = digit;
    });
};

const optionText = (option: GuidedSymbolOption): string => (
    option.subtext ? `${option.label} - ${option.subtext}` : option.label
);

const optionSearchText = (option: GuidedSymbolOption): string => (
    `${option.value} ${option.label} ${option.subtext || ''} ${option.remarks || ''}`.toLowerCase()
);

const getOption = (options: GuidedSymbolOption[], value: string): GuidedSymbolOption | undefined => (
    options.find(option => option.value === value)
);

const getDefaultMainIconForSet = (symbolSet: GuidedSymbolSet): string => (
    symbolSet.mainIcons.find(option => option.value !== '000000')?.value
    || symbolSet.mainIcons[0]?.value
    || '000000'
);

const clampHex = (value: string | undefined, fallback: string): string => {
    if (value && /^#[0-9a-fA-F]{6}$/.test(value.trim())) {
        return value.trim();
    }

    return fallback;
};

const SymbolThumb: React.FC<{
    sidc: string;
    standard: Exclude<SymbolStandard, 'SIMPLIFIED'>;
    options?: SymbolOptions;
}> = ({ sidc, standard, options }) => {
    const countryFlagsLoaded = useCountryFlagsLoaded();
    const dataUrl = useMemo(() => {
        try {
            return generateSymbolDataUrl(sidc, {
                ...options,
                standard: standard === 'APP-6' ? 'APP6' : '2525',
                size: 34,
            });
        } catch {
            return undefined;
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- the image depends on the flag artwork
    }, [countryFlagsLoaded, options, sidc, standard]);

    if (!dataUrl) {
        return <span className="h-8 w-10 rounded border border-sky-500 bg-sky-300/80" />;
    }

    // eslint-disable-next-line @next/next/no-img-element
    return <img src={dataUrl} alt="" className="max-h-9 max-w-12 object-contain" />;
};

const GuidedSelect: React.FC<{
    id?: string;
    label: string;
    value: string;
    options: GuidedSymbolOption[];
    onChange: (value: string) => void;
    help?: string;
    renderPreview?: (value: string) => React.ReactNode;
}> = ({ id, label, value, options, onChange, help, renderPreview }) => {
    const generatedId = useId();
    const selectId = id || generatedId;
    const [isOpen, setIsOpen] = useState(false);
    const selectedOption = getOption(options, value) || options[0];
    const selectedValue = selectedOption?.value || value;
    const selectedLabel = selectedOption ? optionText(selectedOption) : 'Select...';

    return (
        <div className="relative">
            <label htmlFor={selectId} className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">
                {label}
            </label>
            <select
                id={selectId}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                tabIndex={-1}
                className="sr-only"
            >
                {options.map((option) => (
                    <option key={`${option.value}-${option.label}`} value={option.value}>
                        {optionText(option)}
                    </option>
                ))}
            </select>
            <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                aria-controls={`${selectId}-menu`}
                onClick={() => setIsOpen((open) => !open)}
                onKeyDown={(event) => {
                    if (event.key === 'Escape') setIsOpen(false);
                }}
                className="flex min-h-10 w-full items-center gap-3 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-left text-sm text-gray-200 transition-colors hover:border-white/20 focus:border-sky-500 focus:outline-none"
            >
                {renderPreview ? (
                    <span className="flex h-9 w-12 shrink-0 items-center justify-center rounded border border-white/10 bg-black/25">
                        {renderPreview(selectedValue)}
                    </span>
                ) : null}
                <span className="min-w-0 flex-1 truncate">{selectedLabel}</span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            {isOpen ? (
                <div
                    id={`${selectId}-menu`}
                    role="listbox"
                    className="absolute z-50 mt-2 max-h-72 w-full overflow-y-auto rounded-lg border border-white/10 bg-[#111216] p-1 shadow-2xl shadow-black/60"
                >
                    {options.map((option) => {
                        const selected = option.value === value;
                        return (
                            <button
                                key={`${option.value}-${option.label}-visual`}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                onClick={() => {
                                    onChange(option.value);
                                    setIsOpen(false);
                                }}
                                className={`flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm transition-colors ${
                                    selected
                                        ? 'bg-sky-500/15 text-sky-100'
                                        : 'text-gray-300 hover:bg-white/10 hover:text-white'
                                }`}
                            >
                                {renderPreview ? (
                                    <span className="flex h-9 w-12 shrink-0 items-center justify-center rounded border border-white/10 bg-black/25">
                                        {renderPreview(option.value)}
                                    </span>
                                ) : null}
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate">{option.label}</span>
                                    {option.subtext ? <span className="block truncate text-[11px] text-gray-500">{option.subtext}</span> : null}
                                </span>
                            </button>
                        );
                    })}
                </div>
            ) : null}
            {help ? <p className="mt-1 text-[11px] text-gray-500">{help}</p> : null}
        </div>
    );
};

const CompactSelect: React.FC<{
    label: string;
    value: string;
    options: ReadonlyArray<{ value: string; label: string }>;
    onChange: (value: string) => void;
    help?: string;
}> = ({ label, value, options, onChange, help }) => {
    const selectId = useId();
    return (
        <div>
            <label htmlFor={selectId} className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">
                {label}
            </label>
            <select
                id={selectId}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-gray-200 focus:border-sky-500 focus:outline-none"
            >
                {options.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
            {help ? <p className="mt-1 text-[11px] text-gray-500">{help}</p> : null}
        </div>
    );
};

const MilsymbolOptionsPanel: React.FC<MilsymbolOptionsPanelProps> = ({
    sidc,
    onSidcChange,
    standard = 'APP-6',
    options,
    onOptionsChange,
    colorStrategy,
    onColorStrategyChange,
}) => {
    const [mainIconSearch, setMainIconSearch] = useState('');
    const [advancedTextOpen, setAdvancedTextOpen] = useState(() => (
        EXTRA_TEXT_FIELDS.some(([key]) => {
            const value = options[key];
            return typeof value === 'string' && Boolean(value.trim());
        })
    ));
    const numericSidc = useMemo(() => padNumericSidc(sidc), [sidc]);
    const currentSymbolSet = numericSidc.slice(4, 6);
    const selectedSymbolSet = findGuidedSymbolSet(currentSymbolSet);
    const currentAffiliation = numericSidc.slice(2, 4);
    const currentStatus = numericSidc[6] || '0';
    const currentHq = numericSidc[7] || '0';
    const currentEchelon = numericSidc.slice(8, 10);
    const currentMainIcon = numericSidc.slice(10, 16);
    const currentModifier1 = decodeModifier(numericSidc[20], numericSidc.slice(16, 18));
    const currentModifier2 = decodeModifier(numericSidc[21], numericSidc.slice(18, 20));
    const showTexts = options.infoFields !== false;
    const activeColorScheme = useMemo(
        () => resolveActiveColorScheme(options, colorStrategy),
        [colorStrategy, options],
    );
    const countryFlagValue = useMemo(() => {
        const value = typeof options.country_flag === 'string' ? options.country_flag.trim().toUpperCase() : '';
        return GUIDED_COUNTRY_OPTIONS.some(option => option.value === value) ? value : '00';
    }, [options.country_flag]);

    const updateSidc = useCallback((mutator: (digits: string[]) => void) => {
        const digits = padNumericSidc(sidc).split('');
        mutator(digits);
        onSidcChange(digits.join(''));
    }, [onSidcChange, sidc]);

    const updateSymbolSet = useCallback((value: string) => {
        updateSidc((digits) => {
            const nextSet = findGuidedSymbolSet(value);
            const existingMainIcon = digits.slice(10, 16).join('');
            const existingMainIconStillFits = existingMainIcon !== '000000'
                && nextSet.mainIcons.some(option => option.value === existingMainIcon);
            digits[4] = value[0] || '1';
            digits[5] = value[1] || '0';
            const nextMainIcon = existingMainIconStillFits ? existingMainIcon : getDefaultMainIconForSet(nextSet);
            writeMainIcon(digits, nextMainIcon);
            writeModifier(digits, 'modifier1', '00');
            writeModifier(digits, 'modifier2', '00');
        });
    }, [updateSidc]);

    const updateAffiliation = useCallback((value: string) => {
        updateSidc((digits) => {
            digits[2] = value[0] || '0';
            digits[3] = value[1] || '3';
        });
    }, [updateSidc]);

    const updateStatus = useCallback((value: string) => {
        updateSidc((digits) => {
            digits[6] = value || '0';
        });
    }, [updateSidc]);

    const updateHq = useCallback((value: string) => {
        updateSidc((digits) => {
            digits[7] = value || '0';
        });
    }, [updateSidc]);

    const updateEchelon = useCallback((value: string) => {
        updateSidc((digits) => {
            digits[8] = value[0] || '0';
            digits[9] = value[1] || '0';
        });
    }, [updateSidc]);

    const updateMainIcon = useCallback((value: string) => {
        updateSidc((digits) => {
            writeMainIcon(digits, value);
        });
    }, [updateSidc]);

    const updateModifier = useCallback((modifier: 'modifier1' | 'modifier2', value: string) => {
        updateSidc((digits) => {
            writeModifier(digits, modifier, value);
        });
    }, [updateSidc]);

    const setTextOption = useCallback((key: keyof MilSymbolStyleOptions, value: string) => {
        onOptionsChange((current) => ({
            ...current,
            [key]: value || undefined,
        } as MilSymbolStyleOptions));
    }, [onOptionsChange]);

    const setNumberOption = useCallback((key: keyof MilSymbolStyleOptions, value: number | undefined) => {
        onOptionsChange((current) => ({
            ...current,
            [key]: value,
        } as MilSymbolStyleOptions));
    }, [onOptionsChange]);

    const getStringOption = useCallback((key: keyof MilSymbolStyleOptions): string => {
        const value = options[key];
        if (typeof value === 'string') return value;
        if (typeof value === 'number') return String(value);
        return '';
    }, [options]);

    const applyColorScheme = useCallback((scheme: ColorSchemeId) => {
        if (scheme === 'APP') {
            onColorStrategyChange('FACTION');
            onOptionsChange((current) => ({
                ...stripSymbolColorOptions(current),
                fill: true,
                frame: true,
                icon: true,
            }));
            return;
        }

        if (scheme === 'NO_FILL') {
            onColorStrategyChange('FACTION');
            onOptionsChange((current) => ({
                ...stripSymbolColorOptions(current),
                fill: false,
                frame: true,
                icon: true,
            }));
            return;
        }

        if (scheme === 'FULL_FRAME') {
            onColorStrategyChange('CUSTOM');
            onOptionsChange((current) => ({
                ...stripSymbolColorOptions(current),
                country_flag: typeof current.country_flag === 'string' && current.country_flag.trim() && current.country_flag !== '00'
                    ? current.country_flag.trim().toUpperCase()
                    : 'NATO',
                fill: true,
                frame: true,
                icon: true,
                color: 'Full Frame Flag',
                full_frame_flag: true,
            } as MilSymbolStyleOptions));
            return;
        }

        const colorModeByScheme: Partial<Record<ColorSchemeId, MilSymbolColorMode>> = {
            LIGHT: 'Light',
            MEDIUM: 'Medium',
            DARK: 'Dark',
        };

        if (colorModeByScheme[scheme]) {
            onColorStrategyChange('CUSTOM');
            onOptionsChange((current) => ({
                ...stripSymbolColorOptions(current),
                colorMode: colorModeByScheme[scheme],
                color: colorModeByScheme[scheme],
                fill: true,
                frame: true,
                icon: true,
            } as MilSymbolStyleOptions));
            return;
        }

        onColorStrategyChange('CUSTOM');
        onOptionsChange((current) => ({
            ...current,
            colorMode: undefined,
            color: 'Custom Color',
            full_frame_flag: undefined,
            fill: true,
            frame: true,
            icon: true,
            fillColor: typeof current.fillColor === 'string' ? current.fillColor : '#80e0ff',
            frameColor: typeof current.frameColor === 'string' ? current.frameColor : '#111827',
            iconColor: typeof current.iconColor === 'string' ? current.iconColor : '#111827',
        } as MilSymbolStyleOptions));
    }, [onColorStrategyChange, onOptionsChange]);

    const filteredMainIcons = useMemo(() => {
        const query = mainIconSearch.trim().toLowerCase();
        const matches = query
            ? selectedSymbolSet.mainIcons.filter(option => optionSearchText(option).includes(query))
            : selectedSymbolSet.mainIcons;
        const selectedOption = getOption(selectedSymbolSet.mainIcons, currentMainIcon);
        const deduped = selectedOption && !matches.some(option => option.value === currentMainIcon)
            ? [selectedOption, ...matches]
            : matches;
        return deduped.slice(0, 250);
    }, [currentMainIcon, mainIconSearch, selectedSymbolSet.mainIcons]);

    const mainIconValue = getOption(filteredMainIcons, currentMainIcon)?.value || filteredMainIcons[0]?.value || '000000';
    const modifier1Value = getOption(selectedSymbolSet.modifier1, currentModifier1)?.value || '00';
    const modifier2Value = getOption(selectedSymbolSet.modifier2, currentModifier2)?.value || '00';
    const stackValue = typeof options.stack === 'number' ? options.stack : 0;
    const generalStarsValue = typeof options.generalStars === 'number'
        ? options.generalStars
        : Number(options.generalStars || 0);

    const makePreviewSidc = useCallback((mutator: (digits: string[]) => void): string => {
        const digits = numericSidc.split('');
        mutator(digits);
        return digits.join('');
    }, [numericSidc]);

    const makeSymbolSetPreviewSidc = useCallback((value: string): string => (
        makePreviewSidc((digits) => {
            const previewSet = findGuidedSymbolSet(value);
            const existingMainIcon = digits.slice(10, 16).join('');
            const existingMainIconStillFits = existingMainIcon !== '000000'
                && previewSet.mainIcons.some(option => option.value === existingMainIcon);
            digits[4] = value[0] || '1';
            digits[5] = value[1] || '0';
            writeMainIcon(digits, existingMainIconStillFits ? existingMainIcon : getDefaultMainIconForSet(previewSet));
            writeModifier(digits, 'modifier1', '00');
            writeModifier(digits, 'modifier2', '00');
        })
    ), [makePreviewSidc]);

    const makeAmplifierPreviewSidc = useCallback((): string => (
        makePreviewSidc((digits) => {
            digits[8] = '0';
            digits[9] = '0';
        })
    ), [makePreviewSidc]);

    return (
        <div className="space-y-4">
            <section className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                <div className="mb-4 flex items-start gap-3">
                    <CircleDot className="mt-0.5 h-4 w-4 text-sky-300" />
                    <div>
                        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Guided APP-6 Builder</div>
                        <div className="text-sm text-gray-300">Choose readable symbol parts; the SIDC is resolved underneath.</div>
                    </div>
                </div>

                <div className="mb-4">
                    <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Affiliation</div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
                        {AFFILIATION_OPTIONS.map((option) => {
                            const selected = currentAffiliation === option.value;
                            return (
                                <button
                                    key={option.value}
                                    type="button"
                                    onClick={() => updateAffiliation(option.value)}
                                    className={`flex min-h-[5.25rem] flex-col items-center justify-between rounded-lg border px-2 py-2 text-center text-[11px] transition-colors ${
                                        selected
                                            ? 'border-sky-500/70 bg-sky-500/15 text-sky-100'
                                            : 'border-white/10 bg-black/25 text-gray-400 hover:border-white/20 hover:text-white'
                                    }`}
                                >
                                    <span className="flex h-9 items-center justify-center">
                                        <SymbolThumb
                                            sidc={makePreviewSidc((digits) => {
                                                digits[2] = option.value[0];
                                                digits[3] = option.value[1];
                                            })}
                                            standard={standard}
                                        />
                                    </span>
                                    <span>{option.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="mb-4">
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Search</label>
                    <div className="relative">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-600" />
                        <input
                            type="search"
                            value={mainIconSearch}
                            onChange={(event) => setMainIconSearch(event.target.value)}
                            placeholder="Search main icons..."
                            className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 pl-9 text-sm text-white placeholder-gray-600 focus:border-sky-500 focus:outline-none"
                        />
                    </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                    <GuidedSelect
                        label="Symbol set"
                        value={selectedSymbolSet.value}
                        options={GUIDED_SYMBOL_SETS.map(entry => ({ value: entry.value, label: entry.label }))}
                        onChange={updateSymbolSet}
                        renderPreview={(value) => <SymbolThumb sidc={makeSymbolSetPreviewSidc(value)} standard={standard} />}
                    />
                    <GuidedSelect
                        label="Main Icon"
                        value={mainIconValue}
                        options={filteredMainIcons}
                        onChange={updateMainIcon}
                        help={filteredMainIcons.length < selectedSymbolSet.mainIcons.length ? 'Filtered by search.' : undefined}
                        renderPreview={(value) => (
                            <SymbolThumb
                                sidc={makePreviewSidc((digits) => {
                                    writeMainIcon(digits, value);
                                })}
                                standard={standard}
                            />
                        )}
                    />
                    <GuidedSelect
                        label="First Icon Modifier"
                        value={modifier1Value}
                        options={selectedSymbolSet.modifier1}
                        onChange={(value) => updateModifier('modifier1', value)}
                        renderPreview={(value) => (
                            <SymbolThumb
                                sidc={makePreviewSidc((digits) => {
                                    writeModifier(digits, 'modifier1', value);
                                })}
                                standard={standard}
                            />
                        )}
                    />
                    <GuidedSelect
                        label="Second Icon Modifier"
                        value={modifier2Value}
                        options={selectedSymbolSet.modifier2}
                        onChange={(value) => updateModifier('modifier2', value)}
                        renderPreview={(value) => (
                            <SymbolThumb
                                sidc={makePreviewSidc((digits) => {
                                    writeModifier(digits, 'modifier2', value);
                                })}
                                standard={standard}
                            />
                        )}
                    />
                    <CompactSelect
                        label="Echelon / Mobility"
                        value={ECHELON_OPTIONS.some(option => option.value === currentEchelon) ? currentEchelon : '00'}
                        options={ECHELON_OPTIONS}
                        onChange={updateEchelon}
                    />
                    <CompactSelect
                        label="Headquarters / Taskforce / Dummy"
                        value={HQ_OPTIONS.some(option => option.value === currentHq) ? currentHq : '0'}
                        options={HQ_OPTIONS}
                        onChange={updateHq}
                    />
                </div>
            </section>

            <section className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                <div className="mb-4 flex items-start gap-3">
                    <Type className="mt-0.5 h-4 w-4 text-sky-300" />
                    <div>
                        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Text Fields</div>
                        <div className="text-sm text-gray-300">Only common text amplifiers are shown by default.</div>
                    </div>
                </div>

                <div className="space-y-4">
                    <div>
                        <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Special Headquarters</label>
                        <input
                            type="text"
                            value={getStringOption('specialHeadquarters')}
                            onChange={(event) => setTextOption('specialHeadquarters', event.target.value)}
                            placeholder="..."
                            className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-sky-500 focus:outline-none"
                        />
                        <p className="mt-1 text-[11px] text-gray-500">A text modifier for special C2 headquarters inside the frame.</p>
                    </div>
                    <div>
                        <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Unit Name / Unique Designation</label>
                        <input
                            type="text"
                            value={getStringOption('uniqueDesignation')}
                            onChange={(event) => setTextOption('uniqueDesignation', event.target.value)}
                            placeholder="Unit Name"
                            className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-sky-500 focus:outline-none"
                        />
                        <p className="mt-1 text-[11px] text-gray-500">Unique unit name, callsign, or track number.</p>
                    </div>
                    <div>
                        <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Additional Information</label>
                        <input
                            type="text"
                            value={getStringOption('additionalInformation')}
                            onChange={(event) => setTextOption('additionalInformation', event.target.value)}
                            placeholder="..."
                            className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-sky-500 focus:outline-none"
                        />
                        <p className="mt-1 text-[11px] text-gray-500">Implementation-specific note shown around the symbol.</p>
                    </div>
                    <div className="grid gap-4 lg:grid-cols-2">
                        <GuidedSelect
                            label="Country"
                            value={countryFlagValue}
                            options={GUIDED_COUNTRY_OPTIONS}
                            onChange={(value) => setTextOption('country_flag', value === '00' ? '' : value)}
                            help="Identifies the country and can render a flag where supported."
                            renderPreview={(value) => (
                                <SymbolThumb
                                    sidc={numericSidc}
                                    standard={standard}
                                    options={{
                                        ...options,
                                        country_flag: value === '00' ? undefined : value,
                                    }}
                                />
                            )}
                        />
                        <div>
                            <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Range</label>
                            <input
                                type="text"
                                value={getStringOption('range')}
                                onChange={(event) => setTextOption('range', event.target.value)}
                                placeholder="range1, range2, (sensor-range1)"
                                className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-sky-500 focus:outline-none"
                            />
                            <p className="mt-1 text-[11px] text-gray-500">Comma-separated radii in meters; parentheses mark sensor ranges.</p>
                        </div>
                    </div>

                    <div>
                        <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Symbol Text Display</div>
                        <div className="grid grid-cols-2 gap-2 rounded-lg border border-white/10 bg-black/20 p-2">
                            <button
                                type="button"
                                onClick={() => onOptionsChange((current) => ({ ...current, infoFields: false }))}
                                className={`rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                                    !showTexts
                                        ? 'border-sky-500/60 bg-sky-500/15 text-sky-100'
                                        : 'border-white/10 bg-black/30 text-gray-400 hover:text-white'
                                }`}
                            >
                                Hide Text
                            </button>
                            <button
                                type="button"
                                onClick={() => onOptionsChange((current) => ({ ...current, infoFields: true }))}
                                className={`rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                                    showTexts
                                        ? 'border-sky-500/60 bg-sky-500/15 text-sky-100'
                                        : 'border-white/10 bg-black/30 text-gray-400 hover:text-white'
                                }`}
                            >
                                Show Text
                            </button>
                        </div>
                        <p className="mt-1 text-[11px] text-gray-500">Controls whether filled text amplifiers are drawn around the symbol.</p>
                    </div>
                </div>
            </section>

            <section className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                <div className="mb-4 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Status</div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
                    {STATUS_OPTIONS.map((option) => {
                        const selected = currentStatus === option.value;
                        return (
                            <button
                                key={option.value}
                                type="button"
                                onClick={() => updateStatus(option.value)}
                                className={`flex min-h-[5rem] flex-col items-center justify-between rounded-lg border px-2 py-2 text-center text-[11px] transition-colors ${
                                    selected
                                        ? 'border-sky-500/70 bg-sky-500/15 text-sky-100'
                                        : 'border-white/10 bg-black/25 text-gray-400 hover:border-white/20 hover:text-white'
                                }`}
                            >
                                <span className="flex h-9 items-center justify-center">
                                    <SymbolThumb
                                        sidc={makePreviewSidc((digits) => {
                                            digits[6] = option.value;
                                        })}
                                        standard={standard}
                                    />
                                </span>
                                <span>{option.label}</span>
                            </button>
                        );
                    })}
                </div>
            </section>

            <section className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                <div className="mb-4 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Reinforced Or Reduced</div>
                <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
                    {REINFORCED_OPTIONS.map((option) => {
                        const selected = (options.reinforced || '') === option.value;
                        return (
                            <button
                                key={option.value || 'none'}
                                type="button"
                                onClick={() => setTextOption('reinforced', option.value)}
                                className={`rounded-lg border px-3 py-3 text-center text-xs font-semibold transition-colors ${
                                    selected
                                        ? 'border-sky-500/70 bg-sky-500/15 text-sky-100'
                                        : 'border-white/10 bg-black/25 text-gray-400 hover:border-white/20 hover:text-white'
                                }`}
                            >
                                <span className="mb-1 block font-mono text-sm">{option.value || '-'}</span>
                                {option.label}
                            </button>
                        );
                    })}
                </div>
            </section>

            <section className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                <div className="mb-4 grid gap-4 lg:grid-cols-2">
                    <div>
                        <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Stack</div>
                        <div className="grid grid-cols-3 gap-2">
                            {STACK_OPTIONS.map((value) => {
                                const selected = stackValue === value;
                                return (
                                    <button
                                        key={value}
                                        type="button"
                                        onClick={() => setNumberOption('stack', value)}
                                        className={`rounded-lg border px-2 py-3 text-center text-xs font-semibold transition-colors ${
                                            selected
                                                ? 'border-sky-500/70 bg-sky-500/15 text-sky-100'
                                                : 'border-white/10 bg-black/25 text-gray-400 hover:border-white/20 hover:text-white'
                                        }`}
                                    >
                                        <span className="mb-1 flex justify-center">
                                            <SymbolThumb
                                                sidc={makeAmplifierPreviewSidc()}
                                                standard={standard}
                                                options={{
                                                    ...options,
                                                    generalStars: undefined,
                                                    stack: value,
                                                }}
                                            />
                                        </span>
                                        {value + 1}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    <div>
                        <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">General Stars</div>
                        <div className="grid grid-cols-3 gap-2">
                            {GENERAL_STARS_OPTIONS.map((value) => {
                                const selected = generalStarsValue === value;
                                return (
                                    <button
                                        key={value}
                                        type="button"
                                        onClick={() => setNumberOption('generalStars', value)}
                                        className={`rounded-lg border px-2 py-3 text-center text-xs font-semibold transition-colors ${
                                            selected
                                                ? 'border-sky-500/70 bg-sky-500/15 text-sky-100'
                                                : 'border-white/10 bg-black/25 text-gray-400 hover:border-white/20 hover:text-white'
                                        }`}
                                    >
                                        <span className="mb-1 flex justify-center">
                                            <SymbolThumb
                                                sidc={makeAmplifierPreviewSidc()}
                                                standard={standard}
                                                options={{
                                                    ...options,
                                                    stack: undefined,
                                                    generalStars: value,
                                                }}
                                            />
                                        </span>
                                        {value || 'None'}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </section>

            <section className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                <div className="mb-4 flex items-start gap-3">
                    <Palette className="mt-0.5 h-4 w-4 text-sky-300" />
                    <div>
                        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Color</div>
                        <div className="text-sm text-gray-300">The same simplified color choices as the reference builder.</div>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
                    {COLOR_SCHEMES.map((scheme) => {
                        const selected = activeColorScheme === scheme.value;
                        return (
                            <button
                                key={scheme.value}
                                type="button"
                                onClick={() => applyColorScheme(scheme.value)}
                                className={`rounded-lg border px-3 py-3 text-center transition-colors ${
                                    selected
                                        ? 'border-sky-500/70 bg-sky-500/15 text-sky-100'
                                        : 'border-white/10 bg-black/25 text-gray-400 hover:border-white/20 hover:text-white'
                                }`}
                            >
                                {scheme.value === 'FULL_FRAME' ? (
                                    <span className="mx-auto mb-2 flex h-8 w-10 items-center justify-center overflow-hidden rounded border border-black/50 bg-white">
                                        <SymbolThumb
                                            sidc={makeAmplifierPreviewSidc()}
                                            standard={standard}
                                            options={{
                                                country_flag: 'NATO',
                                                fill: true,
                                                frame: true,
                                                full_frame_flag: true,
                                                icon: true,
                                            }}
                                        />
                                    </span>
                                ) : (
                                    <span className="mx-auto mb-2 block h-8 w-10 rounded border border-black/50" style={{
                                        background:
                                            scheme.value === 'NO_FILL' ? 'transparent'
                                                : scheme.value === 'MEDIUM' ? '#00a6d6'
                                                    : scheme.value === 'DARK' ? '#00667c'
                                                        : scheme.value === 'CUSTOM' ? clampHex(options.fillColor, '#cccccc')
                                                            : '#80e0ff',
                                    }} />
                                )}
                                <span className="block text-xs font-semibold">{scheme.label}</span>
                                <span className="mt-1 block text-[10px] text-gray-500">{scheme.description}</span>
                            </button>
                        );
                    })}
                </div>

                <div className="mt-4 grid gap-3 lg:grid-cols-2">
                    {COLOR_FIELDS.map(([key, label, fallback]) => {
                        const canEditColor = colorStrategy === 'CUSTOM' || TEXT_COLOR_KEYS.has(key);
                        return (
                            <div key={key} className="rounded-lg border border-white/10 bg-black/20 p-3">
                                <label className="mb-2 block text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">{label}</label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="color"
                                        value={clampHex(getStringOption(key), fallback)}
                                        disabled={!canEditColor}
                                        onChange={(event) => setTextOption(key, event.target.value)}
                                        className="h-10 w-12 rounded border border-white/10 bg-transparent disabled:cursor-not-allowed disabled:opacity-50"
                                    />
                                    <input
                                        type="text"
                                        value={getStringOption(key)}
                                        disabled={!canEditColor}
                                        onChange={(event) => setTextOption(key, event.target.value.trim())}
                                        placeholder={fallback}
                                        className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2 font-mono text-sm text-white placeholder:text-gray-600 focus:border-sky-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>

            <section className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                        <Type className="mt-0.5 h-4 w-4 text-sky-300" />
                        <div>
                            <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Advanced Text</div>
                            <div className="text-sm text-gray-300">Additional APP-6 text amplifiers for detailed symbols.</div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setAdvancedTextOpen((open) => !open)}
                        className="rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-gray-300 transition-colors hover:border-white/20 hover:text-white"
                    >
                        {advancedTextOpen ? 'Hide Advanced Text' : 'Show Advanced Text'}
                    </button>
                </div>

                {advancedTextOpen ? (
                    <div className="grid gap-3 lg:grid-cols-2">
                        {EXTRA_TEXT_FIELDS.map(([key, label, placeholder, help]) => (
                            <div key={key} className="rounded-lg border border-white/10 bg-black/20 p-3">
                                <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">{label}</label>
                                <input
                                    type="text"
                                    value={getStringOption(key)}
                                    onChange={(event) => setTextOption(key, event.target.value)}
                                    placeholder={placeholder}
                                    className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-sky-500 focus:outline-none"
                                />
                                <p className="mt-1 text-[11px] text-gray-500">{help}</p>
                            </div>
                        ))}
                    </div>
                ) : null}
            </section>
        </div>
    );
};

export default MilsymbolOptionsPanel;
