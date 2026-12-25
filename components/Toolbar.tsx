import React, { lazy, Suspense, useState, useMemo, useCallback, useEffect } from 'react';
import { LucideIcon } from 'lucide-react';
import { Faction, ToolMode, UnitDefinition, UnitCategory, ColorMode, ZoneShape, UiTheme, MapTheme, FactionDefinition, ArrowType, AppSymbolStandard, MarkPersistence, MapArrowPathMode } from '../types';
import { SVG_SYMBOLS, SVG_FRAMES, migrateLegacyFactionDefinition } from '../constants';
import { MousePointer2, ArrowUpRight, Plus, Trash2, Pentagon, Circle, Square, Triangle, PenTool, Edit3, X, Crosshair, Map, Route, Tag, Pencil, Ruler, ChevronUp, ChevronDown, Check, Search, Building2 } from 'lucide-react';
import { useCountryFlagsLoaded } from '../services/milsymbol/countryFlags';
import TouchDragOverlay from './TouchDragOverlay';
import { useTouchDrag, TouchDragData } from '../hooks/useTouchDrag';
import { getFactionColor } from '../utils/mapUtils';
import { safeConfirm, safeLocalStorage } from '../utils/browserGuards';
import { buildMilsymbolDataUrl, buildUnitSymbologyMetadata, getLegacySymbolAsset, getUnitSymbolPalette, shouldRenderWithMilsymbol } from '../utils/symbology';
import { getThemeColors } from '../utils/themeColors';
import { sanitizeColor, sanitizeImageSourceUrl, sanitizeLabel, sanitizePlainText } from '../utils/sanitize';
import {
    ALL_TOOL_MODES,
    DEFAULT_READ_ONLY_TOOL_MODES,
    LEGACY_UNIT_DRAG_MIME,
    TOOL_CONTEXT_MAX_LENGTH,
    TOOL_LABEL_MAX_LENGTH,
    TOOL_NAME_MAX_LENGTH,
    TOOL_SEARCH_MAX_LENGTH,
    UNIT_DRAG_MIME,
    createUnitDragPayload,
    getFactionUnitDefinitions,
} from '../utils/toolGuards';

// Carries the full symbol catalogue, so it is only fetched when opened.
const SymbolEditor = lazy(() => import('./toolbar/SymbolEditor'));

interface ToolbarProps {
    toolMode: ToolMode;
    setToolMode: (m: ToolMode) => void;
    selectedFaction: Faction;
    setSelectedFaction: (f: Faction) => void;
    selectedUnitType: string;
    setSelectedUnitType: (u: string) => void;
    unitDefinitions: UnitDefinition[];
    setUnitDefinitions: (defs: UnitDefinition[]) => void;
    factions: FactionDefinition[];
    setFactions: (factions: FactionDefinition[]) => void;
    arrowThickness: number;
    setArrowThickness: (size: number) => void;
    colorMode: ColorMode;
    symbolStandard: AppSymbolStandard;
    selectedZoneShape: ZoneShape;
    setSelectedZoneShape: (s: ZoneShape) => void;
    selectedZoneColor: string;
    setSelectedZoneColor: (c: string) => void;
    selectedZoneLabel: string;
    setSelectedZoneLabel: (l: string) => void;
    selectedPenColor: string;
    setSelectedPenColor: (c: string) => void;
    markPersistence?: MarkPersistence;
    setMarkPersistence?: (persistence: MarkPersistence) => void;
    selectedArrowColor: string;
    setSelectedArrowColor: (c: string) => void;
    selectedArrowLabel: string;
    setSelectedArrowLabel: (l: string) => void;
    uiTheme: UiTheme;
    mapTheme?: MapTheme;
    activeArrowType: ArrowType;
    setActiveArrowType: (t: ArrowType) => void;
    activeArrowPathMode: MapArrowPathMode;
    setActiveArrowPathMode: (mode: MapArrowPathMode) => void;
    readOnly?: boolean;
    allowedToolModes?: readonly ToolMode[];
    canEditLibrary?: boolean;
    canEditFactions?: boolean;
    onToolModeSelect?: (mode: ToolMode) => void;
    /** Callback when touch drag ends - parent handles drop detection on map */
    onTouchDragEnd?: (data: TouchDragData, position: { x: number; y: number }) => void;
}

const ZONE_COLORS = ['#ef4444', '#3b82f6', '#10b981', '#facc15', '#f97316', '#a855f7', '#ffffff', '#000000'];
const MARK_PERSISTENCE_OPTIONS: readonly { value: MarkPersistence; label: string }[] = [
    { value: 'TEMPORARY', label: 'Temporary' },
    { value: 'PERMANENT', label: 'Permanent' },
];
const RECENT_UNIT_IDS_STORAGE_KEY = 'ihl_toolbar_recent_units_v1';
const COLLAPSED_LIBRARY_SECTIONS_STORAGE_KEY = 'ihl_toolbar_collapsed_library_sections_v1';
const MAX_RECENT_UNITS = 6;
const MIN_ARROW_THICKNESS = 2;
const MAX_ARROW_THICKNESS = 20;
const CIVILIAN_TYPES: UnitDefinition['type'][] = ['CIVILIAN', 'INFRASTRUCTURE', 'VEHICLE', 'PERSONNEL'];
const MILITARY_TYPES: UnitDefinition['type'][] = ['LAND', 'AIR', 'SEA', 'STRUCTURE'];

const clampInteger = (value: number, min: number, max: number, fallback: number): number => {
    if (!Number.isFinite(value)) {
        return fallback;
    }

    return Math.min(max, Math.max(min, Math.round(value)));
};

const parseBoundedInteger = (value: string, min: number, max: number, fallback: number): number => {
    const parsed = Number.parseInt(value, 10);
    return clampInteger(parsed, min, max, fallback);
};

const sanitizeToolbarLabel = (value: string, maxLength = TOOL_LABEL_MAX_LENGTH): string => (
    sanitizeLabel(value, maxLength)
);

const sanitizeToolbarText = (value: string, maxLength = TOOL_CONTEXT_MAX_LENGTH): string => (
    sanitizePlainText(value, { maxLength, allowNewlines: false })
);

const sanitizePaletteColor = (value: string, fallback: string): string => (
    ZONE_COLORS.includes(value) ? value : sanitizeColor(value, fallback)
);

const Toolbar: React.FC<ToolbarProps> = (props) => {
    const {
        toolMode, setToolMode,
        selectedFaction, setSelectedFaction,
        selectedUnitType, setSelectedUnitType,
        unitDefinitions, setUnitDefinitions,
        factions, setFactions,
        colorMode,
        symbolStandard,
        selectedZoneShape, setSelectedZoneShape,
        selectedZoneColor, setSelectedZoneColor,
        selectedZoneLabel, setSelectedZoneLabel,
        selectedPenColor, setSelectedPenColor,
        markPersistence = 'PERMANENT', setMarkPersistence = () => undefined,
        selectedArrowColor, setSelectedArrowColor,
        selectedArrowLabel, setSelectedArrowLabel,
        uiTheme,
        mapTheme = 'DARK',
        activeArrowType, setActiveArrowType,
        activeArrowPathMode, setActiveArrowPathMode,
        arrowThickness, setArrowThickness,
        readOnly = false,
        allowedToolModes,
        canEditLibrary: canEditLibraryProp,
        canEditFactions: canEditFactionsProp,
        onToolModeSelect,
        onTouchDragEnd
    } = props;

    const [isSymbolEditorOpen, setIsSymbolEditorOpen] = useState(false);
    const [hasOpenedSymbolEditor, setHasOpenedSymbolEditor] = useState(false);
    // Symbol previews are drawn during render, so render again when flags arrive.
    useCountryFlagsLoaded();
    const [editingDef, setEditingDef] = useState<UnitDefinition | undefined>(undefined);
    const [isLibraryEditMode, setIsLibraryEditMode] = useState(false);

    // Faction Management State
    const [isAddingFaction, setIsAddingFaction] = useState(false);
    const [isEditingFaction, setIsEditingFaction] = useState(false);
    const [factionNameInput, setFactionNameInput] = useState('');
    const [factionColorInput, setFactionColorInput] = useState('#888888');
    const [factionContextInput, setFactionContextInput] = useState('');
    const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
    const [editingCategoryLabel, setEditingCategoryLabel] = useState('');
    const [libraryQuery, setLibraryQuery] = useState('');
    const [usesCoarsePointer, setUsesCoarsePointer] = useState(false);
    const [recentUnitIds, setRecentUnitIds] = useState<string[]>(() => {
        const stored = safeLocalStorage.getJSON<unknown>(RECENT_UNIT_IDS_STORAGE_KEY, []);
        return Array.isArray(stored)
            ? stored.filter((value): value is string => typeof value === 'string')
            : [];
    });
    const [collapsedLibrarySections, setCollapsedLibrarySections] = useState<Record<string, boolean>>(() => {
        const stored = safeLocalStorage.getJSON<unknown>(COLLAPSED_LIBRARY_SECTIONS_STORAGE_KEY, {});
        if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
            return {};
        }

        return Object.fromEntries(
            Object.entries(stored).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean'),
        );
    });

    const themeColors = getThemeColors(uiTheme, colorMode);
    const bgMain = themeColors.bgMain;
    const bgSecondary = themeColors.bgSecondary;
    const bgActive = themeColors.primarySoft;
    const textMuted = themeColors.textMuted;
    const dividerColor = themeColors.divider;
    const borderColor = themeColors.border;
    const inputBg = themeColors.inputBg;
    const lowKeyHeaderButtonClass = `p-1 pointer-coarse:p-2.5 rounded hover:bg-white/10 transition-colors ${textMuted} ${themeColors.primaryHoverText}`;
    const sliderBg = uiTheme === 'LIGHT' ? 'bg-slate-200' : 'bg-gray-700';
    const normalizedLibraryQuery = libraryQuery.trim().toLowerCase();
    const selectedFactionColor = getFactionColor(selectedFaction, factions, colorMode, mapTheme);
    const safeArrowThickness = clampInteger(arrowThickness, MIN_ARROW_THICKNESS, MAX_ARROW_THICKNESS, 4);
    const canEditLibrary = canEditLibraryProp ?? !readOnly;
    const canEditFactions = canEditFactionsProp ?? !readOnly;
    const allowedToolModeSet = useMemo(() => {
        const sourceModes = allowedToolModes ?? (readOnly ? DEFAULT_READ_ONLY_TOOL_MODES : ALL_TOOL_MODES);
        return new Set<ToolMode>([ToolMode.SELECT, ...sourceModes]);
    }, [allowedToolModes, readOnly]);
    const canUseTool = useCallback((mode: ToolMode) => allowedToolModeSet.has(mode), [allowedToolModeSet]);
    const canPlaceUnits = canUseTool(ToolMode.PLACE_UNIT);
    const setAllowedToolMode = useCallback((mode: ToolMode) => {
        if (canUseTool(mode)) {
            setToolMode(mode);
            // The unit is chosen further down in the same menu.
            if (mode !== ToolMode.PLACE_UNIT) onToolModeSelect?.(mode);
        }
    }, [canUseTool, onToolModeSelect, setToolMode]);

    const renderMarkPersistenceControl = (label: string, labelId: string, className = 'mt-3') => (
        <div className={className}>
            <div id={labelId} className={`text-[9px] font-bold ${textMuted} uppercase mb-2`}>{label}</div>
            <div role="radiogroup" aria-labelledby={labelId} className="grid grid-cols-2 gap-1">
                {MARK_PERSISTENCE_OPTIONS.map((option) => {
                    const isActive = markPersistence === option.value;
                    return (
                        <button
                            key={option.value}
                            type="button"
                            role="radio"
                            aria-checked={isActive}
                            aria-label={`${option.label} marks`}
                            title={option.label}
                            onClick={() => setMarkPersistence(option.value)}
                            className={`h-7 rounded border text-[10px] font-bold uppercase transition-colors ${
                                isActive
                                    ? themeColors.primaryStrong
                                    : uiTheme === 'LIGHT'
                                        ? 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
                                        : 'border-white/10 bg-black/30 text-gray-300 hover:bg-white/10 hover:text-white'
                            }`}
                        >
                            {option.label}
                        </button>
                    );
                })}
            </div>
        </div>
    );

    useEffect(() => {
        safeLocalStorage.setJSON(RECENT_UNIT_IDS_STORAGE_KEY, recentUnitIds);
    }, [recentUnitIds]);

    useEffect(() => {
        safeLocalStorage.setJSON(COLLAPSED_LIBRARY_SECTIONS_STORAGE_KEY, collapsedLibrarySections);
    }, [collapsedLibrarySections]);

    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
            return undefined;
        }

        const mediaQuery = window.matchMedia('(pointer: coarse)');
        const updatePointerMode = () => setUsesCoarsePointer(mediaQuery.matches);

        updatePointerMode();
        mediaQuery.addEventListener?.('change', updatePointerMode);
        return () => {
            mediaQuery.removeEventListener?.('change', updatePointerMode);
        };
    }, []);

    useEffect(() => {
        if (!isLibraryEditMode) {
            setEditingCategoryId(null);
            setEditingCategoryLabel('');
        }
    }, [isLibraryEditMode]);

    useEffect(() => {
        if (!canUseTool(toolMode)) {
            setToolMode(ToolMode.SELECT);
        }
    }, [canUseTool, setToolMode, toolMode]);

    useEffect(() => {
        if (!canEditLibrary) {
            setIsLibraryEditMode(false);
            setIsSymbolEditorOpen(false);
            setEditingDef(undefined);
        }
    }, [canEditLibrary]);

    useEffect(() => {
        if (!canEditFactions) {
            setIsAddingFaction(false);
            setIsEditingFaction(false);
        }
    }, [canEditFactions]);

    const registerRecentUnit = useCallback((unitId: string) => {
        setRecentUnitIds(prev => {
            const next = [unitId, ...prev.filter(id => id !== unitId)].slice(0, MAX_RECENT_UNITS);
            return next.every((id, index) => id === prev[index]) && next.length === prev.length ? prev : next;
        });
    }, []);

    const activateUnitDefinition = useCallback((unitId: string) => {
        if (!canPlaceUnits) {
            return;
        }

        registerRecentUnit(unitId);
        setSelectedUnitType(unitId);
        if (canUseTool(ToolMode.PLACE_UNIT)) {
            setToolMode(ToolMode.PLACE_UNIT);
            onToolModeSelect?.(ToolMode.PLACE_UNIT);
        }
    }, [canPlaceUnits, canUseTool, onToolModeSelect, registerRecentUnit, setSelectedUnitType, setToolMode]);

    const handleDragStart = useCallback((e: React.DragEvent, typeId: string) => {
        if (!canPlaceUnits) {
            e.preventDefault();
            return;
        }

        registerRecentUnit(typeId);
        const dragData = createUnitDragPayload(typeId, selectedFaction);
        e.dataTransfer.setData(UNIT_DRAG_MIME, dragData);
        e.dataTransfer.setData(LEGACY_UNIT_DRAG_MIME, dragData);
        e.dataTransfer.effectAllowed = 'copy';

        // Use only the symbol icon as drag preview
        const target = e.currentTarget as HTMLElement;
        const symbolElement = target.querySelector('[aria-hidden="true"]') as HTMLElement;
        if (symbolElement) {
            const clone = symbolElement.cloneNode(true) as HTMLElement;
            clone.style.position = 'absolute';
            clone.style.top = '-1000px';
            document.body.appendChild(clone);
            e.dataTransfer.setDragImage(clone, 16, 16);
            setTimeout(() => document.body.removeChild(clone), 0);
        }

        setAllowedToolMode(ToolMode.SELECT);
    }, [canPlaceUnits, registerRecentUnit, selectedFaction, setAllowedToolMode]);

    // Touch drag-and-drop for mobile devices
    const handleTouchDragEnd = useCallback((data: TouchDragData, position: { x: number; y: number }) => {
        onTouchDragEnd?.(data, position);
    }, [onTouchDragEnd]);

    const handleTouchDragStart = useCallback((data: TouchDragData) => {
        if (canPlaceUnits) {
            registerRecentUnit(data.typeId);
        }
    }, [canPlaceUnits, registerRecentUnit]);

    const { state: touchDragState, getTouchHandlers } = useTouchDrag({
        enabled: canPlaceUnits,
        onDragStart: handleTouchDragStart,
        onDragEnd: handleTouchDragEnd,
    });

    const handleAddFaction = () => {
        if (!canEditFactions) return;
        const safeName = sanitizeToolbarLabel(factionNameInput, TOOL_NAME_MAX_LENGTH);
        if (!safeName) return;
        const factionSlug = safeName
            .toUpperCase()
            .replace(/[^A-Z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '') || 'FACTION';
        const newIdBase = `${factionSlug}_${Date.now()}`;
        const newId = factions.some(faction => faction.id === newIdBase)
            ? `${newIdBase}_${factions.length}`
            : newIdBase;
        // Create new faction with unitLibrary using migration helper
        const newFaction = migrateLegacyFactionDefinition({
            id: newId,
            label: safeName,
            color: sanitizePaletteColor(factionColorInput, '#888888'),
            context: sanitizeToolbarText(factionContextInput)
        });
        setFactions([...factions, newFaction]);
        setIsAddingFaction(false);
        setFactionNameInput('');
        setFactionColorInput('#888888');
        setFactionContextInput('');
        setSelectedFaction(newId);
    };
    
    const handleUpdateFaction = () => {
        if (!canEditFactions) return;
        const safeName = sanitizeToolbarLabel(factionNameInput, TOOL_NAME_MAX_LENGTH);
        if (!safeName) return;
        const updatedFactions = factions.map(f => 
            f.id === selectedFaction ? { 
                ...f, 
                label: safeName,
                color: sanitizePaletteColor(factionColorInput, '#888888'),
                context: sanitizeToolbarText(factionContextInput)
            } : f
        );
        setFactions(updatedFactions);
        setIsEditingFaction(false);
        setFactionNameInput('');
        setFactionColorInput('#888888');
        setFactionContextInput('');
    };

    const startEditingFaction = () => {
        if (!canEditFactions) return;
        const current = factions.find(f => f.id === selectedFaction);
        if (current) {
            setFactionNameInput(sanitizeToolbarLabel(current.label, TOOL_NAME_MAX_LENGTH));
            setFactionColorInput(sanitizePaletteColor(current.color, '#888888'));
            setFactionContextInput(sanitizeToolbarText(current.context || ''));
            setIsEditingFaction(true);
            setIsAddingFaction(false);
        }
    };
    
    const startAddingFaction = () => {
        if (!canEditFactions) return;
        setFactionNameInput('');
        setFactionColorInput('#888888');
        setFactionContextInput('');
        setIsAddingFaction(true);
        setIsEditingFaction(false);
    };

    const toggleLibrarySection = useCallback((sectionId: string) => {
        setCollapsedLibrarySections(prev => ({
            ...prev,
            [sectionId]: !prev[sectionId],
        }));
    }, []);

    const isCivilianLibrary = selectedFaction === Faction.CIV;
    const activeFaction = useMemo(
        () => factions.find(faction => faction.id === selectedFaction),
        [factions, selectedFaction],
    );
    const activeLibraryDefinitions = useMemo(
        () => getFactionUnitDefinitions(selectedFaction, factions, unitDefinitions),
        [factions, selectedFaction, unitDefinitions],
    );
    const setActiveLibraryDefinitions = useCallback((definitions: UnitDefinition[]) => {
        if (!activeFaction?.unitLibrary) {
            setUnitDefinitions(definitions);
            return;
        }

        setFactions(factions.map(faction => (
            faction.id === selectedFaction
                ? {
                    ...faction,
                    unitLibrary: {
                        ...faction.unitLibrary,
                        units: definitions,
                    },
                }
                : faction
        )));
    }, [activeFaction?.unitLibrary, factions, selectedFaction, setFactions, setUnitDefinitions]);
    const isDefinitionVisibleInLibrary = useCallback((definition: UnitDefinition) => (
        isCivilianLibrary
            ? CIVILIAN_TYPES.includes(definition.type)
            : MILITARY_TYPES.includes(definition.type)
    ), [isCivilianLibrary]);

    const activeLibraryCategories = useMemo(() => {
        const sourceFaction = activeFaction
            ?? factions.find(f => isCivilianLibrary ? f.id === Faction.CIV : f.id !== Faction.CIV);
        return [...(sourceFaction?.unitLibrary.categories || [])]
            .sort((left, right) => left.order - right.order || left.label.localeCompare(right.label));
    }, [activeFaction, factions, isCivilianLibrary]);

    const updateLibraryCategories = useCallback((updater: (categories: UnitCategory[]) => UnitCategory[]) => {
        if (!canEditLibrary) {
            return;
        }

        const scopeCategories = updater(activeLibraryCategories)
            .map((category, index) => ({ ...category, order: index }));

        if (!activeFaction?.unitLibrary) {
            return;
        }

        setFactions(factions.map(faction => (
            faction.id === selectedFaction
                ? {
                    ...faction,
                    unitLibrary: {
                        ...faction.unitLibrary,
                        categories: scopeCategories.map(category => ({ ...category })),
                    },
                }
                : faction
        )));
    }, [activeFaction?.unitLibrary, activeLibraryCategories, canEditLibrary, factions, selectedFaction, setFactions]);

    const handleAddCategory = useCallback((label: string): string => {
        if (!canEditLibrary) {
            return '';
        }

        const trimmed = sanitizeToolbarLabel(label, TOOL_NAME_MAX_LENGTH);
        if (!trimmed) {
            return '';
        }

        const existingCategory = activeLibraryCategories.find(category => category.label.toLowerCase() === trimmed.toLowerCase());
        if (existingCategory) {
            return existingCategory.id;
        }

        const newCategory: UnitCategory = {
            id: `cat_${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now()}`,
            label: trimmed,
            order: activeLibraryCategories.length,
            isDefault: false,
        };

        updateLibraryCategories(categories => [...categories, newCategory]);
        return newCategory.id;
    }, [activeLibraryCategories, canEditLibrary, updateLibraryCategories]);

    const handleDeleteCategory = useCallback((categoryId: string) => {
        if (!canEditLibrary) {
            return;
        }

        const category = activeLibraryCategories.find(entry => entry.id === categoryId);
        if (!category) {
            return;
        }

        if (!safeConfirm(`Delete the "${category.label}" category? Units assigned to it will become uncategorized.`)) {
            return;
        }

        const nextCategories = activeLibraryCategories
            .filter(entry => entry.id !== categoryId)
            .map((entry, index) => ({ ...entry, order: index }));
        const nextDefinitions = activeLibraryDefinitions.map(definition => (
            definition.categoryId === categoryId
                ? { ...definition, categoryId: undefined }
                : definition
        ));

        if (!activeFaction?.unitLibrary) {
            setUnitDefinitions(nextDefinitions);
            return;
        }

        setFactions(factions.map(faction => (
            faction.id === selectedFaction
                ? {
                    ...faction,
                    unitLibrary: {
                        ...faction.unitLibrary,
                        categories: nextCategories,
                        units: nextDefinitions,
                    },
                }
                : faction
        )));
    }, [activeFaction?.unitLibrary, activeLibraryCategories, activeLibraryDefinitions, canEditLibrary, factions, selectedFaction, setFactions, setUnitDefinitions]);

    const handleMoveCategory = useCallback((categoryId: string, direction: 'up' | 'down') => {
        if (!canEditLibrary) {
            return;
        }

        const currentIndex = activeLibraryCategories.findIndex(category => category.id === categoryId);
        if (currentIndex === -1) {
            return;
        }

        const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
        if (targetIndex < 0 || targetIndex >= activeLibraryCategories.length) {
            return;
        }

        updateLibraryCategories(categories => {
            const nextCategories = [...categories];
            [nextCategories[currentIndex], nextCategories[targetIndex]] = [nextCategories[targetIndex], nextCategories[currentIndex]];
            return nextCategories;
        });
    }, [activeLibraryCategories, canEditLibrary, updateLibraryCategories]);

    const handleStartCategoryRename = useCallback((categoryId: string) => {
        if (!canEditLibrary) {
            return;
        }

        const category = activeLibraryCategories.find(entry => entry.id === categoryId);
        if (!category) {
            return;
        }

        setEditingCategoryId(categoryId);
        setEditingCategoryLabel(category.label);
    }, [activeLibraryCategories, canEditLibrary]);

    const handleCancelCategoryRename = useCallback(() => {
        setEditingCategoryId(null);
        setEditingCategoryLabel('');
    }, []);

    const handleSubmitCategoryRename = useCallback((categoryId?: string) => {
        if (!canEditLibrary) {
            handleCancelCategoryRename();
            return;
        }

        if (!categoryId) {
            handleCancelCategoryRename();
            return;
        }

        const category = activeLibraryCategories.find(entry => entry.id === categoryId);
        if (!category) {
            handleCancelCategoryRename();
            return;
        }

        const trimmed = sanitizeToolbarLabel(editingCategoryLabel, TOOL_NAME_MAX_LENGTH);
        const duplicateCategory = activeLibraryCategories.find(entry => (
            entry.id !== categoryId && entry.label.toLowerCase() === trimmed.toLowerCase()
        ));

        if (!trimmed || duplicateCategory || trimmed === category.label) {
            handleCancelCategoryRename();
            return;
        }

        updateLibraryCategories(categories => categories.map(entry => (
            entry.id === categoryId
                ? { ...entry, label: trimmed }
                : entry
        )));

        handleCancelCategoryRename();
    }, [activeLibraryCategories, canEditLibrary, editingCategoryLabel, handleCancelCategoryRename, updateLibraryCategories]);

    const handleRenameCategoryInputKeyDown = useCallback((event: React.KeyboardEvent<HTMLInputElement>, categoryId?: string) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            handleSubmitCategoryRename(categoryId);
        }

        if (event.key === 'Escape') {
            event.preventDefault();
            handleCancelCategoryRename();
        }
    }, [handleCancelCategoryRename, handleSubmitCategoryRename]);

    const preventCategoryRenameBlur = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
        event.preventDefault();
    }, []);

    const renderSymbolPreview = (faction: Faction, def: UnitDefinition) => {
        const symbolPalette = getUnitSymbolPalette(faction, factions, colorMode, mapTheme);
        const colorHex = symbolPalette.accentColor;
        const frameSet = SVG_FRAMES[faction] || SVG_FRAMES[Faction.BLUE];
        const framePath = frameSet[def.type] || frameSet['LAND'];

        const isDiamond = faction === Faction.RED;
        const innerSize = isDiamond ? 40 : 50;
        const innerOffset = isDiamond ? 30 : 25;
        const asset = getLegacySymbolAsset(def.symbol);
        const milsymbolDataUrl = shouldRenderWithMilsymbol(def, symbolStandard)
            ? buildMilsymbolDataUrl(def, faction, symbolStandard, 42, 'STANDARD', mapTheme, factions)
            : undefined;
        const svgPath = asset.svgKey ? SVG_SYMBOLS[asset.svgKey] : undefined;
        const displayText = asset.text || asset.sidc || '?';
        /*

                displayText = '📷';
        */
        return (
            <div className="w-full h-full flex items-center justify-center pointer-events-none">
                {milsymbolDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={milsymbolDataUrl} alt={def.label} draggable={false} className="ihl-symbol-preview-image w-full h-full object-contain" />
                ) : asset.type === 'CUSTOM' && sanitizeImageSourceUrl(asset.customData) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={sanitizeImageSourceUrl(asset.customData)} alt={def.label} draggable={false} className="ihl-symbol-preview-image w-full h-full object-contain rounded" />
                ) : (
                    <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible">
                        <path d={framePath} fill={symbolPalette.fillColor} stroke={colorHex} strokeWidth="2" />
                        {svgPath ? (
                            <svg x={innerOffset} y={innerOffset} width={innerSize} height={innerSize} viewBox="0 0 24 24" style={{ fill: 'none', stroke: symbolPalette.foregroundColor, strokeWidth: 2 }}>
                                <path d={svgPath} vectorEffect="non-scaling-stroke" />
                            </svg>
                        ) : (
                            <text x="50" y="50" dy={isDiamond ? 10 : 14} textAnchor="middle" fill={symbolPalette.foregroundColor} fontSize={isDiamond ? 30 : 40} fontWeight="bold" fontFamily="monospace">{displayText}</text>
                        )}
                    </svg>
                )}
            </div>
        );
    };

    const ToolButton = ({ mode, icon: Icon, label, shortcut }: { mode: ToolMode, icon: LucideIcon, label: string, shortcut?: string }) => {
        const disabled = !canUseTool(mode);

        return (
            <button
                type="button"
                onClick={() => setAllowedToolMode(mode)}
                title={disabled ? `${label} unavailable` : shortcut ? `${label} (${shortcut})` : label}
                aria-label={`${label} tool${shortcut ? `, shortcut ${shortcut}` : ''}`}
                aria-pressed={toolMode === mode}
                disabled={disabled}
                className={`flex-1 h-10 rounded-lg flex items-center justify-center gap-2 transition-all border border-transparent disabled:cursor-not-allowed disabled:opacity-40 ${
                    toolMode === mode
                    ? themeColors.primaryStrong
                    : uiTheme === 'LIGHT'
                        ? 'bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-slate-900 border-slate-200 disabled:hover:bg-slate-50 disabled:hover:text-slate-500'
                        : 'bg-[#2c2c2e] text-gray-400 hover:bg-[#3a3a3c] hover:text-white border-white/5 disabled:hover:bg-[#2c2c2e] disabled:hover:text-gray-400'
                }`}
            >
                <Icon className="w-4 h-4" aria-hidden="true" />
            </button>
        );
    };

    const openSymbolEditor = (def?: UnitDefinition) => {
        if (!canEditLibrary) {
            return;
        }

        setEditingDef(def);
        setHasOpenedSymbolEditor(true);
        setIsSymbolEditorOpen(true);
    };

    const handleDeleteSymbol = (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        if (!canEditLibrary) return;
        if (!safeConfirm('Delete this symbol from library?')) return;
        setActiveLibraryDefinitions(activeLibraryDefinitions.filter(u => u.id !== id));
        if (editingDef?.id === id) setIsSymbolEditorOpen(false);
    };

    const moveUnit = (unitId: string, direction: 'up' | 'down', orderedIds: string[]) => {
        if (!canEditLibrary) return;
        const currentIndex = orderedIds.indexOf(unitId);
        if (currentIndex === -1) return;

        const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
        if (targetIndex < 0 || targetIndex >= orderedIds.length) return;

        const sourceId = orderedIds[currentIndex];
        const targetId = orderedIds[targetIndex];
        const sourceDefinitionIndex = activeLibraryDefinitions.findIndex(definition => definition.id === sourceId);
        const targetDefinitionIndex = activeLibraryDefinitions.findIndex(definition => definition.id === targetId);
        if (sourceDefinitionIndex === -1 || targetDefinitionIndex === -1) return;

        const nextDefinitions = [...activeLibraryDefinitions];
        [nextDefinitions[sourceDefinitionIndex], nextDefinitions[targetDefinitionIndex]] = [nextDefinitions[targetDefinitionIndex], nextDefinitions[sourceDefinitionIndex]];
        setActiveLibraryDefinitions(nextDefinitions);
    };

    const visibleLibraryDefinitions = useMemo(
        () => activeLibraryDefinitions.filter(isDefinitionVisibleInLibrary),
        [activeLibraryDefinitions, isDefinitionVisibleInLibrary],
    );

    useEffect(() => {
        const validIds = new Set(activeLibraryDefinitions.map(def => def.id));
        setRecentUnitIds(prev => {
            const next = prev.filter(id => validIds.has(id));
            return next.length === prev.length ? prev : next;
        });
    }, [activeLibraryDefinitions]);

    const matchesLibraryQuery = useCallback((def: UnitDefinition) => {
        if (!normalizedLibraryQuery) {
            return true;
        }

        const symbology = buildUnitSymbologyMetadata(def);
        const categoryLabel = activeLibraryCategories.find(category => category.id === def.categoryId)?.label ?? '';
        return `${def.label} ${def.defaultLabel ?? ''} ${def.context ?? ''} ${categoryLabel} ${def.type} ${symbology.sourceType} ${symbology.explicitSidc ?? ''} ${symbology.canonicalSidc ?? ''} ${symbology.preferredStandard ?? ''} mil-std milstd 2525 nato app-6 app6 sidc`
            .toLowerCase()
            .includes(normalizedLibraryQuery);
    }, [activeLibraryCategories, normalizedLibraryQuery]);

    const filteredVisibleLibraryDefinitions = useMemo(
        () => visibleLibraryDefinitions.filter(matchesLibraryQuery),
        [matchesLibraryQuery, visibleLibraryDefinitions],
    );
    const recentDefinitions = useMemo(() => {
        const byId = new globalThis.Map(visibleLibraryDefinitions.map(def => [def.id, def] as const));
        return recentUnitIds
            .map(id => byId.get(id))
            .filter((def): def is UnitDefinition => Boolean(def))
            .slice(0, MAX_RECENT_UNITS);
    }, [recentUnitIds, visibleLibraryDefinitions]);
    const groupedLibrarySections = useMemo<Array<{
        sectionId: string;
        title: string;
        categoryId?: string;
        definitions: UnitDefinition[];
    }>>(() => {
        const categoryIds = new Set(activeLibraryCategories.map(category => category.id));
        const categorySections: Array<{
            sectionId: string;
            title: string;
            categoryId?: string;
            definitions: UnitDefinition[];
        }> = activeLibraryCategories
            .map(category => ({
                sectionId: `category:${category.id}`,
                title: category.label,
                categoryId: category.id,
                definitions: filteredVisibleLibraryDefinitions.filter(definition => definition.categoryId === category.id),
            }))
            .filter(section => isLibraryEditMode || section.definitions.length > 0);
        const uncategorizedDefinitions = filteredVisibleLibraryDefinitions.filter(definition => !definition.categoryId || !categoryIds.has(definition.categoryId));

        if (isLibraryEditMode || uncategorizedDefinitions.length > 0) {
            categorySections.push({
                sectionId: 'category:uncategorized',
                title: 'Uncategorized',
                categoryId: undefined,
                definitions: uncategorizedDefinitions,
            });
        }

        return categorySections;
    }, [activeLibraryCategories, filteredVisibleLibraryDefinitions, isLibraryEditMode]);
    const hasLibraryMatches = filteredVisibleLibraryDefinitions.length > 0;

    const renderLibraryItem = (
        def: UnitDefinition,
        index: number,
        total: number,
        orderedIds: string[],
    ) => {
        const canActivateUnit = canPlaceUnits && !isLibraryEditMode;
        const useNativeDrag = canActivateUnit && !usesCoarsePointer;
        const touchHandlers = canActivateUnit ? getTouchHandlers(def.id, selectedFaction) : {};
        const isLongPressing = touchDragState.isLongPressing && touchDragState.dragData?.typeId === def.id;

        return (
            <div
                key={def.id}
                draggable={useNativeDrag}
                onDragStart={(e) => useNativeDrag ? handleDragStart(e, def.id) : e.preventDefault()}
                onClick={() => { if (canActivateUnit) { activateUnitDefinition(def.id); } }}
                role="option"
                aria-selected={selectedUnitType === def.id && toolMode === ToolMode.PLACE_UNIT}
                aria-disabled={!canActivateUnit && !isLibraryEditMode}
                tabIndex={canActivateUnit || isLibraryEditMode ? 0 : -1}
                onKeyDown={(e) => {
                    if (canActivateUnit && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        activateUnitDefinition(def.id);
                    }
                }}
                {...touchHandlers}
                className={`ihl-unit-library-item relative flex items-center gap-3 p-2 rounded-xl transition-all touch-manipulation ${canActivateUnit ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'} group ${selectedUnitType === def.id && toolMode === ToolMode.PLACE_UNIT && !isLibraryEditMode ? bgActive : uiTheme === 'LIGHT' ? 'bg-white text-slate-700 border-slate-200 shadow-sm hover:bg-slate-50' : 'bg-[#2c2c2e] text-gray-400 hover:bg-[#3a3a3c] border-transparent'} border hover:border-black/5 ${!canActivateUnit && !isLibraryEditMode ? 'opacity-60' : ''} ${isLongPressing ? `scale-95 ${themeColors.primaryRing}` : ''}`}
            >
                <div className={`w-8 h-8 rounded flex items-center justify-center shrink-0 ${uiTheme === 'LIGHT' ? 'bg-slate-100' : 'bg-black/30'}`} aria-hidden="true">
                    {renderSymbolPreview(selectedFaction, def)}
                </div>
                <div className="flex flex-col flex-1 min-w-0">
                    <span className={`${isLibraryEditMode ? 'text-[10px]' : 'text-xs'} font-bold uppercase text-left tracking-wider truncate`} title={def.label}>
                        {def.label}
                    </span>
                    {def.defaultLabel && (
                        <span className="text-[9px] text-gray-500 truncate" title={def.defaultLabel}>
                            {def.defaultLabel}
                        </span>
                    )}
                </div>
                {canEditLibrary && isLibraryEditMode && (
                    <div className="flex gap-0.5">
                        {index > 0 && (
                            <button onClick={(e) => { e.stopPropagation(); moveUnit(def.id, 'up', orderedIds); }} className={`p-1 text-gray-500 transition-colors ${themeColors.primaryHoverText}`} title="Move Up" aria-label={`Move ${def.label} up`}><ChevronUp className="w-3 h-3" aria-hidden="true" /></button>
                        )}
                        {index < total - 1 && (
                            <button onClick={(e) => { e.stopPropagation(); moveUnit(def.id, 'down', orderedIds); }} className={`p-1 text-gray-500 transition-colors ${themeColors.primaryHoverText}`} title="Move Down" aria-label={`Move ${def.label} down`}><ChevronDown className="w-3 h-3" aria-hidden="true" /></button>
                        )}
                        <button onClick={(e) => { e.stopPropagation(); openSymbolEditor(def); }} className={`p-1 text-gray-500 transition-colors ${themeColors.primaryHoverText}`} title="Edit" aria-label={`Edit ${def.label}`}><Pencil className="w-3 h-3" aria-hidden="true" /></button>
                        <button onClick={(e) => handleDeleteSymbol(e, def.id)} className={`p-1 text-gray-500 rounded transition-colors ${themeColors.dangerHoverText}`} title="Delete" aria-label={`Delete ${def.label}`}><Trash2 className="w-3 h-3" aria-hidden="true" /></button>
                    </div>
                )}
            </div>
        );
    };

    const renderLibrarySection = (
        sectionId: string,
        title: string,
        definitions: UnitDefinition[],
        ariaLabel: string,
        categoryId?: string,
    ) => {
        const isCollapsed = Boolean(collapsedLibrarySections[sectionId]);
        const orderedIds = definitions.map(definition => definition.id);
        const categoryIndex = categoryId
            ? activeLibraryCategories.findIndex(category => category.id === categoryId)
            : -1;
        const isEditingCategory = categoryId != null && editingCategoryId === categoryId;
        const sectionToggleClass = `flex-1 flex items-center justify-between rounded-lg px-2 py-1.5 text-left ${uiTheme === 'LIGHT' ? 'bg-slate-100 hover:bg-slate-200' : 'bg-black/20 hover:bg-black/30'}`;

        return (
            <div key={sectionId} className="space-y-2">
                <div className="flex items-center gap-2">
                    {isEditingCategory ? (
                        <div className={sectionToggleClass}>
                            <label htmlFor={`${sectionId}-rename-input`} className="sr-only">
                                Rename {title} category
                            </label>
                            <input
                                id={`${sectionId}-rename-input`}
                                type="text"
                                value={editingCategoryLabel}
                                onChange={(event) => setEditingCategoryLabel(sanitizeToolbarLabel(event.target.value, TOOL_NAME_MAX_LENGTH))}
                                onBlur={() => handleSubmitCategoryRename(categoryId)}
                                onKeyDown={(event) => handleRenameCategoryInputKeyDown(event, categoryId)}
                                className={`min-w-0 flex-1 bg-transparent text-[11px] font-semibold text-white placeholder:text-gray-500 ${themeColors.primaryFieldFocusTight}`}
                                aria-label={`Rename ${title} category`}
                                autoFocus
                            />
                            <span className="flex items-center gap-2">
                                <span className="text-[9px] text-gray-500">{definitions.length}</span>
                                <button
                                    type="button"
                                    onClick={() => toggleLibrarySection(sectionId)}
                                    className={`rounded p-1 ${textMuted} ${themeColors.primaryHoverText}`}
                                    aria-expanded={!isCollapsed}
                                    aria-controls={`${sectionId}-list`}
                                    aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} ${title} category`}
                                >
                                    {isCollapsed ? <ChevronDown className="w-3 h-3 -rotate-90" aria-hidden="true" /> : <ChevronDown className="w-3 h-3" aria-hidden="true" />}
                                </button>
                            </span>
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => toggleLibrarySection(sectionId)}
                            className={sectionToggleClass}
                            aria-expanded={!isCollapsed}
                            aria-controls={`${sectionId}-list`}
                        >
                            <span className={`text-[9px] font-bold ${textMuted} uppercase opacity-80`}>
                                {title}
                            </span>
                            <span className="flex items-center gap-2">
                                <span className="text-[9px] text-gray-500">{definitions.length}</span>
                                {isCollapsed ? <ChevronDown className="w-3 h-3 text-gray-500 -rotate-90" aria-hidden="true" /> : <ChevronDown className="w-3 h-3 text-gray-500" aria-hidden="true" />}
                            </span>
                        </button>
                    )}
                    {canEditLibrary && isLibraryEditMode && categoryId && (
                        <div className="flex items-center gap-1">
                            {isEditingCategory ? (
                                <>
                                    <button
                                        type="button"
                                        onMouseDown={preventCategoryRenameBlur}
                                        onClick={() => handleSubmitCategoryRename(categoryId)}
                                        className={`p-1.5 rounded ${textMuted} ${themeColors.primaryHoverText} ${uiTheme === 'LIGHT' ? 'bg-slate-100' : 'bg-black/20'}`}
                                        title={`Save ${title}`}
                                        aria-label={`Save ${title} category name`}
                                    >
                                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                    <button
                                        type="button"
                                        onMouseDown={preventCategoryRenameBlur}
                                        onClick={handleCancelCategoryRename}
                                        className={`p-1.5 rounded ${textMuted} ${themeColors.dangerHoverText} ${uiTheme === 'LIGHT' ? 'bg-slate-100' : 'bg-black/20'}`}
                                        title={`Cancel renaming ${title}`}
                                        aria-label={`Cancel renaming ${title} category`}
                                    >
                                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                </>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => handleStartCategoryRename(categoryId)}
                                        className={`p-1.5 rounded ${textMuted} ${themeColors.primaryHoverText} ${uiTheme === 'LIGHT' ? 'bg-slate-100' : 'bg-black/20'}`}
                                        title={`Rename ${title}`}
                                        aria-label={`Rename ${title} category`}
                                    >
                                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                    {categoryIndex > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => handleMoveCategory(categoryId, 'up')}
                                            className={`p-1.5 rounded ${textMuted} ${themeColors.primaryHoverText} ${uiTheme === 'LIGHT' ? 'bg-slate-100' : 'bg-black/20'}`}
                                            title={`Move ${title} up`}
                                            aria-label={`Move ${title} category up`}
                                        >
                                            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                    )}
                                    {categoryIndex > -1 && categoryIndex < activeLibraryCategories.length - 1 && (
                                        <button
                                            type="button"
                                            onClick={() => handleMoveCategory(categoryId, 'down')}
                                            className={`p-1.5 rounded ${textMuted} ${themeColors.primaryHoverText} ${uiTheme === 'LIGHT' ? 'bg-slate-100' : 'bg-black/20'}`}
                                            title={`Move ${title} down`}
                                            aria-label={`Move ${title} category down`}
                                        >
                                            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteCategory(categoryId)}
                                        className={`p-1.5 rounded ${textMuted} ${themeColors.dangerHoverText} ${uiTheme === 'LIGHT' ? 'bg-slate-100' : 'bg-black/20'}`}
                                        title={`Delete ${title}`}
                                        aria-label={`Delete ${title} category`}
                                    >
                                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                </>
                            )}
                        </div>
                    )}
                </div>
                {!isCollapsed && (
                    <div id={`${sectionId}-list`} className="grid grid-cols-1 gap-2" role="listbox" aria-label={ariaLabel}>
                        {definitions.map((definition, index) => renderLibraryItem(definition, index, definitions.length, orderedIds))}
                    </div>
                )}
            </div>
        );
    };

    return (
        <nav className={`flex flex-col h-full overflow-y-auto scrollbar-none p-3 gap-4 ${bgMain}`} aria-label="Sandbox toolbar">
            {/* TOOLS */}
            <section aria-labelledby="tools-heading" className="mt-2">
                <h2 id="tools-heading" className={`text-[10px] font-bold ${textMuted} uppercase pl-1 mb-1`}>Tools</h2>
                <div className="grid grid-cols-3 gap-1" role="toolbar" aria-label="Map tools">
                    <ToolButton mode={ToolMode.SELECT} icon={MousePointer2} label="Select" shortcut="V" />
                    <ToolButton mode={ToolMode.DRAW_ARROW} icon={ArrowUpRight} label="Move" shortcut="R" />
                    <ToolButton mode={ToolMode.PLACE_UNIT} icon={Plus} label="Add Unit" shortcut="U" />
                    <ToolButton mode={ToolMode.MEASURE} icon={Ruler} label="Measure" shortcut="X" />
                    <ToolButton mode={ToolMode.PLACE_ZONE} icon={Pentagon} label="Area" shortcut="Z" />
                    <ToolButton mode={ToolMode.ERASE} icon={Trash2} label="Erase" shortcut="C" />
                </div>
                {/* Extra Tools Row */}
                <div className="grid grid-cols-3 gap-1 mt-1">
                     <ToolButton mode={ToolMode.PEN} icon={PenTool} label="Pen" shortcut="P" />
                     <ToolButton mode={ToolMode.CLASSIFY_BUILDING} icon={Building2} label="Classify" shortcut="G" />
                </div>

                {toolMode === ToolMode.CLASSIFY_BUILDING && (
                    <div className={`mt-3 p-2 rounded-lg border ${borderColor} animate-in fade-in slide-in-from-top-1 ${bgSecondary}`}>
                        <div className={`text-[9px] font-bold ${textMuted} uppercase mb-2`}>Classify Buildings</div>
                        <div className="mt-2 flex items-center gap-2">
                            <span className="h-4 w-4 rounded border border-white/20" style={{ backgroundColor: selectedFactionColor }} />
                            <span className={`text-[10px] font-bold uppercase ${textMuted}`}>
                                {factions.find(f => f.id === selectedFaction)?.label || selectedFaction}
                            </span>
                        </div>
                        <div className={`mt-2 text-[9px] font-mono uppercase ${textMuted}`}>Selected faction color</div>
                    </div>
                )}

                {toolMode === ToolMode.DRAW_ARROW && (
                    <div className={`mt-3 p-2 rounded-lg border ${borderColor} animate-in fade-in slide-in-from-top-1 ${bgSecondary}`}>
                        <div className={`text-[9px] font-bold ${textMuted} uppercase mb-2`}>Move Settings</div>
                        <div className="flex gap-1 mb-3">
                            <button onClick={() => setActiveArrowType('MOVEMENT')} className={`flex-1 h-8 rounded flex items-center justify-center gap-1.5 border ${activeArrowType === 'MOVEMENT' ? themeColors.primaryStrong : uiTheme === 'LIGHT' ? 'bg-slate-200 text-slate-500 border-transparent hover:text-black' : 'bg-black/30 text-gray-400 border-transparent hover:text-white'}`}>
                                <Map className="w-3 h-3" />
                                <span className="text-[10px] font-bold uppercase">Movement</span>
                            </button>
                            <button onClick={() => setActiveArrowType('ATTACK')} className={`flex-1 h-8 rounded flex items-center justify-center gap-1.5 border ${activeArrowType === 'ATTACK' ? themeColors.dangerStrong : uiTheme === 'LIGHT' ? 'bg-slate-200 text-slate-500 border-transparent hover:text-black' : 'bg-black/30 text-gray-400 border-transparent hover:text-white'}`}>
                                <Crosshair className="w-3 h-3" />
                                <span className="text-[10px] font-bold uppercase">Attack</span>
                            </button>
                        </div>

                        {activeArrowType === 'MOVEMENT' && (
                            <div className="flex gap-1 mb-3">
                                <button
                                    type="button"
                                    onClick={() => setActiveArrowPathMode('STRAIGHT')}
                                    className={`flex-1 h-8 rounded flex items-center justify-center gap-1.5 border ${activeArrowPathMode === 'STRAIGHT' ? themeColors.primaryStrong : uiTheme === 'LIGHT' ? 'bg-slate-200 text-slate-500 border-transparent hover:text-black' : 'bg-black/30 text-gray-400 border-transparent hover:text-white'}`}
                                    title="Straight movement line"
                                >
                                    <ArrowUpRight className="w-3 h-3" />
                                    <span className="text-[10px] font-bold uppercase">Straight</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setActiveArrowPathMode('ROUTED')}
                                    className={`flex-1 h-8 rounded flex items-center justify-center gap-1.5 border ${activeArrowPathMode === 'ROUTED' ? themeColors.primaryStrong : uiTheme === 'LIGHT' ? 'bg-slate-200 text-slate-500 border-transparent hover:text-black' : 'bg-black/30 text-gray-400 border-transparent hover:text-white'}`}
                                    title="Road-snapped route with waypoint handles"
                                >
                                    <Route className="w-3 h-3" />
                                    <span className="text-[10px] font-bold uppercase">Route</span>
                                </button>
                            </div>
                        )}
                        
                        <div className={`flex justify-between text-[9px] ${textMuted} uppercase font-bold mb-1`}>
                            <span>Width</span>
                            <span>{safeArrowThickness}px</span>
                        </div>
                        <input
                            type="range" min="2" max="20" step="1"
                            value={safeArrowThickness}
                            onChange={(e) => setArrowThickness(parseBoundedInteger(e.target.value, MIN_ARROW_THICKNESS, MAX_ARROW_THICKNESS, safeArrowThickness))}
                            className={`w-full h-1 rounded-lg appearance-none cursor-pointer ${themeColors.primarySliderAccent} ${sliderBg}`}
                        />

                        {/* Arrow Label */}
                        <label className={`text-[9px] font-bold ${textMuted} uppercase mb-2 block mt-3`}>Label</label>
                        <div className="relative mb-3">
                            <input
                                type="text"
                                value={selectedArrowLabel}
                                onChange={(e) => setSelectedArrowLabel(sanitizeToolbarLabel(e.target.value))}
                                maxLength={TOOL_LABEL_MAX_LENGTH}
                                placeholder="e.g., Main Effort, Phase Line Alpha"
                                className={`w-full rounded px-2 py-1.5 pl-7 text-xs border ${themeColors.primaryFieldFocus} ${inputBg}`}
                            />
                            <Tag className="w-3 h-3 text-gray-500 absolute left-2 top-2" aria-hidden="true" />
                        </div>

                        {/* Arrow Color */}
                        <div className={`text-[9px] font-bold ${textMuted} uppercase mb-2`}>Arrow Color</div>
                        <div className="flex gap-1 justify-between flex-wrap mb-1">
                            {/* Auto (faction) option */}
                            <button
                                onClick={() => setSelectedArrowColor('')}
                                className={`w-5 h-5 pointer-coarse:w-7 pointer-coarse:h-7 rounded-full border-2 flex items-center justify-center ${selectedArrowColor === '' ? 'ring-2 ring-white scale-110 border-white/50' : 'border-white/20 hover:scale-110'}`}
                                style={{ backgroundColor: selectedFactionColor }}
                                title="Auto (faction color)"
                            >
                                {selectedArrowColor === '' && <span className="text-[8px] font-bold text-white drop-shadow">A</span>}
                            </button>
                            {ZONE_COLORS.map(c => (
                                <button
                                    key={c}
                                    onClick={() => setSelectedArrowColor(sanitizePaletteColor(c, ''))}
                                    className={`w-5 h-5 pointer-coarse:w-7 pointer-coarse:h-7 rounded-full border border-white/10 ${selectedArrowColor === c ? 'ring-2 ring-white scale-110' : 'hover:scale-110'}`}
                                    style={{ backgroundColor: c }}
                                />
                            ))}
                        </div>
                        <p className={`text-[9px] ${textMuted} italic`}>
                            {selectedArrowColor === '' ? 'Using faction color' : 'Custom color'}
                        </p>
                    </div>
                )}

                {toolMode === ToolMode.PLACE_ZONE && (
                    <div className={`mt-3 p-2 rounded-lg border ${borderColor} animate-in fade-in slide-in-from-top-1 ${bgSecondary}`}>
                        <div id="zone-shape-label" className={`text-[9px] font-bold ${textMuted} uppercase mb-2`}>Area Shape</div>
                        <div className="flex gap-1 mb-3" role="radiogroup" aria-labelledby="zone-shape-label">
                            {['CIRCLE', 'RECTANGLE', 'TRIANGLE'].map(s => (
                                <button
                                    key={s}
                                    onClick={() => setSelectedZoneShape(s as ZoneShape)}
                                    role="radio"
                                    aria-checked={selectedZoneShape === s}
                                    aria-label={`${s.toLowerCase()} zone shape`}
                                    className={`flex-1 h-8 rounded flex items-center justify-center border ${selectedZoneShape === s ? themeColors.primaryStrong : uiTheme === 'LIGHT' ? 'bg-slate-200 text-slate-500 border-transparent hover:text-black' : 'bg-black/30 text-gray-400 border-transparent hover:text-white'}`}
                                >
                                    {s === 'CIRCLE' ? <Circle className="w-4 h-4" aria-hidden="true" /> : s === 'RECTANGLE' ? <Square className="w-4 h-4" aria-hidden="true" /> : <Triangle className="w-4 h-4" aria-hidden="true" />}
                                </button>
                            ))}
                        </div>
                        <label htmlFor="zone-label-input" className={`text-[9px] font-bold ${textMuted} uppercase mb-2 block`}>Label</label>
                        <div className="relative mb-3">
                             <input id="zone-label-input" type="text" value={selectedZoneLabel} onChange={(e) => setSelectedZoneLabel(sanitizeToolbarLabel(e.target.value))} maxLength={TOOL_LABEL_MAX_LENGTH} placeholder="e.g., Engagement Area, No-Fire Zone" className={`w-full rounded px-2 py-1.5 pl-7 text-xs border ${themeColors.primaryFieldFocus} ${inputBg}`} />
                            <Tag className="w-3 h-3 text-gray-500 absolute left-2 top-2" aria-hidden="true" />
                        </div>
                        <div id="zone-color-label" className={`text-[9px] font-bold ${textMuted} uppercase mb-2`}>Area Color</div>
                        <div className="flex gap-1 justify-between flex-wrap" role="radiogroup" aria-labelledby="zone-color-label">
                            {ZONE_COLORS.map(c => (
                                <button
                                    key={c}
                                    onClick={() => setSelectedZoneColor(sanitizePaletteColor(c, '#ef4444'))}
                                    role="radio"
                                    aria-checked={selectedZoneColor === c}
                                    aria-label={`Color ${c}`}
                                    className={`w-5 h-5 pointer-coarse:w-7 pointer-coarse:h-7 rounded-full border border-white/10 ${selectedZoneColor === c ? 'ring-2 ring-white scale-110' : 'hover:scale-110'}`}
                                    style={{ backgroundColor: c }}
                                />
                            ))}
                        </div>
                    </div>
                )}

                {toolMode === ToolMode.MEASURE && (
                    <div className={`mt-3 p-2 rounded-lg border ${borderColor} animate-in fade-in slide-in-from-top-1 ${bgSecondary}`}>
                        {renderMarkPersistenceControl('Ruler Duration', 'ruler-duration-label', '')}
                    </div>
                )}

                {toolMode === ToolMode.PEN && (
                    <div className={`mt-3 p-2 rounded-lg border ${borderColor} animate-in fade-in slide-in-from-top-1 ${bgSecondary}`}>
                        <div id="pen-color-label" className={`text-[9px] font-bold ${textMuted} uppercase mb-2`}>Pen Color</div>
                        <div className="flex gap-1 justify-between flex-wrap" role="radiogroup" aria-labelledby="pen-color-label">
                            {ZONE_COLORS.map(c => (
                                <button
                                    key={c}
                                    onClick={() => setSelectedPenColor(sanitizePaletteColor(c, '#ef4444'))}
                                    role="radio"
                                    aria-checked={selectedPenColor === c}
                                    aria-label={`Color ${c}`}
                                    className={`w-5 h-5 pointer-coarse:w-7 pointer-coarse:h-7 rounded-full border border-white/10 ${selectedPenColor === c ? 'ring-2 ring-white scale-110' : 'hover:scale-110'}`}
                                    style={{ backgroundColor: c }}
                                />
                            ))}
                        </div>
                        {renderMarkPersistenceControl('Pen Duration', 'pen-duration-label')}
                    </div>
                )}
            </section>

            <div className={`h-px ${dividerColor} mx-1`}></div>

            {/* FACTION SELECTOR */}
            <section aria-labelledby="faction-heading">
                <div className="flex items-center justify-between mb-1 pl-1">
                    <h2 id="faction-heading" className={`text-[10px] font-bold ${textMuted} uppercase`}>Faction</h2>
                    {canEditFactions && (
                        <div className="flex gap-1">
                            <button
                                onClick={startEditingFaction}
                                className={lowKeyHeaderButtonClass}
                                title="Edit Selected Faction"
                                aria-label="Edit selected faction"
                            >
                                <Edit3 className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <button
                                onClick={() => { if(isAddingFaction) setIsAddingFaction(false); else startAddingFaction(); }}
                                className={lowKeyHeaderButtonClass}
                                title="Add Faction"
                                aria-label="Add new faction"
                                aria-expanded={isAddingFaction}
                            >
                                <Plus className="w-3 h-3" aria-hidden="true" />
                            </button>
                        </div>
                    )}
                </div>

                {canEditFactions && (isAddingFaction || isEditingFaction) && (
                    <div className={`p-2 rounded mb-2 border ${borderColor} ${bgSecondary}`}>
                        <div className="flex items-center justify-between mb-2">
                             <span className="text-[10px] font-bold uppercase">{isEditingFaction ? 'Edit Faction' : 'New Faction'}</span>
                             <button onClick={() => { setIsAddingFaction(false); setIsEditingFaction(false); }} className={`text-gray-500 ${themeColors.dangerHoverText}`}><X className="w-3 h-3" /></button>
                        </div>
                        <input
                            type="text"
                            placeholder="Faction Name"
                            className={`w-full text-xs p-1 rounded mb-2 border ${inputBg}`}
                            value={factionNameInput}
                            onChange={(e) => setFactionNameInput(sanitizeToolbarLabel(e.target.value, TOOL_NAME_MAX_LENGTH))}
                            maxLength={TOOL_NAME_MAX_LENGTH}
                            required
                        />
                        <div className="flex flex-wrap gap-1 mb-2">
                             {ZONE_COLORS.map(c => (
                                <button key={c} onClick={() => setFactionColorInput(sanitizePaletteColor(c, '#888888'))} className={`w-4 h-4 pointer-coarse:w-7 pointer-coarse:h-7 rounded-full border border-white/10 ${factionColorInput === c ? 'ring-2 ring-white scale-110' : ''}`} style={{ backgroundColor: c }} />
                            ))}
                        </div>
                        <div className="mb-2">
                            <label className={`text-[9px] font-bold uppercase block mb-1 ${textMuted}`}>Faction Context</label>
                            <textarea
                                placeholder="Describe this faction (e.g. 'Insurgent group operating in urban areas' or 'UN Peacekeeping force'). This helps the AI understand their role."
                                className={`w-full text-xs p-1 rounded border resize-none h-16 ${inputBg}`}
                                value={factionContextInput}
                                onChange={(e) => setFactionContextInput(sanitizeToolbarText(e.target.value))}
                                maxLength={TOOL_CONTEXT_MAX_LENGTH}
                            />
                        </div>
                        <button 
                            onClick={isEditingFaction ? handleUpdateFaction : handleAddFaction} 
                            className={`w-full text-[10px] font-bold py-1 rounded transition-colors border ${themeColors.primaryStrong}`}
                        >
                            {isEditingFaction ? 'Update' : 'Add'}
                        </button>
                    </div>
                )}

                <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Select faction">
                    {factions.map(f => {
                        const factionSwatchColor = getFactionColor(f.id, factions, colorMode, mapTheme);

                        return (
                            <button
                                key={f.id}
                                onClick={() => setSelectedFaction(f.id)}
                                role="radio"
                                aria-checked={selectedFaction === f.id}
                                aria-label={`Select ${f.label} faction`}
                                className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border transition-all ${
                                    selectedFaction === f.id
                                        ? `${themeColors.primarySoft} shadow-sm`
                                        : `border-transparent ${textMuted} hover:bg-white/5`
                                }`}
                                title={f.label}
                            >
                                <div className="w-2.5 h-2.5 rounded-full shadow-sm" style={{ backgroundColor: factionSwatchColor }} aria-hidden="true"></div>
                                <span className="text-[10px] font-bold uppercase truncate max-w-[80px]">{f.label}</span>
                            </button>
                        );
                    })}
                </div>
            </section>

            <div className={`h-px ${dividerColor} mx-1`}></div>

            {/* SYMBOL LIBRARY */}
            <section aria-labelledby="library-heading" className="flex-1 space-y-4">
                <div className="flex items-center justify-between pl-1">
                    <h2 id="library-heading" className={`text-[10px] font-bold ${textMuted} uppercase`}>Library</h2>
                    {canEditLibrary && (
                        <div className="flex items-center gap-1">
                            <button
                                onClick={() => setIsLibraryEditMode(!isLibraryEditMode)}
                                className={`${lowKeyHeaderButtonClass} ${isLibraryEditMode ? themeColors.primaryText : ''}`}
                                title={isLibraryEditMode ? "Exit Edit Mode" : "Edit Library"}
                                aria-label={isLibraryEditMode ? "Exit edit mode" : "Edit library"}
                            >
                                {isLibraryEditMode ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Pencil className="w-3.5 h-3.5" aria-hidden="true" />}
                            </button>
                            <button
                                onClick={() => openSymbolEditor()}
                                className={lowKeyHeaderButtonClass}
                                title="Create New Symbol"
                                aria-label="Create new symbol"
                            >
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                        </div>
                    )}
                </div>

                {hasOpenedSymbolEditor && (
                    <Suspense fallback={null}>
                        <SymbolEditor
                            isOpen={isSymbolEditorOpen}
                            onClose={() => setIsSymbolEditorOpen(false)}
                            unitDefinitions={activeLibraryDefinitions}
                            setUnitDefinitions={setActiveLibraryDefinitions}
                            editingDef={editingDef}
                            selectedFaction={selectedFaction}
                            factions={factions}
                            colorMode={colorMode}
                            mapTheme={mapTheme}
                            categories={activeLibraryCategories}
                            onAddCategory={handleAddCategory}
                            onDeleteCategory={handleDeleteCategory}
                            onSaved={(unitId, action) => {
                                if (action === 'place') {
                                    activateUnitDefinition(unitId);
                                }
                            }}
                        />
                    </Suspense>
                )}

                <div className="relative">
                    <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${textMuted}`} aria-hidden="true" />
                    <input
                        type="text"
                        value={libraryQuery}
                        onChange={(e) => setLibraryQuery(sanitizeToolbarText(e.target.value, TOOL_SEARCH_MAX_LENGTH))}
                        maxLength={TOOL_SEARCH_MAX_LENGTH}
                        placeholder="Search library"
                        className={`w-full rounded-lg px-3 py-2 pl-8 pr-8 text-xs border ${themeColors.primaryFieldFocus} ${inputBg}`}
                        aria-label="Search library"
                    />
                    {libraryQuery && (
                        <button
                            type="button"
                            onClick={() => setLibraryQuery('')}
                            className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded transition-colors ${textMuted} ${themeColors.primaryHoverText}`}
                            aria-label="Clear library search"
                        >
                            <X className="w-3 h-3" aria-hidden="true" />
                        </button>
                    )}
                </div>

                {!normalizedLibraryQuery && !isLibraryEditMode && recentDefinitions.length > 0 && (
                    renderLibrarySection('recent', 'Recent', recentDefinitions, 'Recently used units')
                )}

                {!hasLibraryMatches ? (
                    <div className={`rounded-xl border px-3 py-5 text-center ${borderColor} ${bgSecondary}`}>
                        <div className={`text-[10px] font-bold uppercase tracking-wider ${textMuted}`}>No matches</div>
                        <p className={`mt-1 text-[10px] ${textMuted}`}>Try a broader search term or clear the filter.</p>
                    </div>
                ) : (
                    groupedLibrarySections.map(section => renderLibrarySection(
                        section.sectionId,
                        section.title,
                        section.definitions,
                        `${section.title} library units`,
                        section.categoryId,
                    ))
                )}
            </section>

            {/* Touch Drag Overlay - renders via portal */}
            <TouchDragOverlay
                state={touchDragState}
                renderPreview={() => {
                    if (!touchDragState.dragData) return null;
                    const def = activeLibraryDefinitions.find(d => d.id === touchDragState.dragData?.typeId);
                    if (!def) return null;
                    return renderSymbolPreview(touchDragState.dragData.faction as Faction, def);
                }}
            />
        </nav>
    );
};

export default Toolbar;
