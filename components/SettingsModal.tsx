import React, { useEffect, useRef } from 'react';
import { X, Eye, Moon, Mountain, Sun } from 'lucide-react';
import { ColorMode, TerrainDemProvider, UiTheme } from '../types';
import { getThemeColors } from '../utils/themeColors';

interface SettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    colorMode: ColorMode;
    setColorMode: (mode: ColorMode) => void;
    uiTheme: UiTheme;
    setUiTheme: (theme: UiTheme) => void;
    uiScale: number;
    setUiScale: (scale: number) => void;
    mapTerrainDemProvider: TerrainDemProvider;
    setMapTerrainDemProvider: (provider: TerrainDemProvider) => void;
}

const terrainDemProviderOptions: Array<{ id: TerrainDemProvider; label: string }> = [
    { id: 'MAPTERHORN', label: 'Mapterhorn' },
    { id: 'AWS_MAPZEN', label: 'AWS Mapzen public terrain' },
];

const SettingsModal: React.FC<SettingsModalProps> = ({
    isOpen, onClose,
    colorMode, setColorMode,
    uiTheme, setUiTheme,
    uiScale, setUiScale,
    mapTerrainDemProvider, setMapTerrainDemProvider
}) => {
    const closeButtonRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!isOpen) return;

        const frame = window.requestAnimationFrame(() => {
            closeButtonRef.current?.focus();
        });

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            window.cancelAnimationFrame(frame);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const themeColors = getThemeColors(uiTheme, colorMode);

    const modalBg = uiTheme === 'LIGHT' ? 'bg-white' : 'bg-[#1c1c1e]';
    const headerBg = uiTheme === 'LIGHT' ? 'bg-slate-50' : 'bg-[#2c2c2e]';
    const borderColor = uiTheme === 'LIGHT' ? 'border-slate-200' : 'border-white/10';
    const textColor = uiTheme === 'LIGHT' ? 'text-slate-900' : 'text-white';
    const mutedText = uiTheme === 'LIGHT' ? 'text-slate-600' : 'text-gray-400';
    const dividerColor = uiTheme === 'LIGHT' ? 'bg-slate-200' : 'bg-white/5';

    const btnBase = `min-h-10 px-3 py-2 rounded-lg text-xs font-medium border transition-all flex items-center justify-center gap-2`;
    const btnActive = themeColors.primarySoft;
    const btnInactive = uiTheme === 'LIGHT' ? `bg-slate-50 border-transparent text-slate-600 hover:bg-slate-100` : `bg-white/5 border-transparent text-gray-400 hover:bg-white/10`;
    const closeHoverClass = uiTheme === 'LIGHT' ? 'hover:text-slate-900' : 'hover:text-white';
    const selectClassName = uiTheme === 'LIGHT'
        ? 'bg-slate-50 border-slate-200 text-slate-900 focus:border-slate-400'
        : 'bg-white/5 border-white/10 text-white focus:border-white/30';
    const handleUiScaleChange = (value: string) => {
        const nextScale = Number(value);
        if (Number.isFinite(nextScale)) {
            setUiScale(Math.min(125, Math.max(75, nextScale)));
        }
    };

    return (
        <div className="fixed inset-0 z-[3000] flex items-stretch justify-center bg-black/50 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm animate-in fade-in duration-200 sm:items-center sm:px-4 sm:py-6">
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="settings-modal-title"
                className={`flex h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-sm flex-col overflow-hidden rounded-xl border ${modalBg} ${borderColor} shadow-2xl animate-in zoom-in-95 duration-200 sm:h-auto sm:max-h-[90vh]`}
            >
                <div className={`flex shrink-0 items-center justify-between border-b p-4 ${borderColor} ${headerBg}`}>
                    <h2 id="settings-modal-title" className={`text-sm font-bold ${textColor} uppercase tracking-wider`}>Settings</h2>
                    <button
                        ref={closeButtonRef}
                        type="button"
                        onClick={onClose}
                        aria-label="Close settings"
                        className={`${mutedText} ${closeHoverClass} transition-colors`}
                    >
                        <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                </div>
                
                <div className="flex-1 space-y-6 overflow-y-auto p-4 custom-scrollbar sm:p-6">
                    
                    {/* Interface Theme */}
                    <div>
                        <h3 className={`text-[10px] font-bold ${mutedText} uppercase mb-3`}>Interface Theme</h3>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setUiTheme('DARK')}
                                className={`flex-1 ${btnBase} ${uiTheme === 'DARK' ? btnActive : btnInactive}`}
                            >
                                <Moon className="w-3.5 h-3.5" aria-hidden="true" /> Dark Mode
                            </button>
                            <button
                                type="button"
                                onClick={() => setUiTheme('LIGHT')}
                                className={`flex-1 ${btnBase} ${uiTheme === 'LIGHT' ? btnActive : btnInactive}`}
                            >
                                <Sun className="w-3.5 h-3.5" aria-hidden="true" /> Light Mode
                            </button>
                        </div>
                    </div>

                    <div className={`h-px ${dividerColor}`} />

                    {/* UI Scale */}
                    <div>
                        <h3 className={`text-[10px] font-bold ${mutedText} uppercase mb-3`}>UI Scale</h3>
                        <div className="flex items-center gap-3">
                            <input
                                type="range"
                                min="75"
                                max="125"
                                step="5"
                                value={uiScale}
                                onChange={(e) => handleUiScaleChange(e.target.value)}
                                aria-label="UI scale"
                                className={`flex-1 h-1.5 bg-gray-600 rounded-full appearance-none cursor-pointer ${themeColors.primarySliderAccent}`}
                            />
                            <span className={`text-xs font-medium ${textColor} w-10 text-right`}>{uiScale}%</span>
                        </div>
                    </div>

                    <div className={`h-px ${dividerColor}`} />

                    {/* Map Terrain */}
                    <div>
                        <h3 className={`text-[10px] font-bold ${mutedText} uppercase mb-3 flex items-center gap-2`}>
                            <Mountain className="w-3 h-3" aria-hidden="true" /> Map Terrain
                        </h3>
                        <label htmlFor="terrain-dem-provider" className={`text-[10px] ${mutedText} mb-1.5 block`}>
                            Elevation Source
                        </label>
                        <select
                            id="terrain-dem-provider"
                            value={mapTerrainDemProvider}
                            onChange={(event) => setMapTerrainDemProvider(event.target.value as TerrainDemProvider)}
                            className={`w-full rounded-lg border px-3 py-2 text-xs font-medium outline-none transition-colors ${selectClassName}`}
                        >
                            {terrainDemProviderOptions.map((option) => (
                                <option key={option.id} value={option.id}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className={`h-px ${dividerColor}`} />

                    {/* Color Accessibility */}
                    <div>
                         <h3 className={`text-[10px] font-bold ${mutedText} uppercase mb-3 flex items-center gap-2`}>
                            <Eye className="w-3 h-3" aria-hidden="true" /> Color Accessibility
                        </h3>
                         <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                            <button
                                type="button"
                                onClick={() => setColorMode('STANDARD')}
                                className={`${btnBase} ${colorMode === 'STANDARD' ? btnActive : btnInactive}`}
                            >
                                Default
                            </button>
                            <button
                                type="button"
                                onClick={() => setColorMode('PROTANOPIA')}
                                className={`${btnBase} ${colorMode === 'PROTANOPIA' ? btnActive : btnInactive}`}
                            >
                                Protanopia (Red)
                            </button>
                            <button
                                type="button"
                                onClick={() => setColorMode('DEUTERANOPIA')}
                                className={`${btnBase} ${colorMode === 'DEUTERANOPIA' ? btnActive : btnInactive}`}
                            >
                                Deuteranopia (Green)
                            </button>
                            <button
                                type="button"
                                onClick={() => setColorMode('TRITANOPIA')}
                                className={`${btnBase} ${colorMode === 'TRITANOPIA' ? btnActive : btnInactive}`}
                            >
                                Tritanopia (Blue)
                            </button>
                            <button
                                type="button"
                                onClick={() => setColorMode('HIGH_CONTRAST')}
                                className={`${btnBase} ${colorMode === 'HIGH_CONTRAST' ? btnActive : btnInactive}`}
                            >
                                High Contrast
                            </button>
                        </div>
                    </div>
                </div>
                
                <div className={`flex shrink-0 justify-end border-t p-4 ${borderColor} ${headerBg}`}>
                    <button 
                        type="button"
                        onClick={onClose}
                        className={`w-full rounded border px-4 py-2 text-xs font-bold shadow-sm transition-colors sm:w-auto ${themeColors.primaryStrong}`}
                    >
                        Done
                    </button>
                </div>
            </div>
        </div>
    );
};

export default SettingsModal;
