import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Building2, ChevronLeft, ChevronRight, Cloud, Globe, GraduationCap, GripHorizontal, Info, Minimize2, Minus, Mountain, Plus, SlidersHorizontal, Waves, X } from 'lucide-react';
import { useDraggable } from '../../hooks/useDraggable';
import type {
    BoundingBox,
    CameraState,
    ColorMode,
    FactionDefinition,
    MapTheme,
    ProtectedSiteCategory,
    UiTheme,
} from '../../types';
import type { MapEngineAdapter } from '../../services/map/contracts';
import { getFactionColor } from '../../utils/mapUtils';
import { metersToLongitudeDegrees } from '../../utils/spatial';
import { getRoundedScaleDisplay } from '../../utils/mapOverlayGeometry';
import { getSemanticColor } from '../../utils/accessibleColors';
import { getThemeColors } from '../../utils/themeColors';
import { safeLocalStorage } from '../../utils/browserGuards';
import { MARITIME_ZONE_DEFINITIONS, type MaritimeZoneKey } from './maritimeZones';

const LAYOUT = {
    RIGHT_MARGIN: 20,
    LEGEND_BOTTOM: 48,
    LEGEND_PANEL_GAP: 16,
} as const;

const CAMERA_CONTROL_ROTATION_DEGREES_PER_PIXEL = 0.45;
const CAMERA_CONTROL_PITCH_DEGREES_PER_PIXEL = 0.5;
const CAMERA_CONTROL_DRAG_THRESHOLD_PIXELS = 4;
const MAX_3D_PITCH = 85;
const MINIMIZED_KEY = 'ihl-map-controls-minimized';

const formatCoordinate = (lat: number, lng: number): string => (
    `${lat.toFixed(5)}, ${lng.toFixed(5)}`
);

const hexToRgbTriplet = (hex: string): string | null => {
    const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!match) return null;
    return `${parseInt(match[1], 16)}, ${parseInt(match[2], 16)}, ${parseInt(match[3], 16)}`;
};

const withAlpha = (hex: string, alpha: number): string => {
    const rgb = hexToRgbTriplet(hex);
    return rgb ? `rgba(${rgb}, ${alpha})` : hex;
};

const normalizeBearing = (bearing: number): number => ((bearing % 360) + 360) % 360;
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

interface CameraControlDragState {
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    camera: CameraState;
}

interface CameraControlPointerEvent {
    pointerId: number;
    clientX: number;
    clientY: number;
    preventDefault: () => void;
    stopPropagation: () => void;
}

interface MapEngineOverlayChromeProps {
    adapter: MapEngineAdapter | null;
    currentCamera: CameraState | null;
    currentBounds: BoundingBox | null;
    forcedView?: CameraState;
    leftPanelOpen?: boolean;
    rightPanelOpen?: boolean;
    bottomPanelOpen?: boolean;
    scaledLeftWidth?: number;
    scaledRightWidth?: number;
    scaledBottomHeight?: number;
    uiTheme?: UiTheme;
    showMapControls: boolean;
    showMapLayerControls?: boolean;
    showLegend: boolean;
    colorMode: ColorMode;
    mapTheme: MapTheme;
    factions: FactionDefinition[];
    hiddenFactions: string[];
    onToggleFactionVisibility: (factionId: string) => void;
    activeSiteCategories: ProtectedSiteCategory[];
    onToggleSiteCategory?: (category: ProtectedSiteCategory) => void;
    mapTerrainEnabled?: boolean;
    onSetMapTerrainEnabled?: (enabled: boolean) => void;
    mapBuildingsEnabled?: boolean;
    onSetMapBuildingsEnabled?: (enabled: boolean) => void;
    mapGlobeEnabled?: boolean;
    onSetMapGlobeEnabled?: (enabled: boolean) => void;
    mapSkyEnabled?: boolean;
    onSetMapSkyEnabled?: (enabled: boolean) => void;
    mapMaritimeZones?: readonly MaritimeZoneKey[];
    onToggleMaritimeZone?: (zone: MaritimeZoneKey) => void;
    onNavigatePhase?: (direction: -1 | 1) => void;
    canPrevPhase?: boolean;
    canNextPhase?: boolean;
    currentPhaseIndex?: number;
    phaseCount?: number;
}

const MapEngineOverlayChrome: React.FC<MapEngineOverlayChromeProps> = ({
    adapter,
    currentCamera,
    currentBounds,
    forcedView,
    leftPanelOpen,
    rightPanelOpen,
    bottomPanelOpen,
    scaledLeftWidth = 256,
    scaledRightWidth = 320,
    scaledBottomHeight = 192,
    uiTheme = 'DARK',
    showMapControls,
    showMapLayerControls = true,
    showLegend,
    colorMode,
    mapTheme,
    factions,
    hiddenFactions,
    onToggleFactionVisibility,
    activeSiteCategories,
    onToggleSiteCategory,
    mapTerrainEnabled = false,
    onSetMapTerrainEnabled,
    mapBuildingsEnabled = false,
    onSetMapBuildingsEnabled,
    mapGlobeEnabled = false,
    onSetMapGlobeEnabled,
    mapSkyEnabled = false,
    onSetMapSkyEnabled,
    mapMaritimeZones = [],
    onToggleMaritimeZone,
    onNavigatePhase,
    canPrevPhase = false,
    canNextPhase = false,
    currentPhaseIndex,
    phaseCount,
}) => {
    const [legendOpen, setLegendOpen] = useState(false);
    const [maritimePanelOpen, setMaritimePanelOpen] = useState(false);
    const [isMinimized, setIsMinimized] = useState(() => safeLocalStorage.getItem(MINIMIZED_KEY) === '1');
    const [scaleLabel, setScaleLabel] = useState('100 m');
    const [scaleWidth, setScaleWidth] = useState(100);
    const [coordinateText, setCoordinateText] = useState<string | null>(null);
    const pendingCoordinateTextRef = useRef<string | null>(null);
    const coordinateFrameRef = useRef<number | null>(null);
    const cameraControlDragRef = useRef<CameraControlDragState | null>(null);
    const cameraControlTargetRef = useRef<HTMLButtonElement | null>(null);
    const removeCameraControlWindowListenersRef = useRef<(() => void) | null>(null);
    const suppressCameraControlClickRef = useRef(false);

    useEffect(() => {
        if (!adapter || !currentCamera) {
            return;
        }

        const center = currentCamera.center;
        const centerScreen = adapter.worldToScreen(center);
        const eastPoint = {
            lat: center.lat,
            lng: center.lng + metersToLongitudeDegrees(1000, center.lat),
        };
        const eastScreen = adapter.worldToScreen(eastPoint);

        if (!centerScreen || !eastScreen) {
            return;
        }

        // A kilometre is less than a pixel when zoomed out, and points any way when the map is turned.
        const pixelDistance = Math.hypot(eastScreen.x - centerScreen.x, eastScreen.y - centerScreen.y);
        if (!(pixelDistance > 0)) return;
        const maxMeters = (100 * 1000) / pixelDistance;
        const display = getRoundedScaleDisplay(maxMeters);

        setScaleLabel(display.label);
        setScaleWidth(Math.min(100, Math.max(24, 100 * (display.meters / maxMeters))));
    }, [adapter, currentBounds, currentCamera]);

    useEffect(() => {
        if (!adapter) {
            setCoordinateText(null);
            return;
        }

        const scheduleCoordinateText = (nextText: string | null) => {
            pendingCoordinateTextRef.current = nextText;
            if (coordinateFrameRef.current !== null) {
                return;
            }

            coordinateFrameRef.current = window.requestAnimationFrame(() => {
                coordinateFrameRef.current = null;
                setCoordinateText(pendingCoordinateTextRef.current);
            });
        };

        const handlePointerMove = (event: PointerEvent) => {
            const target = event.target;
            if (
                target instanceof Element
                && target.closest('[data-drag-handle], [data-resize-handle]')
            ) {
                scheduleCoordinateText(null);
                return;
            }

            const position = adapter.screenToWorld(event.clientX, event.clientY);
            scheduleCoordinateText(position ? formatCoordinate(position.lat, position.lng) : null);
        };

        const handlePointerLeave = () => scheduleCoordinateText(null);

        document.addEventListener('pointermove', handlePointerMove);
        document.addEventListener('pointerleave', handlePointerLeave);
        return () => {
            if (coordinateFrameRef.current !== null) {
                window.cancelAnimationFrame(coordinateFrameRef.current);
                coordinateFrameRef.current = null;
            }
            document.removeEventListener('pointermove', handlePointerMove);
            document.removeEventListener('pointerleave', handlePointerLeave);
        };
    }, [adapter]);

    const visibleFactions = useMemo(
        () => factions.map((faction) => faction.id).filter((id) => !hiddenFactions.includes(id)),
        [factions, hiddenFactions],
    );

    // Floating controls sit on top of the map, so their contrast must follow the
    // basemap brightness rather than the app UI theme.
    const isDarkMap = mapTheme === 'DARK' || mapTheme === 'SATELLITE';

    const zoomButtonBg = isDarkMap
        ? 'bg-[#1c1c1e]/90 hover:bg-[#2c2c2e] text-white/80 border-white/10'
        : 'bg-white/95 hover:bg-slate-100 text-slate-700 border-slate-300';

    const bottomControlsOffsetPx = (bottomPanelOpen ? scaledBottomHeight : 0)
        + (bottomPanelOpen ? 16 : 32);
    const leftOffsetPx = (leftPanelOpen ? scaledLeftWidth : 0) + 16;
    const rightOffsetPx = (rightPanelOpen ? scaledRightWidth : 0) + LAYOUT.RIGHT_MARGIN;

    const legendDefaultPos = {
        right: `calc(${rightOffsetPx}px + var(--safe-right))`,
        bottom: `calc(${(bottomPanelOpen ? scaledBottomHeight : 0) + (bottomPanelOpen ? LAYOUT.LEGEND_PANEL_GAP : LAYOUT.LEGEND_BOTTOM)}px + var(--safe-bottom))`,
    } as const;

    const maritimeDefaultPos = {
        right: `calc(${rightOffsetPx + 40}px + var(--safe-right))`,
        bottom: `calc(${bottomControlsOffsetPx}px + var(--safe-bottom))`,
    } as const;

    const {
        containerRef,
        handleProps,
        isDragging,
        position,
        resetPosition,
        setPosition,
    } = useDraggable({
        enabled: legendOpen,
        clampToViewport: true,
        viewportPadding: 8,
    });

    const {
        containerRef: maritimePanelRef,
        handleProps: maritimeHandleProps,
        isDragging: maritimeDragging,
        position: maritimePosition,
        resetPosition: resetMaritimePosition,
        setPosition: setMaritimePosition,
    } = useDraggable({
        enabled: maritimePanelOpen,
        clampToViewport: true,
        viewportPadding: 8,
    });

    useEffect(() => {
        if (!legendOpen) {
            resetPosition();
        }
    }, [legendOpen, resetPosition]);

    useEffect(() => {
        if (!maritimePanelOpen) {
            resetMaritimePosition();
        }
    }, [maritimePanelOpen, resetMaritimePosition]);

    useEffect(() => {
        const clampPanelToViewport = (
            element: HTMLElement | null,
            panelPosition: { x: number; y: number } | null,
            setPanelPosition: (next: { x: number; y: number }) => void,
        ) => {
            if (!element || !panelPosition) {
                return;
            }

            const rect = element.getBoundingClientRect();
            const minX = 8;
            const minY = 8;
            const maxX = window.innerWidth - rect.width - 8;
            const maxY = window.innerHeight - rect.height - 8;

            if (rect.left < minX || rect.top < minY || rect.right > window.innerWidth - 8 || rect.bottom > window.innerHeight - 8) {
                setPanelPosition({
                    x: Math.max(minX, Math.min(panelPosition.x, maxX)),
                    y: Math.max(minY, Math.min(panelPosition.y, maxY)),
                });
            }
        };

        const handleResize = () => {
            clampPanelToViewport(containerRef.current, position, setPosition);
            clampPanelToViewport(maritimePanelRef.current, maritimePosition, setMaritimePosition);
        };

        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, [containerRef, position, setPosition, maritimePanelRef, maritimePosition, setMaritimePosition]);

    const cameraControlsLocked = Boolean(forcedView);
    const showCameraNavigationControls = !cameraControlsLocked;

    const handleZoom = (delta: number) => {
        if (!adapter || !currentCamera || cameraControlsLocked) {
            return;
        }

        adapter.setCamera({
            ...currentCamera,
            zoom: Math.max(2, Math.min(18, currentCamera.zoom + delta)),
        });
    };

    const supportsBearingControl = adapter?.id === 'maplibre' || adapter?.id === 'maplibre-3d';
    const supportsPitchControl = adapter?.id === 'maplibre-3d';
    const supports3dLayerControls = adapter?.id === 'maplibre-3d';
    const shouldShowLayerControls = (showMapLayerControls && supports3dLayerControls) || (showLegend && !legendOpen);
    const bearing = currentCamera?.bearing ?? 0;
    const pitch = currentCamera?.pitch ?? 0;
    const pitchPercent = supportsPitchControl ? clamp(Math.round((pitch / MAX_3D_PITCH) * 100), 0, 100) : 0;

    const handleResetNorth = () => {
        if (suppressCameraControlClickRef.current) {
            suppressCameraControlClickRef.current = false;
            return;
        }

        if (!adapter || !currentCamera || cameraControlsLocked) {
            return;
        }

        adapter.setCamera({
            ...currentCamera,
            bearing: 0,
        });
    };

    useEffect(() => () => {
        removeCameraControlWindowListenersRef.current?.();
        removeCameraControlWindowListenersRef.current = null;
        cameraControlDragRef.current = null;
        cameraControlTargetRef.current = null;
    }, []);

    const removeCameraControlWindowListeners = () => {
        removeCameraControlWindowListenersRef.current?.();
        removeCameraControlWindowListenersRef.current = null;
    };

    const releaseCameraControlCapture = (pointerId: number) => {
        const target = cameraControlTargetRef.current;
        if (!target?.releasePointerCapture) {
            return;
        }

        try {
            if (!target.hasPointerCapture || target.hasPointerCapture(pointerId)) {
                target.releasePointerCapture(pointerId);
            }
        } catch {
            // Pointer capture is best-effort on mobile browsers.
        }
    };

    const updateCameraControlDrag = (event: CameraControlPointerEvent) => {
        const dragState = cameraControlDragRef.current;
        if (!dragState || dragState.pointerId !== event.pointerId || !adapter || cameraControlsLocked) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();

        const dx = event.clientX - dragState.lastX;
        const dy = event.clientY - dragState.lastY;
        const totalDistance = Math.hypot(event.clientX - dragState.startX, event.clientY - dragState.startY);
        const nextCamera: CameraState = {
            ...dragState.camera,
            bearing: normalizeBearing((dragState.camera.bearing ?? 0) + (dx * CAMERA_CONTROL_ROTATION_DEGREES_PER_PIXEL)),
            pitch: supportsPitchControl
                ? clamp((dragState.camera.pitch ?? 0) - (dy * CAMERA_CONTROL_PITCH_DEGREES_PER_PIXEL), 0, MAX_3D_PITCH)
                : dragState.camera.pitch,
        };

        if (totalDistance > CAMERA_CONTROL_DRAG_THRESHOLD_PIXELS) {
            suppressCameraControlClickRef.current = true;
        }

        cameraControlDragRef.current = {
            ...dragState,
            lastX: event.clientX,
            lastY: event.clientY,
            camera: nextCamera,
        };
        adapter.setCamera(nextCamera, { animate: false });
    };

    const endCameraControlDrag = (event: CameraControlPointerEvent) => {
        const dragState = cameraControlDragRef.current;
        if (!dragState || dragState.pointerId !== event.pointerId) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        releaseCameraControlCapture(dragState.pointerId);
        removeCameraControlWindowListeners();
        cameraControlDragRef.current = null;
        cameraControlTargetRef.current = null;
        if (suppressCameraControlClickRef.current) {
            window.setTimeout(() => {
                suppressCameraControlClickRef.current = false;
            }, 0);
        }
    };

    const handleCameraControlPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
        if (!adapter || !currentCamera || cameraControlsLocked || (event.pointerType === 'mouse' && event.button !== 0)) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        removeCameraControlWindowListeners();
        cameraControlDragRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            lastX: event.clientX,
            lastY: event.clientY,
            camera: currentCamera,
        };
        cameraControlTargetRef.current = event.currentTarget;
        suppressCameraControlClickRef.current = false;

        try {
            event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
            // Pointer capture is best-effort on mobile browsers.
        }

        const handleWindowPointerMove = (windowEvent: PointerEvent) => updateCameraControlDrag(windowEvent);
        const handleWindowPointerEnd = (windowEvent: PointerEvent) => endCameraControlDrag(windowEvent);
        window.addEventListener('pointermove', handleWindowPointerMove, { passive: false });
        window.addEventListener('pointerup', handleWindowPointerEnd);
        window.addEventListener('pointercancel', handleWindowPointerEnd);
        removeCameraControlWindowListenersRef.current = () => {
            window.removeEventListener('pointermove', handleWindowPointerMove);
            window.removeEventListener('pointerup', handleWindowPointerEnd);
            window.removeEventListener('pointercancel', handleWindowPointerEnd);
        };
    };

    const panelBg = uiTheme === 'LIGHT'
        ? 'bg-white/95 border-slate-200'
        : 'bg-[#1c1c1e]/95 border-white/10';
    const layerToggleActive = getThemeColors(isDarkMap ? 'DARK' : 'LIGHT', colorMode).primarySoft;
    const layerToggleInactive = isDarkMap
        ? 'bg-[#1c1c1e]/95 text-white/85 border-white/10 hover:bg-[#2c2c2e] hover:text-white'
        : 'bg-white/95 text-slate-700 border-slate-300 hover:bg-white hover:text-slate-950';
    const hudBg = isDarkMap
        ? 'bg-neutral-800/80 border-white/10 text-white/85'
        : 'bg-white/90 border-slate-300 text-slate-800';
    const textColor = uiTheme === 'LIGHT' ? 'text-slate-700' : 'text-gray-300';
    const textMuted = uiTheme === 'LIGHT' ? 'text-slate-500' : 'text-gray-500';
    const hoverBg = uiTheme === 'LIGHT' ? 'hover:bg-slate-100' : 'hover:bg-white/5';
    const inactiveBg = uiTheme === 'LIGHT' ? 'bg-slate-100 border-transparent text-slate-500' : 'bg-white/5 border-transparent text-gray-500';
    const headerBorder = uiTheme === 'LIGHT' ? 'border-slate-200' : 'border-white/10';
    const getProtectedSiteStyle = (category: ProtectedSiteCategory): React.CSSProperties => {
        const semantic = getSemanticColor(`SITE_${category}`, colorMode);
        return {
            color: semantic.color,
            borderColor: withAlpha(semantic.border, 0.6),
            backgroundColor: withAlpha(semantic.color, 0.12),
            boxShadow: `inset 0 0 8px ${withAlpha(semantic.color, 0.14)}`,
        };
    };
    const getProtectedSiteDotStyle = (category: ProtectedSiteCategory, active: boolean): React.CSSProperties => {
        if (!active) {
            return { backgroundColor: '#9ca3af' };
        }
        const semantic = getSemanticColor(`SITE_${category}`, colorMode);
        return {
            backgroundColor: semantic.color,
            boxShadow: `0 0 4px ${withAlpha(semantic.color, 0.9)}`,
        };
    };
    const layerControlButtons = [
        showMapLayerControls && supports3dLayerControls ? (
            <button
                key="terrain"
                type="button"
                aria-label="Toggle 3D terrain"
                aria-pressed={mapTerrainEnabled}
                title="Terrain"
                className={`flex h-7 w-7 pointer-coarse:h-9 pointer-coarse:w-9 items-center justify-center rounded-md border shadow-lg backdrop-blur-sm transition-colors ${mapTerrainEnabled ? layerToggleActive : layerToggleInactive}`}
                onClick={() => onSetMapTerrainEnabled?.(!mapTerrainEnabled)}
            >
                <Mountain className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
        ) : null,
        showMapLayerControls && supports3dLayerControls ? (
            <button
                key="buildings"
                type="button"
                aria-label="Toggle 3D buildings"
                aria-pressed={mapBuildingsEnabled}
                title="Buildings"
                className={`flex h-7 w-7 pointer-coarse:h-9 pointer-coarse:w-9 items-center justify-center rounded-md border shadow-lg backdrop-blur-sm transition-colors ${mapBuildingsEnabled ? layerToggleActive : layerToggleInactive}`}
                onClick={() => onSetMapBuildingsEnabled?.(!mapBuildingsEnabled)}
            >
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
        ) : null,
        showMapLayerControls && supports3dLayerControls ? (
            <button
                key="globe"
                type="button"
                aria-label="Toggle globe projection"
                aria-pressed={mapGlobeEnabled}
                title="Globe"
                className={`flex h-7 w-7 pointer-coarse:h-9 pointer-coarse:w-9 items-center justify-center rounded-md border shadow-lg backdrop-blur-sm transition-colors ${mapGlobeEnabled ? layerToggleActive : layerToggleInactive}`}
                onClick={() => onSetMapGlobeEnabled?.(!mapGlobeEnabled)}
            >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
        ) : null,
        showMapLayerControls && supports3dLayerControls ? (
            <button
                key="sky"
                type="button"
                aria-label="Toggle sky"
                aria-pressed={mapSkyEnabled}
                title="Sky"
                className={`flex h-7 w-7 pointer-coarse:h-9 pointer-coarse:w-9 items-center justify-center rounded-md border shadow-lg backdrop-blur-sm transition-colors ${mapSkyEnabled ? layerToggleActive : layerToggleInactive}`}
                onClick={() => onSetMapSkyEnabled?.(!mapSkyEnabled)}
            >
                <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
        ) : null,
        showMapLayerControls && onToggleMaritimeZone ? (
            <button
                key="maritime"
                type="button"
                aria-label="Toggle maritime zones panel"
                aria-pressed={maritimePanelOpen}
                title="Maritime zones"
                className={`flex h-7 w-7 pointer-coarse:h-9 pointer-coarse:w-9 items-center justify-center rounded-md border shadow-lg backdrop-blur-sm transition-colors ${maritimePanelOpen || mapMaritimeZones.length > 0 ? layerToggleActive : layerToggleInactive}`}
                onClick={() => setMaritimePanelOpen((open) => !open)}
            >
                <Waves className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
        ) : null,
        showLegend && !legendOpen ? (
            <button
                key="legend"
                type="button"
                onClick={() => setLegendOpen(true)}
                aria-label="Open map legend"
                title="Legend"
                className={`flex h-7 w-7 pointer-coarse:h-9 pointer-coarse:w-9 items-center justify-center rounded-md border shadow-lg backdrop-blur-sm transition-colors ${layerToggleInactive}`}
            >
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
        ) : null,
    ].filter((button): button is React.ReactElement => Boolean(button));
    const toggleMinimized = () => {
        setIsMinimized(!isMinimized);
        safeLocalStorage.setItem(MINIMIZED_KEY, isMinimized ? '0' : '1');
    };
    const canMinimize = showCameraNavigationControls || (shouldShowLayerControls && layerControlButtons.length > 0);
    const minimizeLabel = isMinimized ? 'Show map controls' : 'Minimize map controls';
    const MinimizeIcon = isMinimized ? SlidersHorizontal : Minimize2;
    const primaryLayerControls = layerControlButtons.slice(0, 3);
    const secondaryLayerControls = layerControlButtons.slice(3);
    const hasFloatingMapControls = (
        (shouldShowLayerControls && layerControlButtons.length > 0)
        || showCameraNavigationControls
        || Boolean(onNavigatePhase)
    );

    return (
        <>
            {showMapControls && hasFloatingMapControls && (
                <div
                    className={`absolute z-[400] transition-all duration-300 ease-in-out ${bottomPanelOpen ? '[@media(max-height:500px)]:hidden' : ''}`}
                    style={{
                        right: `calc(${rightOffsetPx}px + var(--safe-right))`,
                        bottom: `calc(${bottomControlsOffsetPx}px + var(--safe-bottom))`,
                    }}
                    onMouseDown={(event) => event.stopPropagation()}
                >
                    <div
                        className="flex items-start gap-1"
                        aria-label="Map controls"
                    >
                        {!isMinimized && shouldShowLayerControls && primaryLayerControls.length > 0 && (
                            <div className="flex flex-col items-center gap-1" aria-label="Map primary layer controls">
                                {primaryLayerControls}
                            </div>
                        )}
                        <div className="flex flex-col items-end gap-1">
                            <div className="flex items-start gap-1">
                                {!isMinimized && shouldShowLayerControls && secondaryLayerControls.length > 0 && (
                                    <div className="flex flex-col items-center gap-1" aria-label="Map secondary layer controls">
                                        {secondaryLayerControls}
                                    </div>
                                )}
                        {canMinimize && (
                        <div className="flex flex-col items-end justify-between gap-1 self-stretch">
                        {!isMinimized && showCameraNavigationControls && (
                        <div className="flex items-start gap-1">
                            <div className="flex flex-col" aria-label="Map zoom controls">
                                <button
                                    type="button"
                                    aria-label="Zoom in"
                                    className={`${layerToggleInactive} flex h-7 w-7 pointer-coarse:h-9 pointer-coarse:w-9 items-center justify-center rounded-t-md border shadow-lg backdrop-blur-sm transition-colors`}
                                    onClick={() => handleZoom(0.5)}
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                </button>
                                <button
                                    type="button"
                                    aria-label="Zoom out"
                                    className={`${layerToggleInactive} flex h-7 w-7 pointer-coarse:h-9 pointer-coarse:w-9 items-center justify-center rounded-b-md border border-t-0 shadow-lg backdrop-blur-sm transition-colors`}
                                    onClick={() => handleZoom(-0.5)}
                                >
                                    <Minus className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        {supportsBearingControl && currentCamera && (
                            <button
                                    type="button"
                                    aria-label={supportsPitchControl
                                        ? 'Reset map north. Drag left or right to rotate, drag up or down to tilt.'
                                        : 'Reset map north. Drag left or right to rotate.'}
                                    title={supportsPitchControl
                                        ? 'Reset north. Drag to rotate and tilt.'
                                        : 'Reset north. Drag to rotate.'}
                                    className={`${layerToggleInactive} group relative flex w-7 pointer-coarse:w-9 touch-none select-none flex-col items-center cursor-grab rounded-md border shadow-lg backdrop-blur-sm transition-colors active:cursor-grabbing ${supportsPitchControl ? 'h-[56px] pointer-coarse:h-[72px]' : 'h-7'}`}
                                    onClick={handleResetNorth}
                                    onPointerDown={handleCameraControlPointerDown}
                                >
                                    <svg viewBox="0 0 40 40" className="h-7 w-7 shrink-0" aria-hidden="true">
                                        <circle cx="20" cy="20" r="16.5" fill="none" stroke="currentColor" strokeWidth="0.5" opacity="0.18" />
                                        <circle cx="20" cy="20" r="13.5" fill="currentColor" opacity="0.04" />
                                        <path d="M20 2.6 L17.6 6.4 L22.4 6.4 Z" fill="currentColor" opacity="0.95" />
                                        <g style={{ transform: `rotate(${-bearing}deg)`, transformOrigin: '20px 20px' }}>
                                            {Array.from({ length: 24 }, (_, i) => {
                                                const angle = i * 15;
                                                const isCardinal = i % 6 === 0;
                                                const isMajor = i % 3 === 0;
                                                const len = isCardinal ? 2.6 : isMajor ? 1.8 : 1;
                                                const opacity = isCardinal ? 0 : isMajor ? 0.42 : 0.22;
                                                if (isCardinal) return null;
                                                return (
                                                    <line
                                                        key={i}
                                                        x1="20"
                                                        y1="6.8"
                                                        x2="20"
                                                        y2={6.8 + len}
                                                        stroke="currentColor"
                                                        strokeWidth={0.4}
                                                        opacity={opacity}
                                                        transform={`rotate(${angle} 20 20)`}
                                                    />
                                                );
                                            })}
                                            <path d="M20 6.6 L18.6 9.6 L21.4 9.6 Z" fill="#ef4444" />
                                            <text x="20" y="14.3" fontSize="4.6" fontWeight="700" textAnchor="middle" fill="#ef4444" style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', letterSpacing: '0.02em' }}>N</text>
                                            <text x="20" y="14.3" fontSize="3.6" fontWeight="600" textAnchor="middle" fill="currentColor" opacity="0.55" style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }} transform="rotate(90 20 20)">E</text>
                                            <text x="20" y="14.3" fontSize="3.6" fontWeight="600" textAnchor="middle" fill="currentColor" opacity="0.55" style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }} transform="rotate(180 20 20)">S</text>
                                            <text x="20" y="14.3" fontSize="3.6" fontWeight="600" textAnchor="middle" fill="currentColor" opacity="0.55" style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }} transform="rotate(270 20 20)">W</text>
                                        </g>
                                        <circle cx="20" cy="20" r="1" fill="currentColor" opacity="0.55" />
                                    </svg>
                                    {supportsPitchControl && (
                                        <div className="relative flex w-full flex-1 items-stretch px-1.5 pb-1 pt-0.5" aria-hidden="true">
                                            <div className="relative h-full w-full overflow-hidden rounded-[3px] border border-current/15 bg-current/[0.04]">
                                                <div
                                                    className="absolute inset-x-0 bg-current/[0.07]"
                                                    style={{ top: 0, height: `${100 - pitchPercent}%` }}
                                                />
                                                <div
                                                    className="absolute inset-x-0 h-px bg-current/75"
                                                    style={{ top: `${100 - pitchPercent}%` }}
                                                />
                                                <span className="absolute left-1/2 top-1/2 h-[5px] w-2 -translate-x-1/2 -translate-y-1/2 border border-current/80" />
                                                <span className="absolute left-0.5 top-1/2 h-px w-[3px] -translate-y-1/2 bg-current/40" />
                                                <span className="absolute right-0.5 top-1/2 h-px w-[3px] -translate-y-1/2 bg-current/40" />
                                            </div>
                                        </div>
                                    )}
                            </button>
                        )}
                        </div>
                        )}
                            <button
                                type="button"
                                aria-label={minimizeLabel}
                                aria-expanded={!isMinimized}
                                title={minimizeLabel}
                                className={`${layerToggleInactive} ${isMinimized ? 'w-7 pointer-coarse:w-9' : 'w-full'} flex h-7 pointer-coarse:h-9 items-center justify-center rounded-md border shadow-lg backdrop-blur-sm transition-colors`}
                                onClick={toggleMinimized}
                            >
                                <MinimizeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                        </div>
                        )}
                        </div>
                        {onNavigatePhase && (
                            <div className="flex" aria-label="Phase navigation">
                                <button
                                    type="button"
                                    aria-label="Previous phase"
                                    title="Previous phase"
                                    disabled={!canPrevPhase}
                                    className={`${layerToggleInactive} flex h-7 w-7 pointer-coarse:h-9 pointer-coarse:w-9 items-center justify-center rounded-l-md border shadow-lg backdrop-blur-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed`}
                                    onClick={() => onNavigatePhase(-1)}
                                >
                                    <ChevronLeft className="w-3.5 h-3.5" />
                                </button>
                                {typeof phaseCount === 'number' && phaseCount > 0 && (
                                    <div
                                        className={`${layerToggleInactive} flex h-7 min-w-[36px] pointer-coarse:h-9 items-center justify-center border border-l-0 px-1.5 text-[10px] font-mono font-semibold tabular-nums shadow-lg backdrop-blur-sm select-none`}
                                        aria-label={`Phase ${(currentPhaseIndex ?? 0) + 1} of ${phaseCount}`}
                                        title={`Phase ${(currentPhaseIndex ?? 0) + 1} of ${phaseCount}`}
                                    >
                                        {(currentPhaseIndex ?? 0) + 1}/{phaseCount}
                                    </div>
                                )}
                                <button
                                    type="button"
                                    aria-label="Next phase"
                                    title="Next phase"
                                    disabled={!canNextPhase}
                                    className={`${layerToggleInactive} flex h-7 w-7 pointer-coarse:h-9 pointer-coarse:w-9 items-center justify-center rounded-r-md border border-l-0 shadow-lg backdrop-blur-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed`}
                                    onClick={() => onNavigatePhase(1)}
                                >
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}
                        </div>
                    </div>
                </div>
            )}

            {showMapControls && (
                <div
                    className={`absolute z-[400] rounded-lg border px-2 py-1.5 shadow-lg backdrop-blur-sm ${hudBg} ${bottomPanelOpen ? '[@media(max-height:500px)]:hidden' : ''}`}
                    style={{
                        left: `calc(${leftOffsetPx}px + var(--safe-left))`,
                        bottom: `calc(${(bottomPanelOpen ? scaledBottomHeight : 0) + (bottomPanelOpen ? 16 : 32)}px + var(--safe-bottom))`,
                    }}
                    onMouseDown={(event) => event.stopPropagation()}
                    aria-label={`Map scale: ${scaleLabel}`}
                >
                    <div className="text-[10px] font-medium mb-0.5">
                        {scaleLabel}
                    </div>
                    <div
                        className={`h-1 border-l-2 border-r-2 border-b-2 ${isDarkMap ? 'border-white/75' : 'border-slate-700'}`}
                        style={{ width: `${scaleWidth}px` }}
                    />
                    <div className="mt-1 min-h-3 text-[10px] font-mono pointer-coarse:hidden" aria-live="polite">
                        {coordinateText ?? 'Move cursor for coordinates'}
                    </div>
                </div>
            )}

            {showLegend && !legendOpen && !showMapControls && (
                <div className="fixed z-[400] transition-all duration-300 ease-in-out" style={legendDefaultPos}>
                    <button
                        type="button"
                        onClick={() => setLegendOpen(true)}
                        aria-label="Open map legend"
                        className={`${zoomButtonBg} p-2 rounded-lg border shadow-lg`}
                    >
                        <Info className="w-5 h-5" />
                    </button>
                </div>
            )}

            {maritimePanelOpen && onToggleMaritimeZone && (
                <div
                    ref={maritimePanelRef}
                    style={maritimePosition ? {
                        left: `${maritimePosition.x}px`,
                        top: `${maritimePosition.y}px`,
                        right: 'auto',
                        bottom: 'auto',
                    } : maritimeDefaultPos}
                    className={`fixed z-[400] ${panelBg} backdrop-blur-md border rounded-xl shadow-2xl w-64 max-w-[calc(100vw-16px)] p-3 flex flex-col gap-2 transition-shadow ${maritimeDragging ? 'shadow-[0_0_30px_rgba(59,130,246,0.3)] scale-[1.02] select-none ring-1 ring-blue-500/50 z-[2000]' : 'transition-all duration-300'}`}
                    onMouseDown={(event) => event.stopPropagation()}
                >
                    <div
                        {...maritimeHandleProps}
                        className={`flex justify-between items-center border-b ${headerBorder} pb-2 cursor-grab active:cursor-grabbing group select-none`}
                    >
                        <div className="flex items-center gap-2">
                            <GripHorizontal className={`w-3 h-3 ${textMuted} transition-colors group-hover:text-blue-400`} />
                            <span className={`text-[10px] font-bold ${textMuted} uppercase tracking-[0.2em] group-hover:text-blue-400 transition-colors`}>
                                Maritime zones
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setMaritimePanelOpen(false)}
                            aria-label="Close maritime zones panel"
                            className={`p-1 ${hoverBg} rounded transition-colors`}
                        >
                            <X className={`w-4 h-4 ${textMuted}`} />
                        </button>
                    </div>
                    <div className="flex flex-col">
                        {MARITIME_ZONE_DEFINITIONS.map((zone) => (
                            <label
                                key={zone.key}
                                className={`flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-[11px] ${textColor} ${hoverBg}`}
                            >
                                <input
                                    type="checkbox"
                                    className="h-3 w-3 accent-current"
                                    checked={mapMaritimeZones.includes(zone.key)}
                                    onChange={() => onToggleMaritimeZone(zone.key)}
                                />
                                <span
                                    aria-hidden="true"
                                    className={`inline-block w-3 shrink-0 rounded-sm ${zone.kind === 'line' ? 'h-0.5' : 'h-3'}`}
                                    style={{
                                        backgroundColor: zone.kind === 'line' ? zone.color : withAlpha(zone.color, 0.35),
                                        border: zone.kind === 'line' ? undefined : `1px solid ${zone.color}`,
                                    }}
                                />
                                <span className="min-w-0 truncate" title={zone.label}>{zone.label}</span>
                            </label>
                        ))}
                    </div>
                </div>
            )}

            {showLegend && legendOpen && (
                <div
                    ref={containerRef}
                    style={position ? {
                        left: `${position.x}px`,
                        top: `${position.y}px`,
                        right: 'auto',
                        bottom: 'auto',
                    } : legendDefaultPos}
                    className={`fixed z-[400] ${panelBg} backdrop-blur-md border rounded-xl shadow-2xl w-64 max-w-[calc(100vw-16px)] p-3 flex flex-col gap-3 transition-shadow ${isDragging ? 'shadow-[0_0_30px_rgba(59,130,246,0.3)] scale-[1.02] select-none ring-1 ring-blue-500/50 z-[2000]' : 'transition-all duration-300'}`}
                    onMouseDown={(event) => event.stopPropagation()}
                >
                    <div
                        {...handleProps}
                        className={`flex justify-between items-center border-b ${headerBorder} pb-2 cursor-grab active:cursor-grabbing group select-none`}
                    >
                        <div className="flex items-center gap-2">
                            <GripHorizontal className={`w-3 h-3 ${textMuted} transition-colors group-hover:text-blue-400`} />
                            <span className={`text-[10px] font-bold ${textMuted} uppercase tracking-[0.2em] group-hover:text-blue-400 transition-colors`}>
                                Legend
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setLegendOpen(false)}
                            aria-label="Close legend"
                            className={`p-1 ${hoverBg} rounded transition-colors`}
                        >
                            <X className={`w-4 h-4 ${textMuted}`} />
                        </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 max-h-28 overflow-y-auto custom-scrollbar pr-1">
                        {factions.map((faction) => {
                            const isVisible = visibleFactions.includes(faction.id);
                            const color = getFactionColor(faction.id, factions, colorMode, mapTheme);
                            return (
                                <button
                                    key={faction.id}
                                    type="button"
                                    onClick={() => onToggleFactionVisibility(faction.id)}
                                    aria-pressed={isVisible}
                                    className={`flex items-center gap-2 p-1 rounded ${hoverBg} cursor-pointer transition-all ${isVisible ? 'opacity-100' : 'opacity-30'}`}
                                >
                                    <div className="w-2.5 h-2.5 rounded-sm shadow-sm shrink-0" style={{ backgroundColor: color }} />
                                    <span className={`text-[9px] ${textColor} font-bold uppercase truncate select-none tracking-tight`}>
                                        {faction.label}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    <div className={`border-t ${headerBorder} pt-2`}>
                        <span className={`text-[9px] font-bold ${textMuted} uppercase mb-2 block tracking-wider`}>
                            Intel Layers
                        </span>
                        <div className="grid grid-cols-1 gap-1">
                            {[
                                { category: 'SCHOOL' as const, label: 'Educational', icon: GraduationCap },
                                { category: 'HOSPITAL' as const, label: 'Medical', icon: Plus },
                                { category: 'RELIGIOUS' as const, label: 'Cultural', icon: BookOpen },
                            ].map(({ category, label, icon: Icon }) => {
                                const isActive = activeSiteCategories.includes(category);
                                return (
                                    <button
                                        key={category}
                                        type="button"
                                        onClick={() => onToggleSiteCategory?.(category)}
                                        aria-pressed={isActive}
                                        aria-label={`${isActive ? 'Hide' : 'Show'} ${label.toLowerCase()} sites`}
                                        style={isActive ? getProtectedSiteStyle(category) : undefined}
                                        className={`flex items-center justify-between p-1.5 rounded border transition-all ${isActive ? '' : `${inactiveBg} ${hoverBg}`}`}
                                    >
                                        <div className="flex items-center gap-2">
                                            <Icon className="w-3 h-3" />
                                            <span className="text-[9px] font-bold uppercase">{label}</span>
                                        </div>
                                        <div className="w-1 h-1 rounded-full" style={getProtectedSiteDotStyle(category, isActive)} />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default React.memo(MapEngineOverlayChrome);
