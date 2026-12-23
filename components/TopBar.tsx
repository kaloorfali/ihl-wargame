import React, { useEffect, useRef, useState } from 'react';
import {
    AlertTriangle,
    BookOpen,
    Check,
    ChevronDown,
    Cloud,
    CloudOff,
    Download,
    FilePlus,
    FolderOpen,
    ImagePlus,
    Loader,
    LogIn,
    LogOut,
    Map as MapIcon,
    MonitorPlay,
    Moon,
    Mountain,
    Redo2,
    Satellite,
    Search,
    Settings,
    Shield,
    Square,
    Sun,
    Trash2,
    Undo2,
    Upload,
    User,
    X,
    type LucideIcon,
} from 'lucide-react';
import { AddMapImageOptions, ColorMode, MapTheme, Slide, UiTheme, ViewMode } from '../types';
import type { MapEngineId } from '../services/map/contracts';
import { useAuth } from '../contexts/AuthContext';
import { IMAGE_FILE_ACCEPT, readImageFileAsDataUrl } from '../utils/fileUtils';
import { safeAlert, safeWindow } from '../utils/browserGuards';
import { getThemeColors } from '../utils/themeColors';
import { getBaseLayersForEngine } from '../utils/mapEngineLayers';
import { MOBILE_BREAKPOINT } from '../utils/panelVisibility';
import ToolbarSettings from './toolbar/ToolbarSettings';

type TopBarDisplaySettingsProps = Omit<
    React.ComponentPropsWithoutRef<typeof ToolbarSettings>,
    'isExpanded' | 'onToggleExpanded' | 'showSectionToggle' | 'className' | 'contentClassName' | 'uiTheme' | 'colorMode'
>;

type MenuKey = 'FILE' | 'MAP' | 'DISPLAY' | 'USER';
type FocusTarget = 'first' | 'last';

interface TopBarProps {
    scenarioName: string;
    onRename: (name: string) => void;
    onNew: () => void;
    onExport: () => void;
    onImport: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onOpenSettings: () => void;
    onAddImage?: (imageUrl: string, options?: AddMapImageOptions) => void;
    uiTheme: UiTheme;
    colorMode: ColorMode;
    viewMode: ViewMode;
    onSetViewMode: (mode: ViewMode) => void;
    isSearching?: boolean;
    isLinting?: boolean;
    mapEngine: MapEngineId;
    onSetMapEngine: (engine: MapEngineId) => void;
    mapTheme?: MapTheme;
    onSetMapTheme?: (theme: MapTheme) => void;
    showMapLabels?: boolean;
    onSetShowMapLabels?: (show: boolean) => void;
    mapGlobeEnabled?: boolean;
    onSetMapGlobeEnabled?: (enabled: boolean) => void;
    mapSkyEnabled?: boolean;
    onSetMapSkyEnabled?: (enabled: boolean) => void;
    onOpenDrills?: () => void;
    onOpenLogin?: () => void;
    onOpenCloudSaves?: () => void;
    onOpenProfile?: () => void;
    onStartPresentation?: () => void;
    isPresenting?: boolean;
    isWaiting?: boolean;
    isAudienceView?: boolean;
    viewerName?: string;
    currentSlide?: Slide;
    onResetMap?: () => void;
    onUndo?: () => void;
    onRedo?: () => void;
    canUndo?: boolean;
    canRedo?: boolean;
    saveStatus?: 'idle' | 'saving' | 'saved' | 'error';
    lastSavedAt?: Date | null;
    activeProjectName?: string | null;
    autosaveEnabled?: boolean;
    hasUnsavedCloudChanges?: boolean;
    canOpenSettings?: boolean;
    displaySettingsProps: TopBarDisplaySettingsProps;
}

type MenuAction = {
    key: string;
    icon: LucideIcon;
    label: string;
    onSelect: () => void;
    isActive?: boolean;
    activeIndicator?: 'dot' | 'check';
    disabled?: boolean;
    loading?: boolean;
    badge?: string;
    title?: string;
};

const mapEngineOptions: Array<{ id: MapEngineId; label: string; experimental?: boolean }> = [
    { id: 'maplibre-3d', label: '3D' },
    { id: 'maplibre', label: '2D' },
    { id: 'blank', label: 'Blank Canvas' },
];

const mapThemeOptions: Array<{
    id: MapTheme;
    label: string;
    compactLabel: string;
    icon: LucideIcon;
}> = [
    { id: 'DARK', label: 'Dark Mode', compactLabel: 'Dark', icon: Moon },
    { id: 'LIGHT', label: 'Light Mode', compactLabel: 'Light', icon: Sun },
    { id: 'OSM', label: 'OSM', compactLabel: 'OSM', icon: MapIcon },
    { id: 'GRAY', label: 'Gray Basemap', compactLabel: 'Gray', icon: Square },
    { id: 'OPEN_TOPO', label: 'Open Topo Map', compactLabel: 'Topo', icon: Mountain },
    { id: 'SATELLITE', label: 'ESRI World Imagery', compactLabel: 'Imagery', icon: Satellite },
    { id: 'TERRAIN', label: 'Terrain Map', compactLabel: 'Terrain', icon: Mountain },
    { id: 'POSITRON', label: 'Positron', compactLabel: 'Positron', icon: MapIcon },
    { id: 'BRIGHT', label: 'Bright', compactLabel: 'Bright', icon: Sun },
    { id: 'LIBERTY', label: 'Liberty', compactLabel: 'Liberty', icon: MapIcon },
];

function createEmptyMenuItemRefs(): Record<MenuKey, HTMLButtonElement[]> {
    return {
        FILE: [],
        MAP: [],
        DISPLAY: [],
        USER: [],
    };
}

const TopBar: React.FC<TopBarProps> = ({
    scenarioName,
    onRename,
    onNew,
    onExport,
    onImport,
    onOpenSettings,
    onAddImage,
    uiTheme,
    colorMode,
    viewMode,
    onSetViewMode,
    isSearching = false,
    mapEngine,
    onSetMapEngine,
    mapTheme = 'DARK',
    onSetMapTheme,
    showMapLabels = true,
    onSetShowMapLabels,
    onOpenLogin,
    onOpenCloudSaves,
    onOpenProfile,
    onStartPresentation,
    isPresenting = false,
    isWaiting = false,
    isAudienceView = false,
    viewerName,
    currentSlide,
    onResetMap,
    onOpenDrills,
    onUndo,
    onRedo,
    canUndo = false,
    canRedo = false,
    saveStatus = 'idle',
    lastSavedAt = null,
    activeProjectName = null,
    autosaveEnabled = false,
    hasUnsavedCloudChanges = false,
    canOpenSettings = true,
    displaySettingsProps,
}) => {
    const { user, profile, signOut, loading: authLoading, isConfigured: hasAccounts } = useAuth();
    const themeColors = getThemeColors(uiTheme, colorMode);
    const [activeMenu, setActiveMenu] = useState<MenuKey | null>(null);
    const [isEditingName, setIsEditingName] = useState(false);
    const [tempName, setTempName] = useState(scenarioName);
    const [showResetConfirm, setShowResetConfirm] = useState(false);
    const [compactMenuOpen, setCompactMenuOpen] = useState(false);
    const [isCompactTopBar, setIsCompactTopBar] = useState(() => safeWindow.innerWidth < MOBILE_BREAKPOINT);
    const [pendingMenuFocus, setPendingMenuFocus] = useState<{ menu: MenuKey; target: FocusTarget } | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const mapInputRef = useRef<HTMLInputElement>(null);
    const pictureInputRef = useRef<HTMLInputElement>(null);
    const nameInputRef = useRef<HTMLInputElement>(null);
    const cancelResetButtonRef = useRef<HTMLButtonElement>(null);
    const compactMenuCloseButtonRef = useRef<HTMLButtonElement>(null);
    const displayMenuRef = useRef<HTMLDivElement>(null);
    const triggerRefs = useRef<Record<MenuKey, HTMLButtonElement | null>>({
        FILE: null,
        MAP: null,
        DISPLAY: null,
        USER: null,
    });
    const menuItemRefs = useRef<Record<MenuKey, HTMLButtonElement[]>>(createEmptyMenuItemRefs());
    const lastDialogTriggerRef = useRef<HTMLElement | null>(null);
    const activeMenuRef = useRef<MenuKey | null>(null);

    useEffect(() => {
        activeMenuRef.current = activeMenu;
        if (!activeMenu) {
            menuItemRefs.current = createEmptyMenuItemRefs();
        }
    }, [activeMenu]);

    useEffect(() => {
        setTempName(scenarioName);
    }, [scenarioName]);

    useEffect(() => {
        if (isEditingName && nameInputRef.current) {
            nameInputRef.current.focus();
            nameInputRef.current.select();
        }
    }, [isEditingName]);

    useEffect(() => {
        if (!pendingMenuFocus || pendingMenuFocus.menu !== activeMenu) {
            return;
        }

        if (pendingMenuFocus.menu === 'DISPLAY') {
            const focusableElements = displayMenuRef.current
                ? Array.from(displayMenuRef.current.querySelectorAll<HTMLElement>(
                    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
                ))
                : [];

            if (!focusableElements.length) {
                return;
            }

            const targetIndex = pendingMenuFocus.target === 'first' ? 0 : focusableElements.length - 1;
            focusableElements[targetIndex]?.focus();
            setPendingMenuFocus(null);
            return;
        }

        const items = menuItemRefs.current[pendingMenuFocus.menu].filter(Boolean);
        if (!items.length) {
            return;
        }

        const targetIndex = pendingMenuFocus.target === 'first' ? 0 : items.length - 1;
        items[targetIndex]?.focus();
        setPendingMenuFocus(null);
    }, [activeMenu, pendingMenuFocus]);

    useEffect(() => {
        if (!showResetConfirm) {
            return;
        }

        const frame = window.requestAnimationFrame(() => {
            cancelResetButtonRef.current?.focus();
        });

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                setShowResetConfirm(false);
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            window.cancelAnimationFrame(frame);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [showResetConfirm]);

    useEffect(() => {
        if (showResetConfirm || !lastDialogTriggerRef.current) {
            return;
        }

        const trigger = lastDialogTriggerRef.current;
        const frame = window.requestAnimationFrame(() => {
            trigger.focus();
            lastDialogTriggerRef.current = null;
        });

        return () => window.cancelAnimationFrame(frame);
    }, [showResetConfirm]);

    useEffect(() => {
        const updateTopBarLayout = () => {
            const nextIsCompact = window.innerWidth < MOBILE_BREAKPOINT;
            setIsCompactTopBar(nextIsCompact);

            if (!nextIsCompact) {
                setCompactMenuOpen(false);
                return;
            }

            setActiveMenu(null);
        };

        updateTopBarLayout();
        window.addEventListener('resize', updateTopBarLayout);
        window.addEventListener('orientationchange', updateTopBarLayout);
        return () => {
            window.removeEventListener('resize', updateTopBarLayout);
            window.removeEventListener('orientationchange', updateTopBarLayout);
        };
    }, []);

    useEffect(() => {
        if (!compactMenuOpen) {
            return;
        }

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const frame = window.requestAnimationFrame(() => {
            compactMenuCloseButtonRef.current?.focus();
        });

        return () => {
            document.body.style.overflow = previousOverflow;
            window.cancelAnimationFrame(frame);
        };
    }, [compactMenuOpen]);

    useEffect(() => {
        const handlePointerDown = (event: MouseEvent) => {
            const target = event.target as Element | null;
            if (!target) {
                return;
            }

            if (activeMenu && !target.closest('.top-bar-menu')) {
                setActiveMenu(null);
            }

            if (compactMenuOpen && !target.closest('.top-bar-compact-menu')) {
                setCompactMenuOpen(false);
            }
        };

        const handleFocusIn = (event: FocusEvent) => {
            const target = event.target as Element | null;
            if (!target) {
                return;
            }

            if (activeMenu && !target.closest('.top-bar-menu')) {
                setActiveMenu(null);
            }

            if (compactMenuOpen && !target.closest('.top-bar-compact-menu')) {
                setCompactMenuOpen(false);
            }
        };

        document.addEventListener('mousedown', handlePointerDown);
        document.addEventListener('focusin', handleFocusIn);
        return () => {
            document.removeEventListener('mousedown', handlePointerDown);
            document.removeEventListener('focusin', handleFocusIn);
        };
    }, [activeMenu, compactMenuOpen]);

    const closeDesktopMenu = (restoreFocus = false) => {
        const currentMenu = activeMenuRef.current;
        setActiveMenu(null);

        if (restoreFocus && currentMenu) {
            window.requestAnimationFrame(() => {
                triggerRefs.current[currentMenu]?.focus();
            });
        }
    };

    const closeTransientUi = () => {
        closeDesktopMenu(false);
        setCompactMenuOpen(false);
    };

    const runDesktopAction = (action: () => void) => {
        closeDesktopMenu(false);
        action();
    };

    const runCompactAction = (action: () => void) => {
        closeTransientUi();
        action();
    };

    const openMenu = (menu: MenuKey, target: FocusTarget = 'first') => {
        setCompactMenuOpen(false);
        setActiveMenu(menu);
        setPendingMenuFocus({ menu, target });
    };

    const toggleMenu = (menu: MenuKey) => {
        if (activeMenuRef.current === menu) {
            closeDesktopMenu(false);
            return;
        }

        openMenu(menu, 'first');
    };

    const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, menu: MenuKey) => {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            openMenu(menu, 'first');
            return;
        }

        if (event.key === 'ArrowUp') {
            event.preventDefault();
            openMenu(menu, 'last');
            return;
        }

        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (activeMenuRef.current === menu) {
                closeDesktopMenu(true);
            } else {
                openMenu(menu, 'first');
            }
            return;
        }

        if (event.key === 'Escape') {
            event.preventDefault();
            closeDesktopMenu(true);
        }
    };

    const handleMenuItemKeyDown = (
        event: React.KeyboardEvent<HTMLButtonElement>,
        menu: MenuKey,
        currentIndex: number
    ) => {
        const items = menuItemRefs.current[menu].filter(Boolean);
        if (!items.length) {
            return;
        }

        if (event.key === 'ArrowDown') {
            event.preventDefault();
            items[(currentIndex + 1) % items.length]?.focus();
            return;
        }

        if (event.key === 'ArrowUp') {
            event.preventDefault();
            items[(currentIndex - 1 + items.length) % items.length]?.focus();
            return;
        }

        if (event.key === 'Home') {
            event.preventDefault();
            items[0]?.focus();
            return;
        }

        if (event.key === 'End') {
            event.preventDefault();
            items[items.length - 1]?.focus();
            return;
        }

        if (event.key === 'Escape') {
            event.preventDefault();
            closeDesktopMenu(true);
            return;
        }

        if (event.key === 'Tab') {
            closeDesktopMenu(false);
        }
    };

    const handleNameSubmit = () => {
        if (tempName.trim()) {
            onRename(tempName.substring(0, 22));
        } else {
            setTempName(scenarioName);
        }

        setIsEditingName(false);
    };

    const handleNameCancel = () => {
        setTempName(scenarioName);
        setIsEditingName(false);
    };

    const handleNameChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        if (event.target.value.length <= 22) {
            setTempName(event.target.value);
        }
    };

    const handleImportClick = () => {
        closeTransientUi();
        fileInputRef.current?.click();
    };

    const handleMapUploadClick = () => {
        closeTransientUi();
        mapInputRef.current?.click();
    };

    const handlePictureUploadClick = () => {
        closeTransientUi();
        pictureInputRef.current?.click();
    };

    const handleMapThemeChange = (theme: MapTheme) => {
        if (onSetMapTheme) {
            onSetMapTheme(theme);
            return;
        }

        safeWindow.dispatchEvent(new CustomEvent('SET_MAP_THEME', { detail: theme }));
    };

    const handleMapLabelsToggle = () => {
        onSetShowMapLabels?.(!showMapLabels);
    };

    const handleImageUpload = (
        event: React.ChangeEvent<HTMLInputElement>,
        inputRef: React.RefObject<HTMLInputElement | null>,
        options: { switchToBlankMap?: boolean; imageOptions?: AddMapImageOptions } = {}
    ) => {
        const file = event.target.files?.[0];

        void (async () => {
            try {
                if (file && onAddImage) {
                    const imageUrl = await readImageFileAsDataUrl(file);
                    onAddImage(imageUrl, options.imageOptions);
                    if (options.switchToBlankMap) {
                        onSetMapEngine('blank');
                    }
                }
            } catch (error) {
                safeAlert(error instanceof Error ? error.message : 'Unable to load image file.');
            } finally {
                if (inputRef.current) {
                    inputRef.current.value = '';
                }
            }
        })();
    };

    const handleMapOverlayUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        handleImageUpload(event, mapInputRef, {
            switchToBlankMap: true,
            imageOptions: {
                fitToViewport: true,
                label: 'Custom Map',
                opacity: 1,
                locked: true,
            },
        });
    };

    const handlePictureUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        handleImageUpload(event, pictureInputRef, {
            imageOptions: {
                label: 'Picture Overlay',
                opacity: 0.85,
                locked: false,
            },
        });
    };

    const handlePresentClick = () => {
        onStartPresentation?.();
    };

    const openResetConfirm = () => {
        lastDialogTriggerRef.current = document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        closeTransientUi();
        setShowResetConfirm(true);
    };

    const elementCounts = currentSlide?.state
        ? {
            units: currentSlide.state.units?.length ?? 0,
            arrows: currentSlide.state.arrows?.length ?? 0,
            zones: currentSlide.state.zones?.length ?? 0,
            annotations: currentSlide.state.annotations?.length ?? 0,
            rulers: currentSlide.state.rulers?.length ?? 0,
            drawings: currentSlide.state.drawings?.length ?? 0,
            mapImages: currentSlide.state.mapImages?.length ?? 0,
            buildingClassifications: currentSlide.state.buildingClassifications?.length ?? 0,
        }
        : null;
    const totalElements = elementCounts
        ? Object.values(elementCounts).reduce((sum, count) => sum + count, 0)
        : 0;
    const hasElements = totalElements > 0;
    const availableBaseLayerIds = getBaseLayersForEngine(mapEngine);
    const visibleMapThemeOptions = mapThemeOptions.filter((option) => availableBaseLayerIds.includes(option.id));
    const mapLabelActionOffset = mapEngineOptions.length;
    const mapCustomActionOffset = mapLabelActionOffset + 1;
    const mapBaseLayerActionOffset = mapCustomActionOffset + 3;

    const barBg = themeColors.bgMain;
    const borderColor = themeColors.border;
    const textMuted = themeColors.textMuted;
    const hoverBg = themeColors.bgHover;
    const menuBg = themeColors.menuBg;
    const inputBg = themeColors.inputBg;

    const savedTime = lastSavedAt
        ? lastSavedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : null;
    let statusLabel = 'Local only';
    let statusAccentClass = `${themeColors.infoSoft} ${themeColors.border}`;
    let statusToneClass = themeColors.infoText;
    let StatusIcon: LucideIcon = Cloud;
    let statusDetail = 'Not synced';

    if (saveStatus === 'error') {
        StatusIcon = CloudOff;
        statusLabel = 'Save failed';
        statusDetail = 'Save failed';
        statusAccentClass = themeColors.dangerSoft;
        statusToneClass = themeColors.dangerText;
    } else if (saveStatus === 'saving') {
        StatusIcon = Loader;
        statusLabel = 'Saving...';
        statusDetail = 'Saving';
        statusAccentClass = themeColors.primarySoft;
        statusToneClass = themeColors.primaryText;
    } else if (hasUnsavedCloudChanges && activeProjectName) {
        statusLabel = 'Unsaved';
        statusDetail = 'Unsaved changes';
        statusAccentClass = themeColors.warningSoft;
        statusToneClass = themeColors.warningText;
    } else if (user && autosaveEnabled && !activeProjectName) {
        statusLabel = hasUnsavedCloudChanges ? 'Autosave pending' : 'Autosave ready';
        statusDetail = hasUnsavedCloudChanges
            ? 'Autosave will create a cloud project shortly'
            : 'Autosave active; the next edit will create a cloud project';
        statusAccentClass = themeColors.primarySoft;
        statusToneClass = themeColors.primaryText;
    } else if (saveStatus === 'saved' || activeProjectName) {
        statusLabel = savedTime ? `Saved ${savedTime}` : 'Cloud saved';
        statusDetail = savedTime
            ? statusLabel
            : `Autosave active${activeProjectName ? ` for ${activeProjectName}` : ''}`;
        statusAccentClass = themeColors.successSoft;
        statusToneClass = themeColors.successText;
    }

    const baseFileActions: MenuAction[] = [
        { key: 'new', icon: FilePlus, label: 'New Scenario', onSelect: () => onNew() },
        ...(user && onOpenCloudSaves
            ? [{ key: 'cloud', icon: Cloud, label: 'Cloud Saves...', onSelect: () => onOpenCloudSaves() }]
            : []),
        { key: 'import', icon: FolderOpen, label: 'Import Scenario (.json / .wargame)', onSelect: handleImportClick },
        { key: 'export', icon: Download, label: 'Export Scenario', onSelect: () => onExport() },
    ];

    const phaseActions: MenuAction[] = [
        {
            key: 'reset',
            icon: Trash2,
            label: 'Reset Map',
            onSelect: openResetConfirm,
            disabled: !hasElements,
        },
    ];

    const userActions: MenuAction[] = [
        {
            key: 'profile',
            icon: User,
            label: 'Profile',
            onSelect: () => onOpenProfile?.(),
        },
        {
            key: 'signout',
            icon: LogOut,
            label: 'Sign Out',
            onSelect: () => { void signOut().catch(console.error); },
        },
    ];

    const setTriggerRef = (menu: MenuKey) => (node: HTMLButtonElement | null) => {
        triggerRefs.current[menu] = node;
    };

    const setMenuItemRef = (menu: MenuKey, index: number) => (node: HTMLButtonElement | null) => {
        if (node) {
            menuItemRefs.current[menu][index] = node;
        }
    };

    const renderMenuAction = (action: MenuAction, menu: MenuKey, index: number) => {
        const Icon = action.icon;
        const usesCheckIndicator = action.activeIndicator === 'check';

        return (
            <button
                key={action.key}
                ref={setMenuItemRef(menu, index)}
                type="button"
                role="menuitem"
                disabled={action.disabled || action.loading}
                aria-disabled={action.disabled || action.loading}
                onClick={() => {
                    if (action.disabled || action.loading) {
                        return;
                    }
                    runDesktopAction(action.onSelect);
                }}
                onKeyDown={(event) => handleMenuItemKeyDown(event, menu, index)}
                title={action.title}
                className={`w-full px-4 py-2.5 text-left text-xs flex items-center justify-start gap-3 group transition-colors ${
                    action.disabled || action.loading
                        ? 'opacity-40 cursor-not-allowed'
                        : themeColors.menuActionHover
                } ${action.isActive ? themeColors.primarySoft : uiTheme === 'LIGHT' ? 'text-gray-600' : 'text-gray-300'}`}
            >
                {action.loading ? (
                    <Loader className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                    <Icon
                        className={`w-4 h-4 shrink-0 ${usesCheckIndicator && !action.isActive ? 'opacity-0' : 'opacity-100'}`}
                        aria-hidden="true"
                    />
                )}
                <span className="truncate">{action.label}</span>
                {action.badge && (
                    <span
                        aria-hidden="true"
                        className={`ml-auto px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider ${
                            uiTheme === 'LIGHT'
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-amber-500/15 text-amber-300'
                        }`}
                    >
                        {action.badge}
                    </span>
                )}
                {action.isActive && !usesCheckIndicator && (
                    <span className={`${action.badge ? 'ml-0' : 'ml-auto'} w-1.5 h-1.5 rounded-full animate-pulse ${themeColors.primaryDot}`} aria-hidden="true"></span>
                )}
            </button>
        );
    };

    const renderCompactAction = (action: MenuAction) => {
        const Icon = action.icon;
        const usesCheckIndicator = action.activeIndicator === 'check';

        return (
            <button
                key={action.key}
                type="button"
                role="menuitem"
                disabled={action.disabled || action.loading}
                aria-disabled={action.disabled || action.loading}
                onClick={() => {
                    if (action.disabled || action.loading) {
                        return;
                    }
                    runCompactAction(action.onSelect);
                }}
                title={action.title}
                className={`w-full px-4 py-2.5 text-left text-xs flex items-center justify-start gap-3 group transition-colors ${
                    action.disabled || action.loading
                        ? 'opacity-40 cursor-not-allowed'
                        : themeColors.menuActionHover
                } ${action.isActive ? themeColors.primarySoft : uiTheme === 'LIGHT' ? 'text-gray-600' : 'text-gray-300'}`}
            >
                {action.loading ? (
                    <Loader className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                    <Icon
                        className={`w-4 h-4 shrink-0 ${usesCheckIndicator && !action.isActive ? 'opacity-0' : 'opacity-100'}`}
                        aria-hidden="true"
                    />
                )}
                <span className="truncate">{action.label}</span>
                {action.badge && (
                    <span
                        aria-hidden="true"
                        className={`ml-auto px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider ${
                            uiTheme === 'LIGHT'
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-amber-500/15 text-amber-300'
                        }`}
                    >
                        {action.badge}
                    </span>
                )}
                {action.isActive && !usesCheckIndicator && (
                    <span className={`${action.badge ? 'ml-0' : 'ml-auto'} w-1.5 h-1.5 rounded-full animate-pulse ${themeColors.primaryDot}`} aria-hidden="true"></span>
                )}
            </button>
        );
    };

    const showViewerIdentity = Boolean(isAudienceView && viewerName);
    const showDesktopMenus = !isAudienceView;

    const renderFileMenu = () => (
        <div className="relative h-full top-bar-menu flex items-center">
            <button
                ref={setTriggerRef('FILE')}
                type="button"
                onClick={() => toggleMenu('FILE')}
                onKeyDown={(event) => handleTriggerKeyDown(event, 'FILE')}
                aria-haspopup="menu"
                aria-expanded={activeMenu === 'FILE'}
                className={`px-2 md:px-3 py-1 rounded-md text-xs font-medium transition-all ${activeMenu === 'FILE' ? themeColors.primarySoft : `${textMuted} ${hoverBg} hover:text-current`}`}
            >
                File
            </button>
            {activeMenu === 'FILE' && (
                <div
                    role="menu"
                    aria-label="File menu"
                    className={`absolute top-full left-0 mt-1 w-56 backdrop-blur-xl border shadow-2xl rounded-lg overflow-hidden py-1 flex flex-col animate-in fade-in zoom-in-95 duration-100 origin-top-left ${menuBg}`}
                >
                    {baseFileActions.map((action, index) => renderMenuAction(action, 'FILE', index))}
                </div>
            )}
        </div>
    );

    const renderScenariosButton = () => (
        <button
            type="button"
            onClick={() => {
                closeTransientUi();
                onOpenDrills?.();
            }}
            className={`px-2 md:px-3 py-1 rounded-md text-xs font-medium transition-all flex items-center ${textMuted} ${hoverBg} hover:text-current`}
            title="Ready-made training scenarios"
        >
            <span>Scenarios</span>
        </button>
    );

    const isSearcherOn = viewMode === 'IHL_SEARCHER';
    const toggleSearcher = () => onSetViewMode(isSearcherOn ? 'STANDARD' : 'IHL_SEARCHER');

    const renderSearcherButton = () => (
        <button
            type="button"
            onClick={() => {
                closeTransientUi();
                toggleSearcher();
            }}
            aria-pressed={isSearcherOn}
            className={`px-2 md:px-3 py-1 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${isSearcherOn ? themeColors.primarySoft : `${textMuted} ${hoverBg} hover:text-current`}`}
            title="Checks attack arrows against hospitals, schools and other protected places from OpenStreetMap"
        >
            {isSearcherOn && isSearching && <Loader className="w-3 h-3 animate-spin" aria-hidden="true" />}
            <span>IHL Searcher</span>
        </button>
    );

    const renderMapMenu = () => (
        <div className="relative h-full top-bar-menu flex items-center">
            <button
                ref={setTriggerRef('MAP')}
                type="button"
                onClick={() => toggleMenu('MAP')}
                onKeyDown={(event) => handleTriggerKeyDown(event, 'MAP')}
                aria-haspopup="menu"
                aria-expanded={activeMenu === 'MAP'}
                aria-label="Map"
                className={`px-2 md:px-3 py-1 rounded-md text-xs font-medium transition-all flex items-center ${activeMenu === 'MAP' ? themeColors.primarySoft : `${textMuted} ${hoverBg} hover:text-current`}`}
            >
                <span>Map</span>
            </button>
            {activeMenu === 'MAP' && (
                <div
                    role="menu"
                    aria-label="Map settings menu"
                    className={`absolute top-full left-0 mt-1 max-h-[calc(100vh-80px)] max-w-[calc(100vw-24px)] backdrop-blur-xl border shadow-2xl rounded-lg overflow-y-auto custom-scrollbar animate-in fade-in zoom-in-95 duration-100 origin-top-left ${visibleMapThemeOptions.length > 0 ? 'w-[30rem]' : 'w-56'} ${menuBg}`}
                >
                    <div className={visibleMapThemeOptions.length > 0 ? 'grid grid-cols-[13rem_minmax(15rem,1fr)]' : ''}>
                        <div
                            role="group"
                            aria-label="Map engine and utilities"
                            className={`py-1 ${visibleMapThemeOptions.length > 0 ? `border-r ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/10'}` : ''}`}
                        >
                            <div className={`px-4 py-2 text-[10px] ${textMuted} font-bold uppercase tracking-wider cursor-default border-b ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/5'} mb-1`}>
                                Engine
                            </div>
                            {mapEngineOptions.map((option, index) => renderMenuAction({
                                key: option.id,
                                icon: MapIcon,
                                label: option.label,
                                onSelect: () => onSetMapEngine(option.id),
                                isActive: mapEngine === option.id,
                                badge: option.id === 'blank' ? 'No map' : undefined,
                                title: option.id === 'blank'
                                    ? 'Hide the basemap while preserving map coordinates and tools.'
                                    : `${option.label} map engine.`,
                            }, 'MAP', index))}
                            {renderMenuAction({
                                key: 'map-labels',
                                icon: Check,
                                label: 'Location Labels',
                                onSelect: handleMapLabelsToggle,
                                isActive: showMapLabels,
                                activeIndicator: 'check',
                                disabled: mapEngine === 'blank',
                                title: showMapLabels
                                    ? 'Hide place names and map labels when the selected basemap supports it.'
                                    : 'Show place names and map labels.',
                            }, 'MAP', mapLabelActionOffset)}
                            <div className={`h-px my-1 mx-2 ${uiTheme === 'LIGHT' ? 'bg-gray-200' : 'bg-white/10'}`}></div>
                            <div className={`px-4 py-2 text-[10px] ${textMuted} font-bold uppercase tracking-wider cursor-default border-b ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/5'} mb-1`}>
                                Custom
                            </div>
                            {renderMenuAction({
                                key: 'upload-map',
                                icon: Upload,
                                label: 'Upload Custom Map',
                                onSelect: handleMapUploadClick,
                            }, 'MAP', mapCustomActionOffset)}
                            {renderMenuAction({
                                key: 'upload-picture',
                                icon: ImagePlus,
                                label: 'Upload Picture',
                                onSelect: handlePictureUploadClick,
                            }, 'MAP', mapCustomActionOffset + 1)}
                            <div className={`h-px my-1 mx-2 ${uiTheme === 'LIGHT' ? 'bg-gray-200' : 'bg-white/10'}`}></div>
                            <div className={`px-4 py-2 text-[10px] ${textMuted} font-bold uppercase tracking-wider cursor-default border-b ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/5'} mb-1`}>
                                Current Phase
                            </div>
                            {renderMenuAction(phaseActions[0], 'MAP', mapCustomActionOffset + 2)}
                        </div>
                        {visibleMapThemeOptions.length > 0 && (
                            <div
                                role="group"
                                aria-label="Base layer"
                                className="py-1"
                            >
                                <div className={`px-4 py-2 text-[10px] ${textMuted} font-bold uppercase tracking-wider cursor-default border-b ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/5'} mb-1`}>
                                    Base Layer
                                </div>
                                {visibleMapThemeOptions.map((option, optionIndex) => renderMenuAction({
                                    key: option.id,
                                    icon: option.icon,
                                    label: option.label,
                                    onSelect: () => handleMapThemeChange(option.id),
                                    isActive: mapTheme === option.id,
                                }, 'MAP', mapBaseLayerActionOffset + optionIndex))}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );

    const renderDisplayMenu = () => (
        <div className="relative h-full top-bar-menu flex items-center">
            <button
                ref={setTriggerRef('DISPLAY')}
                type="button"
                onClick={() => toggleMenu('DISPLAY')}
                onKeyDown={(event) => handleTriggerKeyDown(event, 'DISPLAY')}
                aria-haspopup="dialog"
                aria-expanded={activeMenu === 'DISPLAY'}
                className={`px-2 md:px-3 py-1 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 ${activeMenu === 'DISPLAY' ? themeColors.primarySoft : `${textMuted} ${hoverBg} hover:text-current`}`}
            >
                Display
            </button>
            {activeMenu === 'DISPLAY' && (
                <div
                    ref={displayMenuRef}
                    aria-label="Display settings"
                    className={`absolute top-full left-0 mt-1 w-72 max-h-[calc(100vh-80px)] overflow-y-auto custom-scrollbar backdrop-blur-xl border shadow-2xl rounded-lg animate-in fade-in zoom-in-95 duration-100 origin-top-left ${menuBg}`}
                    onKeyDownCapture={(event) => {
                        if (event.key === 'Escape') {
                            event.preventDefault();
                            closeDesktopMenu(true);
                        }
                    }}
                >
                    <div className={`px-4 py-2 text-[10px] ${textMuted} font-bold uppercase tracking-wider cursor-default border-b ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/5'}`}>
                        Display
                    </div>
                    <ToolbarSettings
                        {...displaySettingsProps}
                        uiTheme={uiTheme}
                        colorMode={colorMode}
                        showSectionToggle={false}
                        className="py-3"
                        contentClassName="space-y-4 pb-1"
                    />
                </div>
            )}
        </div>
    );

    const renderUndoRedoGroup = () => (
        <div className={`flex items-center gap-0.5 ml-2 pl-2 border-l ${borderColor}`}>
            <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                aria-label="Undo (Ctrl+Z)"
                className={`p-1.5 rounded-md transition-colors ${
                    canUndo ? `${textMuted} ${hoverBg} hover:text-current` : 'text-gray-600 cursor-not-allowed opacity-40'
                }`}
                title="Undo (Ctrl+Z)"
            >
                <Undo2 className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                aria-label="Redo (Ctrl+Shift+Z or Ctrl+Y)"
                className={`p-1.5 rounded-md transition-colors ${
                    canRedo ? `${textMuted} ${hoverBg} hover:text-current` : 'text-gray-600 cursor-not-allowed opacity-40'
                }`}
                title="Redo (Ctrl+Shift+Z / Ctrl+Y)"
            >
                <Redo2 className="w-4 h-4" aria-hidden="true" />
            </button>
        </div>
    );

    const renderCompactMenu = () => (
        <div className="relative top-bar-compact-menu">
            <button
                type="button"
                onClick={() => {
                    setCompactMenuOpen((previous) => !previous);
                    setActiveMenu(null);
                }}
                onKeyDown={(event) => {
                    if (event.key === 'ArrowDown') {
                        event.preventDefault();
                        setCompactMenuOpen(true);
                        setActiveMenu(null);
                        return;
                    }

                    if (event.key === 'Escape') {
                        event.preventDefault();
                        setCompactMenuOpen(false);
                    }
                }}
                aria-label="Menu"
                aria-haspopup="dialog"
                aria-expanded={compactMenuOpen}
                className={`px-3 py-1.5 rounded-md text-[11px] font-semibold uppercase tracking-[0.2em] border ${uiTheme === 'LIGHT' ? 'border-gray-200 text-gray-700 bg-white/80' : 'border-white/10 text-gray-100 bg-white/5'} flex items-center gap-2`}
            >
                Menu
                <ChevronDown className="w-3 h-3" aria-hidden="true" />
            </button>

            {compactMenuOpen && (
                <div
                    className="fixed inset-0 z-[3000] bg-black/60 px-3 py-3 backdrop-blur-sm"
                    style={{
                        paddingLeft: 'calc(var(--safe-left) + 0.75rem)',
                        paddingRight: 'calc(var(--safe-right) + 0.75rem)',
                        paddingBottom: 'calc(var(--safe-bottom) + 0.75rem)',
                    }}
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) {
                            setCompactMenuOpen(false);
                        }
                    }}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="compact-menu-title"
                        className={`mx-auto flex h-full max-h-[calc(100dvh-1.5rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl border shadow-2xl ${menuBg}`}
                        onKeyDown={(event) => {
                            if (event.key === 'Escape') {
                                event.preventDefault();
                                setCompactMenuOpen(false);
                            }
                        }}
                    >
                        <div className={`flex items-center justify-between gap-3 border-b px-4 py-3 ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/5'}`}>
                            <div className="min-w-0">
                                <div id="compact-menu-title" className={`text-[11px] ${textMuted} font-bold uppercase tracking-[0.2em]`}>
                                    Menu
                                </div>
                                <div className={`mt-0.5 truncate text-xs font-semibold ${uiTheme === 'LIGHT' ? 'text-gray-900' : 'text-white'}`}>
                                    {scenarioName}
                                </div>
                            </div>
                            <button
                                ref={compactMenuCloseButtonRef}
                                type="button"
                                onClick={() => setCompactMenuOpen(false)}
                                aria-label="Close menu"
                                className={`flex h-9 w-9 flex-none items-center justify-center rounded-full transition-colors ${textMuted} ${hoverBg} hover:text-current`}
                            >
                                <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                        </div>

                        <div
                            role="menu"
                            aria-label="Compact top bar menu"
                            className="flex-1 overflow-y-auto custom-scrollbar pb-[max(1rem,env(safe-area-inset-bottom))]"
                        >
                            <div className={`px-4 py-3 border-b ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/5'}`}>
                                <div className={`text-[10px] ${textMuted} font-bold uppercase tracking-wider mb-1`}>
                                    Scenario
                                </div>
                                {isEditingName ? (
                                    <input
                                        ref={nameInputRef}
                                        type="text"
                                        value={tempName}
                                        onChange={handleNameChange}
                                        onBlur={handleNameSubmit}
                                        onKeyDown={(event) => {
                                            if (event.key === 'Enter') {
                                                handleNameSubmit();
                                            }
                                            if (event.key === 'Escape') {
                                                handleNameCancel();
                                            }
                                        }}
                                        maxLength={22}
                                        className={`w-full border rounded px-2 py-1 text-xs font-bold uppercase tracking-widest ${themeColors.primaryFieldFocus} ${inputBg}`}
                                    />
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => setIsEditingName(true)}
                                        className={`w-full text-left text-xs font-bold uppercase tracking-widest ${textMuted} hover:text-current`}
                                    >
                                        {scenarioName}
                                    </button>
                                )}
                            </div>

                            <div className={`px-4 py-1.5 text-[9px] flex items-center gap-1.5 border-b ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/5'}`}>
                                <div className={`flex items-center gap-1.5 ${statusToneClass}`}>
                                    <StatusIcon className={`w-3 h-3 ${saveStatus === 'saving' ? 'animate-spin' : ''}`} aria-hidden="true" />
                                    <span>{statusLabel}</span>
                                </div>
                            </div>

                            <div className={`px-4 py-2 text-[10px] ${textMuted} font-bold uppercase tracking-wider border-b ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/5'}`}>
                                Edit
                            </div>
                            {renderCompactAction({
                                key: 'undo',
                                icon: Undo2,
                                label: 'Undo',
                                onSelect: () => onUndo?.(),
                                disabled: !canUndo,
                            })}
                            {renderCompactAction({
                                key: 'redo',
                                icon: Redo2,
                                label: 'Redo',
                                onSelect: () => onRedo?.(),
                                disabled: !canRedo,
                            })}

                            <div className={`h-px my-1 mx-2 ${uiTheme === 'LIGHT' ? 'bg-gray-200' : 'bg-white/10'}`}></div>
                            <div className={`px-4 py-2 text-[10px] ${textMuted} font-bold uppercase tracking-wider border-b ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/5'}`}>
                                File
                            </div>
                            {baseFileActions.map(renderCompactAction)}

                            <div className={`h-px my-1 mx-2 ${uiTheme === 'LIGHT' ? 'bg-gray-200' : 'bg-white/10'}`}></div>
                            {onOpenDrills && renderCompactAction({
                                key: 'scenarios',
                                icon: BookOpen,
                                label: 'Scenarios',
                                onSelect: () => onOpenDrills(),
                            })}
                            {renderCompactAction({
                                key: 'ihl-searcher',
                                icon: Search,
                                label: 'IHL Searcher',
                                onSelect: toggleSearcher,
                                isActive: isSearcherOn,
                                loading: isSearcherOn && isSearching,
                            })}

                            <div className={`h-px my-1 mx-2 ${uiTheme === 'LIGHT' ? 'bg-gray-200' : 'bg-white/10'}`}></div>
                            <div className={`px-4 pt-2 pb-1 text-[10px] ${textMuted} font-bold uppercase tracking-wider`}>
                                Map
                            </div>
                            <div className={`px-4 pb-1 text-[9px] ${textMuted} uppercase tracking-[0.18em]`}>
                                Engine
                            </div>
                            <div className="grid grid-cols-2 gap-2 px-3 pb-3">
                                {mapEngineOptions.map((option) => {
                                    const isActive = mapEngine === option.id;
                                    return (
                                        <button
                                            key={option.id}
                                            type="button"
                                            onClick={() => runCompactAction(() => onSetMapEngine(option.id))}
                                            title={
                                                option.id === 'blank'
                                                    ? 'Hide the basemap while preserving map coordinates and tools.'
                                                    : `${option.label} map engine.`
                                            }
                                            className={`px-3 py-2 rounded-lg text-[10px] font-semibold border transition-colors ${
                                                isActive
                                                    ? themeColors.primarySoft
                                                    : uiTheme === 'LIGHT'
                                                        ? 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                                                        : 'bg-black/30 text-gray-100 border-white/10 hover:bg-white/10'
                                            }`}
                                        >
                                            <span>{option.label}</span>
                                            {option.id === 'blank' && (
                                                <span
                                                    aria-hidden="true"
                                                    className={`block mt-1 text-[8px] uppercase tracking-wider ${
                                                        uiTheme === 'LIGHT' ? 'text-amber-700' : 'text-amber-300'
                                                    }`}
                                                >
                                                    No map
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>

                            {renderCompactAction({
                                key: 'map-labels',
                                icon: Check,
                                label: 'Location Labels',
                                onSelect: handleMapLabelsToggle,
                                isActive: showMapLabels,
                                activeIndicator: 'check',
                                disabled: mapEngine === 'blank',
                                title: showMapLabels
                                    ? 'Hide place names and map labels when supported.'
                                    : 'Show place names and map labels.',
                            })}

                            {visibleMapThemeOptions.length > 0 && (
                                <>
                                    <div className={`px-4 pb-1 text-[9px] ${textMuted} uppercase tracking-[0.18em]`}>
                                        Base Layer
                                    </div>
                                    <div className="grid grid-cols-2 gap-2 px-3 pb-3">
                                        {visibleMapThemeOptions.map((option) => (
                                            <button
                                                key={option.id}
                                                type="button"
                                                onClick={() => runCompactAction(() => handleMapThemeChange(option.id))}
                                                className={`px-3 py-2 rounded-lg text-[10px] font-semibold uppercase tracking-wider border ${
                                                    mapTheme === option.id
                                                        ? themeColors.primarySoft
                                                        : uiTheme === 'LIGHT'
                                                            ? 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                                                            : 'bg-black/30 text-gray-100 border-white/10 hover:bg-white/10'
                                                }`}
                                            >
                                                {option.compactLabel}
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}

                            {renderCompactAction({
                                key: 'upload-map',
                                icon: Upload,
                                label: 'Upload Custom Map',
                                onSelect: handleMapUploadClick,
                            })}
                            {renderCompactAction({
                                key: 'upload-picture',
                                icon: ImagePlus,
                                label: 'Upload Picture',
                                onSelect: handlePictureUploadClick,
                            })}
                            {phaseActions.map(renderCompactAction)}

                            <div className={`h-px my-1 mx-2 ${uiTheme === 'LIGHT' ? 'bg-gray-200' : 'bg-white/10'}`}></div>
                            <div className={`px-4 pt-2 pb-1 text-[10px] ${textMuted} font-bold uppercase tracking-wider`}>
                                Display
                            </div>
                            <ToolbarSettings
                                {...displaySettingsProps}
                                uiTheme={uiTheme}
                                colorMode={colorMode}
                                showSectionToggle={false}
                                className="px-3 py-2"
                                contentClassName="space-y-4 pb-1"
                            />

                            <div className={`h-px my-1 mx-2 ${uiTheme === 'LIGHT' ? 'bg-gray-200' : 'bg-white/10'}`}></div>
                            <button
                                type="button"
                                disabled
                                className={`w-full flex items-center gap-3 px-4 py-2 text-xs transition-colors cursor-not-allowed opacity-45 ${textMuted}`}
                            >
                                <span>Tools</span>
                            </button>

                            <div className={`h-px my-1 mx-2 ${uiTheme === 'LIGHT' ? 'bg-gray-200' : 'bg-white/10'}`}></div>
                            <button
                                type="button"
                                disabled
                                className={`w-full flex items-center gap-3 px-4 py-2 text-xs transition-colors cursor-not-allowed opacity-45 ${textMuted}`}
                            >
                                <span>Data</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );

    const renderCenterTitle = () => isCompactTopBar && !isAudienceView ? <div className="flex-1 min-w-0" aria-hidden="true" /> : (
        <div className="flex-1 hidden sm:flex items-center justify-center min-w-0 px-2">
            {isEditingName && !isAudienceView ? (
                <input
                    ref={nameInputRef}
                    type="text"
                    value={tempName}
                    onChange={handleNameChange}
                    onBlur={handleNameSubmit}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                            handleNameSubmit();
                        }
                        if (event.key === 'Escape') {
                            handleNameCancel();
                        }
                    }}
                    maxLength={22}
                    className={`w-full max-w-[160px] sm:max-w-[220px] border rounded px-2 py-1 text-xs font-bold text-center uppercase tracking-widest truncate ${themeColors.primaryFieldFocus} ${inputBg}`}
                />
            ) : isAudienceView ? (
                <div className="group flex items-center justify-center gap-2 px-2 sm:px-3 py-1 rounded-md transition-all max-w-full">
                    <span className={`text-xs font-bold ${textMuted} tracking-[0.18em] uppercase transition-colors truncate`}>
                        {scenarioName}
                    </span>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={() => setIsEditingName(true)}
                    aria-label="Rename scenario"
                    className={`group flex items-center justify-center gap-2 px-2 sm:px-3 py-1 rounded-md ${hoverBg} transition-all max-w-full`}
                >
                    <span className={`text-xs font-bold ${textMuted} group-hover:text-current tracking-[0.18em] uppercase transition-colors truncate`}>
                        {scenarioName}
                    </span>
                </button>
            )}
        </div>
    );

    const renderIdentityMenu = () => (
        <div className="relative h-full top-bar-menu flex items-center">
            {showViewerIdentity ? (
                <button
                    type="button"
                    onClick={onOpenSettings}
                    disabled={!canOpenSettings}
                    aria-label={`Viewer profile: ${viewerName}`}
                    className={`flex items-center gap-2 px-2 py-1 rounded-md transition-all disabled:cursor-not-allowed disabled:opacity-50 ${canOpenSettings ? hoverBg : ''}`}
                    title={canOpenSettings ? 'Your profile' : 'Display settings locked by presenter'}
                >
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${themeColors.successSolid}`} aria-hidden="true">
                        {viewerName?.charAt(0).toUpperCase()}
                    </div>
                    <span className={`text-xs ${textMuted} hidden md:inline max-w-[80px] truncate`}>
                        {viewerName}
                    </span>
                </button>
            ) : user ? (
                <>
                    <button
                        ref={setTriggerRef('USER')}
                        type="button"
                        onClick={() => toggleMenu('USER')}
                        onKeyDown={(event) => handleTriggerKeyDown(event, 'USER')}
                        aria-haspopup="menu"
                        aria-expanded={activeMenu === 'USER'}
                        aria-label={`Account menu for ${profile?.display_name || user.email?.split('@')[0] || 'user'}`}
                        className={`flex items-center gap-2 px-2 py-1 rounded-md transition-all ${activeMenu === 'USER' ? themeColors.primarySoft : hoverBg}`}
                        title="Account"
                    >
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${themeColors.primarySolid}`} aria-hidden="true">
                            {(profile?.display_name || user.email || 'U').charAt(0).toUpperCase()}
                        </div>
                        <span className={`text-xs ${textMuted} hidden md:inline max-w-[80px] truncate`}>
                            {profile?.display_name || user.email?.split('@')[0]}
                        </span>
                    </button>
                    {activeMenu === 'USER' && (
                        <div
                            role="menu"
                            aria-label="User account menu"
                            className={`absolute top-full right-0 mt-1 w-56 backdrop-blur-xl border shadow-2xl rounded-lg overflow-hidden py-1 flex flex-col animate-in fade-in zoom-in-95 duration-100 origin-top-right ${menuBg}`}
                        >
                            <div className={`px-4 py-3 border-b ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/5'}`}>
                                <p className={`text-xs font-medium ${uiTheme === 'LIGHT' ? 'text-gray-900' : 'text-white'}`}>
                                    {profile?.display_name || 'User'}
                                </p>
                                <p className={`text-[10px] ${textMuted} truncate`} title={user.email}>
                                    {user.email}
                                </p>
                            </div>
                            {userActions.map((action, index) => renderMenuAction(action, 'USER', index))}
                        </div>
                    )}
                </>
            ) : hasAccounts && (
                <button
                    type="button"
                    onClick={() => onOpenLogin?.()}
                    disabled={authLoading}
                    aria-label="Sign in to your account"
                    aria-busy={authLoading}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all ${textMuted} ${hoverBg} hover:text-current`}
                    title="Sign In"
                >
                    <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="text-[10px] font-bold uppercase tracking-wider hidden md:inline">
                        Sign In
                    </span>
                </button>
            )}
        </div>
    );

    const renderRightControls = () => (
        <div className="flex-none flex items-center gap-2 md:gap-3">
            {!isAudienceView && (
                <button
                    type="button"
                    onClick={() => onOpenCloudSaves?.()}
                    disabled={!onOpenCloudSaves}
                    aria-label={`Scenario storage status: ${statusDetail}`}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border transition-all ${statusAccentClass} ${onOpenCloudSaves ? hoverBg : 'cursor-default'} ${!onOpenCloudSaves ? 'pointer-events-none' : ''}`}
                    title={statusDetail}
                >
                    <StatusIcon className={`w-3.5 h-3.5 ${saveStatus === 'saving' ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span className="text-[10px] hidden lg:inline">
                        {statusLabel}
                    </span>
                </button>
            )}

            {!isAudienceView && (
                <>
                    <button
                        type="button"
                        onClick={handlePresentClick}
                        aria-label={isPresenting ? 'Currently presenting - click to manage' : isWaiting ? 'Waiting for viewers - click to manage' : 'Start presentation mode'}
                        aria-pressed={isPresenting}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all border ${
                            isPresenting
                                ? `${themeColors.successSoft} animate-pulse`
                                : isWaiting
                                    ? `${themeColors.warningSoft} animate-pulse`
                                    : themeColors.primarySoft
                        }`}
                        title={isPresenting ? 'Currently presenting' : isWaiting ? 'Waiting for viewers' : 'Start presentation'}
                    >
                        <MonitorPlay className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="text-[10px] font-bold uppercase tracking-wider hidden md:inline">
                            {isPresenting ? 'Live' : isWaiting ? 'Waiting' : 'Present'}
                        </span>
                    </button>
                    <div className={`h-4 w-px mx-1 ${uiTheme === 'LIGHT' ? 'bg-gray-300' : 'bg-white/10'}`}></div>
                </>
            )}

            {(showViewerIdentity || user || hasAccounts) && (
                <>
                    {renderIdentityMenu()}
                    <div className={`h-4 w-px mx-1 ${uiTheme === 'LIGHT' ? 'bg-gray-300' : 'bg-white/10'}`}></div>
                </>
            )}
            <button
                type="button"
                onClick={onOpenSettings}
                disabled={!canOpenSettings}
                aria-label="Open application settings"
                className={`p-1.5 ${textMuted} rounded-md transition-all disabled:cursor-not-allowed disabled:opacity-50 ${canOpenSettings ? `hover:text-current cursor-pointer ${hoverBg}` : ''}`}
                title={canOpenSettings ? 'Settings' : 'Display settings locked by presenter'}
            >
                <Settings className="w-4 h-4" aria-hidden="true" />
            </button>
        </div>
    );

    const renderResetDialog = () => {
        if (!showResetConfirm || !elementCounts) {
            return null;
        }

        return (
            <div
                className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] sm:items-center sm:px-4 sm:py-6"
                role="dialog"
                aria-modal="true"
                aria-labelledby="reset-dialog-title"
                aria-describedby="reset-dialog-description"
            >
                <div className={`${uiTheme === 'LIGHT' ? 'bg-white border-gray-200 text-gray-900' : 'bg-[#2a2a2e] border-white/10 text-white'} h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-sm overflow-y-auto rounded-lg border p-4 shadow-xl custom-scrollbar sm:h-auto sm:max-h-[90vh]`}>
                    <div className={`flex items-center gap-2 mb-3 ${themeColors.dangerText}`}>
                        <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                        <h3 id="reset-dialog-title" className="text-sm font-bold">Reset Map?</h3>
                    </div>

                    <p
                        id="reset-dialog-description"
                        className={`text-xs ${uiTheme === 'LIGHT' ? 'text-gray-600' : 'text-gray-400'} mb-3`}
                    >
                        This will clear the following from the current phase:
                    </p>

                    <div
                        className={`${uiTheme === 'LIGHT' ? 'bg-gray-100 text-gray-700' : 'bg-black/30 text-gray-300'} rounded p-2 mb-3 text-[11px] space-y-1`}
                        aria-label="Items to be removed"
                    >
                        {elementCounts.units > 0 && <div>{elementCounts.units} unit{elementCounts.units !== 1 ? 's' : ''}</div>}
                        {elementCounts.arrows > 0 && <div>{elementCounts.arrows} arrow{elementCounts.arrows !== 1 ? 's' : ''}</div>}
                        {elementCounts.zones > 0 && <div>{elementCounts.zones} zone{elementCounts.zones !== 1 ? 's' : ''}</div>}
                        {elementCounts.annotations > 0 && <div>{elementCounts.annotations} annotation{elementCounts.annotations !== 1 ? 's' : ''}</div>}
                        {elementCounts.rulers > 0 && <div>{elementCounts.rulers} ruler{elementCounts.rulers !== 1 ? 's' : ''}</div>}
                        {elementCounts.drawings > 0 && <div>{elementCounts.drawings} drawing{elementCounts.drawings !== 1 ? 's' : ''}</div>}
                        {elementCounts.mapImages > 0 && <div>{elementCounts.mapImages} image{elementCounts.mapImages !== 1 ? 's' : ''}</div>}
                    </div>

                    <p className={`text-[10px] mb-4 ${themeColors.dangerText}`} role="alert">
                        This action cannot be undone.
                    </p>

                    <div className="flex flex-col-reverse gap-2 min-[420px]:flex-row min-[420px]:justify-end">
                        <button
                            ref={cancelResetButtonRef}
                            type="button"
                            onClick={() => setShowResetConfirm(false)}
                            className={`rounded px-3 py-2 text-xs ${uiTheme === 'LIGHT' ? 'text-gray-600 hover:text-gray-900' : 'text-gray-400 hover:text-white'}`}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                onResetMap?.();
                                setShowResetConfirm(false);
                            }}
                            className={`rounded border px-3 py-2 text-xs ${themeColors.dangerStrong}`}
                        >
                            Clear Phase
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div
            className={`h-12 ${barBg} border-b ${borderColor} flex items-center select-none relative z-[2000] shadow-md gap-2 md:gap-4`}
            style={{
                paddingLeft: `calc(var(--safe-left) + ${isCompactTopBar ? '0.75rem' : '1rem'})`,
                paddingRight: `calc(var(--safe-right) + ${isCompactTopBar ? '0.75rem' : '1rem'})`,
            }}
        >
            <div className="flex-none flex items-center gap-2 md:gap-4 h-full">
                <div className={`flex items-center gap-2 pr-2 md:pr-4 border-r ${borderColor} h-3/5`}>
                    <Shield className={`w-5 h-5 ${themeColors.shieldAccent}`} aria-hidden="true" />
                </div>

                {showDesktopMenus && (
                    <>
                        {isCompactTopBar ? (
                            renderCompactMenu()
                        ) : (
                            <div className="flex items-center h-full gap-1">
                                {renderFileMenu()}
                                {onOpenDrills && renderScenariosButton()}
                                {renderMapMenu()}
                                {renderDisplayMenu()}
                                {renderSearcherButton()}
                                {renderUndoRedoGroup()}
                            </div>
                        )}
                    </>
                )}
            </div>

            {renderCenterTitle()}
            {renderRightControls()}

            <input
                type="file"
                accept=".json,.wargame"
                ref={fileInputRef}
                aria-label="Import scenario file"
                className="hidden"
                onChange={(event) => {
                    onImport(event);
                    closeTransientUi();
                    if (fileInputRef.current) {
                        fileInputRef.current.value = '';
                    }
                }}
            />
            <input
                type="file"
                accept={IMAGE_FILE_ACCEPT}
                ref={mapInputRef}
                aria-label="Upload custom map image"
                className="hidden"
                onChange={handleMapOverlayUpload}
            />
            <input
                type="file"
                accept={IMAGE_FILE_ACCEPT}
                ref={pictureInputRef}
                aria-label="Upload picture overlay"
                className="hidden"
                onChange={handlePictureUpload}
            />

            {renderResetDialog()}
        </div>
    );
};

export default TopBar;
