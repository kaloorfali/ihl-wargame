'use client';

import React, { createContext, useContext, useState, useCallback, useEffect, useMemo, ReactNode } from 'react';
import { TempShape, BoundingBox, CameraState, ViewMode, DataProviderId } from '../types';
import { safeWindow } from '../utils/browserGuards';
import {
    MOBILE_BREAKPOINT,
    type PanelVisibilityState,
    createClosedPanelVisibility,
    persistPanelVisibility,
    readStoredPanelVisibility,
    resolvePanelVisibility,
} from '../utils/panelVisibility';

function arePanelStatesEqual(a: PanelVisibilityState, b: PanelVisibilityState): boolean {
    return a.leftOpen === b.leftOpen
        && a.rightOpen === b.rightOpen
        && a.bottomOpen === b.bottomOpen;
}

interface UIContextType {
    // Panel visibility
    leftOpen: boolean;
    setLeftOpen: React.Dispatch<React.SetStateAction<boolean>>;
    rightOpen: boolean;
    setRightOpen: React.Dispatch<React.SetStateAction<boolean>>;
    bottomOpen: boolean;
    setBottomOpen: React.Dispatch<React.SetStateAction<boolean>>;
    isMobileViewport: boolean;
    applyPanelVisibility: React.Dispatch<React.SetStateAction<PanelVisibilityState>>;
    closePanels: () => void;

    // Modals
    isSettingsOpen: boolean;
    setIsSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;
    isDrillsOpen: boolean;
    setIsDrillsOpen: React.Dispatch<React.SetStateAction<boolean>>;
    isProfileOpen: boolean;
    setIsProfileOpen: React.Dispatch<React.SetStateAction<boolean>>;

    // Temp Shapes & AI Context
    tempShapes: TempShape[];
    setTempShapes: React.Dispatch<React.SetStateAction<TempShape[]>>;
    viewportBounds: BoundingBox | undefined;
    setViewportBounds: React.Dispatch<React.SetStateAction<BoundingBox | undefined>>;
    aiCameraView: CameraState | undefined;
    setAiCameraView: React.Dispatch<React.SetStateAction<CameraState | undefined>>;

    // View Mode & Data Provider
    viewMode: ViewMode;
    setViewMode: React.Dispatch<React.SetStateAction<ViewMode>>;
    dataProvider: DataProviderId;
    setDataProvider: React.Dispatch<React.SetStateAction<DataProviderId>>;

    // Toggle actions
    toggleLeft: () => void;
    toggleRight: () => void;
    toggleBottom: () => void;

    // Modal actions
    openSettings: () => void;
    closeSettings: () => void;
    openDrills: () => void;
    closeDrills: () => void;
    openProfile: () => void;
    closeProfile: () => void;
}

const UIContext = createContext<UIContextType | null>(null);

interface UIProviderProps {
    children: ReactNode;
}

export const UIProvider: React.FC<UIProviderProps> = ({ children }) => {
    const initialIsMobileViewport = safeWindow.innerWidth < MOBILE_BREAKPOINT;

    // Panel visibility
    const [isMobileViewport, setIsMobileViewport] = useState(initialIsMobileViewport);
    const [panelVisibility, setPanelVisibilityState] = useState<PanelVisibilityState>(() => resolvePanelVisibility({
        isMobile: initialIsMobileViewport,
        storedState: readStoredPanelVisibility(),
    }));
    const { leftOpen, rightOpen, bottomOpen } = panelVisibility;

    // Modals
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [isDrillsOpen, setIsDrillsOpen] = useState(false);
    const [isProfileOpen, setIsProfileOpen] = useState(false);

    // Temp Shapes & AI Context
    const [tempShapes, setTempShapes] = useState<TempShape[]>([]);
    const [viewportBounds, setViewportBounds] = useState<BoundingBox | undefined>(undefined);
    const [aiCameraView, setAiCameraView] = useState<CameraState | undefined>(undefined);

    // View Mode & Data Provider
    const [viewMode, setViewMode] = useState<ViewMode>('STANDARD');
    const [dataProvider, setDataProvider] = useState<DataProviderId>('OSM');

    // Detect mobile viewport
    useEffect(() => {
        const checkMobile = () => setIsMobileViewport(window.innerWidth < MOBILE_BREAKPOINT);
        checkMobile();
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);

    // Persist panel visibility for startup and legacy scenario fallback.
    useEffect(() => {
        persistPanelVisibility(panelVisibility);
    }, [panelVisibility]);

    // Re-resolve panel state when the viewport crosses the mobile breakpoint.
    useEffect(() => {
        setPanelVisibilityState(prev => {
            const next = resolvePanelVisibility({
                isMobile: isMobileViewport,
                storedState: prev,
            });
            return arePanelStatesEqual(prev, next) ? prev : next;
        });
    }, [isMobileViewport]);

    const applyPanelVisibility = useCallback((value: React.SetStateAction<PanelVisibilityState>) => {
        setPanelVisibilityState(prev => {
            const next = typeof value === 'function' ? value(prev) : value;
            const resolved = resolvePanelVisibility({
                isMobile: isMobileViewport,
                storedState: next,
            });
            return arePanelStatesEqual(prev, resolved) ? prev : resolved;
        });
    }, [isMobileViewport]);

    const setLeftOpen = useCallback((value: React.SetStateAction<boolean>) => {
        applyPanelVisibility(prev => {
            const nextLeftOpen = typeof value === 'function' ? value(prev.leftOpen) : value;
            if (nextLeftOpen && isMobileViewport) {
                return {
                    leftOpen: true,
                    rightOpen: false,
                    bottomOpen: false,
                };
            }

            return {
                ...prev,
                leftOpen: nextLeftOpen,
            };
        });
    }, [applyPanelVisibility, isMobileViewport]);

    const setRightOpen = useCallback((value: React.SetStateAction<boolean>) => {
        applyPanelVisibility(prev => {
            const nextRightOpen = typeof value === 'function' ? value(prev.rightOpen) : value;
            if (nextRightOpen && isMobileViewport) {
                return {
                    leftOpen: false,
                    rightOpen: true,
                    bottomOpen: false,
                };
            }

            return {
                ...prev,
                rightOpen: nextRightOpen,
            };
        });
    }, [applyPanelVisibility, isMobileViewport]);

    const setBottomOpen = useCallback((value: React.SetStateAction<boolean>) => {
        applyPanelVisibility(prev => {
            const nextBottomOpen = typeof value === 'function' ? value(prev.bottomOpen) : value;
            if (nextBottomOpen && isMobileViewport) {
                return {
                    leftOpen: false,
                    rightOpen: false,
                    bottomOpen: true,
                };
            }

            return {
                ...prev,
                bottomOpen: nextBottomOpen,
            };
        });
    }, [applyPanelVisibility, isMobileViewport]);

    // Toggle functions
    const toggleLeft = useCallback(() => setLeftOpen(prev => !prev), [setLeftOpen]);
    const toggleRight = useCallback(() => setRightOpen(prev => !prev), [setRightOpen]);
    const toggleBottom = useCallback(() => setBottomOpen(prev => !prev), [setBottomOpen]);
    const closePanels = useCallback(() => applyPanelVisibility(createClosedPanelVisibility()), [applyPanelVisibility]);

    // Modal handlers
    const openSettings = useCallback(() => setIsSettingsOpen(true), []);
    const closeSettings = useCallback(() => setIsSettingsOpen(false), []);
    const openDrills = useCallback(() => setIsDrillsOpen(true), []);
    const closeDrills = useCallback(() => setIsDrillsOpen(false), []);
    const openProfile = useCallback(() => setIsProfileOpen(true), []);
    const closeProfile = useCallback(() => setIsProfileOpen(false), []);

    const value: UIContextType = useMemo(() => ({
        leftOpen,
        setLeftOpen,
        rightOpen,
        setRightOpen,
        bottomOpen,
        setBottomOpen,
        isMobileViewport,
        applyPanelVisibility,
        closePanels,
        isSettingsOpen,
        setIsSettingsOpen,
        isDrillsOpen,
        setIsDrillsOpen,
        isProfileOpen,
        setIsProfileOpen,
        tempShapes,
        setTempShapes,
        viewportBounds,
        setViewportBounds,
        aiCameraView,
        setAiCameraView,
        viewMode,
        setViewMode,
        dataProvider,
        setDataProvider,
        toggleLeft,
        toggleRight,
        toggleBottom,
        openSettings,
        closeSettings,
        openDrills,
        closeDrills,
        openProfile,
        closeProfile,
    }), [
        leftOpen,
        setLeftOpen,
        rightOpen,
        setRightOpen,
        bottomOpen,
        setBottomOpen,
        isMobileViewport,
        applyPanelVisibility,
        closePanels,
        isSettingsOpen,
        isDrillsOpen,
        isProfileOpen,
        tempShapes,
        viewportBounds,
        aiCameraView,
        viewMode,
        dataProvider,
        toggleLeft,
        toggleRight,
        toggleBottom,
        openSettings,
        closeSettings,
        openDrills,
        closeDrills,
        openProfile,
        closeProfile,
    ]);

    return (
        <UIContext.Provider value={value}>
            {children}
        </UIContext.Provider>
    );
};

export const useUIContext = (): UIContextType => {
    const context = useContext(UIContext);
    if (!context) {
        throw new Error('useUIContext must be used within a UIProvider');
    }
    return context;
};

export { UIContext };
