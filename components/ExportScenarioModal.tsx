import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import type { UiTheme } from '../types';
import {
    DEFAULT_SCENARIO_EXPORT_OPTIONS,
    ScenarioExportOptions,
} from '../services/scenario/exportOptions';

interface ExportScenarioModalProps {
    isOpen: boolean;
    uiTheme: UiTheme;
    onClose: () => void;
    onExport: (options: ScenarioExportOptions) => void;
}

const EXPORT_SECTIONS: Array<{
    key: keyof ScenarioExportOptions;
    label: string;
    detail: string;
}> = [
    {
        key: 'includeMapState',
        label: 'Map state',
        detail: 'Units, graphics, overlays, drawings, and layer stack.',
    },
    {
        key: 'includeTrainingContext',
        label: 'Training context',
        detail: 'Environment, ROE, notes, mission binder, decisions, and injects.',
    },
    {
        key: 'includeLibraries',
        label: 'Unit libraries',
        detail: 'Faction libraries, categories, custom symbols, and fallback units.',
    },
    {
        key: 'includeDisplaySettings',
        label: 'Display and panels',
        detail: 'Map display settings and saved panel visibility.',
    },
    {
        key: 'includePresenterSettings',
        label: 'Presenter setup',
        detail: 'Audience view, teams, polls, pointer, permissions, and location settings.',
    },
    {
        key: 'includeTimeline',
        label: 'Timeline state',
        detail: 'Event timeline clock, events, unit tracks, and item states.',
    },
];

const ExportScenarioModal: React.FC<ExportScenarioModalProps> = ({
    isOpen,
    uiTheme,
    onClose,
    onExport,
}) => {
    const exportButtonRef = useRef<HTMLButtonElement>(null);
    const [options, setOptions] = useState<ScenarioExportOptions>(DEFAULT_SCENARIO_EXPORT_OPTIONS);

    useEffect(() => {
        if (!isOpen) return;
        setOptions(DEFAULT_SCENARIO_EXPORT_OPTIONS);
        const frame = window.requestAnimationFrame(() => {
            exportButtonRef.current?.focus();
        });

        return () => window.cancelAnimationFrame(frame);
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    const selectedSectionCount = useMemo(
        () => Object.values(options).filter(Boolean).length,
        [options],
    );

    if (!isOpen) return null;

    const panelBg = uiTheme === 'LIGHT'
        ? 'bg-white border-gray-200 text-gray-900'
        : 'bg-[#101214] border-white/10 text-white';
    const textMuted = uiTheme === 'LIGHT' ? 'text-gray-600' : 'text-gray-400';
    const rowBg = uiTheme === 'LIGHT'
        ? 'bg-gray-50 border-gray-200 hover:bg-gray-100'
        : 'bg-white/5 border-white/10 hover:bg-white/10';
    const disabledRowBg = uiTheme === 'LIGHT'
        ? 'bg-blue-50 border-blue-200'
        : 'bg-blue-500/10 border-blue-500/30';
    const footerBg = uiTheme === 'LIGHT' ? 'bg-gray-50 border-gray-200' : 'bg-black/20 border-white/10';
    const secondaryButton = uiTheme === 'LIGHT'
        ? 'text-gray-700 bg-white border-gray-300 hover:bg-gray-100'
        : 'text-gray-200 bg-white/10 border-white/10 hover:bg-white/15';

    const toggleOption = (key: keyof ScenarioExportOptions) => {
        setOptions(previous => ({
            ...previous,
            [key]: !previous[key],
        }));
    };

    return (
        <div
            className="fixed inset-0 z-[10000] flex items-stretch justify-center bg-black/50 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:items-center sm:px-4 sm:py-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="export-scenario-title"
            onClick={onClose}
        >
            <div
                className={`flex h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-xl flex-col overflow-hidden rounded-xl border shadow-2xl sm:h-auto sm:max-h-[90vh] ${panelBg}`}
                onClick={event => event.stopPropagation()}
            >
                <div className={`flex items-center justify-between px-5 py-4 border-b ${uiTheme === 'LIGHT' ? 'border-gray-200' : 'border-white/10'}`}>
                    <div className="flex items-center gap-2">
                        <Download className="w-4 h-4 text-blue-400" aria-hidden="true" />
                        <h2 id="export-scenario-title" className="text-sm font-semibold">Export Scenario</h2>
                        <span className={`text-[11px] px-2 py-0.5 rounded ${uiTheme === 'LIGHT' ? 'bg-gray-100 text-gray-600' : 'bg-white/10 text-gray-300'}`}>
                            {selectedSectionCount}/6
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className={`p-1.5 rounded ${uiTheme === 'LIGHT' ? 'hover:bg-gray-100' : 'hover:bg-white/10'}`}
                        aria-label="Close export options"
                    >
                        <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 custom-scrollbar sm:px-5">
                    <label className={`flex items-start gap-3 rounded-lg border p-3 ${disabledRowBg}`}>
                        <input
                            type="checkbox"
                            checked
                            disabled
                            className="mt-1 h-4 w-4 accent-blue-500"
                        />
                        <span className="min-w-0">
                            <span className="block text-sm font-semibold">Core scenario</span>
                            <span className={`block text-xs leading-relaxed ${textMuted}`}>
                                Name, schema version, timestamps, phases, camera, timing, and phase type.
                            </span>
                        </span>
                    </label>

                    {EXPORT_SECTIONS.map(section => (
                        <label
                            key={section.key}
                            className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${rowBg}`}
                        >
                            <input
                                type="checkbox"
                                checked={options[section.key]}
                                onChange={() => toggleOption(section.key)}
                                className="mt-1 h-4 w-4 accent-blue-500"
                            />
                            <span className="min-w-0">
                                <span className="block text-sm font-semibold">{section.label}</span>
                                <span className={`block text-xs leading-relaxed ${textMuted}`}>
                                    {section.detail}
                                </span>
                            </span>
                        </label>
                    ))}
                </div>

                <div className={`flex flex-col-reverse gap-2 rounded-b-xl border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-end ${footerBg}`}>
                    <button
                        type="button"
                        onClick={onClose}
                        className={`w-full rounded-md border px-4 py-2 text-sm font-medium transition-colors sm:w-auto ${secondaryButton}`}
                    >
                        Cancel
                    </button>
                    <button
                        ref={exportButtonRef}
                        type="button"
                        onClick={() => onExport(options)}
                        className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-500 sm:w-auto"
                    >
                        Export
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ExportScenarioModal;
