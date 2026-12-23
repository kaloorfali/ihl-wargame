import React, { useMemo, useState } from 'react';
import { Cloud, Loader2, MoreVertical, Plus, RefreshCw, Trash2, X, Edit2, UploadCloud } from 'lucide-react';
import { CloudSaveSlotSummary, UiTheme } from '../types';

interface CloudSaveSlotsModalProps {
    isOpen: boolean;
    uiTheme: UiTheme;
    defaultSlotName?: string;
    slots: CloudSaveSlotSummary[];
    hasLoadedSlots?: boolean;
    isLoading: boolean;
    error?: string | null;
    activeSlotId: string | null;
    autosaveEnabled: boolean;
    actionType?: 'create' | 'save' | 'load' | 'rename' | 'delete' | null;
    actionSlotId?: string | null;
    onRefresh: () => void;
    onClose: () => void;
    onToggleAutosave: (enabled: boolean) => void;
    onCreateSlot: (slotName: string) => void;
    onSaveToSlot: (slotId: string) => void;
    onLoadSlot: (slotId: string) => void;
    onRenameSlot: (slotId: string, slotName: string) => void;
    onDeleteSlot: (slotId: string) => void;
}

const MAX_SLOTS = 10;

const CloudSaveSlotsModal: React.FC<CloudSaveSlotsModalProps> = ({
    isOpen,
    uiTheme,
    defaultSlotName = '',
    slots,
    hasLoadedSlots = true,
    isLoading,
    error = null,
    activeSlotId,
    autosaveEnabled,
    actionType = null,
    actionSlotId = null,
    onRefresh,
    onClose,
    onToggleAutosave,
    onCreateSlot,
    onSaveToSlot,
    onLoadSlot,
    onRenameSlot,
    onDeleteSlot,
}) => {
    const [newSlotName, setNewSlotName] = useState('');
    const [showCreateInput, setShowCreateInput] = useState(false);
    const [renamingSlotId, setRenamingSlotId] = useState<string | null>(null);
    const [renameValue, setRenameValue] = useState('');
    const [menuOpenSlotId, setMenuOpenSlotId] = useState<string | null>(null);

    const slotsCountLabel = `${slots.length}/${MAX_SLOTS}`;
    const isAtCapacity = slots.length >= MAX_SLOTS;
    const isActionInProgress = actionType !== null;

    const panelBg = uiTheme === 'LIGHT' ? 'bg-white border-gray-200' : 'bg-[#101214] border-white/10';
    const textMain = uiTheme === 'LIGHT' ? 'text-gray-900' : 'text-white';
    const textMuted = uiTheme === 'LIGHT' ? 'text-gray-600' : 'text-gray-400';
    const rowBase = uiTheme === 'LIGHT' ? 'bg-gray-50 border-gray-200 hover:bg-blue-50 hover:border-blue-300' : 'bg-white/5 border-white/10 hover:bg-blue-500/20 hover:border-blue-500/40';
    const activeRow = uiTheme === 'LIGHT' ? 'ring-2 ring-blue-400/60 border-blue-300' : 'ring-2 ring-blue-500/60 border-blue-500/40';
    const menuBg = uiTheme === 'LIGHT' ? 'bg-white border-gray-200 shadow-lg' : 'bg-[#1c1c1e] border-white/10 shadow-2xl';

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

    const handleCreate = () => {
        const value = newSlotName.trim();
        if (!value) return;
        onCreateSlot(value);
        setNewSlotName('');
        setShowCreateInput(false);
    };

    const handleRenameSubmit = (slotId: string) => {
        const value = renameValue.trim();
        if (!value) return;
        onRenameSlot(slotId, value);
        setRenamingSlotId(null);
        setRenameValue('');
    };

    const handleSlotClick = (slotId: string) => {
        if (isActionInProgress || renamingSlotId === slotId) return;
        onLoadSlot(slotId);
    };

    const handleMenuAction = (slotId: string, action: 'rename' | 'delete') => {
        setMenuOpenSlotId(null);
        if (action === 'rename') {
            const slot = slots.find(s => s.id === slotId);
            setRenamingSlotId(slotId);
            setRenameValue(slot?.slotName || '');
        } else if (action === 'delete') {
            onDeleteSlot(slotId);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[10000] flex items-stretch justify-center bg-black/50 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:items-center sm:px-4 sm:py-6"
            onClick={() => setMenuOpenSlotId(null)}
        >
            <div className={`flex h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-lg flex-col overflow-hidden rounded-xl border shadow-2xl sm:h-auto sm:max-h-[90vh] ${panelBg}`} onClick={e => e.stopPropagation()}>
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
                    <div className="flex items-center gap-2">
                        <Cloud className="w-4 h-4 text-blue-400" />
                        <h2 className={`text-sm font-semibold ${textMain}`}>Cloud Saves</h2>
                        <span className={`text-[11px] px-2 py-0.5 rounded ${uiTheme === 'LIGHT' ? 'bg-gray-100 text-gray-600' : 'bg-white/10 text-gray-300'}`}>
                            {slotsCountLabel}
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={onRefresh}
                            disabled={isActionInProgress}
                            className={`p-1.5 rounded ${uiTheme === 'LIGHT' ? 'hover:bg-gray-100' : 'hover:bg-white/10'} disabled:opacity-50`}
                            aria-label="Refresh"
                        >
                            <RefreshCw className="w-4 h-4" />
                        </button>
                        <button
                            onClick={onClose}
                            className={`p-1.5 rounded ${uiTheme === 'LIGHT' ? 'hover:bg-gray-100' : 'hover:bg-white/10'}`}
                            aria-label="Close"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* Save Current as New Project */}
                <div className="shrink-0 border-b border-white/10 px-4 py-4 sm:px-5">
                    {showCreateInput ? (
                        <div className="grid gap-2 min-[420px]:grid-cols-[minmax(0,1fr)_auto_auto]">
                            <input
                                type="text"
                                value={newSlotName}
                                onChange={(event) => setNewSlotName(event.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleCreate();
                                    if (e.key === 'Escape') {
                                        setShowCreateInput(false);
                                        setNewSlotName('');
                                    }
                                }}
                                placeholder="Project name"
                                maxLength={48}
                                autoFocus
                                disabled={isActionInProgress}
                                className={`min-w-0 rounded-md border px-3 py-2 text-sm ${uiTheme === 'LIGHT' ? 'border-gray-300 bg-white text-gray-900' : 'border-white/15 bg-black/30 text-white'}`}
                            />
                            <button
                                onClick={handleCreate}
                                disabled={isActionInProgress || !newSlotName.trim()}
                                className="rounded-md bg-blue-600 px-3 py-2 text-xs text-white hover:bg-blue-500 disabled:opacity-60"
                            >
                                {actionType === 'create' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Save'}
                            </button>
                            <button
                                onClick={() => {
                                    setShowCreateInput(false);
                                    setNewSlotName('');
                                }}
                                className={`rounded-md px-3 py-2 text-xs ${uiTheme === 'LIGHT' ? 'hover:bg-gray-100' : 'hover:bg-white/10'}`}
                            >
                                Cancel
                            </button>
                        </div>
                    ) : (
                        <button
                            onClick={() => {
                                setNewSlotName(defaultSlotName.trim());
                                setShowCreateInput(true);
                            }}
                            disabled={isActionInProgress || isAtCapacity}
                            className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-dashed transition-colors disabled:opacity-50 ${uiTheme === 'LIGHT' ? 'border-gray-300 hover:border-blue-400 hover:bg-blue-50' : 'border-white/20 hover:border-blue-500 hover:bg-blue-500/10'}`}
                        >
                            <Plus className="w-4 h-4" />
                            <span className="text-sm">Save Current as New Project</span>
                        </button>
                    )}
                    {isAtCapacity && !showCreateInput && (
                        <p className="mt-2 text-xs text-amber-400 text-center">Maximum 10 projects. Delete one to create another.</p>
                    )}
                </div>

                {/* Projects List */}
                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 custom-scrollbar sm:max-h-[min(56vh,360px)] sm:px-5">
                    {isLoading ? (
                        <div className="py-12 flex items-center justify-center gap-2 text-sm text-blue-400">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Loading projects...
                        </div>
                    ) : error ? (
                        <div className="py-12 text-center">
                            <p className="text-sm text-amber-400">{error}</p>
                            <button
                                onClick={onRefresh}
                                disabled={isActionInProgress}
                                className={`mt-3 inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs ${uiTheme === 'LIGHT' ? 'bg-gray-100 hover:bg-gray-200 text-gray-800' : 'bg-white/10 hover:bg-white/15 text-white'} disabled:opacity-60`}
                            >
                                <RefreshCw className="w-3.5 h-3.5" />
                                Retry
                            </button>
                        </div>
                    ) : !hasLoadedSlots && sortedSlots.length === 0 ? (
                        <div className="py-12 text-center">
                            <p className={`text-sm ${textMuted}`}>Cloud projects are not loaded yet.</p>
                            <button
                                onClick={onRefresh}
                                disabled={isActionInProgress}
                                className={`mt-3 inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs ${uiTheme === 'LIGHT' ? 'bg-gray-100 hover:bg-gray-200 text-gray-800' : 'bg-white/10 hover:bg-white/15 text-white'} disabled:opacity-60`}
                            >
                                <RefreshCw className="w-3.5 h-3.5" />
                                Load projects
                            </button>
                        </div>
                    ) : sortedSlots.length === 0 ? (
                        <div className={`py-12 text-center text-sm ${textMuted}`}>No saved projects yet.</div>
                    ) : (
                        <div className="space-y-2">
                            {sortedSlots.map((slot) => {
                                const isActive = activeSlotId === slot.id;
                                const isCurrentAction = actionSlotId === slot.id;
                                const isRenaming = renamingSlotId === slot.id;
                                const isMenuOpen = menuOpenSlotId === slot.id;
                                const isSavingThisSlot = isCurrentAction && actionType === 'save';
                                const isLoadingThisSlot = isCurrentAction && actionType === 'load';
                                const disableSaveButton = isActionInProgress && !isSavingThisSlot;

                                return (
                                    <div
                                        key={slot.id}
                                        data-testid={`cloud-slot-${slot.id}`}
                                        className={`relative rounded-lg border px-4 py-3 transition-colors cursor-pointer ${rowBase} ${isActive ? activeRow : ''}`}
                                        onClick={() => handleSlotClick(slot.id)}
                                    >
                                        <div className="flex flex-col gap-3 min-[420px]:flex-row min-[420px]:items-start min-[420px]:justify-between">
                                            <div className="min-w-0 flex-1">
                                                {isRenaming ? (
                                                    <div className="grid gap-2 min-[420px]:grid-cols-[minmax(0,1fr)_auto_auto]" onClick={e => e.stopPropagation()}>
                                                        <input
                                                            type="text"
                                                            value={renameValue}
                                                            maxLength={48}
                                                            onChange={(event) => setRenameValue(event.target.value)}
                                                            onKeyDown={(event) => {
                                                                if (event.key === 'Enter') handleRenameSubmit(slot.id);
                                                                if (event.key === 'Escape') {
                                                                    setRenamingSlotId(null);
                                                                    setRenameValue('');
                                                                }
                                                            }}
                                                            autoFocus
                                                            disabled={isActionInProgress}
                                                            className={`min-w-0 rounded border px-2 py-2 text-sm ${uiTheme === 'LIGHT' ? 'border-gray-300 bg-white text-gray-900' : 'border-white/15 bg-black/30 text-white'}`}
                                                        />
                                                        <button
                                                            onClick={() => handleRenameSubmit(slot.id)}
                                                            disabled={isActionInProgress || !renameValue.trim()}
                                                            className="rounded bg-blue-600 px-3 py-2 text-xs text-white hover:bg-blue-500 disabled:opacity-60"
                                                        >
                                                            Save
                                                        </button>
                                                        <button
                                                            onClick={() => {
                                                                setRenamingSlotId(null);
                                                                setRenameValue('');
                                                            }}
                                                            className={`rounded px-3 py-2 text-xs ${uiTheme === 'LIGHT' ? 'hover:bg-gray-200' : 'hover:bg-white/10'}`}
                                                        >
                                                            Cancel
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <div className="flex items-center gap-2">
                                                            <p className={`text-sm font-medium ${textMain} truncate`}>
                                                                {slot.slotName}
                                                            </p>
                                                            {isActive && (
                                                                <span className="text-[10px] uppercase tracking-wide text-blue-400 bg-blue-500/20 px-1.5 py-0.5 rounded">
                                                                    Active
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className={`text-xs ${textMuted} mt-0.5`}>
                                                            Updated {formatRelativeTime(slot.updatedAt)}
                                                        </p>
                                                    </>
                                                )}
                                            </div>

                                            {!isRenaming && (
                                                <div className="flex shrink-0 items-center justify-end gap-1 self-end min-[420px]:self-start" onClick={e => e.stopPropagation()}>
                                                    <button
                                                        data-testid={`cloud-slot-save-${slot.id}`}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onSaveToSlot(slot.id);
                                                        }}
                                                        disabled={disableSaveButton}
                                                        className={`p-1.5 rounded transition-colors ${uiTheme === 'LIGHT' ? 'hover:bg-gray-200' : 'hover:bg-white/10'} disabled:opacity-50`}
                                                        aria-label={`Save current scenario to ${slot.slotName}`}
                                                        title={`Save current scenario to ${slot.slotName}`}
                                                    >
                                                        {isSavingThisSlot ? (
                                                            <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                                                        ) : (
                                                            <UploadCloud className="w-4 h-4" />
                                                        )}
                                                    </button>

                                                    {isLoadingThisSlot ? (
                                                        <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                                                    ) : (
                                                        <button
                                                            data-testid={`cloud-slot-menu-${slot.id}`}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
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
                                            )}
                                        </div>
                                        {!isRenaming && isMenuOpen && (
                                            <div
                                                data-testid={`cloud-slot-menu-panel-${slot.id}`}
                                                className={`mt-3 grid grid-cols-2 gap-2 border-t pt-3 ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/10'}`}
                                                onClick={e => e.stopPropagation()}
                                            >
                                                <button
                                                    data-testid={`cloud-slot-rename-${slot.id}`}
                                                    onClick={() => handleMenuAction(slot.id, 'rename')}
                                                    className={`flex min-h-10 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs ${menuBg} ${uiTheme === 'LIGHT' ? 'hover:bg-gray-100' : 'hover:bg-white/10'}`}
                                                >
                                                    <Edit2 className="w-3.5 h-3.5" />
                                                    Rename
                                                </button>
                                                <button
                                                    data-testid={`cloud-slot-delete-${slot.id}`}
                                                    onClick={() => handleMenuAction(slot.id, 'delete')}
                                                    className={`flex min-h-10 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs text-red-400 ${menuBg} ${uiTheme === 'LIGHT' ? 'hover:bg-red-50' : 'hover:bg-red-500/10'}`}
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                    Delete
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Footer with autosave toggle */}
                <div className="flex shrink-0 flex-col gap-3 border-t border-white/10 px-4 py-3 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between sm:px-5">
                    <p className={`text-xs ${textMuted}`}>
                        Click row to load • Cloud icon saves here
                    </p>
                    <label className={`inline-flex items-center gap-2 text-xs cursor-pointer`}>
                        <span className={textMuted}>Autosave</span>
                        <input
                            type="checkbox"
                            checked={autosaveEnabled}
                            onChange={(event) => onToggleAutosave(event.target.checked)}
                            disabled={isActionInProgress}
                            className="w-4 h-4 rounded"
                        />
                    </label>
                </div>
            </div>
        </div>
    );
};

export default CloudSaveSlotsModal;
