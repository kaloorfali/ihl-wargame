import React from 'react';
import { SlidersHorizontal, ChevronDown, ChevronRight, CircleDot, Crosshair, Grid3X3, Hexagon } from 'lucide-react';
import { ColorMode, GridSnapAnchor, UiTheme } from '../../types';
import { gridSizeMetersToKilometers, normalizeGridSizeMeters } from '../../utils/spatial';
import { getThemeColors } from '../../utils/themeColors';

interface ToolbarSettingsProps {
    isExpanded?: boolean;
    onToggleExpanded?: () => void;
    showSectionToggle?: boolean;
    className?: string;
    contentClassName?: string;
    showGrid: boolean;
    setShowGrid: (enabled: boolean) => void;
    snapToGrid: boolean;
    setSnapToGrid: (enabled: boolean) => void;
    symbolSize: number;
    setSymbolSize: (size: number) => void;
    arrowThickness: number;
    setArrowThickness: (size: number) => void;
    gridType: 'RECT' | 'HEX';
    setGridType: (type: 'RECT' | 'HEX') => void;
    gridSize: number;
    setGridSize: (size: number) => void;
    gridSnapAnchor: GridSnapAnchor;
    setGridSnapAnchor: (anchor: GridSnapAnchor) => void;
    showLabels: boolean;
    setShowLabels: (show: boolean) => void;
    showUnitLabels: boolean;
    setShowUnitLabels: (show: boolean) => void;
    showStatus: boolean;
    setShowStatus: (show: boolean) => void;
    uiTheme: UiTheme;
    colorMode: ColorMode;
}

const ToolbarSettings: React.FC<ToolbarSettingsProps> = ({
    isExpanded = false,
    onToggleExpanded,
    showSectionToggle = true,
    className,
    contentClassName,
    showGrid,
    setShowGrid,
    snapToGrid,
    setSnapToGrid,
    symbolSize, setSymbolSize,
    arrowThickness, setArrowThickness,
    gridType, setGridType,
    gridSize, setGridSize,
    gridSnapAnchor, setGridSnapAnchor,
    showLabels, setShowLabels,
    showUnitLabels, setShowUnitLabels,
    showStatus, setShowStatus,
    uiTheme,
    colorMode,
}) => {
    const gridSizeKm = gridSizeMetersToKilometers(gridSize);
    const themeColors = getThemeColors(uiTheme, colorMode);
    const textMuted = themeColors.textMuted;
    const gridBtnBase = `flex-1 py-1.5 rounded text-[10px] font-bold flex items-center justify-center gap-1 border`;
    const gridBtnActive = themeColors.primarySoft;
    const gridBtnInactive = uiTheme === 'LIGHT' ? `bg-gray-100 border-transparent text-gray-500 hover:bg-gray-200` : `bg-white/5 border-transparent text-gray-500 hover:bg-white/10`;
    const sliderBg = uiTheme === 'LIGHT' ? 'bg-gray-300' : 'bg-gray-700';
    const shouldShowContent = showSectionToggle ? isExpanded : true;
    const rootClassName = className ?? (showSectionToggle ? 'mt-auto pt-2' : '');
    const contentClasses = contentClassName ?? 'animate-in slide-in-from-top-2 fade-in duration-200 space-y-4 pb-2';
    const handleToggleShowGrid = () => {
        const nextShowGrid = !showGrid;
        setShowGrid(nextShowGrid);
        if (!nextShowGrid && snapToGrid) {
            setSnapToGrid(false);
        }
    };
    const handleToggleSnapToGrid = () => {
        const nextSnapToGrid = !snapToGrid;
        if (nextSnapToGrid && !showGrid) {
            setShowGrid(true);
        }
        setSnapToGrid(nextSnapToGrid);
    };

    const content = (
        <div className={contentClasses}>
                    <div className="px-2">
                        <div className={`flex justify-between text-[10px] ${textMuted} mb-1`}>
                            <span>Symbol Size</span>
                            <span>{symbolSize}px</span>
                        </div>
                        <input 
                            type="range" min="6" max="64" step="2"
                            value={symbolSize}
                            onChange={(e) => setSymbolSize(parseInt(e.target.value))}
                            aria-label="Symbol size"
                            className={`w-full h-1 rounded-lg appearance-none cursor-pointer ${themeColors.primarySliderAccent} ${sliderBg}`}
                        />
                    </div>
                    <div className="px-2">
                        <div className={`flex justify-between text-[10px] ${textMuted} mb-1`}>
                            <span>Arrow Width</span>
                            <span>{arrowThickness}px</span>
                        </div>
                        <input 
                            type="range" min="2" max="20" step="1"
                            value={arrowThickness}
                            onChange={(e) => setArrowThickness(parseInt(e.target.value))}
                            aria-label="Arrow width"
                            className={`w-full h-1 rounded-lg appearance-none cursor-pointer ${themeColors.primarySliderAccent} ${sliderBg}`}
                        />
                    </div>

                    <div className="px-2">
                        <div className="flex items-center justify-between mb-3">
                            <span className={`text-[10px] ${textMuted}`}>Show Grid</span>
                            <button
                                type="button"
                                onClick={handleToggleShowGrid}
                                aria-label="Show grid"
                                aria-pressed={showGrid}
                                className={`w-8 h-4 rounded-full relative transition-colors duration-200 focus:outline-none ${
                                    showGrid ? themeColors.primaryToggleOn : 'bg-gray-500'
                                }`}
                            >
                                <div className={`absolute top-0.5 left-0.5 w-3 h-3 bg-white rounded-full transition-transform duration-200 shadow-sm ${
                                    showGrid ? 'translate-x-4' : 'translate-x-0'
                                }`} />
                            </button>
                        </div>

                        <div className="flex items-center justify-between mb-3">
                            <span className={`text-[10px] ${textMuted}`}>Snap to Grid</span>
                            <button
                                type="button"
                                onClick={handleToggleSnapToGrid}
                                aria-label="Snap to grid"
                                aria-pressed={snapToGrid}
                                className={`w-8 h-4 rounded-full relative transition-colors duration-200 focus:outline-none ${
                                    snapToGrid ? themeColors.primaryToggleOn : 'bg-gray-500'
                                }`}
                            >
                                <div className={`absolute top-0.5 left-0.5 w-3 h-3 bg-white rounded-full transition-transform duration-200 shadow-sm ${
                                    snapToGrid ? 'translate-x-4' : 'translate-x-0'
                                }`} />
                            </button>
                        </div>

                        <span className={`text-[10px] ${textMuted} mb-2 block`}>Snap Point</span>
                        <div className="flex gap-1 mb-3">
                            <button
                                type="button"
                                onClick={() => setGridSnapAnchor('JUNCTION')}
                                aria-pressed={gridSnapAnchor === 'JUNCTION'}
                                className={`${gridBtnBase} ${gridSnapAnchor === 'JUNCTION' ? gridBtnActive : gridBtnInactive}`}
                            >
                                <Crosshair className="w-3 h-3" /> Junction
                            </button>
                            <button
                                type="button"
                                onClick={() => setGridSnapAnchor('CENTER')}
                                aria-pressed={gridSnapAnchor === 'CENTER'}
                                className={`${gridBtnBase} ${gridSnapAnchor === 'CENTER' ? gridBtnActive : gridBtnInactive}`}
                            >
                                <CircleDot className="w-3 h-3" /> Center
                            </button>
                        </div>

                        <span className={`text-[10px] ${textMuted} mb-2 block`}>Grid Type</span>
                        <div className="flex gap-1 mb-3">
                            <button
                                type="button"
                                onClick={() => setGridType('RECT')}
                                aria-pressed={gridType === 'RECT'}
                                className={`${gridBtnBase} ${gridType === 'RECT' ? gridBtnActive : gridBtnInactive}`}
                            >
                                <Grid3X3 className="w-3 h-3" /> Square
                            </button>
                            <button
                                type="button"
                                onClick={() => setGridType('HEX')}
                                aria-pressed={gridType === 'HEX'}
                                className={`${gridBtnBase} ${gridType === 'HEX' ? gridBtnActive : gridBtnInactive}`}
                            >
                                <Hexagon className="w-3 h-3" /> Hex
                            </button>
                        </div>

                        <div className={`flex justify-between text-[10px] ${textMuted} mb-1`}>
                            <span>Grid Scale</span>
                            <span>{gridSizeKm.toFixed(gridSizeKm <= 1 ? 1 : 0)} km</span>
                        </div>
                        <input 
                            type="range" min="0.5" max="500" step="0.5"
                            value={gridSizeKm}
                            onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                setGridSize(normalizeGridSizeMeters(val, 'kilometers'));
                            }}
                            aria-label="Grid scale"
                            className={`w-full h-1 rounded-lg appearance-none cursor-pointer ${themeColors.primarySliderAccent} ${sliderBg}`}
                        />
                    </div>

                    <div className="px-2 flex items-center justify-between">
                        <span className={`text-[10px] ${textMuted}`}>Show Names</span>
                        <button
                            type="button"
                            onClick={() => setShowLabels(!showLabels)}
                            aria-label="Show names"
                            aria-pressed={showLabels}
                            className={`w-8 h-4 rounded-full relative transition-colors duration-200 focus:outline-none ${
                                showLabels ? themeColors.primaryToggleOn : 'bg-gray-500'
                            }`}
                        >
                            <div className={`absolute top-0.5 left-0.5 w-3 h-3 bg-white rounded-full transition-transform duration-200 shadow-sm ${
                                showLabels ? 'translate-x-4' : 'translate-x-0'
                            }`} />
                        </button>
                    </div>

                     <div className="px-2 flex items-center justify-between">
                        <span className={`text-[10px] ${textMuted}`}>Show Label</span>
                        <button
                            type="button"
                            onClick={() => setShowUnitLabels(!showUnitLabels)}
                            aria-label="Show label"
                            aria-pressed={showUnitLabels}
                            className={`w-8 h-4 rounded-full relative transition-colors duration-200 focus:outline-none ${
                                showUnitLabels ? themeColors.primaryToggleOn : 'bg-gray-500'
                            }`}
                        >
                            <div className={`absolute top-0.5 left-0.5 w-3 h-3 bg-white rounded-full transition-transform duration-200 shadow-sm ${
                                showUnitLabels ? 'translate-x-4' : 'translate-x-0'
                            }`} />
                        </button>
                    </div>

                    <div className="px-2 flex items-center justify-between">
                        <span className={`text-[10px] ${textMuted}`}>Show Status</span>
                        <button
                            type="button"
                            onClick={() => setShowStatus(!showStatus)}
                            aria-label="Show status"
                            aria-pressed={showStatus}
                            className={`w-8 h-4 rounded-full relative transition-colors duration-200 focus:outline-none ${
                                showStatus ? themeColors.primaryToggleOn : 'bg-gray-500'
                            }`}
                        >
                            <div className={`absolute top-0.5 left-0.5 w-3 h-3 bg-white rounded-full transition-transform duration-200 shadow-sm ${
                                showStatus ? 'translate-x-4' : 'translate-x-0'
                            }`} />
                        </button>
                    </div>
        </div>
    );

    return (
        <div className={rootClassName}>
            {showSectionToggle && (
                <button
                    type="button"
                    onClick={onToggleExpanded}
                    aria-expanded={isExpanded}
                    className={`w-full flex items-center justify-between text-[10px] font-bold uppercase pl-1 mb-2 transition-colors group cursor-pointer ${textMuted} hover:text-current`}
                >
                    <div className="flex items-center gap-2">
                        <SlidersHorizontal className={`w-3 h-3 transition-colors ${themeColors.primaryHoverText}`} />
                        <span>Display</span>
                    </div>
                    {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                </button>
            )}

            {shouldShowContent ? content : null}
        </div>
    );
};

export default ToolbarSettings;
