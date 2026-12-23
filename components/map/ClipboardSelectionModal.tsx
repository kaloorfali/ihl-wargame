import React from 'react';
import { Copy, Scissors, X } from 'lucide-react';
import { ScenarioMapItemType, Selection } from '../../types';
import { getSelectedTypes, getSelectionCountByType } from '../../utils/selection';

interface ClipboardSelectionModalProps {
    action: 'copy' | 'cut';
    selection: Selection;
    selectedTypes: ScenarioMapItemType[];
    onToggleType: (type: ScenarioMapItemType) => void;
    onSelectAll: () => void;
    onClearAll: () => void;
    onCancel: () => void;
    onConfirm: () => void;
}

const TYPE_LABELS: Record<ScenarioMapItemType, string> = {
    UNIT: 'Units',
    ARROW: 'Arrows',
    RULER: 'Rulers',
    IMAGE: 'Images',
    ZONE: 'Zones',
    BUILDING: 'Buildings',
    DRAWING: 'Drawings',
    ANNOTATION: 'Annotations',
};

const ClipboardSelectionModal: React.FC<ClipboardSelectionModalProps> = ({
    action,
    selection,
    selectedTypes,
    onToggleType,
    onSelectAll,
    onClearAll,
    onCancel,
    onConfirm,
}) => {
    const availableTypes = getSelectedTypes(selection);
    const confirmLabel = action === 'cut' ? 'Cut Selected Types' : 'Copy Selected Types';
    const TitleIcon = action === 'cut' ? Scissors : Copy;

    return (
        <div className="absolute inset-0 z-[1200] flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div
                className="w-[360px] max-w-[calc(100vw-24px)] rounded-2xl border border-white/10 bg-[#17171a]/95 p-4 text-white shadow-2xl"
                role="dialog"
                aria-modal="true"
                aria-labelledby="clipboard-selection-title"
            >
                <div className="mb-4 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="rounded-full border border-white/10 bg-white/5 p-2">
                            <TitleIcon className="h-4 w-4 text-white/80" />
                        </div>
                        <div>
                            <h2 id="clipboard-selection-title" className="text-sm font-semibold">
                                Choose Types to {action === 'cut' ? 'Cut' : 'Copy'}
                            </h2>
                        </div>
                    </div>
                    <button
                        type="button"
                        className="rounded-full p-1 text-white/50 transition hover:bg-white/10 hover:text-white"
                        onClick={onCancel}
                        aria-label="Close"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="space-y-2">
                    {availableTypes.map((type) => {
                        const checked = selectedTypes.includes(type);
                        return (
                            <label
                                key={type}
                                className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 transition ${
                                    checked
                                        ? 'border-blue-400/60 bg-blue-500/10'
                                        : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
                                }`}
                            >
                                <div className="flex items-center gap-3">
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => onToggleType(type)}
                                        className="h-4 w-4 rounded border-white/20 bg-transparent accent-blue-500"
                                    />
                                    <span className="text-sm font-medium">{TYPE_LABELS[type]}</span>
                                </div>
                                <span className="text-xs text-white/55">
                                    {getSelectionCountByType(selection, type)}
                                </span>
                            </label>
                        );
                    })}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2">
                    <div className="flex gap-2">
                        <button
                            type="button"
                            className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/75 transition hover:bg-white/10"
                            onClick={onSelectAll}
                        >
                            Select All
                        </button>
                        <button
                            type="button"
                            className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/75 transition hover:bg-white/10"
                            onClick={onClearAll}
                        >
                            Clear All
                        </button>
                    </div>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/75 transition hover:bg-white/10"
                            onClick={onCancel}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="rounded-lg bg-blue-500 px-3 py-1.5 text-xs font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50"
                            disabled={selectedTypes.length === 0}
                            onClick={onConfirm}
                        >
                            {confirmLabel}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default React.memo(ClipboardSelectionModal);
