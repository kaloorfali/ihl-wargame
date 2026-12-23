import React, { useEffect } from 'react';
import { X, Moon, Sun, Eye } from 'lucide-react';
import { ColorMode, UiTheme } from '../types';
import { safeLocalStorage } from '../utils/browserGuards';
import { getThemeColors } from '../utils/themeColors';

// Storage key for audience settings
const STORAGE_KEY = 'ihl_audience_settings';

interface AudienceSettings {
    uiTheme: UiTheme;
    uiScale: number;
    colorMode: ColorMode;
}

interface AudienceSettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    uiTheme: UiTheme;
    setUiTheme: (theme: UiTheme) => void;
    uiScale: number;
    setUiScale: (scale: number) => void;
    colorMode: ColorMode;
    setColorMode: (mode: ColorMode) => void;
}

// Helper functions for localStorage persistence
export function loadAudienceSettings(): AudienceSettings | null {
    return safeLocalStorage.getJSON<AudienceSettings | null>(STORAGE_KEY, null);
}

export function saveAudienceSettings(settings: AudienceSettings): void {
    safeLocalStorage.setJSON(STORAGE_KEY, settings);
}

const AudienceSettingsModal: React.FC<AudienceSettingsModalProps> = ({
    isOpen,
    onClose,
    uiTheme,
    setUiTheme,
    uiScale,
    setUiScale,
    colorMode,
    setColorMode,
}) => {
    // Save settings whenever they change
    useEffect(() => {
        if (isOpen) {
            saveAudienceSettings({ uiTheme, uiScale, colorMode });
        }
    }, [uiTheme, uiScale, colorMode, isOpen]);

    if (!isOpen) return null;

    const themeColors = getThemeColors(uiTheme, colorMode);

    const modalBg = uiTheme === 'LIGHT' ? 'bg-white' : 'bg-[#1c1c1e]';
    const headerBg = uiTheme === 'LIGHT' ? 'bg-slate-50' : 'bg-[#2c2c2e]';
    const borderColor = uiTheme === 'LIGHT' ? 'border-slate-200' : 'border-white/10';
    const textColor = uiTheme === 'LIGHT' ? 'text-slate-900' : 'text-white';
    const mutedText = uiTheme === 'LIGHT' ? 'text-slate-500' : 'text-gray-400';
    const dividerColor = uiTheme === 'LIGHT' ? 'bg-slate-200' : 'bg-white/5';

    const btnBase = `min-h-10 px-3 py-2 rounded-lg text-xs font-medium border transition-all flex items-center justify-center gap-2`;
    const btnActive = themeColors.primarySoft;
    const btnInactive = uiTheme === 'LIGHT' ? `bg-slate-50 border-transparent text-slate-500 hover:bg-slate-100` : `bg-white/5 border-transparent text-gray-400 hover:bg-white/10`;

    return (
        <div className="fixed inset-0 z-[3000] flex items-stretch justify-center bg-black/50 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm animate-in fade-in duration-200 sm:items-center sm:px-4 sm:py-6">
            <div className={`flex h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-sm flex-col overflow-hidden rounded-xl border ${modalBg} ${borderColor} shadow-2xl animate-in zoom-in-95 duration-200 sm:h-auto sm:max-h-[90vh]`}>
                <div className={`flex shrink-0 items-center justify-between border-b p-4 ${borderColor} ${headerBg}`}>
                    <h2 className={`text-sm font-bold ${textColor} uppercase tracking-wider`}>Display Settings</h2>
                    <button onClick={onClose} className={`${mutedText} hover:${textColor} transition-colors`}>
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="flex-1 space-y-5 overflow-y-auto p-4 custom-scrollbar sm:p-5">

                    {/* Interface Theme */}
                    <div>
                        <h3 className={`text-[10px] font-bold ${mutedText} uppercase mb-3`}>Interface Theme</h3>
                        <div className="flex gap-2">
                            <button
                                onClick={() => setUiTheme('DARK')}
                                className={`flex-1 ${btnBase} ${uiTheme === 'DARK' ? btnActive : btnInactive}`}
                            >
                                <Moon className="w-3.5 h-3.5" /> Dark
                            </button>
                            <button
                                onClick={() => setUiTheme('LIGHT')}
                                className={`flex-1 ${btnBase} ${uiTheme === 'LIGHT' ? btnActive : btnInactive}`}
                            >
                                <Sun className="w-3.5 h-3.5" /> Light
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
                                onChange={(e) => setUiScale(Number(e.target.value))}
                                className={`flex-1 h-1.5 bg-gray-600 rounded-full appearance-none cursor-pointer ${themeColors.primarySliderAccent}`}
                            />
                            <span className={`text-xs font-medium ${textColor} w-10 text-right`}>{uiScale}%</span>
                        </div>
                    </div>

                    <div className={`h-px ${dividerColor}`} />

                    {/* Color Accessibility */}
                    <div>
                        <h3 className={`text-[10px] font-bold ${mutedText} uppercase mb-3 flex items-center gap-2`}>
                            <Eye className="w-3 h-3" /> Color Accessibility
                        </h3>
                        <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                            <button
                                onClick={() => setColorMode('STANDARD')}
                                className={`${btnBase} ${colorMode === 'STANDARD' ? btnActive : btnInactive}`}
                            >
                                Default
                            </button>
                            <button
                                onClick={() => setColorMode('PROTANOPIA')}
                                className={`${btnBase} ${colorMode === 'PROTANOPIA' ? btnActive : btnInactive}`}
                            >
                                Protanopia
                            </button>
                            <button
                                onClick={() => setColorMode('DEUTERANOPIA')}
                                className={`${btnBase} ${colorMode === 'DEUTERANOPIA' ? btnActive : btnInactive}`}
                            >
                                Deuteranopia
                            </button>
                            <button
                                onClick={() => setColorMode('TRITANOPIA')}
                                className={`${btnBase} ${colorMode === 'TRITANOPIA' ? btnActive : btnInactive}`}
                            >
                                Tritanopia
                            </button>
                            <button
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

export default AudienceSettingsModal;
