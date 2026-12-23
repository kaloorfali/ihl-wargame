import React from 'react';
import { ArrowUpRight, Crosshair } from 'lucide-react';
import { ScenarioMapItemType, Selection, ScenarioState } from '../../types';
import MapItemContextMenu, { MapItemContextMenuState } from './MapItemContextMenu';
import ClipboardSelectionModal from './ClipboardSelectionModal';
import QuickActionMenu from './QuickActionMenu';
import { PendingLinkState, QuickActionMenuState } from './mapBoardTypes';
import type { ClipboardDialogState } from '../../hooks/useMapBoardController';

interface MapBoardOverlayChromeProps {
    quickActionMenu: QuickActionMenuState | null;
    pendingLink: PendingLinkState | null;
    contextMenu: MapItemContextMenuState | null;
    clipboardDialog: ClipboardDialogState | null;
    selection: Selection;
    state: ScenarioState;
    viewerId?: string;
    isPresenter?: boolean;
    forcedView?: boolean;
    colorPickerOpen: string | null;
    onCloseQuickActionMenu: () => void;
    onQuickActionMove: () => void;
    onQuickActionAttack: () => void;
    onCancelPendingLink: () => void;
    onSetColorPickerOpen: (id: string | null) => void;
    onSetContextMenu: (menu: MapItemContextMenuState | null) => void;
    onDeleteSelection: () => void;
    onClipboardDialogToggleType: (type: ScenarioMapItemType) => void;
    onClipboardDialogSelectAll: () => void;
    onClipboardDialogClearAll: () => void;
    onClipboardDialogCancel: () => void;
    onClipboardDialogConfirm: () => void;
    onDeleteTarget: (type: ScenarioMapItemType, id: string) => void;
    onSaveLabel: (label: string) => void;
    onAddText: (text: string) => void;
    onEnterPendingLink: (sourceUnitId: string, arrowType: 'MOVEMENT' | 'ATTACK') => void;
    onUpdateZoneColor: (zoneId: string, color: string) => void;
    onToggleImageLock: (imageId: string) => void;
    onUpdateImageOpacity: (imageId: string, opacity: number) => void;
    onResizeImage: (imageId: string, scale: number) => void;
}

const MapBoardOverlayChrome: React.FC<MapBoardOverlayChromeProps> = ({
    quickActionMenu,
    pendingLink,
    contextMenu,
    clipboardDialog,
    selection,
    state,
    viewerId,
    isPresenter,
    forcedView,
    colorPickerOpen,
    onCloseQuickActionMenu,
    onQuickActionMove,
    onQuickActionAttack,
    onCancelPendingLink,
    onSetColorPickerOpen,
    onSetContextMenu,
    onDeleteSelection,
    onClipboardDialogToggleType,
    onClipboardDialogSelectAll,
    onClipboardDialogClearAll,
    onClipboardDialogCancel,
    onClipboardDialogConfirm,
    onDeleteTarget,
    onSaveLabel,
    onAddText,
    onEnterPendingLink,
    onUpdateZoneColor,
    onToggleImageLock,
    onUpdateImageOpacity,
    onResizeImage,
}) => {
    return (
        <>
            {quickActionMenu && (
                <QuickActionMenu
                    x={quickActionMenu.x}
                    y={quickActionMenu.y}
                    onClose={onCloseQuickActionMenu}
                    onMove={onQuickActionMove}
                    onAttack={onQuickActionAttack}
                />
            )}

            {clipboardDialog && (
                <ClipboardSelectionModal
                    action={clipboardDialog.action}
                    selection={clipboardDialog.selection}
                    selectedTypes={clipboardDialog.selectedTypes}
                    onToggleType={onClipboardDialogToggleType}
                    onSelectAll={onClipboardDialogSelectAll}
                    onClearAll={onClipboardDialogClearAll}
                    onCancel={onClipboardDialogCancel}
                    onConfirm={onClipboardDialogConfirm}
                />
            )}

            {pendingLink && (
                <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] flex items-center gap-2 px-4 py-2 bg-[#1c1c1e]/95 backdrop-blur-md border border-white/20 rounded-lg shadow-2xl animate-in fade-in slide-in-from-top-2 duration-200">
                    {pendingLink.arrowType === 'MOVEMENT' ? (
                        <>
                            <ArrowUpRight className="w-4 h-4 text-blue-400" />
                            <span className="text-sm text-gray-200 font-medium">Tap a unit or location</span>
                        </>
                    ) : (
                        <>
                            <Crosshair className="w-4 h-4 text-red-400" />
                            <span className="text-sm text-gray-200 font-medium">Tap a target unit or location</span>
                        </>
                    )}
                    <button
                        onClick={onCancelPendingLink}
                        className="ml-2 px-2 py-0.5 text-xs text-gray-400 hover:text-white hover:bg-white/10 rounded"
                    >
                        Cancel
                    </button>
                </div>
            )}

            {contextMenu && (
                <MapItemContextMenu
                    contextMenu={contextMenu}
                    selection={selection}
                    state={state}
                    viewerId={viewerId}
                    isPresenter={isPresenter}
                    forcedView={!!forcedView}
                    colorPickerOpen={colorPickerOpen}
                    onSetColorPickerOpen={onSetColorPickerOpen}
                    onSetContextMenu={onSetContextMenu}
                    onDeleteSelection={onDeleteSelection}
                    onDeleteTarget={onDeleteTarget}
                    onSaveLabel={onSaveLabel}
                    onAddText={onAddText}
                    onEnterPendingLink={onEnterPendingLink}
                    onUpdateZoneColor={onUpdateZoneColor}
                    onToggleImageLock={onToggleImageLock}
                    onUpdateImageOpacity={onUpdateImageOpacity}
                    onResizeImage={onResizeImage}
                />
            )}
        </>
    );
};

export default React.memo(MapBoardOverlayChrome);
