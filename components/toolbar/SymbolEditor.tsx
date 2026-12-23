/**
 * Symbol Editor Component
 *
 * Standards-first unit-template builder for MIL-STD-2525 / APP-6 and custom symbols.
 */

import React, { useState, useEffect, useCallback, useRef, useId, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { UnitDefinition, Faction, CustomSymbol, UnitCategory, SymbolStandard, UnitTypeCategory, ColorMode, MapTheme, FactionDefinition } from '../../types';
import { DEFAULT_APP6_SYMBOL_OPTIONS, SVG_FRAMES, SVG_SYMBOLS } from '../../constants';
import {
    Check,
    Crosshair,
    Image as ImageIcon,
    Library,
    Pencil,
    Plus,
    Save,
    Search,
    Shield,
    Sliders,
    Tag,
    Trash2,
    Type,
    Upload,
    X,
} from 'lucide-react';
import SIDCPreviewCard from './SIDCPreviewCard';
import MilsymbolOptionsPanel, { stripFactionPreviewColors } from './MilsymbolOptionsPanel';
import { safeAlert } from '../../utils/browserGuards';
import {
    AFFILIATION,
    BATTLE_DIMENSION,
    generateSymbolDataUrl,
    getMilsymbolVersion,
    getSymbolMetadata,
    isValidSidc,
    STATUS,
    type AffiliationCode,
    type BattleDimensionCode,
    type StatusCode,
} from '../../services/milsymbol';
import {
    searchMilsymbolCatalog,
    type MilsymbolCatalogEntry,
} from '../../services/milsymbolCatalog';
import { findGuidedSymbolSet } from '../../services/guidedMilsymbolCatalog';
import { useCountryFlagsLoaded } from '../../services/milsymbol/countryFlags';
import {
    getDefaultSidc,
    getLegacySymbolAsset,
    hasCompleteSidc,
    isLegacySidc,
    isNumericSidc,
    normalizeSidc,
    sanitizeMilSymbolOptions,
    getUnitSymbolPalette,
} from '../../utils/symbology';
import { sanitizeImageSourceUrl } from '../../utils/sanitize';
import type { MilSymbolColorStrategy, MilSymbolStyleOptions } from '../../types';

interface SymbolEditorProps {
    isOpen: boolean;
    onClose: () => void;
    unitDefinitions: UnitDefinition[];
    setUnitDefinitions: (defs: UnitDefinition[]) => void;
    editingDef?: UnitDefinition;
    selectedFaction?: Faction;
    factions?: FactionDefinition[];
    colorMode?: ColorMode;
    mapTheme?: MapTheme;
    categories?: UnitCategory[];
    onAddCategory?: (label: string) => string;
    onDeleteCategory?: (categoryId: string) => void;
    onSaved?: (unitId: string, action: SaveAction) => void;
}

type SymbolMode = 'NATO_2525' | 'NATO_APP6' | 'SVG' | 'TEXT' | 'UPLOAD';
type SaveAction = 'save' | 'place';

interface SymbolModeConfig {
    value: SymbolMode;
    label: string;
    description: string;
    icon: React.ReactNode;
}

const SYMBOL_MODES: SymbolModeConfig[] = [
    { value: 'NATO_APP6', label: 'APP-6', description: 'NATO joint standard', icon: <Shield className="h-4 w-4" /> },
    { value: 'SVG', label: 'App Library', description: 'Built-in symbols', icon: <Library className="h-4 w-4" /> },
    { value: 'TEXT', label: 'Text', description: '1-3 letters', icon: <Type className="h-4 w-4" /> },
    { value: 'UPLOAD', label: 'Upload', description: 'Custom image', icon: <Upload className="h-4 w-4" /> },
];

const AFFILIATION_OPTIONS: ReadonlyArray<{ value: AffiliationCode; label: string }> = [
    { value: AFFILIATION.FRIEND, label: 'Friend' },
    { value: AFFILIATION.HOSTILE, label: 'Hostile' },
    { value: AFFILIATION.NEUTRAL, label: 'Neutral' },
    { value: AFFILIATION.UNKNOWN, label: 'Unknown' },
    { value: AFFILIATION.PENDING, label: 'Pending' },
    { value: AFFILIATION.ASSUMED_FRIEND, label: 'Assumed Friend' },
    { value: AFFILIATION.SUSPECT, label: 'Suspect' },
];

const BATTLE_DIMENSION_OPTIONS: ReadonlyArray<{ value: BattleDimensionCode; label: string }> = [
    { value: BATTLE_DIMENSION.GROUND, label: 'Ground' },
    { value: BATTLE_DIMENSION.AIR, label: 'Air' },
    { value: BATTLE_DIMENSION.SEA_SURFACE, label: 'Sea Surface' },
    { value: BATTLE_DIMENSION.SEA_SUBSURFACE, label: 'Sea Subsurface' },
    { value: BATTLE_DIMENSION.SPACE, label: 'Space' },
    { value: BATTLE_DIMENSION.SOF, label: 'Special Operations' },
    { value: BATTLE_DIMENSION.OTHER, label: 'Other' },
];

const STATUS_OPTIONS: ReadonlyArray<{ value: StatusCode; label: string }> = [
    { value: STATUS.PRESENT, label: 'Present' },
    { value: STATUS.ANTICIPATED, label: 'Anticipated' },
    { value: STATUS.PRESENT_FULLY_CAPABLE, label: 'Fully Capable' },
    { value: STATUS.PRESENT_DAMAGED, label: 'Damaged' },
    { value: STATUS.PRESENT_DESTROYED, label: 'Destroyed' },
];

type SidcIdentityField = 'affiliation' | 'battleDimension' | 'status';
type SidcIdentityValues = {
    affiliation: AffiliationCode;
    battleDimension: BattleDimensionCode;
    status: StatusCode;
};

const NUMERIC_AFFILIATION_BY_LEGACY: Record<AffiliationCode, string> = {
    [AFFILIATION.PENDING]: '00',
    [AFFILIATION.UNKNOWN]: '01',
    [AFFILIATION.ASSUMED_FRIEND]: '02',
    [AFFILIATION.FRIEND]: '03',
    [AFFILIATION.NEUTRAL]: '04',
    [AFFILIATION.SUSPECT]: '05',
    [AFFILIATION.HOSTILE]: '06',
    [AFFILIATION.EXERCISE_PENDING]: '00',
    [AFFILIATION.EXERCISE_UNKNOWN]: '01',
    [AFFILIATION.EXERCISE_FRIEND]: '03',
    [AFFILIATION.EXERCISE_NEUTRAL]: '04',
    [AFFILIATION.EXERCISE_ASSUMED_FRIEND]: '02',
    [AFFILIATION.JOKER]: '05',
    [AFFILIATION.FAKER]: '06',
};

const LEGACY_AFFILIATION_BY_NUMERIC: Record<string, AffiliationCode> = {
    '00': AFFILIATION.PENDING,
    '01': AFFILIATION.UNKNOWN,
    '02': AFFILIATION.ASSUMED_FRIEND,
    '03': AFFILIATION.FRIEND,
    '04': AFFILIATION.NEUTRAL,
    '05': AFFILIATION.SUSPECT,
    '06': AFFILIATION.HOSTILE,
};

const NUMERIC_SYMBOL_SET_BY_DIMENSION: Record<BattleDimensionCode, string> = {
    [BATTLE_DIMENSION.SPACE]: '05',
    [BATTLE_DIMENSION.AIR]: '01',
    [BATTLE_DIMENSION.GROUND]: '10',
    [BATTLE_DIMENSION.SEA_SURFACE]: '30',
    [BATTLE_DIMENSION.SEA_SUBSURFACE]: '35',
    [BATTLE_DIMENSION.SOF]: '10',
    [BATTLE_DIMENSION.OTHER]: '10',
};

const LEGACY_DIMENSION_BY_NUMERIC_SYMBOL_SET: Record<string, BattleDimensionCode> = {
    '01': BATTLE_DIMENSION.AIR,
    '05': BATTLE_DIMENSION.SPACE,
    '10': BATTLE_DIMENSION.GROUND,
    '15': BATTLE_DIMENSION.GROUND,
    '20': BATTLE_DIMENSION.GROUND,
    '30': BATTLE_DIMENSION.SEA_SURFACE,
    '35': BATTLE_DIMENSION.SEA_SUBSURFACE,
};

const NUMERIC_STATUS_BY_LEGACY: Record<StatusCode, string> = {
    [STATUS.PRESENT]: '0',
    [STATUS.ANTICIPATED]: '1',
    [STATUS.PRESENT_FULLY_CAPABLE]: '2',
    [STATUS.PRESENT_DAMAGED]: '3',
    [STATUS.PRESENT_DESTROYED]: '4',
    [STATUS.PRESENT_FULL_TO_CAPACITY]: '5',
};

const LEGACY_STATUS_BY_NUMERIC: Record<string, StatusCode> = {
    '0': STATUS.PRESENT,
    '1': STATUS.ANTICIPATED,
    '2': STATUS.PRESENT_FULLY_CAPABLE,
    '3': STATUS.PRESENT_DAMAGED,
    '4': STATUS.PRESENT_DESTROYED,
    '5': STATUS.PRESENT_FULL_TO_CAPACITY,
};

const SUGGESTED_SEARCHES = ['Infantry', 'Armor', 'UAV', 'Artillery', 'Hospital'];

const ADVANCED_PREFERENCE_KEY = 'ihl.unit-template.advanced';
const getDefaultApp6SymbolOptions = (): MilSymbolStyleOptions => ({ ...DEFAULT_APP6_SYMBOL_OPTIONS });

const isNatoMode = (mode: SymbolMode): boolean => mode === 'NATO_2525' || mode === 'NATO_APP6';

const standardForMode = (mode: SymbolMode): Exclude<SymbolStandard, 'SIMPLIFIED'> => (
    mode === 'NATO_APP6' ? 'APP-6' : 'MIL-STD-2525'
);

const customTabForMode = (mode: SymbolMode): 'SVG' | 'TEXT' | 'CUSTOM' => {
    if (mode === 'TEXT') return 'TEXT';
    if (mode === 'UPLOAD') return 'CUSTOM';
    return 'SVG';
};

const makeUnitId = (label: string): string => (
    `${label.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'UNIT'}_${Date.now()}`
);

const getMetadataText = (metadata: unknown, key: string): string | undefined => {
    if (!metadata || typeof metadata !== 'object') {
        return undefined;
    }

    const value = (metadata as Record<string, unknown>)[key];
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        return String(value);
    }

    return undefined;
};

const getSidcIdentityValues = (sidc?: string): SidcIdentityValues => {
    const normalized = normalizeSidc(sidc) || getDefaultSidc();

    if (isNumericSidc(normalized)) {
        return {
            affiliation: LEGACY_AFFILIATION_BY_NUMERIC[normalized.slice(2, 4)] || AFFILIATION.FRIEND,
            battleDimension: LEGACY_DIMENSION_BY_NUMERIC_SYMBOL_SET[normalized.slice(4, 6)] || BATTLE_DIMENSION.GROUND,
            status: LEGACY_STATUS_BY_NUMERIC[normalized[6]] || STATUS.PRESENT,
        };
    }

    return {
        affiliation: (AFFILIATION_OPTIONS.some(option => option.value === normalized[1]) ? normalized[1] : AFFILIATION.FRIEND) as AffiliationCode,
        battleDimension: (BATTLE_DIMENSION_OPTIONS.some(option => option.value === normalized[2]) ? normalized[2] : BATTLE_DIMENSION.GROUND) as BattleDimensionCode,
        status: (STATUS_OPTIONS.some(option => option.value === normalized[3]) ? normalized[3] : STATUS.PRESENT) as StatusCode,
    };
};

const updateModernSidcIdentityField = (sidc: string | undefined, field: SidcIdentityField, value: string): string => {
    const normalized = normalizeSidc(sidc) || getDefaultSidc();
    const digits = (isNumericSidc(normalized) ? normalized : getDefaultSidc()).padEnd(30, '0').slice(0, 30).split('');

    if (field === 'affiliation') {
        const nextAffiliation = NUMERIC_AFFILIATION_BY_LEGACY[value as AffiliationCode] || NUMERIC_AFFILIATION_BY_LEGACY[AFFILIATION.FRIEND];
        digits.splice(2, 2, ...nextAffiliation);
    } else if (field === 'battleDimension') {
        const nextSymbolSet = NUMERIC_SYMBOL_SET_BY_DIMENSION[value as BattleDimensionCode] || NUMERIC_SYMBOL_SET_BY_DIMENSION[BATTLE_DIMENSION.GROUND];
        digits.splice(4, 2, ...nextSymbolSet);
    } else {
        digits[6] = NUMERIC_STATUS_BY_LEGACY[value as StatusCode] || NUMERIC_STATUS_BY_LEGACY[STATUS.PRESENT];
    }

    return digits.join('');
};

const getDefaultMainIconForNumericSet = (symbolSet: string): string => {
    if (symbolSet === '10') {
        return getDefaultSidc().slice(10, 16);
    }

    const guidedSet = findGuidedSymbolSet(symbolSet);
    return guidedSet.mainIcons.find(option => option.value !== '000000')?.value
        || guidedSet.mainIcons[0]?.value
        || '000000';
};

const repairPlaceholderNumericMainIcon = (sidc: string | undefined): string => {
    const normalized = normalizeSidc(sidc) || getDefaultSidc();
    if (!isNumericSidc(normalized)) {
        return normalized;
    }

    const digits = normalized.padEnd(30, '0').slice(0, 30).split('');
    if (digits.slice(10, 16).join('') !== '000000') {
        return digits.join('');
    }

    const defaultMainIcon = getDefaultMainIconForNumericSet(digits.slice(4, 6).join(''));
    if (defaultMainIcon === '000000') {
        return digits.join('');
    }

    defaultMainIcon.split('').forEach((digit, index) => {
        digits[10 + index] = digit;
    });

    return digits.join('');
};

const updateLegacySidcIdentityField = (sidc: string | undefined, field: SidcIdentityField, value: string): string => {
    const normalized = (normalizeSidc(sidc) || 'SFGPUCI--------').padEnd(15, '-').slice(0, 15).split('');

    if (field === 'affiliation') {
        normalized[1] = value;
    } else if (field === 'battleDimension') {
        normalized[2] = value;
    } else {
        normalized[3] = value;
    }

    return normalized.join('');
};

const updateSidcIdentityField = (sidc: string | undefined, field: SidcIdentityField, value: string): string => {
    const normalized = normalizeSidc(sidc) || getDefaultSidc();
    return isLegacySidc(normalized)
        ? updateLegacySidcIdentityField(normalized, field, value)
        : updateModernSidcIdentityField(normalized, field, value);
};

const isSidcValidForStandard = (sidc: string, standard: Exclude<SymbolStandard, 'SIMPLIFIED'>): boolean => {
    try {
        return isValidSidc(sidc, {
            standard: standard === 'APP-6' ? 'APP6' : '2525',
        });
    } catch {
        return false;
    }
};

const applySidcIdentityValues = (
    sidc: string,
    values: SidcIdentityValues,
    standard: Exclude<SymbolStandard, 'SIMPLIFIED'>,
): string => {
    const normalized = normalizeSidc(sidc) || sidc;
    const withAllBasics = updateSidcIdentityField(
        updateSidcIdentityField(
            updateSidcIdentityField(normalized, 'affiliation', values.affiliation),
            'battleDimension',
            values.battleDimension,
        ),
        'status',
        values.status,
    );

    if (isSidcValidForStandard(withAllBasics, standard)) {
        return withAllBasics;
    }

    const withAffiliationAndStatus = updateSidcIdentityField(
        updateSidcIdentityField(normalized, 'affiliation', values.affiliation),
        'status',
        values.status,
    );

    if (isSidcValidForStandard(withAffiliationAndStatus, standard)) {
        return withAffiliationAndStatus;
    }

    const withAffiliation = updateSidcIdentityField(normalized, 'affiliation', values.affiliation);

    return isSidcValidForStandard(withAffiliation, standard) ? withAffiliation : normalized;
};

const inferUnitTypeFromLibraryCategory = (
    categoryId: string | undefined,
    categories: UnitCategory[],
    isCivilian: boolean,
): UnitTypeCategory | undefined => {
    if (!categoryId) {
        return undefined;
    }

    const category = categories.find(entry => entry.id === categoryId);
    const text = `${categoryId} ${category?.label || ''}`.toLowerCase();

    if (isCivilian) {
        if (text.includes('infrastructure')) return 'INFRASTRUCTURE';
        if (text.includes('vehicle')) return 'VEHICLE';
        if (text.includes('personnel')) return 'PERSONNEL';
        return 'CIVILIAN';
    }

    if (text.includes('air')) return 'AIR';
    if (text.includes('sea') || text.includes('naval') || text.includes('maritime')) return 'SEA';
    if (text.includes('structure') || text.includes('building')) return 'STRUCTURE';
    return 'LAND';
};

const readAdvancedPreference = (): boolean => {
    if (typeof window === 'undefined') return false;
    try {
        return window.localStorage.getItem(ADVANCED_PREFERENCE_KEY) === '1';
    } catch {
        return false;
    }
};

const persistAdvancedPreference = (value: boolean): void => {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(ADVANCED_PREFERENCE_KEY, value ? '1' : '0');
    } catch {
        // ignore quota / privacy errors
    }
};

const editingDefHasAdvancedFields = (def: UnitDefinition | undefined): boolean => {
    if (!def) return false;
    if (def.defaultLabel) return true;
    if (def.capabilities && def.capabilities.length > 0) return true;
    if (def.context && def.context.trim()) return true;
    const asset = getLegacySymbolAsset(def.symbol);
    const opts = asset.milsymbolOptions || {};
    return Object.keys(opts).length > 0;
};

const SymbolEditor: React.FC<SymbolEditorProps> = ({
    isOpen,
    onClose,
    unitDefinitions,
    setUnitDefinitions,
    editingDef,
    selectedFaction,
    factions = [],
    colorMode = 'STANDARD',
    mapTheme = 'DARK',
    categories = [],
    onAddCategory,
    onDeleteCategory,
    onSaved,
}) => {
    const titleId = useId();
    const nameInputId = useId();
    const defaultLabelInputId = useId();
    const libraryCategoryInputId = useId();
    const capabilityInputId = useId();
    const sharedContextInputId = useId();
    const catalogSearchInputId = useId();
    const sidcAffiliationInputId = useId();
    const sidcBattleDimensionInputId = useId();
    const sidcStatusInputId = useId();
    const [symbolName, setSymbolName] = useState('');
    const [symbolType, setSymbolType] = useState<UnitTypeCategory>('LAND');
    const [defaultLabel, setDefaultLabel] = useState('');
    const [categoryId, setCategoryId] = useState<string | undefined>(undefined);

    const [symbolMode, setSymbolMode] = useState<SymbolMode>('NATO_APP6');
    const [canonicalSidc, setCanonicalSidc] = useState(getDefaultSidc());
    const [advancedOptions, setAdvancedOptions] = useState<MilSymbolStyleOptions>(() => getDefaultApp6SymbolOptions());
    const [colorStrategy, setColorStrategy] = useState<MilSymbolColorStrategy>('CUSTOM');
    const [isStandardsSidcValid, setIsStandardsSidcValid] = useState(true);
    const [catalogSearch, setCatalogSearch] = useState('');
    const [selectedCatalogId, setSelectedCatalogId] = useState<string | undefined>(undefined);

    const [svgKey, setSvgKey] = useState('INFANTRY');
    const [textValue, setTextValue] = useState('');
    const [customData, setCustomData] = useState<string | undefined>(undefined);

    const [capabilities, setCapabilities] = useState<string[]>([]);
    const [unitContext, setUnitContext] = useState('');
    const [newCapability, setNewCapability] = useState('');
    const [showNewCategory, setShowNewCategory] = useState(false);
    const [newCategoryLabel, setNewCategoryLabel] = useState('');

    const [isAdvanced, setIsAdvanced] = useState<boolean>(false);
    const [manualSidcDraft, setManualSidcDraft] = useState<string>('');
    const [isEditingManualSidc, setIsEditingManualSidc] = useState(false);

    useEffect(() => {
        setIsAdvanced(readAdvancedPreference());
    }, []);

    useEffect(() => {
        if (!isEditingManualSidc) {
            setManualSidcDraft(normalizeSidc(canonicalSidc) || '');
        }
    }, [canonicalSidc, isEditingManualSidc]);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const closeButtonRef = useRef<HTMLButtonElement>(null);

    const isCivilian = selectedFaction === Faction.CIV;
    const standardsActive = isNatoMode(symbolMode);
    const standard = standardForMode(symbolMode);
    const milsymbolStandard = standard === 'APP-6' ? 'APP6' : '2525';
    const normalizedCanonicalSidc = useMemo(() => normalizeSidc(canonicalSidc), [canonicalSidc]);
    const sanitizedAdvancedOptions = useMemo(() => sanitizeMilSymbolOptions(advancedOptions) || {}, [advancedOptions]);
    const previewFaction = selectedFaction || Faction.BLUE;
    const symbolPalette = useMemo(
        () => getUnitSymbolPalette(previewFaction, factions, colorMode, mapTheme),
        [colorMode, factions, mapTheme, previewFaction],
    );
    const previewOptions = useMemo(
        () => (colorStrategy === 'CUSTOM'
            ? sanitizedAdvancedOptions
            : {
                ...symbolPalette.milsymbolOptions,
                ...stripFactionPreviewColors(sanitizedAdvancedOptions),
            }),
        [colorStrategy, sanitizedAdvancedOptions, symbolPalette],
    );
    const sidcIdentityValues = useMemo(() => getSidcIdentityValues(normalizedCanonicalSidc), [normalizedCanonicalSidc]);
    const catalogEntries = useMemo(
        () => searchMilsymbolCatalog(catalogSearch, { civilianMode: isCivilian, limit: 30 }),
        [catalogSearch, isCivilian],
    );
    const catalogDisplaySidcs = useMemo(() => {
        const map = new Map<string, string>();
        for (const entry of catalogEntries) {
            map.set(entry.id, applySidcIdentityValues(entry.sidc, sidcIdentityValues, standard));
        }
        return map;
    }, [catalogEntries, sidcIdentityValues, standard]);
    const countryFlagsLoaded = useCountryFlagsLoaded();
    const catalogThumbnails = useMemo(() => {
        const map = new Map<string, string>();
        for (const entry of catalogEntries) {
            const displaySidc = catalogDisplaySidcs.get(entry.id) || entry.sidc;
            try {
                map.set(entry.id, generateSymbolDataUrl(displaySidc, {
                    ...previewOptions,
                    standard: milsymbolStandard,
                    size: 32,
                }));
            } catch {
                // skip thumbnail on failure
            }
        }
        return map;
        // eslint-disable-next-line react-hooks/exhaustive-deps -- the image depends on the flag artwork
    }, [catalogDisplaySidcs, catalogEntries, countryFlagsLoaded, milsymbolStandard, previewOptions]);
    const symbolMetadata = useMemo(() => {
        if (!normalizedCanonicalSidc || !standardsActive) {
            return undefined;
        }

        try {
            return getSymbolMetadata(normalizedCanonicalSidc, {
                ...previewOptions,
                standard: milsymbolStandard,
            });
        } catch {
            return undefined;
        }
    }, [milsymbolStandard, normalizedCanonicalSidc, previewOptions, standardsActive]);

    useEffect(() => {
        if (!standardsActive || !normalizedCanonicalSidc) {
            setIsStandardsSidcValid(true);
            return;
        }

        try {
            setIsStandardsSidcValid(isValidSidc(normalizedCanonicalSidc, {
                ...previewOptions,
                standard: milsymbolStandard,
            }));
        } catch {
            setIsStandardsSidcValid(false);
        }
    }, [milsymbolStandard, normalizedCanonicalSidc, previewOptions, standardsActive]);

    const milsymbolVersion = useMemo(() => getMilsymbolVersion(), []);
    const customTabType = customTabForMode(symbolMode);

    useEffect(() => {
        if (!standardsActive) {
            return;
        }

        const repairedSidc = repairPlaceholderNumericMainIcon(canonicalSidc);
        if (repairedSidc !== canonicalSidc) {
            setCanonicalSidc(repairedSidc);
            setSelectedCatalogId(undefined);
        }
    }, [canonicalSidc, standardsActive]);

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        closeButtonRef.current?.focus();

        return () => {
            document.body.style.overflow = previousOverflow;
        };
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
            }
        };

        document.addEventListener('keydown', handleEscape);
        return () => document.removeEventListener('keydown', handleEscape);
    }, [isOpen, onClose]);

    useEffect(() => {
        if (editingDef) {
            const asset = getLegacySymbolAsset(editingDef.symbol);
            const isStandardsSymbol = asset.type === 'MILSYMBOL';
            const initialStandard: Exclude<SymbolStandard, 'SIMPLIFIED'> = 'APP-6';
            const initialStandardsSidc = normalizeSidc(editingDef.canonicalSidc || asset.sidc) || getDefaultSidc();
            const initialAdvancedOptions = sanitizeMilSymbolOptions(asset.milsymbolOptions) || {};
            const initialMode: SymbolMode = isStandardsSymbol
                ? 'NATO_APP6'
                : asset.type === 'TEXT'
                    ? 'TEXT'
                    : asset.type === 'CUSTOM'
                        ? 'UPLOAD'
                        : (isCivilian ? 'TEXT' : 'SVG');

            setSymbolName(editingDef.label);
            setSymbolType(editingDef.type);
            setDefaultLabel(editingDef.defaultLabel || '');
            setCategoryId(editingDef.categoryId);
            setSymbolMode(initialMode);
            setCanonicalSidc(initialStandardsSidc);
            setAdvancedOptions(initialAdvancedOptions);
            setColorStrategy(asset.colorStrategy || 'FACTION');
            setIsStandardsSidcValid(isValidSidc(initialStandardsSidc, {
                ...initialAdvancedOptions,
                standard: initialStandard === 'APP-6' ? 'APP6' : '2525',
            }));
            setSelectedCatalogId(undefined);
            setCatalogSearch('');
            setSvgKey(asset.svgKey || 'INFANTRY');
            setTextValue(asset.text || '');
            setCustomData(asset.customData);
            setCapabilities(editingDef.capabilities || []);
            setUnitContext(editingDef.context || '');
            setNewCapability('');
            setShowNewCategory(false);
            setNewCategoryLabel('');
            if (editingDefHasAdvancedFields(editingDef)) {
                setIsAdvanced(true);
            }
            return;
        }

        setSymbolName('');
        setSymbolType(isCivilian ? 'CIVILIAN' : 'LAND');
        setDefaultLabel('');
        setCategoryId(undefined);
        setSymbolMode('NATO_APP6');
        setCanonicalSidc(getDefaultSidc());
        setAdvancedOptions(getDefaultApp6SymbolOptions());
        setColorStrategy('CUSTOM');
        setIsStandardsSidcValid(true);
        setSelectedCatalogId(undefined);
        setCatalogSearch('');
        setSvgKey('INFANTRY');
        setTextValue(isCivilian ? 'H' : '');
        setCustomData(undefined);
        setCapabilities([]);
        setUnitContext('');
        setNewCapability('');
        setShowNewCategory(false);
        setNewCategoryLabel('');
    }, [editingDef, isCivilian, isOpen]);

    useEffect(() => {
        if (categoryId && !categories.some(category => category.id === categoryId)) {
            setCategoryId(undefined);
        }
    }, [categories, categoryId]);

    const handleToggleAdvanced = useCallback(() => {
        setIsAdvanced(current => {
            const next = !current;
            persistAdvancedPreference(next);
            return next;
        });
    }, []);

    const handleSymbolModeChange = useCallback((nextMode: SymbolMode) => {
        setSymbolMode(nextMode);

        if (nextMode === 'TEXT' && !textValue.trim()) {
            setTextValue(isCivilian ? 'H' : '');
        }
    }, [isCivilian, textValue]);

    const handleCatalogEntrySelect = useCallback((entry: MilsymbolCatalogEntry) => {
        const displaySidc = applySidcIdentityValues(entry.sidc, sidcIdentityValues, standard);
        setSymbolMode('NATO_APP6');
        setSelectedCatalogId(entry.id);
        setCanonicalSidc(displaySidc);
        setSymbolType(entry.type);
        if (!symbolName.trim()) {
            setSymbolName(entry.label);
        }
        if (!defaultLabel.trim() && entry.defaultLabel) {
            setDefaultLabel(entry.defaultLabel);
        }
        setCategoryId(entry.categoryId && categories.some(category => category.id === entry.categoryId) ? entry.categoryId : undefined);
        setCapabilities(entry.capabilities || []);
        if (!unitContext.trim()) {
            setUnitContext(entry.description);
        }
    }, [
        categories,
        defaultLabel,
        sidcIdentityValues,
        standard,
        symbolName,
        unitContext,
    ]);

    const handleFileUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) {
            return;
        }

        const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp']);
        if (!allowedTypes.has(file.type.toLowerCase())) {
            safeAlert('Please select an image file.');
            return;
        }

        if (file.size > 500 * 1024) {
            safeAlert('Image must be smaller than 500KB.');
            return;
        }

        const reader = new FileReader();
        reader.onload = (loadEvent) => {
            const result = sanitizeImageSourceUrl(loadEvent.target?.result);
            if (!result) {
                safeAlert('Image type is not supported.');
                return;
            }
            setCustomData(result);
            setSymbolMode('UPLOAD');
        };
        reader.readAsDataURL(file);
    }, []);

    const buildSymbol = useCallback((): CustomSymbol => {
        if (standardsActive) {
            return {
                type: 'MILSYMBOL',
                sidc: normalizeSidc(canonicalSidc),
                milsymbolOptions: sanitizeMilSymbolOptions(advancedOptions),
                colorStrategy,
                lastModified: 'MILSYMBOL',
            };
        }

        return {
            type: customTabType,
            svgKey: customTabType === 'SVG' ? svgKey : undefined,
            text: customTabType === 'TEXT' ? textValue : undefined,
            customData: customTabType === 'CUSTOM' ? sanitizeImageSourceUrl(customData) || undefined : undefined,
            lastModified: customTabType,
        };
    }, [advancedOptions, canonicalSidc, colorStrategy, customData, customTabType, standardsActive, svgKey, textValue]);

    const handleCommitCapability = useCallback(() => {
        const trimmed = newCapability.trim();
        if (!trimmed) {
            setNewCapability('');
            return;
        }

        setCapabilities(previous => (
            previous.some(item => item.toLowerCase() === trimmed.toLowerCase())
                ? previous
                : [...previous, trimmed]
        ));
        setNewCapability('');
    }, [newCapability]);

    const handleRemoveCapability = useCallback((capability: string) => {
        setCapabilities(capabilities.filter(item => item !== capability));
    }, [capabilities]);

    const handleAddCategory = useCallback(() => {
        if (!newCategoryLabel.trim() || !onAddCategory) {
            return;
        }

        const newId = onAddCategory(newCategoryLabel.trim());
        setCategoryId(newId);
        const inferredType = inferUnitTypeFromLibraryCategory(newId, categories, isCivilian);
        if (inferredType) {
            setSymbolType(inferredType);
        }
        setNewCategoryLabel('');
        setShowNewCategory(false);
    }, [categories, isCivilian, newCategoryLabel, onAddCategory]);

    const handleCategoryChange = useCallback((nextCategoryId: string) => {
        const nextId = nextCategoryId || undefined;
        setCategoryId(nextId);
        const inferredType = inferUnitTypeFromLibraryCategory(nextId, categories, isCivilian);
        if (inferredType) {
            setSymbolType(inferredType);
        }
    }, [categories, isCivilian]);

    const commitManualSidc = useCallback(() => {
        const normalized = normalizeSidc(manualSidcDraft.toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9-]/g, ''));
        if (normalized) {
            setCanonicalSidc(normalized);
            setManualSidcDraft(normalized);
            setSelectedCatalogId(undefined);
        } else {
            setManualSidcDraft(normalizeSidc(canonicalSidc) || '');
        }
    }, [canonicalSidc, manualSidcDraft]);

    const handleSidcIdentityChange = useCallback((field: SidcIdentityField, value: string) => {
        setSelectedCatalogId(undefined);
        setCanonicalSidc(current => updateSidcIdentityField(current, field, value));
    }, []);

    const handleDeleteCategory = useCallback(() => {
        if (!categoryId || !onDeleteCategory) {
            return;
        }

        onDeleteCategory(categoryId);
        setCategoryId(undefined);
    }, [categoryId, onDeleteCategory]);

    const handleSaveSymbol = useCallback((action: SaveAction = 'save') => {
        if (!symbolName.trim()) {
            return;
        }

        const savedId = editingDef?.id || makeUnitId(symbolName);
        const symbol = buildSymbol();
        const finalCapabilities = capabilities.length > 0 ? capabilities : undefined;
        const trimmedUnitContext = unitContext.trim();
        const normalizedSidcForDefinition = standardsActive ? normalizeSidc(canonicalSidc) : undefined;
        const nextDefinition: UnitDefinition = {
            ...(editingDef || { id: savedId }),
            id: savedId,
            label: symbolName.trim(),
            symbol,
            type: symbolType,
            canonicalSidc: normalizedSidcForDefinition,
            categoryId,
            defaultLabel: defaultLabel || undefined,
            capabilities: finalCapabilities,
            context: trimmedUnitContext || undefined,
            standard: standardsActive ? standard : undefined,
        };

        setUnitDefinitions(
            editingDef
                ? unitDefinitions.map(unit => unit.id === editingDef.id ? nextDefinition : unit)
                : [...unitDefinitions, nextDefinition],
        );

        onClose();
        onSaved?.(savedId, action);
    }, [
        buildSymbol,
        canonicalSidc,
        capabilities,
        categoryId,
        defaultLabel,
        editingDef,
        onClose,
        onSaved,
        setUnitDefinitions,
        standard,
        standardsActive,
        symbolName,
        symbolType,
        unitContext,
        unitDefinitions,
    ]);

    const canSave = Boolean(
        symbolName.trim()
        && (
            standardsActive
            || (customTabType === 'SVG' && svgKey)
            || (customTabType === 'TEXT' && textValue.trim())
            || (customTabType === 'CUSTOM' && customData)
        )
        && (!standardsActive || (Boolean(normalizedCanonicalSidc) && isStandardsSidcValid))
    );

    const renderAppLibrarySymbol = useCallback((symbolKey: string, className = 'h-20 w-20') => {
        const frameSet = SVG_FRAMES[previewFaction] || SVG_FRAMES[Faction.BLUE];
        const framePath = frameSet[symbolType] || frameSet.LAND;
        const symbolPath = SVG_SYMBOLS[symbolKey] || SVG_SYMBOLS.INFANTRY;
        const isDiamond = previewFaction === Faction.RED;
        const innerSize = isDiamond ? 42 : 58;
        const innerOffset = (100 - innerSize) / 2;

        return (
            <svg viewBox="0 0 100 100" className={`${className} overflow-visible`} aria-hidden="true">
                <path d={framePath} fill={symbolPalette.fillColor} stroke={symbolPalette.accentColor} strokeWidth="4" />
                <svg
                    x={innerOffset}
                    y={innerOffset}
                    width={innerSize}
                    height={innerSize}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke={symbolPalette.foregroundColor}
                    strokeWidth="2.5"
                >
                    <path d={symbolPath} vectorEffect="non-scaling-stroke" />
                </svg>
            </svg>
        );
    }, [previewFaction, symbolPalette, symbolType]);

    const renderCustomPreview = () => {
        if (standardsActive) {
            return null;
        }

        if (customTabType === 'SVG') {
            return (
                <div className="flex h-28 w-28 items-center justify-center rounded-lg border border-white/10 bg-black/30 p-3">
                    {renderAppLibrarySymbol(svgKey)}
                </div>
            );
        }

        if (customTabType === 'TEXT') {
            return (
                <div className="flex h-28 w-28 items-center justify-center rounded-lg border border-white/10 bg-black/30 font-mono text-3xl font-bold tracking-widest text-sky-100">
                    {textValue || '--'}
                </div>
            );
        }

        return customData ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
                src={customData}
                alt="Custom Symbol"
                className="h-28 w-28 rounded-lg border border-white/10 object-contain"
            />
        ) : (
            <div className="flex h-28 w-28 items-center justify-center rounded-lg border border-dashed border-white/15 bg-black/30 text-center text-xs text-gray-500">
                No image
            </div>
        );
    };

    const trainingMetadataPanel = isAdvanced ? (
        <section className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
            <div className="mb-4 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Training Metadata</div>
            <div className="space-y-4">
                <div>
                    <label htmlFor={capabilityInputId} className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Capabilities</label>
                    <input
                        id={capabilityInputId}
                        type="text"
                        placeholder="Add capability (e.g. Direct Fire)"
                        value={newCapability}
                        onChange={(event) => setNewCapability(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                                event.preventDefault();
                                handleCommitCapability();
                            }
                        }}
                        onBlur={handleCommitCapability}
                        className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white placeholder-gray-600 focus:border-sky-500/60 focus:outline-none"
                    />

                    {capabilities.length > 0 ? (
                        <div className="mt-3 flex max-h-28 flex-wrap gap-1 overflow-y-auto">
                            {capabilities.map(capability => (
                                <div
                                    key={capability}
                                    className="flex items-center gap-1 rounded border border-gray-600/50 bg-gray-700/50 px-2 py-1 text-[11px] text-gray-300"
                                >
                                    <span>{capability}</span>
                                    <button type="button" onClick={() => handleRemoveCapability(capability)} className="hover:text-red-400">
                                        <X className="h-3 w-3" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    ) : null}
                </div>

                <div>
                    <label htmlFor={sharedContextInputId} className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Shared Unit Context</label>
                    <textarea
                        id={sharedContextInputId}
                        value={unitContext}
                        onChange={(event) => setUnitContext(event.target.value)}
                        placeholder="Add shared context for all units of this type..."
                        className="mt-1 min-h-[128px] w-full resize-y rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white placeholder-gray-600 focus:border-sky-500/60 focus:outline-none"
                    />
                </div>
            </div>
        </section>
    ) : null;

    if (!isOpen || typeof document === 'undefined') {
        return null;
    }

    return createPortal((
        <div
            className="fixed inset-0 z-[11000] flex items-stretch justify-stretch bg-black/70 backdrop-blur-sm sm:p-4 xl:items-center xl:justify-center"
            onClick={(event) => {
                if (event.target === event.currentTarget) {
                    onClose();
                }
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
        >
            <div className="flex h-[100dvh] w-full min-w-0 flex-col overflow-hidden bg-[#18181b] shadow-2xl sm:h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-2rem)] sm:rounded-lg sm:border sm:border-white/10 xl:h-auto xl:max-h-[92vh] xl:max-w-7xl">
                <div className="shrink-0 border-b border-white/10 bg-black/30 px-4 py-4 sm:px-5">
                    <div>
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-sky-300">
                                    <Crosshair className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">Unit Template Builder</span>
                                </div>
                                <h2 id={titleId} className="mt-2 text-lg font-semibold text-white">
                                    {editingDef ? 'Edit Unit Template' : 'Create Unit Template'}
                                </h2>
                            </div>

                            <button
                                ref={closeButtonRef}
                                type="button"
                                onClick={onClose}
                                className="shrink-0 rounded-lg border border-white/10 bg-black/30 p-2 text-gray-400 transition-colors hover:border-white/20 hover:text-white"
                                aria-label="Close unit template builder"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] sm:items-center">
                            <button
                                type="button"
                                onClick={handleToggleAdvanced}
                                aria-pressed={isAdvanced}
                                className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-bold uppercase tracking-wider transition-colors sm:w-auto ${
                                    isAdvanced
                                        ? 'border-sky-500/40 bg-sky-500/15 text-sky-100'
                                        : 'border-white/10 bg-black/30 text-gray-400 hover:border-white/20 hover:text-gray-200'
                                }`}
                                title="Show all options including SIDC builder, milsymbol style, and training metadata"
                            >
                                <Sliders className="h-3.5 w-3.5 shrink-0" />
                                <span>Advanced</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => handleSaveSymbol('save')}
                                disabled={!canSave}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-black/30 px-4 py-2 text-xs font-bold text-gray-200 transition-colors hover:bg-black/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <Save className="h-3.5 w-3.5 shrink-0" />
                                {editingDef ? 'Update' : 'Save'}
                            </button>
                            <button
                                type="button"
                                onClick={() => handleSaveSymbol('place')}
                                disabled={!canSave}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:bg-sky-600/40 disabled:text-sky-100/60"
                            >
                                <Pencil className="h-3.5 w-3.5 shrink-0" />
                                Save & Place
                            </button>
                        </div>
                    </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar">
                    <div data-testid="unit-template-layout" className="grid gap-4 p-3 sm:p-4 xl:grid-cols-[20rem_minmax(0,1fr)] xl:items-start xl:gap-6 xl:p-5">
                        <aside className="xl:sticky xl:top-5 xl:max-h-[calc(92vh-8rem)] xl:overflow-y-auto custom-scrollbar">
                            <div className="space-y-3">
                                {standardsActive && normalizedCanonicalSidc ? (
                                    <SIDCPreviewCard
                                        sidc={normalizedCanonicalSidc}
                                        standard={standard}
                                        previewOptions={previewOptions}
                                        previewSize={128}
                                        layout="adaptive"
                                        showInvalidHint={!isStandardsSidcValid}
                                        className="border-sky-500/20 bg-black/30 p-4"
                                    />
                                ) : (
                                    <div className="rounded-lg border border-white/[0.08] bg-black/30 p-4">
                                        <div className="flex justify-center">{renderCustomPreview()}</div>
                                        <div className="mt-3 text-center text-[10px] font-bold uppercase tracking-[0.18em] text-gray-500">
                                            Custom Preview
                                        </div>
                                    </div>
                                )}

                                {standardsActive ? (
                                    <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                                        <div className="mb-3 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">SIDC Basics</div>
                                        <div className="space-y-3">
                                            <div>
                                                <label htmlFor={sidcAffiliationInputId} className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-gray-500">Affiliation</label>
                                                <select
                                                    id={sidcAffiliationInputId}
                                                    value={sidcIdentityValues.affiliation}
                                                    onChange={(event) => handleSidcIdentityChange('affiliation', event.target.value)}
                                                    className="w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-gray-300 transition-colors focus:border-sky-500/60 focus:outline-none focus:ring-1 focus:ring-sky-500/20"
                                                >
                                                    {AFFILIATION_OPTIONS.map(option => (
                                                        <option key={option.value} value={option.value}>
                                                            {option.label}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div>
                                                <label htmlFor={sidcBattleDimensionInputId} className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-gray-500">Battle Dimension</label>
                                                <select
                                                    id={sidcBattleDimensionInputId}
                                                    value={sidcIdentityValues.battleDimension}
                                                    onChange={(event) => handleSidcIdentityChange('battleDimension', event.target.value)}
                                                    className="w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-gray-300 transition-colors focus:border-sky-500/60 focus:outline-none focus:ring-1 focus:ring-sky-500/20"
                                                >
                                                    {BATTLE_DIMENSION_OPTIONS.map(option => (
                                                        <option key={option.value} value={option.value}>
                                                            {option.label}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div>
                                                <label htmlFor={sidcStatusInputId} className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-gray-500">Status</label>
                                                <select
                                                    id={sidcStatusInputId}
                                                    value={sidcIdentityValues.status}
                                                    onChange={(event) => handleSidcIdentityChange('status', event.target.value)}
                                                    className="w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-gray-300 transition-colors focus:border-sky-500/60 focus:outline-none focus:ring-1 focus:ring-sky-500/20"
                                                >
                                                    {STATUS_OPTIONS.map(option => (
                                                        <option key={option.value} value={option.value}>
                                                            {option.label}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>
                                    </div>
                                ) : null}

                                {standardsActive && isAdvanced ? (
                                    <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                                        <label htmlFor={`${titleId}-manual-sidc`} className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">
                                            Manual SIDC
                                        </label>
                                        <input
                                            id={`${titleId}-manual-sidc`}
                                            type="text"
                                            value={manualSidcDraft}
                                            onFocus={() => setIsEditingManualSidc(true)}
                                            onChange={(event) => {
                                                const next = event.target.value.toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9-]/g, '');
                                                setManualSidcDraft(next);
                                                if (hasCompleteSidc(next)) {
                                                    const normalized = normalizeSidc(next);
                                                    if (normalized) {
                                                        setCanonicalSidc(normalized);
                                                        setSelectedCatalogId(undefined);
                                                    }
                                                }
                                            }}
                                            onBlur={() => {
                                                setIsEditingManualSidc(false);
                                                commitManualSidc();
                                            }}
                                            onKeyDown={(event) => {
                                                if (event.key === 'Enter') {
                                                    event.preventDefault();
                                                    commitManualSidc();
                                                    (event.target as HTMLInputElement).blur();
                                                }
                                            }}
                                            spellCheck={false}
                                            className="w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 font-mono text-xs tracking-wider text-sky-200 transition-colors focus:border-sky-500/60 focus:outline-none focus:ring-1 focus:ring-sky-500/20"
                                        />
                                        <p className="mt-1.5 text-[10px] text-gray-500">
                                            Press Enter to apply a direct SIDC edit.
                                        </p>
                                    </div>
                                ) : null}

                                {standardsActive ? (
                                    <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                                        <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Resolved Metadata</div>
                                        <dl className="space-y-1.5 text-xs">
                                            <div className="flex justify-between gap-3">
                                                <dt className="text-gray-500">Standard</dt>
                                                <dd className="text-right text-gray-200">{standard}</dd>
                                            </div>
                                            {milsymbolVersion ? (
                                                <div className="flex justify-between gap-3">
                                                    <dt className="text-gray-500">milsymbol</dt>
                                                    <dd className="text-right font-mono text-gray-200">{milsymbolVersion}</dd>
                                                </div>
                                            ) : null}
                                            <div className="flex justify-between gap-3">
                                                <dt className="text-gray-500">Affiliation</dt>
                                                <dd className="text-right text-gray-200">{getMetadataText(symbolMetadata, 'affiliation') || '-'}</dd>
                                            </div>
                                            <div className="flex justify-between gap-3">
                                                <dt className="text-gray-500">Battle Dimension</dt>
                                                <dd className="text-right text-gray-200">{getMetadataText(symbolMetadata, 'dimension') || '-'}</dd>
                                            </div>
                                            <div className="flex justify-between gap-3">
                                                <dt className="text-gray-500">Status</dt>
                                                <dd className="text-right text-gray-200">{getMetadataText(symbolMetadata, 'status') || '-'}</dd>
                                            </div>
                                            <div className="flex justify-between gap-3">
                                                <dt className="text-gray-500">Function</dt>
                                                <dd className="text-right font-mono text-gray-200">{getMetadataText(symbolMetadata, 'functionid') || '-'}</dd>
                                            </div>
                                        </dl>
                                    </div>
                                ) : null}

                                {trainingMetadataPanel}
                            </div>
                        </aside>

                        <div className="min-w-0 space-y-4">
                            <section className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                                <div className="mb-4 flex items-center gap-2">
                                    <Library className="h-4 w-4 text-sky-300" />
                                    <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Template Details</div>
                                </div>
                                <div className="grid gap-3 md:grid-cols-2">
                                    <div>
                                        <label htmlFor={nameInputId} className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Name</label>
                                        <input
                                            id={nameInputId}
                                            type="text"
                                            placeholder="e.g. Heavy Armor"
                                            value={symbolName}
                                            onChange={(event) => setSymbolName(event.target.value)}
                                            className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white placeholder-gray-600 focus:border-sky-500/60 focus:outline-none"
                                        />
                                    </div>

                                    <div>
                                        <label htmlFor={libraryCategoryInputId} className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Library Category</label>
                                        <div className="mt-1 flex gap-2">
                                            <select
                                                id={libraryCategoryInputId}
                                                value={categoryId || ''}
                                                onChange={(event) => handleCategoryChange(event.target.value)}
                                                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-gray-200 focus:border-sky-500/60 focus:outline-none"
                                            >
                                                <option value="">Uncategorized</option>
                                                {categories.map(category => (
                                                    <option key={category.id} value={category.id}>
                                                        {category.label}
                                                    </option>
                                                ))}
                                            </select>
                                            {isAdvanced && onAddCategory ? (
                                                <button
                                                    type="button"
                                                    onClick={() => setShowNewCategory(current => !current)}
                                                    className="rounded-lg border border-white/10 bg-black/30 px-3 text-gray-400 hover:text-white"
                                                    title="Add category"
                                                >
                                                    <Plus className="h-4 w-4" />
                                                </button>
                                            ) : null}
                                            {isAdvanced && onDeleteCategory ? (
                                                <button
                                                    type="button"
                                                    onClick={handleDeleteCategory}
                                                    disabled={!categoryId}
                                                    className="rounded-lg border border-white/10 bg-black/30 px-3 text-gray-400 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-50"
                                                    title="Delete category"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            ) : null}
                                        </div>
                                        {showNewCategory && isAdvanced ? (
                                            <div className="mt-2 flex gap-2">
                                                <input
                                                    type="text"
                                                    placeholder="Category name"
                                                    value={newCategoryLabel}
                                                    onChange={(event) => setNewCategoryLabel(event.target.value)}
                                                    onKeyDown={(event) => {
                                                        if (event.key === 'Enter') {
                                                            handleAddCategory();
                                                        }
                                                    }}
                                                    className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white placeholder-gray-600 focus:border-sky-500/60 focus:outline-none"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={handleAddCategory}
                                                    disabled={!newCategoryLabel.trim()}
                                                    className="rounded-lg bg-green-600 px-3 text-xs font-bold text-white hover:bg-green-500 disabled:cursor-not-allowed disabled:opacity-50"
                                                >
                                                    Add
                                                </button>
                                            </div>
                                        ) : null}
                                    </div>

                                    {isAdvanced ? (
                                        <div>
                                            <label htmlFor={defaultLabelInputId} className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Default Label</label>
                                            <div className="relative mt-1">
                                                <input
                                                    id={defaultLabelInputId}
                                                    type="text"
                                                    placeholder="e.g. 1st ARMORED"
                                                    value={defaultLabel}
                                                    onChange={(event) => setDefaultLabel(event.target.value)}
                                                    className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 pl-9 text-sm text-white placeholder-gray-600 focus:border-sky-500/60 focus:outline-none"
                                                />
                                                <Tag className="absolute left-3 top-2.5 h-4 w-4 text-gray-600" />
                                            </div>
                                        </div>
                                    ) : null}
                                </div>
                            </section>

                            <section className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                                <div className="mb-4 flex items-center gap-2">
                                    <Shield className="h-4 w-4 text-sky-300" />
                                    <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Symbol Source</div>
                                </div>

                                <div
                                    className="mb-4 grid grid-cols-2 gap-1.5 rounded-lg border border-white/10 bg-black/30 p-1 sm:grid-cols-4"
                                    role="tablist"
                                    aria-label="Symbol style"
                                >
                                    {SYMBOL_MODES.map(mode => {
                                        const selected = symbolMode === mode.value;
                                        return (
                                            <button
                                                key={mode.value}
                                                type="button"
                                                role="tab"
                                                aria-selected={selected}
                                                onClick={() => handleSymbolModeChange(mode.value)}
                                                title={mode.description}
                                                className={`flex flex-col items-center justify-center gap-1 rounded-md px-2 py-2.5 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                                                    selected
                                                        ? 'bg-sky-600 text-white shadow-sm'
                                                        : 'text-gray-400 hover:text-gray-200'
                                                }`}
                                            >
                                                {mode.icon}
                                                <span className="leading-none">{mode.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {standardsActive ? (
                                    <div className="space-y-4">
                                        <div>
                                            <label htmlFor={catalogSearchInputId} className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Catalog Search</label>
                                            <div className="relative mt-1">
                                                <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-600" />
                                                <input
                                                    id={catalogSearchInputId}
                                                    type="search"
                                                    value={catalogSearch}
                                                    onChange={(event) => setCatalogSearch(event.target.value)}
                                                    placeholder="Search infantry, armor, UAV, hospital..."
                                                    className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 pl-9 text-sm text-white placeholder-gray-600 focus:border-sky-500/60 focus:outline-none"
                                                />
                                            </div>
                                        </div>

                                        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                                            {catalogEntries.map(entry => {
                                                const displaySidc = catalogDisplaySidcs.get(entry.id) || entry.sidc;
                                                const selected = selectedCatalogId === entry.id || normalizedCanonicalSidc === displaySidc;
                                                const thumbnail = catalogThumbnails.get(entry.id);
                                                return (
                                                    <button
                                                        key={entry.id}
                                                        type="button"
                                                        onClick={() => handleCatalogEntrySelect(entry)}
                                                        className={`flex items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                                                            selected
                                                                ? 'border-sky-500/60 bg-sky-500/15 text-sky-100'
                                                                : 'border-white/10 bg-black/25 text-gray-300 hover:border-white/20 hover:bg-black/40'
                                                        }`}
                                                    >
                                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-white/5 bg-black/40 p-1">
                                                            {thumbnail ? (
                                                                // eslint-disable-next-line @next/next/no-img-element
                                                                <img src={thumbnail} alt="" className="max-h-9 max-w-9" />
                                                            ) : (
                                                                <Shield className="h-4 w-4 text-gray-600" />
                                                            )}
                                                        </div>
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-start justify-between gap-2">
                                                                <div className="truncate text-sm font-semibold">{entry.label}</div>
                                                                {selected ? <Check className="h-4 w-4 shrink-0 text-sky-300" /> : null}
                                                            </div>
                                                            <div className="mt-0.5 truncate text-[11px] text-gray-400">{entry.group}</div>
                                                            <div className="mt-1 truncate font-mono text-[10px] tracking-[0.10em] text-gray-500">
                                                                {displaySidc}
                                                            </div>
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        {catalogEntries.length === 0 ? (
                                            <div className="rounded-lg border border-white/10 bg-black/20 px-4 py-6 text-center">
                                                <div className="text-sm text-gray-400">No matching templates.</div>
                                                <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                                                    {SUGGESTED_SEARCHES.map(suggestion => (
                                                        <button
                                                            key={suggestion}
                                                            type="button"
                                                            onClick={() => setCatalogSearch(suggestion)}
                                                            className="rounded border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] text-gray-300 hover:border-sky-500/40 hover:text-sky-200"
                                                        >
                                                            {suggestion}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        ) : null}

                                    </div>
                                ) : (
                                    <div className="rounded-lg border border-white/[0.08] bg-black/20 p-3">
                                        {customTabType === 'SVG' ? (
                                            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                                                {Object.keys(SVG_SYMBOLS).map((key) => (
                                                    <button
                                                        key={key}
                                                        type="button"
                                                        onClick={() => setSvgKey(key)}
                                                        className={`flex aspect-square items-center justify-center rounded-lg border bg-black/20 p-1.5 transition-all ${
                                                            svgKey === key
                                                                ? 'border-sky-500/50 bg-sky-600/20 text-sky-300'
                                                                : 'border-white/5 text-gray-500 hover:bg-white/5 hover:text-gray-300'
                                                        }`}
                                                        title={key}
                                                        aria-label={`Use ${key.toLowerCase().replace(/_/g, ' ')} app-library symbol`}
                                                    >
                                                        {renderAppLibrarySymbol(key, 'h-full w-full')}
                                                    </button>
                                                ))}
                                            </div>
                                        ) : null}

                                        {customTabType === 'TEXT' ? (
                                            <input
                                                type="text"
                                                placeholder="Enter 1-3 characters"
                                                maxLength={3}
                                                value={textValue}
                                                onChange={(event) => setTextValue(event.target.value)}
                                                className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-4 text-center font-mono text-2xl tracking-widest text-white placeholder-gray-600 focus:border-sky-500/60 focus:outline-none"
                                            />
                                        ) : null}

                                        {customTabType === 'CUSTOM' ? (
                                            <div className="space-y-3">
                                                <input
                                                    ref={fileInputRef}
                                                    type="file"
                                                    accept="image/*"
                                                    onChange={handleFileUpload}
                                                    className="hidden"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => fileInputRef.current?.click()}
                                                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 bg-black/30 py-5 text-gray-400 transition-colors hover:border-white/30 hover:bg-black/40 hover:text-gray-300"
                                                >
                                                    <ImageIcon className="h-5 w-5" />
                                                    <span className="text-sm">Upload image (max 500KB)</span>
                                                </button>
                                                {customData ? (
                                                    <div className="flex justify-center">
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img
                                                            src={customData}
                                                            alt="Custom Symbol"
                                                            className="max-h-28 max-w-28 rounded-lg border border-white/10 object-contain"
                                                        />
                                                    </div>
                                                ) : null}
                                            </div>
                                        ) : null}
                                    </div>
                                )}
                            </section>

                            {standardsActive && isAdvanced ? (
                                <MilsymbolOptionsPanel
                                    sidc={canonicalSidc}
                                    onSidcChange={setCanonicalSidc}
                                    standard={standard}
                                    options={advancedOptions}
                                    onOptionsChange={setAdvancedOptions}
                                    colorStrategy={colorStrategy}
                                    onColorStrategyChange={setColorStrategy}
                                />
                            ) : null}

                        </div>
                    </div>
                </div>
            </div>
        </div>
    ), document.body);
};

export default SymbolEditor;
