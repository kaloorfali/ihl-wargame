import React from 'react';
import {
    ArrowUpRight,
    Building2,
    Crosshair,
    Lock,
    Maximize2,
    Minimize2,
    Palette,
    Route,
    SlidersHorizontal,
    Tag,
    Trash2,
    Type,
    Unlock,
} from 'lucide-react';
import { MapAnnotation, MapArrow, MapArrowPathMode, ScenarioState, Selection } from '../../types';
import { canDeleteMapItem } from '../../utils/permissions';
import { findScenarioMapItem, ScenarioMapItemType } from '../../services/map/itemRegistry';
import { getSelectionCount, isItemSelected } from '../../utils/selection';

export type MapContextMenuTargetType = ScenarioMapItemType | 'MAP';
export type MapContextMenuView = 'MENU' | 'EDIT_LABEL' | 'ADD_TEXT';

export interface MapItemContextMenuState {
    x: number;
    y: number;
    targetId: string;
    targetType: MapContextMenuTargetType;
    view: MapContextMenuView;
    position?: MapAnnotation['position'];
}

interface MapItemContextMenuProps {
    contextMenu: MapItemContextMenuState;
    selection: Selection;
    state: ScenarioState;
    viewerId?: string;
    isPresenter?: boolean;
    forcedView?: boolean;
    colorPickerOpen: string | null;
    onSetColorPickerOpen: (id: string | null) => void;
    onSetContextMenu: (menu: MapItemContextMenuState | null) => void;
    onDeleteSelection: () => void;
    onDeleteTarget: (type: ScenarioMapItemType, id: string) => void;
    onSaveLabel: (label: string) => void;
    onAddText: (text: string) => void;
    onEnterPendingLink: (sourceUnitId: string, arrowType: 'MOVEMENT' | 'ATTACK', pathMode?: MapArrowPathMode) => void;
    onUpdateZoneColor: (zoneId: string, color: string) => void;
    onToggleImageLock: (imageId: string) => void;
    onUpdateImageOpacity: (imageId: string, opacity: number) => void;
    onResizeImage: (imageId: string, scale: number) => void;
}

const COLOR_OPTIONS = ['#ef4444', '#3b82f6', '#10b981', '#facc15', '#f97316', '#a855f7', '#ffffff', '#000000'];
const IMAGE_RESIZE_GROW_SCALE = 1.15;
const IMAGE_RESIZE_SHRINK_SCALE = 1 / IMAGE_RESIZE_GROW_SCALE;

const isScenarioMapItemType = (targetType: MapContextMenuTargetType): targetType is ScenarioMapItemType => targetType !== 'MAP';

const MapItemContextMenu: React.FC<MapItemContextMenuProps> = ({
    contextMenu,
    selection,
    state,
    viewerId,
    isPresenter,
    forcedView,
    colorPickerOpen,
    onSetColorPickerOpen,
    onSetContextMenu,
    onDeleteSelection,
    onDeleteTarget,
    onSaveLabel,
    onAddText,
    onEnterPendingLink,
    onUpdateZoneColor,
    onToggleImageLock,
    onUpdateImageOpacity,
    onResizeImage,
}) => {
    const targetItem = isScenarioMapItemType(contextMenu.targetType)
        ? findScenarioMapItem(state, contextMenu.targetType, contextMenu.targetId)
        : null;
    const canDeleteTarget = targetItem
        ? canDeleteMapItem(targetItem, viewerId, isPresenter ?? false, !!forcedView).canDelete
        : false;
    const selectionCount = getSelectionCount(selection);
    const showDeleteSelection = Boolean(
        selection &&
        isScenarioMapItemType(contextMenu.targetType) &&
        selectionCount > 1 &&
        isItemSelected(selection, contextMenu.targetType, contextMenu.targetId)
    );
    const currentImage = contextMenu.targetType === 'IMAGE'
        ? findScenarioMapItem(state, 'IMAGE', contextMenu.targetId)
        : null;
    const currentArrow = contextMenu.targetType === 'ARROW'
        ? findScenarioMapItem(state, 'ARROW', contextMenu.targetId) as MapArrow | null
        : null;
    const arrowDeleteLabel = currentArrow?.arrowType === 'ATTACK'
        ? 'Delete Attack'
        : currentArrow?.pathMode === 'ROUTED'
            ? 'Delete Move Route'
            : 'Delete Move Straight';
    const menuStyle: React.CSSProperties = {
        top: `clamp(calc(var(--safe-top) + 0.5rem), ${contextMenu.y}px, calc(100dvh - var(--safe-bottom) - 18rem))`,
        left: `clamp(calc(var(--safe-left) + 0.5rem), ${contextMenu.x}px, calc(100vw - var(--safe-right) - 13rem))`,
    };

    const renderDeleteAction = (label: string) => {
        if (!isScenarioMapItemType(contextMenu.targetType)) {
            return null;
        }

        const targetType = contextMenu.targetType;

        return (
            <button
                onClick={() => {
                    if (canDeleteTarget) {
                        onDeleteTarget(targetType, contextMenu.targetId);
                    }
                }}
                disabled={!canDeleteTarget}
                className={`w-full text-left px-4 py-2 text-xs flex items-center gap-2 ${canDeleteTarget ? 'text-red-400 hover:bg-red-600 hover:text-white' : 'text-gray-500 cursor-not-allowed'}`}
            >
                <Trash2 className="w-3 h-3" /> {label}
            </button>
        );
    };

    return (
        <div
            className="absolute z-[1000] max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] min-w-[160px] max-w-[calc(100vw-var(--safe-left)-var(--safe-right)-1rem)] overflow-y-auto rounded-lg border border-white/10 bg-[#1c1c1e] py-1 shadow-2xl animate-in fade-in zoom-in-95 duration-100 custom-scrollbar"
            style={menuStyle}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(event) => event.stopPropagation()}
        >
            {contextMenu.view === 'MENU' && (
                <>
                    {contextMenu.targetType === 'ZONE' && (
                        <>
                            <button onClick={() => onSetContextMenu({ ...contextMenu, view: 'EDIT_LABEL' })} className="w-full text-left px-4 py-2 text-xs text-gray-300 hover:bg-blue-600 hover:text-white flex items-center gap-2"><Tag className="w-3 h-3" /> Set Label</button>
                            <button onClick={() => onSetColorPickerOpen(colorPickerOpen === contextMenu.targetId ? null : contextMenu.targetId)} className="w-full text-left px-4 py-2 text-xs text-gray-300 hover:bg-blue-600 hover:text-white flex items-center gap-2"><Palette className="w-3 h-3" /> Change Color</button>
                            <div className="h-px bg-white/10 my-1"></div>
                            {showDeleteSelection && (
                                <button onClick={onDeleteSelection} className="w-full text-left px-4 py-2 text-xs text-red-400 hover:bg-red-600 hover:text-white flex items-center gap-2"><Trash2 className="w-3 h-3" /> Delete Selection ({selectionCount})</button>
                            )}
                            {renderDeleteAction('Delete Zone')}
                        </>
                    )}

                    {contextMenu.targetType === 'UNIT' && (
                        <>
                            <button onClick={() => onEnterPendingLink(contextMenu.targetId, 'MOVEMENT', 'STRAIGHT')} className="w-full text-left px-4 py-2 text-xs text-gray-300 hover:bg-blue-600 hover:text-white flex items-center gap-2"><ArrowUpRight className="w-3 h-3" /> Move Straight...</button>
                            <button onClick={() => onEnterPendingLink(contextMenu.targetId, 'MOVEMENT', 'ROUTED')} className="w-full text-left px-4 py-2 text-xs text-gray-300 hover:bg-blue-600 hover:text-white flex items-center gap-2"><Route className="w-3 h-3" /> Move Route...</button>
                            <button onClick={() => onEnterPendingLink(contextMenu.targetId, 'ATTACK')} className="w-full text-left px-4 py-2 text-xs text-gray-300 hover:bg-red-600 hover:text-white flex items-center gap-2"><Crosshair className="w-3 h-3" /> Attack...</button>
                            <div className="h-px bg-white/10 my-1"></div>
                            <button onClick={() => onSetContextMenu({ ...contextMenu, view: 'EDIT_LABEL' })} className="w-full text-left px-4 py-2 text-xs text-gray-300 hover:bg-blue-600 hover:text-white flex items-center gap-2"><Tag className="w-3 h-3" /> Set Label</button>
                            <div className="h-px bg-white/10 my-1"></div>
                            {showDeleteSelection && (
                                <button onClick={onDeleteSelection} className="w-full text-left px-4 py-2 text-xs text-red-400 hover:bg-red-600 hover:text-white flex items-center gap-2"><Trash2 className="w-3 h-3" /> Delete Selection ({selectionCount})</button>
                            )}
                            {renderDeleteAction('Delete Unit')}
                        </>
                    )}

                    {contextMenu.targetType === 'ARROW' && (
                        <>
                            {showDeleteSelection && (
                                <button onClick={onDeleteSelection} className="w-full text-left px-4 py-2 text-xs text-red-400 hover:bg-red-600 hover:text-white flex items-center gap-2"><Trash2 className="w-3 h-3" /> Delete Selection ({selectionCount})</button>
                            )}
                            {renderDeleteAction(arrowDeleteLabel)}
                        </>
                    )}

                    {contextMenu.targetType === 'BUILDING' && (
                        <>
                            <button onClick={() => onSetContextMenu({ ...contextMenu, view: 'EDIT_LABEL' })} className="w-full text-left px-4 py-2 text-xs text-gray-300 hover:bg-blue-600 hover:text-white flex items-center gap-2"><Building2 className="w-3 h-3" /> Set Label</button>
                            <div className="h-px bg-white/10 my-1"></div>
                            {showDeleteSelection && (
                                <button onClick={onDeleteSelection} className="w-full text-left px-4 py-2 text-xs text-red-400 hover:bg-red-600 hover:text-white flex items-center gap-2"><Trash2 className="w-3 h-3" /> Delete Selection ({selectionCount})</button>
                            )}
                            {renderDeleteAction('Delete Building Classification')}
                        </>
                    )}

                    {contextMenu.targetType === 'RULER' && (
                        <>
                            {showDeleteSelection && (
                                <button onClick={onDeleteSelection} className="w-full text-left px-4 py-2 text-xs text-red-400 hover:bg-red-600 hover:text-white flex items-center gap-2"><Trash2 className="w-3 h-3" /> Delete Selection ({selectionCount})</button>
                            )}
                            {renderDeleteAction('Delete Ruler')}
                        </>
                    )}

                    {contextMenu.targetType === 'DRAWING' && (
                        <>
                            {showDeleteSelection && (
                                <button onClick={onDeleteSelection} className="w-full text-left px-4 py-2 text-xs text-red-400 hover:bg-red-600 hover:text-white flex items-center gap-2"><Trash2 className="w-3 h-3" /> Delete Selection ({selectionCount})</button>
                            )}
                            {renderDeleteAction('Delete Drawing')}
                        </>
                    )}

                    {contextMenu.targetType === 'ANNOTATION' && (
                        <>
                            <button onClick={() => onSetContextMenu({ ...contextMenu, view: 'EDIT_LABEL' })} className="w-full text-left px-4 py-2 text-xs text-gray-300 hover:bg-blue-600 hover:text-white flex items-center gap-2"><Type className="w-3 h-3" /> Edit Text</button>
                            <div className="h-px bg-white/10 my-1"></div>
                            {showDeleteSelection && (
                                <button onClick={onDeleteSelection} className="w-full text-left px-4 py-2 text-xs text-red-400 hover:bg-red-600 hover:text-white flex items-center gap-2"><Trash2 className="w-3 h-3" /> Delete Selection ({selectionCount})</button>
                            )}
                            {renderDeleteAction('Delete Text')}
                        </>
                    )}

                    {contextMenu.targetType === 'IMAGE' && currentImage && (
                        <>
                            <button
                                onClick={() => {
                                    onToggleImageLock(contextMenu.targetId);
                                    onSetContextMenu(null);
                                }}
                                className="w-full text-left px-4 py-2 text-xs text-gray-300 hover:bg-blue-600 hover:text-white flex items-center gap-2"
                            >
                                {currentImage.locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                                {currentImage.locked ? 'Unlock Image' : 'Lock Image'}
                            </button>

                            <div className="grid grid-cols-2 gap-1 px-2 py-1">
                                <button
                                    onClick={() => onResizeImage(contextMenu.targetId, IMAGE_RESIZE_SHRINK_SCALE)}
                                    className="flex min-h-9 items-center justify-center gap-2 rounded border border-white/10 px-2 text-xs text-gray-300 hover:bg-blue-600 hover:text-white"
                                >
                                    <Minimize2 className="w-3 h-3" /> Smaller
                                </button>
                                <button
                                    onClick={() => onResizeImage(contextMenu.targetId, IMAGE_RESIZE_GROW_SCALE)}
                                    className="flex min-h-9 items-center justify-center gap-2 rounded border border-white/10 px-2 text-xs text-gray-300 hover:bg-blue-600 hover:text-white"
                                >
                                    <Maximize2 className="w-3 h-3" /> Bigger
                                </button>
                            </div>

                            <div className="px-4 py-2 border-t border-b border-white/10">
                                <div className="flex justify-between items-center text-xs text-gray-400 mb-2">
                                    <div className="flex items-center gap-2">
                                        <SlidersHorizontal className="w-3 h-3" />
                                        <span>Opacity</span>
                                    </div>
                                    <span>{Math.round((currentImage.opacity ?? 0.8) * 100)}%</span>
                                </div>
                                <input
                                    type="range"
                                    min="0"
                                    max="1"
                                    step="0.05"
                                    value={currentImage.opacity ?? 0.8}
                                    onChange={(e) => onUpdateImageOpacity(contextMenu.targetId, parseFloat(e.target.value))}
                                    className="w-full h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer accent-blue-500"
                                />
                            </div>

                            {showDeleteSelection && (
                                <button onClick={onDeleteSelection} className="w-full text-left px-4 py-2 text-xs text-red-400 hover:bg-red-600 hover:text-white flex items-center gap-2"><Trash2 className="w-3 h-3" /> Delete Selection ({selectionCount})</button>
                            )}
                            {renderDeleteAction('Delete Overlay')}
                        </>
                    )}

                    {contextMenu.targetType === 'MAP' && (
                        <button onClick={() => onSetContextMenu({ ...contextMenu, view: 'ADD_TEXT' })} className="w-full text-left px-4 py-2 text-xs text-gray-300 hover:bg-blue-600 hover:text-white flex items-center gap-2"><Type className="w-3 h-3" /> Add Text Annotation</button>
                    )}
                </>
            )}

            {contextMenu.view === 'EDIT_LABEL' && (
                <div className="p-2 w-48">
                    <input
                        autoFocus
                        type="text"
                        placeholder="e.g., Phase Line Alpha, Checkpoint"
                        className="w-full bg-black/50 border border-white/20 rounded px-2 py-1 text-xs text-white mb-2 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/50"
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') onSaveLabel(e.currentTarget.value);
                        }}
                    />
                    <div className="flex gap-2">
                        <button onClick={() => onSetContextMenu({ ...contextMenu, view: 'MENU' })} className="flex-1 bg-white/10 hover:bg-white/20 text-xs py-1 rounded text-gray-300">Cancel</button>
                        <button onClick={(e) => {
                            const input = e.currentTarget.parentElement?.previousElementSibling as HTMLInputElement | null;
                            onSaveLabel(input?.value ?? '');
                        }} className="flex-1 bg-blue-600 hover:bg-blue-500 text-xs py-1 rounded text-white">Save</button>
                    </div>
                </div>
            )}

            {contextMenu.view === 'ADD_TEXT' && (
                <div className="p-2 w-48">
                    <input
                        autoFocus
                        type="text"
                        placeholder="e.g., ROE reminder, Intel note"
                        className="w-full bg-black/50 border border-white/20 rounded px-2 py-1 text-xs text-white mb-2 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/50"
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') onAddText(e.currentTarget.value);
                        }}
                    />
                    <button onClick={(e) => {
                        const input = e.currentTarget.previousElementSibling as HTMLInputElement | null;
                        onAddText(input?.value ?? '');
                    }} className="w-full bg-blue-600 hover:bg-blue-500 text-xs py-1 rounded text-white">Add</button>
                </div>
            )}

            {colorPickerOpen && contextMenu.targetType === 'ZONE' && (
                <div className="p-2 border-t border-white/10 grid grid-cols-5 gap-1">
                    {COLOR_OPTIONS.map(color => (
                        <button
                            key={color}
                            onClick={() => {
                                onUpdateZoneColor(contextMenu.targetId, color);
                                onSetColorPickerOpen(null);
                            }}
                            className="w-5 h-5 rounded-full border border-white/20 hover:scale-110 transition-transform"
                            style={{ backgroundColor: color }}
                        />
                    ))}
                </div>
            )}
        </div>
    );
};

export default React.memo(MapItemContextMenu);
