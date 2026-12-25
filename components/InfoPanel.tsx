
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { LucideIcon } from 'lucide-react';
import {
    BuildingControlStatus,
    BuildingLegalStatus,
    BuildingMilitaryUse,
    ScenarioState,
    Selection,
    ColorMode,
    UnitDefinition,
    MapUnit,
    UiTheme,
    MapTheme,
    ArrowType,
    UnitStatus,
    FactionDefinition,
    Attachment,
    IHLSearchResult,
    EnvironmentState,
    MapArrow,
    MapArrowPathMode,
    UnitRangePurpose,
    MapBuildingClassification,
} from '../types';
import { WEAPON_RADIUS_NOTE, WEAPON_SYSTEMS } from '../constants';
import { getFactionColor } from '../utils/mapUtils';
import { Crosshair, Layers, CloudRain, FileText, ShieldAlert, Pencil, Check, X, ClipboardList, Plus, StickyNote, ArrowUpRight, CircleDot, Activity, AlertTriangle, Skull, Flag, Book, Trash2, Upload, Sun, Moon, Wind, Eye, Users, Globe, Cloud, CloudFog, Snowflake, Building2, Info, Route } from 'lucide-react';
import { getThemeColors } from '../utils/themeColors';
import EditableSection from './infopanel/EditableSection';
import ForceDisposition from './infopanel/ForceDisposition';
import {
    getSelectionCount,
    getSelectionIds,
    getSelectionKey,
    getSelectedTypes,
    getSingleSelectedId,
    getSingleSelectedType,
} from '../utils/selection';
import { findKnownFactionUnitDefinition } from '../utils/toolGuards';
import {
    getEffectiveUnitRangePurpose,
    getUnitRangePurposeMeta,
    UNIT_RANGE_PURPOSES,
} from '../utils/unitRange';
import {
    getBuildingClassificationColor,
    getBuildingClassificationSubtitle,
    getBuildingClassificationTitle,
    getBuildingControlStatusMeta,
    getBuildingLegalStatusMeta,
    getBuildingMilitaryUseMeta,
} from '../utils/buildingClassification';
import { getArrowBuildingImpacts } from '../utils/buildingStrikeAssessment';
import {
    buildRouteArrowFields,
    calculateRouteDistanceMeters,
    getArrowRoutePoints,
    resolveRouteArrowFields,
} from '../services/routing';

interface InfoPanelProps {
    currentState: ScenarioState;
    selection: Selection;
    onUpdateState: (newState: ScenarioState) => void;
    onUpdateNotes: (notes: string) => void;
    onUpdateOperationalNotes: (notes: string) => void;
    onUpdateROE: (roe: string) => void;
    colorMode: ColorMode;
    unitDefinitions: UnitDefinition[];
    uiTheme: UiTheme;
    mapTheme?: MapTheme;
    factions: FactionDefinition[];
    lintResults?: IHLSearchResult[];
    arrowThickness?: number;
    readOnly?: boolean;
}

type Tab = 'OVERVIEW' | 'SELECTION' | 'MISSION' | 'ENVIRONMENT';

const TABS: Tab[] = ['OVERVIEW', 'SELECTION', 'MISSION', 'ENVIRONMENT'];

const DEFAULT_ENVIRONMENT: EnvironmentState = {
    time: "1200",
    weather: "CLEAR",
    windSpeed: 5,
    visibility: 10000,
    civilianPattern: "NORMAL",
    civilianDensity: "MODERATE",
};

const MAX_UNIT_RANGE_METERS = 50000;
const MIN_ARROW_WIDTH = 2;
const MAX_ARROW_WIDTH = 20;
const UNIT_RANGE_PRESETS = [0, 300, 500, 1000, 2000, 5000, 10000];
const BUILDING_LEGAL_STATUS_OPTIONS: BuildingLegalStatus[] = [
    'CIVILIAN_OBJECT',
    'MILITARY_OBJECTIVE',
    'PROTECTED_MEDICAL',
    'PROTECTED_EDUCATIONAL',
    'PROTECTED_RELIGIOUS',
    'CULTURAL_PROPERTY',
    'DUAL_USE',
    'UNKNOWN',
];
const BUILDING_CONTROL_OPTIONS: BuildingControlStatus[] = ['CONTROLLED', 'OCCUPIED', 'CONTESTED', 'ABANDONED', 'UNKNOWN'];
const BUILDING_MILITARY_USE_OPTIONS: BuildingMilitaryUse[] = ['NONE', 'OBSERVED', 'SUSPECTED', 'CONFIRMED', 'UNKNOWN'];
const BUILDING_STATUS_HELP = {
    classified: 'Buildings that have been marked with an IHL classification in this scenario.',
    protected: 'Classified buildings with protected legal status, including medical, educational, religious, and cultural property.',
    strikeAreas: 'Classified buildings that fall inside an attack arrow effect area or strike radius.',
} as const;

const parseIntegerInput = (value: string): number | null => {
    if (value.trim() === '') return null;

    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : null;
};

const clampNumber = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const clearRouteFields = (arrow: MapArrow): MapArrow => ({
    ...arrow,
    pathMode: 'STRAIGHT',
    routeStatus: undefined,
    routeProvider: undefined,
    routeError: undefined,
    routePoints: undefined,
    routeWaypoints: undefined,
    routeDistanceMeters: undefined,
    routeDurationSeconds: undefined,
    routeUpdatedAt: undefined,
});

const resolveArrowPanelEndpoints = (state: ScenarioState, arrow: MapArrow) => {
    const sourceUnit = arrow.sourceUnitId
        ? state.units.find(unit => unit.id === arrow.sourceUnitId)
        : undefined;
    const targetUnit = arrow.targetUnitId
        ? state.units.find(unit => unit.id === arrow.targetUnitId)
        : undefined;
    const targetBuilding = arrow.targetBuildingId
        ? state.buildingClassifications?.find(building => building.id === arrow.targetBuildingId)
        : undefined;

    const targetRefPosition = (() => {
        if (!arrow.routeTargetRef) return undefined;
        if (arrow.routeTargetRef.type === 'UNIT' && arrow.routeTargetRef.id) {
            return state.units.find(unit => unit.id === arrow.routeTargetRef?.id)?.position ?? arrow.routeTargetRef.position;
        }
        if (arrow.routeTargetRef.type === 'BUILDING' && arrow.routeTargetRef.id) {
            return state.buildingClassifications?.find(building => building.id === arrow.routeTargetRef?.id)?.centroid ?? arrow.routeTargetRef.position;
        }
        if (arrow.routeTargetRef.type === 'ZONE' && arrow.routeTargetRef.id) {
            return state.zones.find(zone => zone.id === arrow.routeTargetRef?.id)?.position ?? arrow.routeTargetRef.position;
        }
        if (arrow.routeTargetRef.type === 'ANNOTATION' && arrow.routeTargetRef.id) {
            return state.annotations.find(annotation => annotation.id === arrow.routeTargetRef?.id)?.position ?? arrow.routeTargetRef.position;
        }
        return arrow.routeTargetRef.position;
    })();

    return {
        start: sourceUnit?.position ?? arrow.from,
        end: targetUnit?.position ?? targetBuilding?.centroid ?? targetRefPosition ?? arrow.to,
    };
};

const parseEnvironmentTimeParts = (time: string): { hours: number; minutes: number } => {
    const compact = time.replace(/\D/g, '').slice(0, 4).padEnd(4, '0');
    const hours = clampNumber(Number.parseInt(compact.slice(0, 2), 10) || 0, 0, 23);
    const minutes = clampNumber(Number.parseInt(compact.slice(2, 4), 10) || 0, 0, 59);
    return { hours, minutes };
};

const formatEnvironmentTime = (hours: number, minutes: number): string =>
    `${clampNumber(hours, 0, 23).toString().padStart(2, '0')}${clampNumber(minutes, 0, 59).toString().padStart(2, '0')}`;

const parseTimeInputValue = (value: string): string | null => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
    if (!match) return null;

    const hours = Number.parseInt(match[1], 10);
    const minutes = Number.parseInt(match[2], 10);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes) || hours > 23 || minutes > 59) return null;

    return formatEnvironmentTime(hours, minutes);
};

const SELECTION_TYPE_LABELS = {
    UNIT: 'unit',
    ARROW: 'vector',
    RULER: 'ruler',
    IMAGE: 'image',
    ZONE: 'zone',
    BUILDING: 'building',
    DRAWING: 'drawing',
    ANNOTATION: 'annotation',
} as const;

const EMPTY_BUILDING_CLASSIFICATIONS: MapBuildingClassification[] = [];

const InfoPanel: React.FC<InfoPanelProps> = ({
    currentState, selection, onUpdateState, onUpdateNotes, onUpdateOperationalNotes, onUpdateROE,
    colorMode, unitDefinitions, uiTheme, mapTheme = 'DARK',
    factions, lintResults = [],
    arrowThickness = 4,
    readOnly = false
}) => {
    const [activeTab, setActiveTab] = useState<Tab>('OVERVIEW');
    const [newCapability, setNewCapability] = useState('');
    const [isEditingCapabilities, setIsEditingCapabilities] = useState(false);
    const [isEditingBattlefield, setIsEditingBattlefield] = useState(false);
    
    // Mission Binder File Input
    const fileInputRef = useRef<HTMLInputElement>(null);
    const latestStateRef = useRef(currentState);

    useEffect(() => {
        latestStateRef.current = currentState;
    }, [currentState]);
    
    // Check for arrow selection and potential linkage
    const selectedTypes = useMemo(() => getSelectedTypes(selection), [selection]);
    const selectionKey = getSelectionKey(selection);
    const selectionCount = useMemo(() => getSelectionCount(selection), [selection]);
    const primarySelectionType = useMemo(() => getSingleSelectedType(selection), [selection]);
    const selectedUnitIds = useMemo(() => getSelectionIds(selection, 'UNIT'), [selection]);
    const selectedArrowIds = useMemo(() => getSelectionIds(selection, 'ARROW'), [selection]);
    const selectedBuildingIds = useMemo(() => getSelectionIds(selection, 'BUILDING'), [selection]);
    const selectedBuildings = useMemo(() => (
        primarySelectionType === 'BUILDING'
            ? (currentState.buildingClassifications ?? []).filter((building) => selectedBuildingIds.includes(building.id))
            : []
    ), [currentState.buildingClassifications, primarySelectionType, selectedBuildingIds]);
    const selectedArrow = primarySelectionType === 'ARROW'
        ? (() => {
            const selectedArrowId = getSingleSelectedId(selection, 'ARROW');
            return selectedArrowId
                ? currentState.arrows.find(a => a.id === selectedArrowId)
                : null;
        })()
        : null;
    const selectedBuilding = selectedBuildings.length === 1 ? selectedBuildings[0] : null;
    const environment = useMemo(
        () => ({ ...DEFAULT_ENVIRONMENT, ...(currentState.environment ?? {}) }),
        [currentState.environment]
    );
    const hasStandaloneArrowSelection = Boolean(selectedArrow && !selectedArrow.sourceUnitId);
    const isMixedSelection = selectedTypes.length > 1;

    useEffect(() => {
        const hasEditableSelection =
            (primarySelectionType === 'UNIT' && selectedUnitIds.length > 0) ||
            (primarySelectionType === 'ARROW' && selectedArrowIds.length === 1) ||
            (primarySelectionType === 'BUILDING' && selectedBuildingIds.length > 0);
        if (hasEditableSelection) {
            setActiveTab('SELECTION');
        }
        if (hasEditableSelection || !selection) {
            setIsEditingCapabilities(false);
        }
        // If Image is selected, we don't switch tabs (opacity control is on map)
    }, [primarySelectionType, selectedArrowIds.length, selectedBuildingIds.length, selectedUnitIds.length, selection, selectionKey]);

    // Theme Variables
    const themeColors = getThemeColors(uiTheme, colorMode);
    const bgMain = themeColors.bgMain;
    const bgSecondary = themeColors.bgSecondary;
    const bgCard = `${uiTheme === 'LIGHT' ? 'bg-slate-50' : 'bg-[#2a2a2e]'} ${themeColors.border}`;
    const textMain = themeColors.textPrimary;
    const textMuted = themeColors.textMuted;
    const inputBg = themeColors.inputBg;
    const sliderBg = uiTheme === 'LIGHT' ? 'bg-slate-200' : 'bg-gray-700';
    // Replace the native select arrow with a custom chevron inset from the
    // right edge so it doesn't hug the panel border.
    const selectChevronClass = 'appearance-none pr-8 bg-no-repeat cursor-pointer';
    const selectChevronStyle: React.CSSProperties = {
        backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${uiTheme === 'LIGHT' ? '%2364748b' : '%239ca3af'}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`,
        backgroundPosition: 'right 0.625rem center',
        backgroundSize: '0.75rem',
    };

    // Determine what units to display in UNIT tab
    const selectedUnits = primarySelectionType === 'UNIT'
        ? currentState.units.filter(u => selectedUnitIds.includes(u.id))
        : (selectedArrow && selectedArrow.sourceUnitId)
            ? currentState.units.filter(u => u.id === selectedArrow.sourceUnitId)
            : [];

    const isMultiSelect = selectedUnits.length > 1;
    const getUnitDef = (typeId: string, factionId?: string) => findKnownFactionUnitDefinition(
        typeId,
        factionId,
        factions,
        unitDefinitions,
    );

    // Environment Handlers
    const updateEnvironment = (updates: Partial<EnvironmentState>) => {
        onUpdateState({
            ...currentState,
            environment: { ...environment, ...updates }
        });
    };

    const handleTimeSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = parseIntegerInput(e.target.value);
        if (val === null) return;

        const { minutes } = parseEnvironmentTimeParts(environment.time);
        const formatted = formatEnvironmentTime(val, minutes);
        updateEnvironment({ time: formatted });
    };

    const handleTimeInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const formatted = parseTimeInputValue(e.target.value);
        if (!formatted) return;

        updateEnvironment({ time: formatted });
    };

    const handleEnvironmentNumberChange = (field: 'windSpeed' | 'visibility', value: string) => {
        const parsed = parseIntegerInput(value);
        if (parsed === null) return;

        const nextValue = field === 'windSpeed'
            ? clampNumber(parsed, 0, 300)
            : clampNumber(parsed, 0, 100000);

        updateEnvironment({ [field]: nextValue } as Pick<EnvironmentState, typeof field>);
    };

    const getFormattedTime = () => {
        const { hours, minutes } = parseEnvironmentTimeParts(environment.time);
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')} HRS`;
    };

    const getTimeInputValue = () => {
        const { hours, minutes } = parseEnvironmentTimeParts(environment.time);
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    };

    const isNight = () => {
        const { hours, minutes } = parseEnvironmentTimeParts(environment.time);
        const t = hours * 100 + minutes;
        return t < 600 || t > 1800;
    };

    const updateSelectedArrow = (updater: (arrow: MapArrow) => MapArrow): { state: ScenarioState; arrow: MapArrow } | null => {
        if (!selectedArrow || readOnly) return null;
        const sourceState = latestStateRef.current;
        let updatedArrow: MapArrow | null = null;
        const updatedArrows = sourceState.arrows.map((arrow) => {
            if (arrow.id !== selectedArrow.id) {
                return arrow;
            }
            updatedArrow = updater(arrow);
            return updatedArrow;
        });

        if (!updatedArrow) {
            return null;
        }

        const nextState = { ...sourceState, arrows: updatedArrows };
        onUpdateState(nextState);
        return { state: nextState, arrow: updatedArrow };
    };

    const resolveAndCommitRoute = (arrow: MapArrow, sourceState: ScenarioState) => {
        const { start, end } = resolveArrowPanelEndpoints(sourceState, arrow);
        void resolveRouteArrowFields({
            start,
            end,
            waypoints: arrow.routeWaypoints,
            snapMode: arrow.routeSnapMode ?? 'ROAD',
        }).then((fields) => {
            const latestState = latestStateRef.current;
            const currentArrow = latestState.arrows.find(item => item.id === arrow.id);
            if (!currentArrow || currentArrow.pathMode !== 'ROUTED' || currentArrow.arrowType === 'ATTACK') {
                return;
            }

            onUpdateState({
                ...latestState,
                arrows: latestState.arrows.map(item => (
                    item.id === arrow.id ? { ...item, ...fields } : item
                )),
            });
        }).catch(() => {
            // The pending direct route remains useful if road snapping cannot resolve.
        });
    };

    const handleArrowTypeChange = (type: ArrowType) => {
        updateSelectedArrow((arrow) => (
            type === 'ATTACK'
                ? { ...clearRouteFields(arrow), arrowType: type }
                : { ...arrow, arrowType: type }
        ));
    };

    const handleArrowPathModeChange = (pathMode: MapArrowPathMode) => {
        if (pathMode === 'STRAIGHT') {
            updateSelectedArrow(clearRouteFields);
            return;
        }

        const result = updateSelectedArrow((arrow) => {
            const movementArrow = { ...arrow, arrowType: 'MOVEMENT' as const, pathMode: 'ROUTED' as const };
            const { start, end } = resolveArrowPanelEndpoints(latestStateRef.current, movementArrow);
            return {
                ...movementArrow,
                ...buildRouteArrowFields({
                    start,
                    end,
                    waypoints: movementArrow.routeWaypoints,
                    routePoints: movementArrow.routePoints,
                    snapMode: movementArrow.routeSnapMode ?? 'ROAD',
                    status: 'PENDING',
                    provider: movementArrow.routeProvider ?? 'osm-overpass',
                }),
            };
        });

        if (result) {
            resolveAndCommitRoute(result.arrow, result.state);
        }
    };

    const handleArrowWidthChange = (width: number) => {
        const nextWidth = clampNumber(Math.round(width), MIN_ARROW_WIDTH, MAX_ARROW_WIDTH);
        updateSelectedArrow((arrow) => ({ ...arrow, strokeWidth: nextWidth }));
    };

    const handleArrowRadiusChange = (radius: number) => {
        updateSelectedArrow((arrow) => ({ ...arrow, burstRadius: radius }));
    };

    const handleArrowDetailChange = (field: 'munitionType' | 'targetDescription' | 'collateralEstimate', value: string) => {
        updateSelectedArrow((arrow) => ({ ...arrow, [field]: value }));
    };

    const handleWeaponChange = (val: string) => {
        const weapon = WEAPON_SYSTEMS.find(w => w.name === val);
        updateSelectedArrow((arrow) => ({
            ...arrow,
            munitionType: val,
            burstRadius: weapon ? weapon.typicalRadius : arrow.burstRadius,
        }));
    };

    const handleArrowLabelChange = (label: string) => {
        updateSelectedArrow((arrow) => ({ ...arrow, label: label || undefined }));
    }

    const handleArrowColorChange = (color: string) => {
        updateSelectedArrow((arrow) => ({ ...arrow, color }));
    }

    // Arrow color palette
    const ARROW_COLORS = ['#ef4444', '#3b82f6', '#10b981', '#facc15', '#f97316', '#a855f7', '#ffffff', '#000000'];

    const updateBuildings = (ids: string[], updates: Partial<MapBuildingClassification>) => {
        if (readOnly) return;
        const selectedIds = new Set(ids);
        onUpdateState({
            ...currentState,
            buildingClassifications: (currentState.buildingClassifications ?? []).map((building) => (
                selectedIds.has(building.id)
                    ? { ...building, ...updates, updatedAt: Date.now() }
                    : building
            )),
        });
    };

    const updateBuilding = (id: string, updates: Partial<MapBuildingClassification>) => {
        updateBuildings([id], updates);
    };

    const handleBuildingFactionChange = (building: MapBuildingClassification, factionId: string) => {
        const normalizedFactionId = factionId || undefined;
        updateBuilding(building.id, {
            factionId: normalizedFactionId,
            color: undefined,
            legalStatus: normalizedFactionId === 'CIV' && building.legalStatus === 'UNKNOWN'
                ? 'CIVILIAN_OBJECT'
                : building.legalStatus,
        });
    };

    const handleBulkBuildingFactionChange = (buildings: MapBuildingClassification[], factionId: string) => {
        const normalizedFactionId = factionId || undefined;
        updateBuildings(buildings.map((building) => building.id), {
            factionId: normalizedFactionId,
            color: undefined,
        });
    };

    const getSharedBuildingValue = <T,>(buildings: MapBuildingClassification[], readValue: (building: MapBuildingClassification) => T): T | null => {
        if (buildings.length === 0) return null;
        const firstValue = readValue(buildings[0]);
        return buildings.every((building) => readValue(building) === firstValue) ? firstValue : null;
    };

    // ... (Capability Handlers - Same as before)
    const getDisplayCapabilities = () => {
        if (selectedUnits.length === 0) return [];
        const allCaps = new Set<string>();
        selectedUnits.forEach(u => {
            const caps = u.capabilities || getUnitDef(u.type, u.faction)?.capabilities || [];
            caps.forEach(c => allCaps.add(c));
        });
        return Array.from(allCaps);
    };

    const handleAddCapability = () => {
        if (!newCapability.trim()) return;
        const capToAdd = newCapability.trim();
        const updatedUnits = currentState.units.map(u => {
            if (selectedUnits.find(su => su.id === u.id)) {
                const currentCaps = u.capabilities || getUnitDef(u.type, u.faction)?.capabilities || [];
                if (!currentCaps.includes(capToAdd)) {
                    return { ...u, capabilities: [...currentCaps, capToAdd] };
                }
                return { ...u, capabilities: [...currentCaps] };
            }
            return u;
        });
        onUpdateState({ ...currentState, units: updatedUnits });
        setNewCapability('');
    };

    const handleRemoveCapability = (capToRemove: string) => {
         const updatedUnits = currentState.units.map(u => {
            if (selectedUnits.find(su => su.id === u.id)) {
                const currentCaps = u.capabilities || getUnitDef(u.type, u.faction)?.capabilities || [];
                return { ...u, capabilities: currentCaps.filter(c => c !== capToRemove) };
            }
            return u;
        });
        onUpdateState({ ...currentState, units: updatedUnits });
    };

    const handleUpdateUnitContext = (newContext: string) => {
        const normalizedContext = newContext.trim();
        const updatedUnits = currentState.units.map(u => {
            if (selectedUnits.find(su => su.id === u.id)) {
                return { ...u, context: normalizedContext || undefined };
            }
            return u;
        });
        onUpdateState({ ...currentState, units: updatedUnits });
    };

    const handleUpdateUnitStatus = (newStatus: UnitStatus) => {
         const updatedUnits = currentState.units.map(u => {
            if (selectedUnits.find(su => su.id === u.id)) {
                return { ...u, status: newStatus };
            }
            return u;
        });
        onUpdateState({ ...currentState, units: updatedUnits });
    };

    const getSharedUnitRange = (units: MapUnit[]): number | null => {
        if (units.length === 0) return 0;

        const ranges = units.map(unit => unit.rangeMeters ?? 0);
        return ranges.every(range => range === ranges[0]) ? ranges[0] : null;
    };

    const getSharedRangePurpose = (units: MapUnit[]): UnitRangePurpose | null => {
        if (units.length === 0) return 'ENGAGEMENT';

        const purposes = units.map(unit =>
            getEffectiveUnitRangePurpose(unit, getUnitDef(unit.type, unit.faction))
        );
        return purposes.every(purpose => purpose === purposes[0]) ? purposes[0] : null;
    };

    const withUnitRange = (unit: MapUnit, rangeMeters: number): MapUnit => {
        const normalizedRange = clampNumber(Math.round(rangeMeters), 0, MAX_UNIT_RANGE_METERS);
        if (normalizedRange <= 0) {
            const unitWithoutRange = { ...unit };
            delete unitWithoutRange.rangeMeters;
            delete unitWithoutRange.rangePurpose;
            return unitWithoutRange;
        }

        return { ...unit, rangeMeters: normalizedRange };
    };

    const handleUpdateUnitRange = (rangeMeters: number) => {
        const updatedUnits = currentState.units.map(unit =>
            selectedUnits.find(selectedUnit => selectedUnit.id === unit.id)
                ? withUnitRange(unit, rangeMeters)
                : unit
        );
        onUpdateState({ ...currentState, units: updatedUnits });
    };

    const handleUnitRangeInputChange = (value: string) => {
        const parsed = parseIntegerInput(value);
        if (parsed === null) return;

        handleUpdateUnitRange(parsed);
    };

    const handleUpdateUnitRangePurpose = (purpose: UnitRangePurpose) => {
        const updatedUnits = currentState.units.map(unit =>
            selectedUnits.find(selectedUnit => selectedUnit.id === unit.id)
                ? { ...unit, rangePurpose: purpose }
                : unit
        );
        onUpdateState({ ...currentState, units: updatedUnits });
    };

    const readAttachmentFromFile = (file: File): Promise<Attachment | null> => new Promise((resolve) => {
        const reader = new FileReader();

        reader.onload = (evt) => {
            const result = evt.target?.result;
            if (typeof result !== 'string' || !result.startsWith('data:')) {
                resolve(null);
                return;
            }

            const separatorIndex = result.indexOf(',');
            if (separatorIndex === -1) {
                resolve(null);
                return;
            }

            const header = result.slice(0, separatorIndex);
            const base64Data = result.slice(separatorIndex + 1);
            const mimeType = header.split(':')[1]?.split(';')[0] || file.type || 'application/octet-stream';

            if (!base64Data) {
                resolve(null);
                return;
            }

            resolve({
                name: file.name,
                mimeType,
                data: base64Data,
            });
        };

        reader.onerror = () => resolve(null);
        reader.onabort = () => resolve(null);
        reader.readAsDataURL(file);
    });

    // Mission Binder Handlers
    const handleBinderUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (fileInputRef.current) fileInputRef.current.value = '';

        const files = Array.from(e.target.files ?? []);
        if (files.length === 0) return;

        void Promise.all(files.map(readAttachmentFromFile)).then((newDocs) => {
            const attachments = newDocs.filter((doc): doc is Attachment => Boolean(doc));
            if (attachments.length === 0) return;

            const latestState = latestStateRef.current;
            onUpdateState({
                ...latestState,
                missionBinder: [...(latestState.missionBinder ?? []), ...attachments]
            });
        });
    };

    const handleRemoveBinderDoc = (index: number) => {
        const currentDocs = latestStateRef.current.missionBinder || [];
        const newDocs = currentDocs.filter((_, i) => i !== index);
        onUpdateState({
            ...latestStateRef.current,
            missionBinder: newDocs
        });
    };

    const tabs = TABS;
    const buildingClassifications = currentState.buildingClassifications ?? EMPTY_BUILDING_CLASSIFICATIONS;
    const scenarioArrows = currentState.arrows;
    const scenarioBuildingImpacts = useMemo(
        () => scenarioArrows.flatMap((arrow) => getArrowBuildingImpacts(arrow, buildingClassifications)),
        [buildingClassifications, scenarioArrows],
    );

    const getRiskStyles = (result: IHLSearchResult) => {
        const isHigh = result.riskLevel === 'HIGH';
        const isMedium = result.riskLevel === 'MEDIUM';
        const isLow = result.riskLevel === 'LOW';
        const isInfo = result.riskLevel === 'INFO';

        let badgeColor = themeColors.infoSolid;
        let borderColor = themeColors.infoSoft;
        let textColor = textMain;

        if (isHigh) {
            badgeColor = themeColors.dangerStrong;
            borderColor = themeColors.dangerSoft;
        } else if (isMedium) {
            badgeColor = themeColors.warningStrong;
            borderColor = themeColors.warningSoft;
        } else if (isLow) {
            badgeColor = themeColors.successStrong;
            borderColor = themeColors.successSoft;
        } else if (isInfo) {
            badgeColor = themeColors.infoSolid;
            borderColor = themeColors.infoSoft;
            textColor = textMuted;
        }

        return {
            badgeColor,
            borderColor,
            textColor,
            label: isInfo ? 'NOTE' : result.riskLevel,
        };
    };

    const renderLintResultCard = (result: IHLSearchResult, key: string | number, compact = false) => {
        const { badgeColor, borderColor, textColor, label } = getRiskStyles(result);

        return (
            <div
                key={key}
                className={`rounded border ${borderColor} ${compact ? 'p-3' : 'p-2'} ${uiTheme === 'LIGHT' ? 'bg-white' : 'bg-black/20'}`}
            >
                <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${badgeColor}`}>
                        {label}
                    </span>
                    {result.citation && (
                        <span className={`text-[10px] font-mono opacity-70 ${textMain}`}>{result.citation}</span>
                    )}
                </div>
                <p className={`text-xs font-medium leading-relaxed ${textColor}`}>
                    {result.warning}
                </p>
            </div>
        );
    };

    const renderBuildingImpactCard = (impact: ReturnType<typeof getArrowBuildingImpacts>[number], key: string | number) => {
        const badgeClass = impact.riskLevel === 'HIGH'
            ? themeColors.dangerStrong
            : impact.riskLevel === 'MEDIUM'
                ? themeColors.warningStrong
                : impact.riskLevel === 'LOW'
                    ? themeColors.successStrong
                    : themeColors.infoSolid;

        const accentColor = impact.riskLevel === 'HIGH'
            ? '#ef4444'
            : impact.riskLevel === 'MEDIUM'
                ? '#f59e0b'
                : impact.riskLevel === 'LOW'
                    ? '#10b981'
                    : '#6b7280';

        return (
            <div
                key={key}
                className={`rounded border p-2.5 ${uiTheme === 'LIGHT' ? 'bg-white border-slate-200' : 'bg-black/20 border-white/10'}`}
                style={{ borderLeftWidth: 3, borderLeftColor: accentColor }}
            >
                <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${badgeClass}`}>{impact.riskLevel}</span>
                    <span className={`text-[10px] font-mono ${textMuted}`}>{Math.round(impact.distanceFromImpactMeters)}m from impact</span>
                </div>
                <p className={`text-xs leading-relaxed ${textMain}`}>{impact.warning}</p>
            </div>
        );
    };

    const renderMetricHelp = (label: string, description: string) => (
        <span
            tabIndex={0}
            aria-label={`${label}: ${description}`}
            title={description}
            className={`group relative inline-flex h-4 w-4 items-center justify-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/50 ${
                uiTheme === 'LIGHT'
                    ? 'text-slate-400 hover:bg-slate-200 hover:text-slate-700'
                    : 'text-gray-500 hover:bg-white/10 hover:text-gray-200'
            }`}
        >
            <Info className="h-3 w-3" aria-hidden="true" />
            <span
                role="tooltip"
                className={`pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 z-30 hidden w-52 -translate-x-1/2 rounded-md border px-2.5 py-2 text-left text-[11px] normal-case leading-relaxed tracking-normal shadow-xl group-hover:block group-focus:block ${
                    uiTheme === 'LIGHT'
                        ? 'border-slate-200 bg-white text-slate-700'
                        : 'border-white/10 bg-[#1c1c1e] text-gray-200'
                }`}
            >
                {description}
            </span>
        </span>
    );

    const renderBuildingEditor = (building: MapBuildingClassification) => {
        const buildingColor = getBuildingClassificationColor(building, factions, colorMode, mapTheme);
        const buildingImpacts = currentState.arrows.flatMap((arrow) => getArrowBuildingImpacts(arrow, [building]));

        return (
            <div className="space-y-4">
                <div className={`relative rounded-2xl overflow-hidden p-5 shadow-lg border ${bgCard}`}>
                    <div className="flex items-center gap-4 mb-4">
                        <div className="w-14 h-14 rounded-xl flex items-center justify-center shadow-inner" style={{ backgroundColor: `${buildingColor}33`, color: buildingColor }}>
                            <Building2 className="w-7 h-7" />
                        </div>
                        <div>
                            <h2 className={`text-xl font-bold tracking-tight ${textMain}`}>{getBuildingClassificationTitle(building, factions)}</h2>
                            <p className={`text-xs font-mono uppercase tracking-widest ${textMuted}`}>{getBuildingClassificationSubtitle(building, factions)}</p>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div className={`rounded p-2 ${uiTheme === 'LIGHT' ? 'bg-slate-100' : 'bg-black/20'}`}>
                            <div className={`text-[10px] uppercase ${textMuted}`}>Location</div>
                            <div className={`text-xs font-mono ${textMain}`}>{building.centroid.lat.toFixed(4)}, {building.centroid.lng.toFixed(4)}</div>
                        </div>
                        <div className={`rounded p-2 ${uiTheme === 'LIGHT' ? 'bg-slate-100' : 'bg-black/20'}`}>
                            <div className={`text-[10px] uppercase ${textMuted}`}>Source</div>
                            <div className={`text-xs font-bold ${textMain}`}>{building.source.replace(/_/g, ' ')}</div>
                        </div>
                    </div>
                </div>

                <div className={`rounded-xl p-4 border space-y-3 ${bgCard}`}>
                    <div className="grid grid-cols-1 gap-3">
                        <label className={`text-[9px] ${textMuted} uppercase`}>
                            Label
                            <input
                                type="text"
                                value={building.label || ''}
                                onChange={(event) => updateBuilding(building.id, { label: event.target.value || undefined })}
                                disabled={readOnly}
                                className={`mt-1 w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.primaryFieldFocus}`}
                            />
                        </label>
                        <label className={`text-[9px] ${textMuted} uppercase`}>
                            Group
                            <select
                                value={building.factionId || ''}
                                onChange={(event) => handleBuildingFactionChange(building, event.target.value)}
                                disabled={readOnly}
                                className={`mt-1 w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.primaryFieldFocus} ${selectChevronClass}`}
                                style={selectChevronStyle}
                            >
                                <option value="">Unassigned</option>
                                {factions.map((faction) => (
                                    <option key={faction.id} value={faction.id}>{faction.label}</option>
                                ))}
                            </select>
                        </label>
                        <label className={`text-[9px] ${textMuted} uppercase`}>
                            Legal Status
                            <select
                                value={building.legalStatus}
                                onChange={(event) => updateBuilding(building.id, { legalStatus: event.target.value as BuildingLegalStatus })}
                                disabled={readOnly}
                                className={`mt-1 w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.primaryFieldFocus} ${selectChevronClass}`}
                                style={selectChevronStyle}
                            >
                                {BUILDING_LEGAL_STATUS_OPTIONS.map((status) => (
                                    <option key={status} value={status}>{getBuildingLegalStatusMeta(status).label}</option>
                                ))}
                            </select>
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                            <label className={`text-[9px] ${textMuted} uppercase`}>
                                Control
                                <select
                                    value={building.controlStatus || 'UNKNOWN'}
                                    onChange={(event) => updateBuilding(building.id, { controlStatus: event.target.value as BuildingControlStatus })}
                                    disabled={readOnly}
                                    className={`mt-1 w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.primaryFieldFocus} ${selectChevronClass}`}
                                    style={selectChevronStyle}
                                >
                                    {BUILDING_CONTROL_OPTIONS.map((status) => (
                                        <option key={status} value={status}>{getBuildingControlStatusMeta(status).label}</option>
                                    ))}
                                </select>
                            </label>
                            <label className={`text-[9px] ${textMuted} uppercase`}>
                                Military Use
                                <select
                                    value={building.militaryUse || 'UNKNOWN'}
                                    onChange={(event) => updateBuilding(building.id, { militaryUse: event.target.value as BuildingMilitaryUse })}
                                    disabled={readOnly}
                                    className={`mt-1 w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.primaryFieldFocus} ${selectChevronClass}`}
                                    style={selectChevronStyle}
                                >
                                    {BUILDING_MILITARY_USE_OPTIONS.map((status) => (
                                        <option key={status} value={status}>{getBuildingMilitaryUseMeta(status).label}</option>
                                    ))}
                                </select>
                            </label>
                        </div>
                    </div>
                </div>

                <EditableSection
                    title="Classification Notes"
                    icon={StickyNote}
                    value={building.notes || ''}
                    onSave={(value) => updateBuilding(building.id, { notes: value || undefined })}
                    placeholder="Source, assumption, protected status, observed military use..."
                    colorClass="blue"
                    minHeight="min-h-[110px]"
                    uiTheme={uiTheme}
                    readOnly={readOnly}
                />

                {buildingImpacts.length > 0 && (
                    <div className={`rounded-xl p-4 border space-y-2 ${bgCard}`}>
                        <h3 className={`text-xs font-bold ${textMuted} uppercase tracking-wider flex items-center gap-2`}>
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Strike Area Assessment
                        </h3>
                        {buildingImpacts.map((impact) => renderBuildingImpactCard(impact, `${impact.arrowId}-${impact.buildingId}`))}
                    </div>
                )}
            </div>
        );
    };

    const renderBulkBuildingEditor = (buildings: MapBuildingClassification[]) => {
        const buildingIds = buildings.map((building) => building.id);
        const firstColor = getBuildingClassificationColor(buildings[0], factions, colorMode, mapTheme);
        const hasSharedColor = buildings.every((building) => (
            getBuildingClassificationColor(building, factions, colorMode, mapTheme).toLowerCase() === firstColor.toLowerCase()
        ));
        const sharedLabel = getSharedBuildingValue(buildings, (building) => building.label ?? '');
        const sharedFactionId = getSharedBuildingValue(buildings, (building) => building.factionId ?? '');
        const sharedLegalStatus = getSharedBuildingValue(buildings, (building) => building.legalStatus);
        const sharedControlStatus = getSharedBuildingValue(buildings, (building) => building.controlStatus ?? 'UNKNOWN');
        const sharedMilitaryUse = getSharedBuildingValue(buildings, (building) => building.militaryUse ?? 'UNKNOWN');
        const sharedNotes = getSharedBuildingValue(buildings, (building) => building.notes ?? '');
        const bulkSelectPlaceholder = '__MIXED__';

        return (
            <div className="space-y-4">
                <div className={`relative rounded-2xl overflow-hidden p-5 shadow-lg border ${bgCard}`}>
                    <div className="flex items-center gap-4 mb-4">
                        <div className="w-14 h-14 rounded-xl flex items-center justify-center shadow-inner" style={{ backgroundColor: `${firstColor}33`, color: firstColor }}>
                            <Building2 className="w-7 h-7" />
                        </div>
                        <div>
                            <h2 className={`text-xl font-bold tracking-tight ${textMain}`}>Buildings</h2>
                            <p className={`text-xs font-mono uppercase tracking-widest ${textMuted}`}>{buildings.length} BUILDINGS SELECTED</p>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div className={`rounded p-2 ${uiTheme === 'LIGHT' ? 'bg-slate-100' : 'bg-black/20'}`}>
                            <div className={`text-[10px] uppercase ${textMuted}`}>Color Group</div>
                            <div className={`text-xs font-bold ${textMain}`}>{hasSharedColor ? firstColor.toUpperCase() : 'Mixed'}</div>
                        </div>
                        <div className={`rounded p-2 ${uiTheme === 'LIGHT' ? 'bg-slate-100' : 'bg-black/20'}`}>
                            <div className={`text-[10px] uppercase ${textMuted}`}>Classification</div>
                            <div className={`text-xs font-bold ${textMain}`}>{sharedLegalStatus ? getBuildingLegalStatusMeta(sharedLegalStatus).label : 'Mixed'}</div>
                        </div>
                    </div>
                </div>

                <div className={`rounded-xl p-4 border space-y-3 ${bgCard}`}>
                    <div className="grid grid-cols-1 gap-3">
                        <label className={`text-[9px] ${textMuted} uppercase`}>
                            Shared Label
                            <input
                                type="text"
                                value={sharedLabel ?? ''}
                                placeholder={sharedLabel === null ? 'Mixed labels' : undefined}
                                onChange={(event) => updateBuildings(buildingIds, { label: event.target.value || undefined })}
                                disabled={readOnly}
                                className={`mt-1 w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.primaryFieldFocus}`}
                            />
                        </label>
                        <label className={`text-[9px] ${textMuted} uppercase`}>
                            Group
                            <select
                                value={sharedFactionId ?? bulkSelectPlaceholder}
                                onChange={(event) => {
                                    if (event.target.value !== bulkSelectPlaceholder) {
                                        handleBulkBuildingFactionChange(buildings, event.target.value);
                                    }
                                }}
                                disabled={readOnly}
                                className={`mt-1 w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.primaryFieldFocus} ${selectChevronClass}`}
                                style={selectChevronStyle}
                            >
                                {sharedFactionId === null && <option value={bulkSelectPlaceholder}>Mixed groups</option>}
                                <option value="">Unassigned</option>
                                {factions.map((faction) => (
                                    <option key={faction.id} value={faction.id}>{faction.label}</option>
                                ))}
                            </select>
                        </label>
                        <label className={`text-[9px] ${textMuted} uppercase`}>
                            Legal Status
                            <select
                                value={sharedLegalStatus ?? bulkSelectPlaceholder}
                                onChange={(event) => {
                                    if (event.target.value !== bulkSelectPlaceholder) {
                                        updateBuildings(buildingIds, { legalStatus: event.target.value as BuildingLegalStatus });
                                    }
                                }}
                                disabled={readOnly}
                                className={`mt-1 w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.primaryFieldFocus} ${selectChevronClass}`}
                                style={selectChevronStyle}
                            >
                                {sharedLegalStatus === null && <option value={bulkSelectPlaceholder}>Mixed legal status</option>}
                                {BUILDING_LEGAL_STATUS_OPTIONS.map((status) => (
                                    <option key={status} value={status}>{getBuildingLegalStatusMeta(status).label}</option>
                                ))}
                            </select>
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                            <label className={`text-[9px] ${textMuted} uppercase`}>
                                Control
                                <select
                                    value={sharedControlStatus ?? bulkSelectPlaceholder}
                                    onChange={(event) => {
                                        if (event.target.value !== bulkSelectPlaceholder) {
                                            updateBuildings(buildingIds, { controlStatus: event.target.value as BuildingControlStatus });
                                        }
                                    }}
                                    disabled={readOnly}
                                    className={`mt-1 w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.primaryFieldFocus} ${selectChevronClass}`}
                                    style={selectChevronStyle}
                                >
                                    {sharedControlStatus === null && <option value={bulkSelectPlaceholder}>Mixed control</option>}
                                    {BUILDING_CONTROL_OPTIONS.map((status) => (
                                        <option key={status} value={status}>{getBuildingControlStatusMeta(status).label}</option>
                                    ))}
                                </select>
                            </label>
                            <label className={`text-[9px] ${textMuted} uppercase`}>
                                Military Use
                                <select
                                    value={sharedMilitaryUse ?? bulkSelectPlaceholder}
                                    onChange={(event) => {
                                        if (event.target.value !== bulkSelectPlaceholder) {
                                            updateBuildings(buildingIds, { militaryUse: event.target.value as BuildingMilitaryUse });
                                        }
                                    }}
                                    disabled={readOnly}
                                    className={`mt-1 w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.primaryFieldFocus} ${selectChevronClass}`}
                                    style={selectChevronStyle}
                                >
                                    {sharedMilitaryUse === null && <option value={bulkSelectPlaceholder}>Mixed military use</option>}
                                    {BUILDING_MILITARY_USE_OPTIONS.map((status) => (
                                        <option key={status} value={status}>{getBuildingMilitaryUseMeta(status).label}</option>
                                    ))}
                                </select>
                            </label>
                        </div>
                    </div>
                </div>

                <EditableSection
                    title="Bulk Classification Notes"
                    icon={StickyNote}
                    value={sharedNotes ?? ''}
                    onSave={(value) => updateBuildings(buildingIds, { notes: value || undefined })}
                    placeholder={sharedNotes === null ? 'Mixed notes' : 'Source, assumption, protected status, observed military use...'}
                    colorClass="blue"
                    minHeight="min-h-[110px]"
                    uiTheme={uiTheme}
                    readOnly={readOnly}
                />
            </div>
        );
    };

    const getUnitEmptyState = () => {
        if (isMixedSelection) {
            const summary = selectedTypes
                .map((type) => `${getSelectionIds(selection, type).length} ${SELECTION_TYPE_LABELS[type]}${getSelectionIds(selection, type).length === 1 ? '' : 's'}`)
                .join(', ');
            return {
                title: 'Mixed Selection',
                description: `Editing is limited to one item type at a time. Current selection: ${summary}.`,
            };
        }

        if (primarySelectionType === 'ARROW' && selectedArrowIds.length > 1) {
            return {
                title: 'Multiple Vectors Selected',
                description: 'Select a single engagement vector to inspect targeting details.',
            };
        }

        if (primarySelectionType === 'ARROW' && !selectedArrow) {
            return {
                title: 'Vector Unavailable',
                description: 'The selected engagement vector is no longer available. Return to OVERVIEW for scenario context.',
            };
        }

        if (selectionCount > 0 && primarySelectionType !== 'UNIT' && primarySelectionType !== 'ARROW') {
            return {
                title: 'Selection Not Supported',
                description: 'This panel shows detailed intelligence for units and engagement vectors. Use OVERVIEW for broader context.',
            };
        }

        return {
            title: 'No Target Selected',
            description: 'Select a unit on the map to view tactical intelligence.',
        };
    };
    
    // Render Arrow Controls Helper
    const renderArrowControls = (arrow: MapArrow) => {
        const isAttack = arrow.arrowType === 'ATTACK';
        const arrowLintResults = lintResults.filter(result =>
            result.id === arrow.id || result.id.startsWith(`${arrow.id}:`)
        );
        const arrowBuildingImpacts = getArrowBuildingImpacts(arrow, currentState.buildingClassifications);
        const readOnlyButtonClass = readOnly ? 'cursor-default opacity-60' : '';
        const effectivePathMode: MapArrowPathMode = isAttack ? 'STRAIGHT' : arrow.pathMode ?? 'STRAIGHT';
        const safeArrowWidth = clampNumber(arrow.strokeWidth ?? arrowThickness, MIN_ARROW_WIDTH, MAX_ARROW_WIDTH);
        const routeSummary = !isAttack && effectivePathMode === 'ROUTED'
            ? (() => {
                const { start, end } = resolveArrowPanelEndpoints(currentState, arrow);
                const points = getArrowRoutePoints(arrow, start, end);
                const distance = arrow.routeDistanceMeters ?? calculateRouteDistanceMeters(points);
                return {
                    distance,
                    status: arrow.routeStatus ?? 'PENDING',
                    provider: arrow.routeProvider,
                    error: arrow.routeError,
                };
            })()
            : null;
        
        return (
         <div className={`rounded-xl p-4 border mt-2 space-y-4 ${bgCard}`}>
            <div className="flex items-center gap-2 pb-2 border-b border-white/5">
                <ArrowUpRight className={`w-4 h-4 ${themeColors.warningText}`} />
                <h3 className={`text-xs font-bold ${textMuted} uppercase tracking-wider`}>Active Engagement Vector</h3>
            </div>

            {arrowLintResults.length > 0 && (
                <div className="space-y-2">
                    <h3 className={`text-[10px] font-bold ${textMuted} uppercase tracking-wider`}>Protected Sites Nearby</h3>
                    {arrowLintResults.map((result, index) => renderLintResultCard(result, `selected-${arrow.id}-${index}`, true))}
                </div>
            )}

            {arrowBuildingImpacts.length > 0 && (
                <div className="space-y-2">
                    <h3 className={`text-[10px] font-bold ${textMuted} uppercase tracking-wider`}>Strike Area Buildings</h3>
                    {arrowBuildingImpacts.map((impact) => renderBuildingImpactCard(impact, `arrow-${impact.arrowId}-${impact.buildingId}`))}
                </div>
            )}
            
            {/* Type Selector */}
            <div>
                <h3 className={`text-[10px] font-bold ${textMuted} uppercase tracking-wider mb-2`}>Vector Type</h3>
                <div className="flex gap-2">
                    <button 
                        type="button"
                        onClick={() => handleArrowTypeChange('MOVEMENT')}
                        disabled={readOnly}
                        className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold border transition-all ${readOnlyButtonClass} ${arrow.arrowType === 'MOVEMENT' ? themeColors.primaryStrong : `border-transparent ${uiTheme === 'LIGHT' ? 'bg-slate-100 text-slate-600' : 'bg-white/5 text-gray-400'}`}`}
                    >
                        MOVEMENT
                    </button>
                    <button 
                        type="button"
                        onClick={() => handleArrowTypeChange('ATTACK')}
                        disabled={readOnly}
                        className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold border transition-all ${readOnlyButtonClass} ${arrow.arrowType === 'ATTACK' ? themeColors.dangerStrong : `border-transparent ${uiTheme === 'LIGHT' ? 'bg-slate-100 text-slate-600' : 'bg-white/5 text-gray-400'}`}`}
                    >
                        ATTACK
                    </button>
                </div>
            </div>

            {!isAttack && (
                <div>
                    <h3 className={`text-[10px] font-bold ${textMuted} uppercase tracking-wider mb-2`}>Path</h3>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={() => handleArrowPathModeChange('STRAIGHT')}
                            disabled={readOnly}
                            className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold border transition-all flex items-center justify-center gap-1.5 ${readOnlyButtonClass} ${effectivePathMode === 'STRAIGHT' ? themeColors.primaryStrong : `border-transparent ${uiTheme === 'LIGHT' ? 'bg-slate-100 text-slate-600' : 'bg-white/5 text-gray-400'}`}`}
                        >
                            <ArrowUpRight className="w-3 h-3" />
                            STRAIGHT
                        </button>
                        <button
                            type="button"
                            onClick={() => handleArrowPathModeChange('ROUTED')}
                            disabled={readOnly}
                            className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold border transition-all flex items-center justify-center gap-1.5 ${readOnlyButtonClass} ${effectivePathMode === 'ROUTED' ? themeColors.primaryStrong : `border-transparent ${uiTheme === 'LIGHT' ? 'bg-slate-100 text-slate-600' : 'bg-white/5 text-gray-400'}`}`}
                        >
                            <Route className="w-3 h-3" />
                            ROUTE
                        </button>
                    </div>
                    {routeSummary && (
                        <div className={`mt-2 rounded p-2 text-[10px] ${uiTheme === 'LIGHT' ? 'bg-slate-100 text-slate-600' : 'bg-black/20 text-gray-300'}`}>
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-bold uppercase">{routeSummary.status}</span>
                                <span>{Math.round(routeSummary.distance)} m</span>
                            </div>
                            {routeSummary.error && (
                                <div className={`mt-1 ${themeColors.warningText}`}>{routeSummary.error}</div>
                            )}
                        </div>
                    )}
                </div>
            )}

            <div>
                <div className={`flex justify-between text-[9px] ${textMuted} uppercase font-bold mb-1`}>
                    <span>Width</span>
                    <span>{safeArrowWidth}px</span>
                </div>
                <input
                    type="range"
                    min={MIN_ARROW_WIDTH}
                    max={MAX_ARROW_WIDTH}
                    step="1"
                    value={safeArrowWidth}
                    onChange={(event) => handleArrowWidthChange(Number.parseInt(event.target.value, 10))}
                    disabled={readOnly}
                    className={`w-full h-1 rounded-lg appearance-none cursor-pointer ${themeColors.primarySliderAccent} ${uiTheme === 'LIGHT' ? 'bg-slate-200' : 'bg-gray-700'}`}
                    aria-label="Vector width"
                />
            </div>

            {/* Arrow Label */}
            <div>
                <label className={`text-[9px] ${textMuted} uppercase block mb-1`}>Label</label>
                <input
                    type="text"
                    value={arrow.label || ''}
                    onChange={(e) => handleArrowLabelChange(e.target.value)}
                    disabled={readOnly}
                    placeholder="e.g. Main Effort, Phase Line Alpha"
                    className={`w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.primaryFieldFocus}`}
                />
            </div>

            {/* Arrow Color */}
            <div>
                <label className={`text-[9px] ${textMuted} uppercase block mb-1`}>Color</label>
                <div className="flex gap-1 flex-wrap">
                    {ARROW_COLORS.map(c => (
                        <button
                            key={c}
                            type="button"
                            onClick={() => handleArrowColorChange(c)}
                            disabled={readOnly}
                            className={`w-5 h-5 rounded-full border border-white/10 ${readOnlyButtonClass} ${arrow.color === c ? 'ring-2 ring-white scale-110' : 'hover:scale-110'}`}
                            style={{ backgroundColor: c }}
                        />
                    ))}
                </div>
            </div>

            {/* IHL Targeting Details */}
            <div className="space-y-3 pt-2">
                <h3 className={`text-[10px] font-bold ${textMuted} uppercase tracking-wider border-b ${uiTheme === 'LIGHT' ? 'border-slate-200' : 'border-white/5'} pb-1`}>
                    {isAttack ? 'Targeting & Effects' : 'Movement Details'}
                </h3>

                {/* Description */}
                <div>
                     <label className={`text-[9px] ${textMuted} uppercase block mb-1`}>
                        {isAttack ? 'Target Intent / Description' : 'Description'}
                     </label>
                     <input 
                        type="text"
                        value={arrow.targetDescription || ''}
                        onChange={(e) => handleArrowDetailChange('targetDescription', e.target.value)}
                        disabled={readOnly}
                        placeholder={isAttack ? "e.g. Enemy Sniper in 2nd Floor Window" : "e.g. Route clearance to Phase Line Alpha"}
                        className={`w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.primaryFieldFocus}`}
                     />
                </div>

                {isAttack && (
                    <>
                        {/* Munition Type with Datalist */}
                        <div>
                             <label className={`text-[9px] ${textMuted} uppercase block mb-1`}>Munition / Weapon System</label>
                             <input 
                                list="weapon-list"
                                type="text"
                                value={arrow.munitionType || ''}
                                onChange={(e) => handleWeaponChange(e.target.value)}
                                disabled={readOnly}
                                placeholder="Select or type (e.g. 155mm HE)"
                                className={`w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.primaryFieldFocus}`}
                             />
                             <datalist id="weapon-list">
                                {WEAPON_SYSTEMS.map(w => (
                                    <option key={w.id} value={w.name}>{w.category} (Rad: {w.typicalRadius}m)</option>
                                ))}
                             </datalist>
                             <p className={`mt-1 text-[10px] ${textMuted}`}>Radius: {WEAPON_RADIUS_NOTE}</p>
                        </div>
                        
                        {/* Collateral Estimate */}
                        <div>
                             <label className={`text-[9px] ${textMuted} uppercase block mb-1`}>Collateral Damage Estimate</label>
                             <input 
                                type="text"
                                value={arrow.collateralEstimate || ''}
                                onChange={(e) => handleArrowDetailChange('collateralEstimate', e.target.value)}
                                disabled={readOnly}
                                placeholder="e.g. Low, High (Civilian Density)"
                                className={`w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.dangerFieldFocus} ${themeColors.dangerSoft}`}
                             />
                        </div>

                         {/* Radius Editor */}
                         <div>
                            <div className="flex justify-between mb-1">
                                <h3 className={`text-[9px] font-bold ${textMuted} uppercase tracking-wider flex items-center gap-2`}>
                                    <CircleDot className="w-3 h-3" /> Blast Radius
                                </h3>
                                <span className={`text-[10px] font-mono ${textMain}`}>{arrow.burstRadius ?? 0}m</span>
                            </div>
                            <input
                                type="range"
                                min="0"
                                max="5000"
                                step="10"
                                value={arrow.burstRadius ?? 0}
                                onChange={(e) => handleArrowRadiusChange(parseInt(e.target.value))}
                                disabled={readOnly}
                                className={`w-full h-1 rounded-lg appearance-none cursor-pointer ${themeColors.dangerSliderAccent} ${sliderBg}`}
                            />
                            <div className="flex gap-1 mt-1">
                                {[0, 50, 100, 500, 1000].map(val => (
                                    <button key={val} type="button" onClick={() => handleArrowRadiusChange(val)}
                                        disabled={readOnly}
                                        className={`px-1.5 py-0.5 text-[9px] rounded hover:bg-white/10 transition-colors ${readOnlyButtonClass} ${arrow.burstRadius === val ? themeColors.dangerSoft : 'bg-white/5 text-gray-400'}`}>
                                        {val}m
                                    </button>
                                ))}
                            </div>
                         </div>
                    </>
                )}
            </div>
         </div>
    );
    };

    const renderUnitStatusSelector = (unit: MapUnit) => {
        const statuses: { value: UnitStatus, label: string, icon: LucideIcon }[] = [
            { value: 'ACTIVE', label: 'Active', icon: Activity },
            { value: 'DAMAGED', label: 'Damaged', icon: AlertTriangle },
            { value: 'INCAPACITATED', label: 'Incapacitated', icon: Skull },
            { value: 'SURRENDERING', label: 'Surrendering', icon: Flag },
            { value: 'MEDICAL', label: 'Medical', icon: Plus },
        ];

        const getActiveColor = (s: UnitStatus) => {
            switch(s) {
                case 'ACTIVE': return themeColors.successSoft;
                case 'DAMAGED': return themeColors.warningSoft;
                case 'INCAPACITATED': return themeColors.dangerSoft;
                case 'SURRENDERING': return themeColors.infoSoft;
                case 'MEDICAL': return themeColors.primarySoft;
                default: return themeColors.infoSoft;
            }
        };

        const currentStatus = unit.status || 'ACTIVE';

        return (
            <div className={`mt-4 mb-2`}>
                <h3 className={`text-[11px] font-bold ${textMuted} uppercase tracking-widest mb-3 px-1`}>Operational Status</h3>
                <div className="grid grid-cols-2 gap-3">
                    {statuses.map(s => {
                         const isActive = currentStatus === s.value;
                         const activeClass = isActive ? getActiveColor(s.value) : `text-gray-500 border-transparent hover:text-gray-300 hover:bg-white/5`;
                         
                         return (
                            <button
                                key={s.value}
                                type="button"
                                onClick={() => handleUpdateUnitStatus(s.value)}
                                disabled={readOnly}
                                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-bold border transition-all duration-200 ${readOnly ? 'cursor-default opacity-60' : ''} ${activeClass}`}
                            >
                                <s.icon className={`w-4 h-4 ${isActive ? 'opacity-100' : 'opacity-60'}`} />
                                <span className={isActive ? 'opacity-100' : 'opacity-60'}>{s.label}</span>
                            </button>
                        );
                    })}
                </div>
            </div>
        );
    }

    const renderUnitRangeControl = (units: MapUnit[]) => {
        const sharedRange = getSharedUnitRange(units);
        const sharedPurpose = getSharedRangePurpose(units);
        const sliderValue = sharedRange ?? 0;
        const rangeLabel = sharedRange === null ? 'Mixed' : `${sharedRange}m`;
        const title = units.length > 1 ? 'Shared Range' : 'Range';
        const purposeLabel = sharedPurpose ? getUnitRangePurposeMeta(sharedPurpose).label : 'Mixed purpose';

        return (
            <div className={`rounded-xl p-4 space-y-3 ${bgCard}`}>
                <div className="flex items-center justify-between">
                    <h3 className={`text-xs font-bold ${textMuted} uppercase tracking-wider flex items-center gap-2`}>
                        <Crosshair className="w-3.5 h-3.5" />
                        {title}
                    </h3>
                    <span className={`text-[10px] font-mono ${textMain}`}>{rangeLabel}</span>
                </div>
                <div className="flex items-center gap-2">
                    <input
                        type="number"
                        min="0"
                        max={MAX_UNIT_RANGE_METERS}
                        step="50"
                        value={sharedRange ?? ''}
                        onChange={(event) => handleUnitRangeInputChange(event.target.value)}
                        disabled={readOnly}
                        placeholder="Mixed"
                        aria-label={title}
                        className={`h-8 w-24 rounded px-2 text-xs font-mono border ${inputBg} ${themeColors.primaryFieldFocus}`}
                    />
                    <span className={`text-[10px] font-bold uppercase ${textMuted}`}>meters</span>
                </div>
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <span className={`text-[10px] font-bold uppercase ${textMuted}`}>Purpose</span>
                        <span className={`text-[10px] font-medium ${textMain}`}>{purposeLabel}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label="Range Purpose">
                        {UNIT_RANGE_PURPOSES.map(purpose => {
                            const isActive = sharedPurpose === purpose.value;
                            return (
                                <button
                                    key={purpose.value}
                                    type="button"
                                    onClick={() => handleUpdateUnitRangePurpose(purpose.value)}
                                    disabled={readOnly}
                                    aria-pressed={isActive}
                                    aria-label={`Range purpose: ${purpose.label}`}
                                    title={purpose.description}
                                    className={`px-2 py-1.5 text-[10px] rounded border transition-colors ${readOnly ? 'cursor-default opacity-60' : ''} ${
                                        isActive
                                            ? themeColors.primarySoft
                                            : `bg-white/5 border-transparent ${textMuted} hover:bg-white/10`
                                    }`}
                                >
                                    {purpose.shortLabel}
                                </button>
                            );
                        })}
                    </div>
                </div>
                <input
                    type="range"
                    min="0"
                    max={MAX_UNIT_RANGE_METERS}
                    step="50"
                    value={sliderValue}
                    onChange={(event) => handleUpdateUnitRange(parseInt(event.target.value, 10))}
                    disabled={readOnly}
                    aria-label={`${title} slider`}
                    className={`w-full h-1 rounded-lg appearance-none cursor-pointer ${themeColors.primarySliderAccent} ${sliderBg}`}
                />
                <div className="flex gap-1 flex-wrap">
                    {UNIT_RANGE_PRESETS.map(value => (
                        <button
                            key={value}
                            type="button"
                            onClick={() => handleUpdateUnitRange(value)}
                            disabled={readOnly}
                            className={`px-1.5 py-0.5 text-[9px] rounded hover:bg-white/10 transition-colors ${readOnly ? 'cursor-default opacity-60' : ''} ${sharedRange === value ? themeColors.primarySoft : 'bg-white/5 text-gray-400'}`}
                        >
                            {value === 0 ? 'Off' : `${value}m`}
                        </button>
                    ))}
                </div>
            </div>
        );
    };

    return (
        <div className={`flex flex-col h-full ${bgMain}`}>
            {/* Grid Tab Header */}
            <div className="p-3 pb-0">
                <div className={`grid grid-cols-4 gap-1 p-1 rounded-lg mb-2 ${bgSecondary}`}>
                    {tabs.map((tab) => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={`py-2 rounded-md text-[9px] font-bold tracking-wider transition-all truncate px-1 ${
                                activeTab === tab 
                                    ? uiTheme === 'LIGHT' ? 'bg-white shadow text-slate-900' : 'bg-[#636366] text-white shadow-sm' 
                                    : uiTheme === 'LIGHT' ? 'text-slate-500 hover:text-slate-900 hover:bg-white/50' : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
                            }`}
                        >
                            {tab}
                        </button>
                    ))}
                </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-hidden relative">
                
                {/* TAB: MAP (Overview + Risks) */}
                {activeTab === 'OVERVIEW' && (
                    <div className="h-full p-4 overflow-y-auto custom-scrollbar space-y-6 animate-in fade-in duration-300">
                        {/* Active Legal Risks Section */}
                        {lintResults && lintResults.length > 0 && (
                            <div className={`rounded-xl p-4 border ${uiTheme === 'LIGHT' ? 'bg-slate-50 border-slate-200' : 'bg-[#2c2c2e] border-white/5'}`}>
                                <h3 className={`text-xs font-bold mb-3 uppercase tracking-wider flex items-center gap-2 ${uiTheme === 'LIGHT' ? 'text-slate-500' : 'text-gray-400'}`}>
                                    <ShieldAlert className="w-3.5 h-3.5" />
                                    IHL Searcher
                                </h3>
                                <div className="space-y-2">
                                    {lintResults.map((result, idx) => renderLintResultCard(result, `${result.id}-${idx}`))}
                                </div>
                            </div>
                        )}

                        {(buildingClassifications.length > 0 || scenarioBuildingImpacts.length > 0) && (() => {
                            const total = buildingClassifications.length;
                            const protectedCount = buildingClassifications.filter((b) => b.legalStatus.startsWith('PROTECTED') || b.legalStatus === 'CULTURAL_PROPERTY').length;
                            const civilianCount = buildingClassifications.filter((b) => b.legalStatus === 'CIVILIAN_OBJECT').length;
                            const militaryCount = buildingClassifications.filter((b) => b.legalStatus === 'MILITARY_OBJECTIVE').length;
                            const dualUseCount = buildingClassifications.filter((b) => b.legalStatus === 'DUAL_USE').length;
                            const unknownCount = buildingClassifications.filter((b) => b.legalStatus === 'UNKNOWN').length;
                            const atRisk = scenarioBuildingImpacts.length;
                            const highRisk = scenarioBuildingImpacts.filter((i) => i.riskLevel === 'HIGH').length;
                            const mediumRisk = scenarioBuildingImpacts.filter((i) => i.riskLevel === 'MEDIUM').length;

                            const segments = [
                                { key: 'protected', count: protectedCount, color: '#f59e0b', label: 'Protected' },
                                { key: 'civilian', count: civilianCount, color: '#3b82f6', label: 'Civilian' },
                                { key: 'dual', count: dualUseCount, color: '#a855f7', label: 'Dual-Use' },
                                { key: 'military', count: militaryCount, color: '#ef4444', label: 'Military' },
                                { key: 'unknown', count: unknownCount, color: '#6b7280', label: 'Unknown' },
                            ].filter((s) => s.count > 0);

                            const protectedPct = total > 0 ? Math.round((protectedCount / total) * 100) : 0;

                            return (
                                <div className={`rounded-xl p-4 border ${uiTheme === 'LIGHT' ? 'bg-slate-50 border-slate-200' : 'bg-[#2c2c2e] border-white/5'}`}>
                                    <div className="flex items-center justify-between mb-3">
                                        <h3 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${textMuted}`}>
                                            <Building2 className="w-3.5 h-3.5" />
                                            Building Status
                                        </h3>
                                        {total > 0 && (
                                            <span className="flex items-center gap-1">
                                                <span className={`text-[10px] font-mono ${textMuted}`}>{total} total</span>
                                                {renderMetricHelp('Classified buildings', BUILDING_STATUS_HELP.classified)}
                                            </span>
                                        )}
                                    </div>

                                    {total > 0 && (
                                        <>
                                            <div className="flex items-end justify-between gap-3 mb-3">
                                                <div className="flex items-baseline gap-2">
                                                    <div className={`text-3xl font-bold leading-none tracking-tight ${textMain}`}>{total}</div>
                                                    <div className={`text-[10px] uppercase tracking-wider ${textMuted}`}>classified</div>
                                                </div>
                                                {protectedCount > 0 && (
                                                    <div className="text-right">
                                                        <div className={`flex items-center justify-end gap-1 text-[10px] uppercase tracking-wider ${textMuted}`}>
                                                            <span>Protected</span>
                                                            {renderMetricHelp('Protected buildings', BUILDING_STATUS_HELP.protected)}
                                                        </div>
                                                        <div className={`text-sm font-bold ${themeColors.warningText}`}>
                                                            {protectedCount}
                                                            <span className={`text-[10px] font-mono font-normal ml-1 ${textMuted}`}>{protectedPct}%</span>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            {segments.length > 0 && (
                                                <>
                                                    <div className={`flex h-1.5 w-full overflow-hidden rounded-full mb-2.5 ${uiTheme === 'LIGHT' ? 'bg-slate-200' : 'bg-black/40'}`}>
                                                        {segments.map((seg) => (
                                                            <div
                                                                key={seg.key}
                                                                style={{ width: `${(seg.count / total) * 100}%`, backgroundColor: seg.color }}
                                                                title={`${seg.label}: ${seg.count}`}
                                                            />
                                                        ))}
                                                    </div>
                                                    <div className="flex flex-wrap gap-x-3 gap-y-1 mb-3">
                                                        {segments.map((seg) => (
                                                            <div key={seg.key} className="flex items-center gap-1.5">
                                                                <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: seg.color }} />
                                                                <span className={`text-[10px] ${textMuted}`}>
                                                                    {seg.label} <span className={`font-bold tabular-nums ${textMain}`}>{seg.count}</span>
                                                                </span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </>
                                            )}
                                        </>
                                    )}

                                    {atRisk > 0 ? (
                                        <div
                                            className={`rounded-lg p-3 border flex items-start gap-2.5 ${
                                                highRisk > 0
                                                    ? uiTheme === 'LIGHT' ? 'bg-red-50 border-red-200' : 'bg-red-950/30 border-red-500/30'
                                                    : uiTheme === 'LIGHT' ? 'bg-amber-50 border-amber-200' : 'bg-amber-950/30 border-amber-500/30'
                                            }`}
                                        >
                                            <AlertTriangle className={`w-4 h-4 mt-0.5 flex-shrink-0 ${highRisk > 0 ? themeColors.dangerText : themeColors.warningText}`} />
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <span className={`text-[11px] font-bold ${highRisk > 0 ? themeColors.dangerText : themeColors.warningText}`}>
                                                        {atRisk} {atRisk === 1 ? 'building' : 'buildings'} in strike areas
                                                    </span>
                                                    {renderMetricHelp('Buildings in strike areas', BUILDING_STATUS_HELP.strikeAreas)}
                                                </div>
                                                <div className={`text-[10px] mt-0.5 ${textMuted}`}>
                                                    {highRisk > 0 && `${highRisk} HIGH`}
                                                    {highRisk > 0 && mediumRisk > 0 && ' · '}
                                                    {mediumRisk > 0 && `${mediumRisk} MEDIUM`}
                                                    {(highRisk > 0 || mediumRisk > 0) && ' · '}
                                                    Review proportionality
                                                </div>
                                            </div>
                                        </div>
                                    ) : total > 0 && (
                                        <div className={`rounded-lg p-2.5 flex items-center gap-2 ${uiTheme === 'LIGHT' ? 'bg-emerald-50' : 'bg-emerald-950/20'}`}>
                                            <Check className={`w-3.5 h-3.5 flex-shrink-0 ${themeColors.successText}`} />
                                            <span className={`text-[11px] ${themeColors.successText}`}>No buildings in current strike areas</span>
                                            {renderMetricHelp('Buildings in strike areas', BUILDING_STATUS_HELP.strikeAreas)}
                                        </div>
                                    )}

                                    {scenarioBuildingImpacts.length > 0 && (
                                        <div className="mt-3 space-y-1.5">
                                            <div className={`flex items-center justify-between text-[10px] uppercase tracking-wider font-semibold ${textMuted}`}>
                                                <span>Top Impacts</span>
                                                {scenarioBuildingImpacts.length > 3 && (
                                                    <span className="font-mono normal-case tracking-normal">{Math.min(3, scenarioBuildingImpacts.length)} of {scenarioBuildingImpacts.length}</span>
                                                )}
                                            </div>
                                            {scenarioBuildingImpacts.slice(0, 3).map((impact) => renderBuildingImpactCard(impact, `map-${impact.arrowId}-${impact.buildingId}`))}
                                        </div>
                                    )}
                                </div>
                            );
                        })()}

                        <ForceDisposition
                            units={currentState.units}
                            factions={factions}
                            colorMode={colorMode}
                            mapTheme={mapTheme}
                            uiTheme={uiTheme}
                        />
                    </div>
                )}

                {/* TAB: SELECTION — standalone arrow editor */}
                {activeTab === 'SELECTION' && selectedBuildings.length === 0 && hasStandaloneArrowSelection && selectedArrow && (
                    <div className="h-full p-4 overflow-y-auto animate-in fade-in duration-300 space-y-4">
                        <div className={`relative rounded-2xl overflow-hidden p-5 shadow-lg border ${bgCard}`}>
                            <div className="flex items-center gap-4 mb-4">
                                <div className={`w-14 h-14 rounded-xl flex items-center justify-center text-2xl font-black shadow-inner ${themeColors.warningSoft}`}>
                                    <ArrowUpRight className="w-6 h-6" />
                                </div>
                                <div>
                                    <h2 className={`text-xl font-bold tracking-tight ${textMain}`}>Vector</h2>
                                    <p className={`text-xs font-mono uppercase tracking-widest ${textMuted}`}>Tactical Movement/Attack</p>
                                </div>
                            </div>
                        </div>

                        {renderArrowControls(selectedArrow)}
                    </div>
                )}

                {/* TAB: SELECTION — building editor */}
                {activeTab === 'SELECTION' && selectedBuildings.length > 0 && (
                    <div className="h-full p-4 overflow-y-auto animate-in fade-in duration-300">
                        {selectedBuilding
                            ? renderBuildingEditor(selectedBuilding)
                            : renderBulkBuildingEditor(selectedBuildings)}
                    </div>
                )}
                

                {/* TAB: SELECTION — unit editor / empty & mixed states */}
                {activeTab === 'SELECTION' && selectedBuildings.length === 0 && !(hasStandaloneArrowSelection && selectedArrow) && (
                    <div className="h-full p-4 overflow-y-auto animate-in fade-in duration-300">
                        {isMultiSelect ? (
                             <div className="space-y-4">
                                <div className={`relative rounded-2xl overflow-hidden p-5 shadow-lg border ${bgCard}`}>
                                    <div className="flex items-center gap-4 mb-4">
                                        <div className="w-14 h-14 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center text-2xl font-black shadow-inner">
                                            <Layers className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <h2 className={`text-xl font-bold tracking-tight ${textMain}`}>Formation</h2>
                                            <p className={`text-xs font-mono uppercase tracking-widest ${textMuted}`}>{selectedUnits.length} UNITS SELECTED</p>
                                        </div>
                                    </div>
                                    
                                    <div className="space-y-2 mt-4">
                                        {factions.map(f => (
                                            <div key={f.id} className={`flex justify-between items-center text-xs border-b pb-2 ${uiTheme === 'LIGHT' ? 'border-slate-200' : 'border-white/5'}`}>
                                                <div className="flex items-center gap-2 font-bold" style={{ color: getFactionColor(f.id, factions, colorMode, mapTheme as MapTheme) }}>
                                                    {f.label}
                                                </div>
                                                <span className={`font-mono ${textMain}`}>{selectedUnits.filter(u => u.faction === f.id).length}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {renderUnitRangeControl(selectedUnits)}
                                
                                {/* Capabilities for Multi-Select */}
                                <div className={`rounded-xl p-4 space-y-3 ${bgCard}`}>
                                    <div className="flex items-center justify-between">
                                        <h3 className={`text-xs font-bold ${textMuted} uppercase tracking-wider`}>Formation Capabilities</h3>
                                        {!readOnly && (
                                            <button
                                                onClick={() => setIsEditingCapabilities(!isEditingCapabilities)}
                                                className={`p-1.5 rounded transition-colors ${isEditingCapabilities ? themeColors.primarySoft : `text-gray-500 hover:${textMain} hover:bg-white/10`}`}
                                            >
                                                {isEditingCapabilities ? <Check className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                                            </button>
                                        )}
                                    </div>

                                    {!readOnly && isEditingCapabilities && (
                                        <div className="flex gap-1 mb-2 animate-in fade-in slide-in-from-top-1 duration-200">
                                            <input
                                                autoFocus
                                                type="text"
                                                placeholder="Add capability..."
                                                value={newCapability}
                                                onChange={e => setNewCapability(e.target.value)}
                                                onKeyDown={(e) => e.key === 'Enter' && handleAddCapability()}
                                                className={`flex-1 rounded px-2 py-1.5 text-xs border ${themeColors.primaryFieldFocus} ${inputBg}`}
                                            />
                                            <button
                                                onClick={handleAddCapability}
                                                className={`px-2 rounded text-white border ${themeColors.primaryStrong}`}
                                            >
                                                <Plus className="w-4 h-4" />
                                            </button>
                                        </div>
                                    )}

                                    <div className="flex flex-wrap gap-2">
                                        {getDisplayCapabilities().map(cap => (
                                            <div key={cap} className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] border ${uiTheme === 'LIGHT' ? 'bg-slate-100 border-slate-200 text-slate-700' : 'bg-gray-700/50 border-gray-600/50 text-gray-300'}`}>
                                                <span>{cap}</span>
                                                {!readOnly && isEditingCapabilities && (
                                                    <button onClick={() => handleRemoveCapability(cap)} className={`text-gray-500 transition-colors ${themeColors.dangerHoverText}`}>
                                                        <X className="w-3 h-3" />
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        ) : selectedUnits.length === 1 ? (
                            <div className="space-y-4">
                                {/* Single Unit Detail View */}
                                <div className={`relative rounded-2xl overflow-hidden p-5 shadow-lg ${bgCard}`}>
                                    <div className="flex items-center gap-4 mb-4">
                                        <div className={`w-14 h-14 rounded-xl flex items-center justify-center text-2xl font-black shadow-inner`} style={{ backgroundColor: getFactionColor(selectedUnits[0].faction, factions, colorMode, mapTheme as MapTheme) + '33', color: getFactionColor(selectedUnits[0].faction, factions, colorMode, mapTheme as MapTheme) }}>
                                            {selectedUnits[0].type.charAt(0)}
                                        </div>
                                        <div>
                                            <h2 className={`text-xl font-bold tracking-tight ${textMain}`}>
                                                {getUnitDef(selectedUnits[0].type, selectedUnits[0].faction)?.label || selectedUnits[0].type}
                                            </h2>
                                            <p className={`text-xs font-mono uppercase tracking-widest ${textMuted}`}>
                                                {factions.find(f => f.id === selectedUnits[0].faction)?.label || selectedUnits[0].faction}
                                            </p>
                                        </div>
                                    </div>
                                    
                                    <div className="grid grid-cols-2 gap-2 mt-2">
                                        <div className={`rounded p-2 ${uiTheme === 'LIGHT' ? 'bg-slate-100' : 'bg-black/20'}`}>
                                            <div className={`text-[10px] uppercase ${textMuted}`}>Grid</div>
                                            <div className={`text-xs font-mono ${textMain}`}>{selectedUnits[0].position.lat.toFixed(3)}, {selectedUnits[0].position.lng.toFixed(3)}</div>
                                        </div>
                                        <div className={`rounded p-2 ${uiTheme === 'LIGHT' ? 'bg-slate-100' : 'bg-black/20'}`}>
                                            <div className={`text-[10px] uppercase ${textMuted}`}>Status</div>
                                            <div className={`text-xs font-bold ${selectedUnits[0].status === 'INCAPACITATED' ? themeColors.dangerText : selectedUnits[0].status === 'DAMAGED' ? themeColors.warningText : themeColors.successText}`}>
                                                {selectedUnits[0].status || 'ACTIVE'}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {renderUnitRangeControl(selectedUnits)}

                                {/* Arrow Controls (If Linked Arrow Selected) */}
                                {selectedArrow && selectedArrow.sourceUnitId === selectedUnits[0].id && renderArrowControls(selectedArrow)}

                                {/* Status Selector */}
                                {renderUnitStatusSelector(selectedUnits[0])}

                                <div className={`rounded-xl p-4 space-y-3 ${bgCard}`}>
                                    <div className="flex items-center justify-between">
                                        <h3 className={`text-xs font-bold ${textMuted} uppercase tracking-wider`}>Capabilities</h3>
                                        {!readOnly && (
                                            <button
                                                onClick={() => setIsEditingCapabilities(!isEditingCapabilities)}
                                                className={`p-1.5 rounded transition-colors ${isEditingCapabilities ? themeColors.primarySoft : `text-gray-500 hover:${textMain} hover:bg-white/10`}`}
                                            >
                                                {isEditingCapabilities ? <Check className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                                            </button>
                                        )}
                                    </div>

                                    {!readOnly && isEditingCapabilities && (
                                        <div className="flex gap-1 mb-2 animate-in fade-in slide-in-from-top-1 duration-200">
                                            <input
                                                autoFocus
                                                type="text"
                                                placeholder="Add capability..."
                                                value={newCapability}
                                                onChange={e => setNewCapability(e.target.value)}
                                                onKeyDown={(e) => e.key === 'Enter' && handleAddCapability()}
                                                className={`flex-1 rounded px-2 py-1.5 text-xs border ${themeColors.primaryFieldFocus} ${inputBg}`}
                                            />
                                            <button
                                                onClick={handleAddCapability}
                                                className={`px-2 rounded text-white border ${themeColors.primaryStrong}`}
                                            >
                                                <Plus className="w-4 h-4" />
                                            </button>
                                        </div>
                                    )}

                                    <div className="flex flex-wrap gap-2">
                                        {getDisplayCapabilities().map(cap => (
                                            <div key={cap} className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] border ${uiTheme === 'LIGHT' ? 'bg-slate-100 border-slate-200 text-slate-700' : 'bg-gray-700/50 border-gray-600/50 text-gray-300'}`}>
                                                <span>{cap}</span>
                                                {!readOnly && isEditingCapabilities && (
                                                    <button onClick={() => handleRemoveCapability(cap)} className={`text-gray-500 transition-colors ${themeColors.dangerHoverText}`}>
                                                        <X className="w-3 h-3" />
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Unit Context */}
                                <div className="space-y-2">
                                    <EditableSection
                                        title="Unit Context"
                                        icon={StickyNote}
                                        value={selectedUnits[0].context || getUnitDef(selectedUnits[0].type, selectedUnits[0].faction)?.context || ''}
                                        onSave={(val) => handleUpdateUnitContext(val)}
                                        placeholder="Add unit-specific context override..."
                                        minHeight="min-h-[120px]"
                                        uiTheme={uiTheme}
                                        readOnly={readOnly}
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className={`h-full flex flex-col items-center justify-center p-6 text-center ${textMuted}`}>
                                <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-4 ${uiTheme === 'LIGHT' ? 'bg-slate-100' : 'bg-[#2a2a2e]'}`}>
                                    <Crosshair className="w-8 h-8 opacity-50" />
                                </div>
                                <h3 className={`font-medium mb-1 ${textMain}`}>{getUnitEmptyState().title}</h3>
                                <p className="text-xs max-w-[220px]">{getUnitEmptyState().description}</p>
                            </div>
                        )}
                    </div>
                )}

                {/* TAB: MISSION (Strategic / Operational / Tactical intel) */}
                {activeTab === 'MISSION' && (
                    <div className="h-full p-4 overflow-y-auto custom-scrollbar space-y-5 animate-in fade-in duration-300">
                        <div className="space-y-1.5">
                            <p className={`text-[10px] uppercase tracking-wider ${textMuted}`}>Strategic — high-level campaign intent</p>
                            <EditableSection
                                title="Strategic Notes"
                                icon={FileText}
                                value={currentState.notes}
                                onSave={onUpdateNotes}
                                placeholder="Define strategic objectives and high-level mission parameters here."
                                minHeight="min-h-[160px]"
                                uiTheme={uiTheme}
                                readOnly={readOnly}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <p className={`text-[10px] uppercase tracking-wider ${textMuted}`}>Operational — objectives for the current phase</p>
                            <EditableSection
                                title="Phase Orders"
                                icon={ClipboardList}
                                value={currentState.operationalNotes || ''}
                                onSave={onUpdateOperationalNotes}
                                placeholder="Define specific objectives for this phase..."
                                colorClass="blue"
                                minHeight="min-h-[160px]"
                                uiTheme={uiTheme}
                                readOnly={readOnly}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <p className={`text-[10px] uppercase tracking-wider ${textMuted}`}>Tactical — engagement constraints</p>
                            <EditableSection
                                title="Rules of Engagement"
                                icon={ShieldAlert}
                                value={currentState.roe || ''}
                                onSave={onUpdateROE}
                                placeholder="Define Rules of Engagement..."
                                colorClass="red"
                                minHeight="min-h-[160px]"
                                uiTheme={uiTheme}
                                readOnly={readOnly}
                            />
                        </div>

                         <div className="flex-none">
                            <div className="flex items-center justify-between mb-2">
                                <h3 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${textMuted}`}>
                                    <Book className="w-3 h-3" />
                                    Mission Binder
                                </h3>
                                {!readOnly && (
                                    <>
                                        <button
                                            onClick={() => fileInputRef.current?.click()}
                                            className={`p-1 rounded hover:bg-white/10 ${textMuted} ${themeColors.primaryHoverText} transition-colors`}
                                            title="Upload ROE Document"
                                        >
                                            <Upload className="w-3.5 h-3.5" />
                                        </button>
                                        <input
                                            type="file"
                                            ref={fileInputRef}
                                            className="hidden"
                                            onChange={handleBinderUpload}
                                            accept=".pdf,.txt,.md,.doc,.docx"
                                            multiple
                                        />
                                    </>
                                )}
                            </div>

                            <div className={`rounded-lg border ${bgCard} min-h-[80px] p-2`}>
                                {currentState.missionBinder && currentState.missionBinder.length > 0 ? (
                                    <div className="space-y-1">
                                        {currentState.missionBinder.map((doc, idx) => (
                                            <div key={idx} className={`flex items-center justify-between p-1.5 rounded border text-[10px] ${uiTheme === 'LIGHT' ? 'bg-white border-gray-200' : 'bg-black/30 border-white/5'}`}>
                                                <div className="flex items-center gap-2 overflow-hidden">
                                                    <FileText className={`w-3 h-3 shrink-0 ${themeColors.primaryText}`} />
                                                    <span className={`truncate max-w-[150px] ${textMain}`} title={doc.name}>{doc.name}</span>
                                                </div>
                                                {!readOnly && (
                                                    <button onClick={() => handleRemoveBinderDoc(idx)} className={`text-gray-500 ${themeColors.dangerHoverText}`}>
                                                        <Trash2 className="w-3 h-3" />
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="h-full flex flex-col items-center justify-center text-center p-2 opacity-50">
                                        <Book className="w-5 h-5 mb-1" />
                                        <span className="text-[10px] font-medium">No documents attached.</span>
                                        {!readOnly && <span className="text-[9px]">Upload ROE cards or manuals for AI citation.</span>}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* TAB: ENVIRONMENT (Environmental Control Station) */}
                {activeTab === 'ENVIRONMENT' && (
                    <div className="h-full p-4 space-y-4 overflow-y-auto custom-scrollbar animate-in fade-in duration-300">
                        
                        {/* Header with Edit Toggle */}
                        <div className="flex items-center justify-between mb-2">
                            <h3 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${textMuted}`}>
                                <Globe className="w-3.5 h-3.5" /> Battlefield Environment
                            </h3>
                            {!readOnly && (
                                !isEditingBattlefield ? (
                                    <button
                                        onClick={() => setIsEditingBattlefield(true)}
                                        className={`p-1.5 rounded transition-colors text-gray-500 ${themeColors.primaryHoverText} hover:bg-white/10`}
                                        title="Edit Environment"
                                    >
                                        <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                ) : (
                                    <button
                                        onClick={() => setIsEditingBattlefield(false)}
                                        className={`p-1.5 rounded transition-colors ${themeColors.successText} ${themeColors.successSoft}`}
                                        title="Done"
                                    >
                                        <Check className="w-3.5 h-3.5" />
                                    </button>
                                )
                            )}
                        </div>

                        {!readOnly && isEditingBattlefield ? (
                            <div className="space-y-4 animate-in fade-in slide-in-from-right-2 duration-300">
                                {/* 1. Time & Light */}
                                <div className={`rounded-xl p-4 border ${bgCard}`}>
                                    <div className="flex items-center justify-between mb-3">
                                        <h3 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${textMuted}`}>
                                            {isNight() ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                                            Operations Time
                                        </h3>
                                        <div className={`text-xs font-mono font-bold ${isNight() ? themeColors.primaryText : themeColors.warningText}`}>
                                            {getFormattedTime()}
                                        </div>
                                    </div>
                                    <div className="mb-3 flex items-center gap-2">
                                        <label htmlFor="operations-time-input" className={`text-[9px] uppercase font-bold ${textMuted}`}>
                                            Time
                                        </label>
                                        <input
                                            id="operations-time-input"
                                            type="time"
                                            aria-label="Operations time"
                                            value={getTimeInputValue()}
                                            onChange={handleTimeInputChange}
                                            className={`h-8 w-28 rounded px-2 text-xs font-mono border ${inputBg} ${themeColors.primaryFieldFocus}`}
                                            style={{ colorScheme: uiTheme === 'LIGHT' ? 'light' : 'dark' }}
                                        />
                                    </div>
                                    <input 
                                        type="range" 
                                        aria-label="Operations hour"
                                        min="0" 
                                        max="23" 
                                        step="1"
                                        value={parseEnvironmentTimeParts(environment.time).hours}
                                        onChange={handleTimeSliderChange}
                                        className={`w-full h-1.5 rounded-lg appearance-none cursor-pointer ${sliderBg} ${isNight() ? themeColors.primarySliderAccent : themeColors.dangerSliderAccent}`}
                                    />
                                    {isNight() && (
                                        <div className={`mt-2 text-[10px] flex items-center gap-1.5 p-2 rounded border ${themeColors.primarySoft}`}>
                                            <Eye className="w-3 h-3" /> Low Light Conditions: Thermal/NVG PID Required
                                        </div>
                                    )}
                                </div>

                                {/* 2. Atmospherics */}
                                <div className={`rounded-xl p-4 border ${bgCard}`}>
                                    <h3 className={`text-xs font-bold mb-3 uppercase tracking-wider flex items-center gap-2 ${textMuted}`}>
                                        <CloudRain className="w-3.5 h-3.5" />
                                        Atmospherics
                                    </h3>
                                    <div className="grid grid-cols-2 gap-4">
                                        {/* Wind */}
                                        <div>
                                            <label className={`text-[9px] uppercase font-bold block mb-1 ${textMuted}`}>Wind Speed (km/h)</label>
                                            <div className="flex items-center gap-2">
                                                <Wind className="w-3 h-3 text-gray-500" />
                                                <input
                                                    type="number"
                                                    value={environment.windSpeed}
                                                    onChange={(e) => handleEnvironmentNumberChange('windSpeed', e.target.value)}
                                                    className={`w-full rounded px-2 py-1 text-xs border ${inputBg} ${themeColors.primaryFieldFocus}`}
                                                />
                                            </div>
                                            <div className="flex gap-1 mt-1 flex-wrap">
                                                {[{ val: 0, label: 'Calm' }, { val: 10, label: 'Light' }, { val: 25, label: 'Moderate' }, { val: 40, label: 'Strong' }].map(({ val, label }) => (
                                                    <button key={val} onClick={() => updateEnvironment({ windSpeed: val })}
                                                        className={`px-1 py-0.5 text-[8px] rounded hover:bg-white/10 transition-colors ${environment.windSpeed === val ? themeColors.primarySoft : 'bg-white/5 text-gray-400'}`}>
                                                        {label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                        {/* Visibility */}
                                        <div>
                                            <label className={`text-[9px] uppercase font-bold block mb-1 ${textMuted}`}>Visibility (m)</label>
                                            <div className="flex items-center gap-2">
                                                <Eye className="w-3 h-3 text-gray-500" />
                                                <input
                                                    type="number"
                                                    step="100"
                                                    value={environment.visibility}
                                                    onChange={(e) => handleEnvironmentNumberChange('visibility', e.target.value)}
                                                    className={`w-full rounded px-2 py-1 text-xs border ${inputBg} ${themeColors.primaryFieldFocus}`}
                                                />
                                            </div>
                                            <div className="flex gap-1 mt-1 flex-wrap">
                                                {[{ val: 10000, label: 'Clear' }, { val: 5000, label: 'Hazy' }, { val: 1000, label: 'Fog' }, { val: 100, label: 'Dense' }].map(({ val, label }) => (
                                                    <button key={val} onClick={() => updateEnvironment({ visibility: val })}
                                                        className={`px-1 py-0.5 text-[8px] rounded hover:bg-white/10 transition-colors ${environment.visibility === val ? themeColors.primarySoft : 'bg-white/5 text-gray-400'}`}>
                                                        {label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                    {/* Weather */}
                                    <div className="col-span-2 mt-3">
                                        <label className={`text-[9px] uppercase font-bold block mb-1 ${textMuted}`}>Weather</label>
                                        <div className="flex gap-1 flex-wrap">
                                            {[
                                                { val: 'CLEAR', label: 'Clear', icon: Sun },
                                                { val: 'CLOUDY', label: 'Cloudy', icon: Cloud },
                                                { val: 'RAIN', label: 'Rain', icon: CloudRain },
                                                { val: 'FOG', label: 'Fog', icon: CloudFog },
                                                { val: 'SANDSTORM', label: 'Sand', icon: Wind },
                                                { val: 'SNOW', label: 'Snow', icon: Snowflake },
                                            ].map(({ val, label, icon: Icon }) => (
                                                <button
                                                    key={val}
                                                    onClick={() => updateEnvironment({ weather: val as EnvironmentState['weather'] })}
                                                    className={`flex items-center gap-1 px-2 py-1 text-[9px] rounded hover:bg-white/10 transition-colors ${
                                                        environment.weather === val
                                                            ? `${themeColors.primarySoft} border`
                                                            : 'bg-white/5 text-gray-400 border border-transparent'
                                                    }`}
                                                >
                                                    <Icon className="w-3 h-3" />
                                                    {label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                {/* 3. Human Geography */}
                                <div className={`rounded-xl p-4 border ${bgCard}`}>
                                    <h3 className={`text-xs font-bold mb-3 uppercase tracking-wider flex items-center gap-2 ${textMuted}`}>
                                        <Users className="w-3.5 h-3.5" />
                                        Human Geography
                                    </h3>
                                    <div className="space-y-3">
                                        <div>
                                            <label className={`text-[9px] uppercase font-bold block mb-1 ${textMuted}`}>Pattern of Life</label>
                                            <select
                                                value={environment.civilianPattern}
                                                onChange={(e) => updateEnvironment({ civilianPattern: e.target.value as EnvironmentState['civilianPattern'] })}
                                                className={`w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.primaryFieldFocusTight} appearance-none cursor-pointer`}
                                                style={{ colorScheme: uiTheme === 'LIGHT' ? 'light' : 'dark' }}
                                            >
                                                <option value="NORMAL">Normal Routine</option>
                                                <option value="MARKET_DAY">Market Day (Dense Crowds)</option>
                                                <option value="RELIGIOUS_GATHERING">Religious Gathering</option>
                                                <option value="CURFEW">Night Curfew</option>
                                                <option value="EVACUATION">Civilian Evacuation</option>
                                                <option value="PANIC">Active Panic / Fleeing</option>
                                            </select>
                                        </div>
                                        
                                        <div>
                                            <label className={`text-[9px] uppercase font-bold block mb-1 ${textMuted}`}>Population Density</label>
                                            <select
                                                value={environment.civilianDensity}
                                                onChange={(e) => updateEnvironment({ civilianDensity: e.target.value as EnvironmentState['civilianDensity'] })}
                                                className={`w-full rounded px-2 py-1.5 text-xs border ${inputBg} ${themeColors.primaryFieldFocusTight} appearance-none cursor-pointer`}
                                                style={{ colorScheme: uiTheme === 'LIGHT' ? 'light' : 'dark' }}
                                            >
                                                <option value="SPARSE">Sparse / Rural</option>
                                                <option value="MODERATE">Moderate / Suburban</option>
                                                <option value="DENSE">Dense / Urban Core</option>
                                                <option value="EXTREME">Extreme / Event</option>
                                            </select>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-4 animate-in fade-in duration-300">
                                {/* Time Readout */}
                                <div className={`rounded-xl p-4 border ${bgCard} flex items-center justify-between shadow-sm`}>
                                    <div className="flex items-center gap-3">
                                        <div className={`p-2 rounded-lg ${isNight() ? themeColors.primarySoft : themeColors.warningSoft}`}>
                                            {isNight() ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
                                        </div>
                                        <div>
                                            <div className={`text-xs font-bold uppercase ${textMain}`}>Current Time</div>
                                            <div className={`text-sm font-mono ${textMuted}`}>{getFormattedTime()}</div>
                                        </div>
                                    </div>
                                    {isNight() && <div className={`text-[10px] px-2 py-1 rounded border font-medium ${themeColors.primarySoft}`}>NVGs Required</div>}
                                </div>

                                {/* Atmospherics Readout */}
                                <div className={`rounded-xl p-4 border ${bgCard} space-y-3 shadow-sm`}>
                                    <div className="flex items-center gap-2 mb-2 pb-2 border-b border-white/5">
                                        <CloudRain className="w-4 h-4 text-gray-500" />
                                        <span className={`text-xs font-bold uppercase ${textMain}`}>Atmospherics</span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-4">
                                        <div>
                                            <div className={`text-[9px] uppercase font-bold ${textMuted} mb-1`}>Wind Speed</div>
                                            <div className={`text-sm font-mono ${textMain}`}>{environment.windSpeed} km/h</div>
                                        </div>
                                        <div>
                                            <div className={`text-[9px] uppercase font-bold ${textMuted} mb-1`}>Visibility</div>
                                            <div className={`text-sm font-mono ${textMain}`}>{environment.visibility} m</div>
                                        </div>
                                        <div>
                                            <div className={`text-[9px] uppercase font-bold ${textMuted} mb-1`}>Weather</div>
                                            <div className={`text-sm font-mono ${textMain} flex items-center gap-1`}>
                                                {environment.weather === 'CLEAR' && <Sun className={`w-3.5 h-3.5 ${themeColors.warningText}`} />}
                                                {environment.weather === 'CLOUDY' && <Cloud className="w-3.5 h-3.5 text-gray-400" />}
                                                {environment.weather === 'RAIN' && <CloudRain className={`w-3.5 h-3.5 ${themeColors.primaryText}`} />}
                                                {environment.weather === 'FOG' && <CloudFog className="w-3.5 h-3.5 text-gray-400" />}
                                                {environment.weather === 'SANDSTORM' && <Wind className={`w-3.5 h-3.5 ${themeColors.warningText}`} />}
                                                {environment.weather === 'SNOW' && <Snowflake className={`w-3.5 h-3.5 ${themeColors.infoText}`} />}
                                                <span>{environment.weather}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Human Geography Readout */}
                                <div className={`rounded-xl p-4 border ${bgCard} space-y-3 shadow-sm`}>
                                    <div className="flex items-center gap-2 mb-2 pb-2 border-b border-white/5">
                                        <Users className="w-4 h-4 text-gray-500" />
                                        <span className={`text-xs font-bold uppercase ${textMain}`}>Human Geography</span>
                                    </div>
                                    <div className="space-y-3">
                                        <div className="flex justify-between items-center">
                                            <span className={`text-[10px] uppercase font-bold ${textMuted}`}>Pattern of Life</span>
                                            <span className={`text-xs font-bold px-2 py-1 rounded bg-white/5 ${textMain}`}>{environment.civilianPattern.replace(/_/g, ' ')}</span>
                                        </div>
                                        <div className="flex justify-between items-center">
                                            <span className={`text-[10px] uppercase font-bold ${textMuted}`}>Pop. Density</span>
                                            <span className={`text-xs font-bold px-2 py-1 rounded bg-white/5 ${textMain}`}>{environment.civilianDensity}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                    </div>
                )}

            </div>
        </div>
    );
};

export default React.memo(InfoPanel);
