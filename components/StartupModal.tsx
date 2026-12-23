import React, { useMemo, useRef, useState } from 'react';
import { Cloud, Edit2, FilePlus, FolderOpen, Loader2, MoreVertical, Trash2 } from 'lucide-react';
import { CloudSaveSlotSummary, UiTheme } from '../types';

interface StartupModalProps {
    isOpen: boolean;
    uiTheme: UiTheme;
    isLoggedIn: boolean;
    slots: CloudSaveSlotSummary[];
    isLoading: boolean;
    error?: string | null;
    activeSlotId?: string | null;
    autosaveEnabled: boolean;
    actionType?: 'create' | 'save' | 'load' | 'rename' | 'delete' | null;
    actionSlotId?: string | null;
    onRefresh?: () => void;
    onToggleAutosave: (enabled: boolean) => void;
    onNewScenario: () => void;
    onImportScenario: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onLoadSlot: (slotId: string) => void;
    onRenameSlot: (slotId: string, slotName: string) => void;
    onDeleteSlot: (slotId: string) => void;
}

const StartupModal: React.FC<StartupModalProps> = ({
    isOpen,
    uiTheme,
    isLoggedIn,
    slots,
    isLoading,
    error = null,
    activeSlotId = null,
    autosaveEnabled,
    actionType = null,
    actionSlotId = null,
    onRefresh,
    onToggleAutosave,
    onNewScenario,
    onImportScenario,
    onLoadSlot,
    onRenameSlot,
    onDeleteSlot,
}) => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [renamingSlotId, setRenamingSlotId] = useState<string | null>(null);
    const [renameValue, setRenameValue] = useState('');
    const [menuOpenSlotId, setMenuOpenSlotId] = useState<string | null>(null);

    const panelBg = uiTheme === 'LIGHT' ? 'bg-white border-gray-200' : 'bg-[#101214] border-white/10';
    const textMain = uiTheme === 'LIGHT' ? 'text-gray-900' : 'text-white';
    const textMuted = uiTheme === 'LIGHT' ? 'text-gray-600' : 'text-gray-400';
    const rowBase = uiTheme === 'LIGHT' ? 'bg-gray-50 border-gray-200 hover:bg-blue-50 hover:border-blue-300' : 'bg-white/5 border-white/10 hover:bg-blue-500/20 hover:border-blue-500/40';
    const activeRow = uiTheme === 'LIGHT' ? 'ring-2 ring-blue-400/60 border-blue-300' : 'ring-2 ring-blue-500/60 border-blue-500/40';
    const menuBg = uiTheme === 'LIGHT' ? 'bg-white border-gray-200 shadow-lg' : 'bg-[#1c1c1e] border-white/10 shadow-2xl';
    const isActionInProgress = actionType !== null;

    const sortedSlots = useMemo(
        () => [...slots].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
        [slots]
    );

    // Format relative time
    const formatRelativeTime = (dateStr: string) => {
        const date = new Date(dateStr);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins}m ago`;
        if (diffHours < 24) return `${diffHours}h ago`;
        if (diffDays < 7) return `${diffDays}d ago`;
        return date.toLocaleDateString();
    };

    if (!isOpen) return null;

    const startRenaming = (slotId: string) => {
        const slot = slots.find(candidate => candidate.id === slotId);
        setMenuOpenSlotId(null);
        setRenamingSlotId(slotId);
        setRenameValue(slot?.slotName || '');
    };

    const submitRename = (slotId: string) => {
        const value = renameValue.trim();
        if (!value) return;
        onRenameSlot(slotId, value);
        setRenamingSlotId(null);
        setRenameValue('');
    };

    return (
        <div className="fixed inset-0 z-[10000] flex items-stretch justify-center bg-black/60 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:items-center sm:px-4 sm:py-6" onClick={() => setMenuOpenSlotId(null)}>
            <div className={`flex h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-lg flex-col overflow-hidden rounded-xl border shadow-2xl sm:h-auto sm:max-h-[90vh] ${panelBg}`} onClick={event => event.stopPropagation()}>
                {/* Header */}
                <div className="shrink-0 border-b border-white/10 px-4 py-5 sm:px-6">
                    <h2 className={`text-lg font-semibold ${textMain}`}>Welcome to IHL Sandbox</h2>
                    <p className={`text-sm mt-1 ${textMuted}`}>Choose how to start</p>
                </div>

                {/* Action Buttons */}
                <div className="shrink-0 space-y-3 border-b border-white/10 px-4 py-4 sm:px-6">
                    <button
                        onClick={onNewScenario}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg border transition-colors ${uiTheme === 'LIGHT' ? 'border-gray-200 hover:bg-gray-50 hover:border-blue-300' : 'border-white/10 hover:bg-white/5 hover:border-blue-500/40'}`}
                    >
                        <FilePlus className="w-5 h-5 text-blue-500" />
                        <div className="text-left">
                            <div className={`text-sm font-medium ${textMain}`}>New Scenario</div>
                            <div className={`text-xs ${textMuted}`}>Start with a blank canvas</div>
                        </div>
                    </button>

                    <button
                        onClick={() => fileInputRef.current?.click()}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg border transition-colors ${uiTheme === 'LIGHT' ? 'border-gray-200 hover:bg-gray-50 hover:border-blue-300' : 'border-white/10 hover:bg-white/5 hover:border-blue-500/40'}`}
                    >
                        <FolderOpen className="w-5 h-5 text-emerald-500" />
                        <div className="text-left">
                            <div className={`text-sm font-medium ${textMain}`}>Import Scenario (JSON)</div>
                            <div className={`text-xs ${textMuted}`}>Load from a file on your device</div>
                        </div>
                    </button>

                    <input
                        type="file"
                        accept=".json,.wargame"
                        ref={fileInputRef}
                        className="hidden"
                        onChange={onImportScenario}
                    />
                </div>

                {/* Cloud Projects Section */}
                {isLoggedIn && (
                    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 custom-scrollbar sm:px-6">
                        <div className="flex items-center gap-2 mb-3">
                            <Cloud className="w-4 h-4 text-blue-400" />
                            <span className={`text-sm font-medium ${textMain}`}>Your Projects</span>
                            {slots.length > 0 && (
                                <span className={`text-xs px-2 py-0.5 rounded ${uiTheme === 'LIGHT' ? 'bg-gray-100 text-gray-600' : 'bg-white/10 text-gray-300'}`}>
                                    {slots.length}/10
                                </span>
                            )}
                        </div>

                        {isLoading ? (
                            <div className="py-8 flex items-center justify-center gap-2 text-sm text-blue-400">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Loading projects...
                            </div>
                        ) : error ? (
                            <div className="py-8 text-center">
                                <p className="text-sm text-amber-400">{error}</p>
                                {onRefresh && (
                                    <button
                                        onClick={onRefresh}
                                        className={`mt-3 inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs ${uiTheme === 'LIGHT' ? 'bg-gray-100 hover:bg-gray-200 text-gray-800' : 'bg-white/10 hover:bg-white/15 text-white'}`}
                                    >
                                        Retry
                                    </button>
                                )}
                            </div>
                        ) : sortedSlots.length === 0 ? (
                            <div className={`py-8 text-center text-sm ${textMuted}`}>
                                No saved projects yet
                            </div>
                        ) : (
                            <div className="space-y-2 sm:max-h-64 sm:overflow-y-auto">
                                {sortedSlots.map((slot) => {
                                    const isActive = activeSlotId === slot.id;
                                    const isRenaming = renamingSlotId === slot.id;
                                    const isMenuOpen = menuOpenSlotId === slot.id;
                                    const isCurrentAction = actionSlotId === slot.id;
                                    const isLoadingThisSlot = isCurrentAction && actionType === 'load';

                                    return (
                                        <div
                                            key={slot.id}
                                            data-testid={`startup-cloud-slot-${slot.id}`}
                                            className={`relative rounded-lg border px-4 py-3 transition-colors ${rowBase} ${isActive ? activeRow : ''}`}
                                        >
                                            {isRenaming ? (
                                                <div className="grid gap-2 min-[420px]:grid-cols-[minmax(0,1fr)_auto_auto]">
                                                    <input
                                                        type="text"
                                                        value={renameValue}
                                                        maxLength={48}
                                                        onChange={(event) => setRenameValue(event.target.value)}
                                                        onKeyDown={(event) => {
                                                            if (event.key === 'Enter') submitRename(slot.id);
                                                            if (event.key === 'Escape') {
                                                                setRenamingSlotId(null);
                                                                setRenameValue('');
                                                            }
                                                        }}
                                                        autoFocus
                                                        disabled={isActionInProgress}
                                                        className={`min-w-0 flex-1 rounded border px-2 py-1 text-sm ${uiTheme === 'LIGHT' ? 'border-gray-300 bg-white text-gray-900' : 'border-white/15 bg-black/30 text-white'}`}
                                                    />
                                                    <button
                                                        onClick={() => submitRename(slot.id)}
                                                        disabled={isActionInProgress || !renameValue.trim()}
                                                        className="shrink-0 rounded bg-blue-600 px-3 py-2 text-xs text-white hover:bg-blue-500 disabled:opacity-60"
                                                    >
                                                        Save
                                                    </button>
                                                    <button
                                                        onClick={() => {
                                                            setRenamingSlotId(null);
                                                            setRenameValue('');
                                                        }}
                                                        className={`shrink-0 rounded px-3 py-2 text-xs ${uiTheme === 'LIGHT' ? 'hover:bg-gray-200' : 'hover:bg-white/10'}`}
                                                    >
                                                        Cancel
                                                    </button>
                                                </div>
                                            ) : (
                                                <>
                                                <div className="flex flex-col gap-3 min-[420px]:flex-row min-[420px]:items-start min-[420px]:justify-between">
                                                    <button
                                                        onClick={() => onLoadSlot(slot.id)}
                                                        disabled={isActionInProgress}
                                                        className="min-w-0 flex-1 text-left disabled:opacity-60"
                                                    >
                                                        <div className="flex items-center gap-2">
                                                            <span className={`text-sm font-medium ${textMain} truncate`}>
                                                                {slot.slotName}
                                                            </span>
                                                            {isActive && (
                                                                <span className="shrink-0 text-[10px] uppercase tracking-wide text-blue-400 bg-blue-500/20 px-1.5 py-0.5 rounded">
                                                                    Active
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className={`text-xs ${textMuted}`}>
                                                            Updated {formatRelativeTime(slot.updatedAt)}
                                                        </div>
                                                    </button>

                                                    <div className="shrink-0 self-end min-[420px]:self-start">
                                                        {isLoadingThisSlot ? (
                                                            <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                                                        ) : (
                                                            <button
                                                                data-testid={`startup-cloud-slot-menu-${slot.id}`}
                                                                onClick={(event) => {
                                                                    event.stopPropagation();
                                                                    setMenuOpenSlotId(isMenuOpen ? null : slot.id);
                                                                }}
                                                                disabled={isActionInProgress}
                                                                className={`p-1.5 rounded ${uiTheme === 'LIGHT' ? 'hover:bg-gray-200' : 'hover:bg-white/10'} disabled:opacity-50`}
                                                                aria-label={`Open actions for ${slot.slotName}`}
                                                            >
                                                                <MoreVertical className="w-4 h-4" />
                                                            </button>
                                                        )}

                                                    </div>
                                                </div>
                                                {isMenuOpen && (
                                                    <div
                                                        data-testid={`startup-cloud-slot-menu-panel-${slot.id}`}
                                                        className={`mt-3 grid grid-cols-2 gap-2 border-t pt-3 ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/10'}`}
                                                    >
                                                        <button
                                                            data-testid={`startup-cloud-slot-rename-${slot.id}`}
                                                            onClick={() => startRenaming(slot.id)}
                                                            className={`flex min-h-10 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs ${menuBg} ${uiTheme === 'LIGHT' ? 'hover:bg-gray-100' : 'hover:bg-white/10'}`}
                                                        >
                                                            <Edit2 className="w-3.5 h-3.5" />
                                                            Rename
                                                        </button>
                                                        <button
                                                            data-testid={`startup-cloud-slot-delete-${slot.id}`}
                                                            onClick={() => {
                                                                setMenuOpenSlotId(null);
                                                                onDeleteSlot(slot.id);
                                                            }}
                                                            className={`flex min-h-10 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs text-red-400 ${menuBg} ${uiTheme === 'LIGHT' ? 'hover:bg-red-50' : 'hover:bg-red-500/10'}`}
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                            Delete
                                                        </button>
                                                    </div>
                                                )}
                                                </>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* Not logged in message */}
                {!isLoggedIn && (
                    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
                        <div className={`text-center py-6 ${textMuted}`}>
                            <Cloud className="w-8 h-8 mx-auto mb-2 opacity-50" />
                            <p className="text-sm">Sign in to access your cloud projects</p>
                            <p className="text-xs mt-2">Guest work is autosaved on this device only.</p>
                        </div>
                    </div>
                )}

                {isLoggedIn && (
                    <div className="flex shrink-0 items-center justify-between gap-3 border-t border-white/10 px-4 py-3 sm:px-6">
                        <span className={`text-xs ${textMuted}`}>Cloud autosave</span>
                        <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                            <span className={textMuted}>{autosaveEnabled ? 'On' : 'Off'}</span>
                            <input
                                type="checkbox"
                                aria-label="Cloud autosave"
                                checked={autosaveEnabled}
                                onChange={(event) => onToggleAutosave(event.target.checked)}
                                disabled={isActionInProgress}
                                className="w-4 h-4 rounded"
                            />
                        </label>
                    </div>
                )}
            </div>
        </div>
    );
};

export default StartupModal;
