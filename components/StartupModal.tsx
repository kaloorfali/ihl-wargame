import React, { useRef } from 'react';
import { FilePlus, FolderOpen, Play, type LucideIcon } from 'lucide-react';
import type { UiTheme } from '../types';

interface StartupModalProps {
    isOpen: boolean;
    uiTheme: UiTheme;
    /** The scenario this device has kept since the last visit. */
    savedScenarioName?: string | null;
    onContinue: () => void;
    onNewScenario: () => void;
    onImportScenario: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

const StartupModal: React.FC<StartupModalProps> = ({
    isOpen,
    uiTheme,
    savedScenarioName,
    onContinue,
    onNewScenario,
    onImportScenario,
}) => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    if (!isOpen) return null;

    const isLight = uiTheme === 'LIGHT';
    const textMain = isLight ? 'text-gray-900' : 'text-white';
    const textMuted = isLight ? 'text-gray-600' : 'text-gray-400';

    const renderChoice = (Icon: LucideIcon, iconClass: string, title: string, description: string, onClick: () => void) => (
        <button
            type="button"
            onClick={onClick}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg border transition-colors ${isLight ? 'border-gray-200 hover:bg-gray-50 hover:border-blue-300' : 'border-white/10 hover:bg-white/5 hover:border-blue-500/40'}`}
        >
            <Icon className={`w-5 h-5 shrink-0 ${iconClass}`} aria-hidden="true" />
            <div className="min-w-0 text-left">
                <div className={`text-sm font-medium ${textMain}`}>{title}</div>
                <div className={`truncate text-xs ${textMuted}`}>{description}</div>
            </div>
        </button>
    );

    return (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:px-4 sm:py-6">
            <div className={`flex max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-lg flex-col overflow-y-auto rounded-xl border shadow-2xl sm:max-h-[90vh] ${isLight ? 'bg-white border-gray-200' : 'bg-[#101214] border-white/10'}`}>
                <div className={`border-b px-4 py-5 sm:px-6 ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                    <h2 className={`text-lg font-semibold ${textMain}`}>Welcome to IHL Sandbox</h2>
                    <p className={`text-sm mt-1 ${textMuted}`}>Choose how to start</p>
                </div>

                <div className="space-y-3 px-4 py-4 sm:px-6">
                    {savedScenarioName && renderChoice(Play, 'text-amber-500', 'Continue', savedScenarioName, onContinue)}
                    {renderChoice(FilePlus, 'text-blue-500', 'New Scenario', 'Start with a blank canvas', onNewScenario)}
                    {renderChoice(FolderOpen, 'text-emerald-500', 'Import Scenario (JSON)', 'Load from a file on your device', () => fileInputRef.current?.click())}
                    <input
                        type="file"
                        accept=".json,.wargame"
                        ref={fileInputRef}
                        className="hidden"
                        onChange={onImportScenario}
                    />
                    <p className={`pt-1 text-center text-xs ${textMuted}`}>
                        One scenario is kept in this browser. Export it to a file to keep more, or to share it.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default StartupModal;
