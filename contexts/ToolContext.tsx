'use client';

import React, { createContext, useContext, useState, useCallback, useEffect, useMemo, ReactNode } from 'react';
import { Faction, ToolMode, UnitType, Selection, ArrowType, MapArrowPathMode } from '../types';

interface ToolContextType {
    // Tool state
    toolMode: ToolMode;
    setToolMode: React.Dispatch<React.SetStateAction<ToolMode>>;

    // Selection state
    selectedFaction: Faction;
    setSelectedFaction: React.Dispatch<React.SetStateAction<Faction>>;
    selectedUnitType: UnitType;
    setSelectedUnitType: React.Dispatch<React.SetStateAction<UnitType>>;
    selection: Selection;
    setSelection: React.Dispatch<React.SetStateAction<Selection>>;

    // Arrow state
    activeArrowType: ArrowType;
    setActiveArrowType: React.Dispatch<React.SetStateAction<ArrowType>>;
    activeArrowPathMode: MapArrowPathMode;
    setActiveArrowPathMode: React.Dispatch<React.SetStateAction<MapArrowPathMode>>;

    // Modifier key state
    isShiftKeyPressed: boolean;

    // Actions
    handleSelectUnitType: (type: string) => void;
    resetToolState: () => void;
}

const ToolContext = createContext<ToolContextType | null>(null);

interface ToolProviderProps {
    children: ReactNode;
}

export const ToolProvider: React.FC<ToolProviderProps> = ({ children }) => {
    const [toolMode, setToolMode] = useState<ToolMode>(ToolMode.SELECT);
    const [selectedFaction, setSelectedFaction] = useState<Faction>(Faction.BLUE);
    const [selectedUnitType, setSelectedUnitType] = useState<UnitType>('INFANTRY');
    const [selection, setSelection] = useState<Selection>(null);
    const [activeArrowType, setActiveArrowType] = useState<ArrowType>('MOVEMENT');
    const [activeArrowPathMode, setActiveArrowPathMode] = useState<MapArrowPathMode>('STRAIGHT');
    const [isShiftKeyPressed, setIsShiftKeyPressed] = useState(false);

    // Track shift key state globally
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Shift') setIsShiftKeyPressed(true);
        };
        const handleKeyUp = (e: KeyboardEvent) => {
            if (e.key === 'Shift') setIsShiftKeyPressed(false);
        };
        // Reset when window loses focus (e.g., switching tabs while holding shift)
        const handleBlur = () => setIsShiftKeyPressed(false);

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        window.addEventListener('blur', handleBlur);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
            window.removeEventListener('blur', handleBlur);
        };
    }, []);

    const handleSelectUnitType = useCallback((type: string) => {
        setSelectedUnitType(type);
        setToolMode(ToolMode.PLACE_UNIT);
    }, []);

    const resetToolState = useCallback(() => {
        setToolMode(ToolMode.SELECT);
        setSelection(null);
    }, []);

    const value: ToolContextType = useMemo(() => ({
        toolMode,
        setToolMode,
        selectedFaction,
        setSelectedFaction,
        selectedUnitType,
        setSelectedUnitType,
        selection,
        setSelection,
        activeArrowType,
        setActiveArrowType,
        activeArrowPathMode,
        setActiveArrowPathMode,
        isShiftKeyPressed,
        handleSelectUnitType,
        resetToolState,
    }), [
        toolMode,
        selectedFaction,
        selectedUnitType,
        selection,
        activeArrowType,
        activeArrowPathMode,
        isShiftKeyPressed,
        handleSelectUnitType,
        resetToolState,
    ]);

    return (
        <ToolContext.Provider value={value}>
            {children}
        </ToolContext.Provider>
    );
};

export const useToolContext = (): ToolContextType => {
    const context = useContext(ToolContext);
    if (!context) {
        throw new Error('useToolContext must be used within a ToolProvider');
    }
    return context;
};

export { ToolContext };
