import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Sparkles, X } from 'lucide-react';
import type { MilSymbolStyleOptions, MilSymbolColorStrategy, SymbolStandard } from '../../types';
import SIDCBuilder from './SIDCBuilder';
import SIDCPreviewCard from './SIDCPreviewCard';
import { getDefaultSidc, normalizeSidc, sanitizeMilSymbolOptions } from '../../utils/symbology';
import MilsymbolOptionsPanel, { stripFactionPreviewColors } from './MilsymbolOptionsPanel';

type EditorStandard = Exclude<SymbolStandard, 'SIMPLIFIED'>;

interface AdvancedMilsymbolModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialSidc: string;
    initialStandard: EditorStandard;
    initialOptions?: MilSymbolStyleOptions;
    initialColorStrategy?: MilSymbolColorStrategy;
    onApply: (payload: {
        sidc: string;
        standard: EditorStandard;
        options?: MilSymbolStyleOptions;
        colorStrategy: MilSymbolColorStrategy;
    }) => void;
}

const STANDARD_OPTIONS: readonly EditorStandard[] = ['MIL-STD-2525', 'APP-6'];

const AdvancedMilsymbolModal: React.FC<AdvancedMilsymbolModalProps> = ({
    isOpen,
    onClose,
    initialSidc,
    initialStandard,
    initialOptions,
    initialColorStrategy = 'FACTION',
    onApply,
}) => {
    const titleId = useId();
    const descriptionId = useId();
    const standardSelectId = useId();
    const modalRef = useRef<HTMLDivElement>(null);
    const closeButtonRef = useRef<HTMLButtonElement>(null);

    const [workingSidc, setWorkingSidc] = useState(normalizeSidc(initialSidc) || getDefaultSidc());
    const [workingStandard, setWorkingStandard] = useState<EditorStandard>(initialStandard);
    const [workingOptions, setWorkingOptions] = useState<MilSymbolStyleOptions>(sanitizeMilSymbolOptions(initialOptions) || {});
    const [colorStrategy, setColorStrategy] = useState<MilSymbolColorStrategy>(initialColorStrategy);
    const [isSidcValid, setIsSidcValid] = useState(true);
    const [isMounted, setIsMounted] = useState(false);

    useEffect(() => {
        setIsMounted(true);
    }, []);

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        setWorkingSidc(normalizeSidc(initialSidc) || getDefaultSidc());
        setWorkingStandard(initialStandard);
        setWorkingOptions(sanitizeMilSymbolOptions(initialOptions) || {});
        setColorStrategy(initialColorStrategy);
    }, [initialColorStrategy, initialOptions, initialSidc, initialStandard, isOpen]);

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        closeButtonRef.current?.focus();

        return () => {
            document.body.style.overflow = previousOverflow;
        };
    }, [isOpen]);

    const handleKeyDown = useCallback((event: KeyboardEvent) => {
        if (!isOpen) {
            return;
        }

        if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
            return;
        }

        if (event.key !== 'Tab' || !modalRef.current) {
            return;
        }

        const focusable = Array.from(
            modalRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'),
        );
        if (focusable.length === 0) {
            return;
        }

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const activeElement = document.activeElement as HTMLElement | null;

        if (!event.shiftKey && activeElement === last) {
            event.preventDefault();
            first.focus();
        }

        if (event.shiftKey && activeElement === first) {
            event.preventDefault();
            last.focus();
        }
    }, [isOpen, onClose]);

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [handleKeyDown, isOpen]);

    const normalizedSidc = normalizeSidc(workingSidc) || getDefaultSidc();
    const sanitizedOptions = useMemo(() => sanitizeMilSymbolOptions(workingOptions) || {}, [workingOptions]);
    const previewOptions = useMemo(
        () => (colorStrategy === 'CUSTOM' ? sanitizedOptions : stripFactionPreviewColors(sanitizedOptions)),
        [colorStrategy, sanitizedOptions],
    );
    const applyDisabled = !isSidcValid || !normalizeSidc(workingSidc);
    const handleApply = useCallback(() => {
        if (applyDisabled) {
            return;
        }

        onApply({
            sidc: normalizedSidc,
            standard: workingStandard,
            options: sanitizeMilSymbolOptions(workingOptions),
            colorStrategy,
        });
    }, [applyDisabled, colorStrategy, normalizedSidc, onApply, workingOptions, workingStandard]);

    if (!isOpen || !isMounted) {
        return null;
    }

    return createPortal((
        <div
            className="fixed inset-0 z-[11000] flex items-stretch justify-center bg-black/70 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:items-center sm:px-4 sm:py-6"
            onClick={(event) => {
                if (event.target === event.currentTarget) {
                    onClose();
                }
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
        >
            <div
                ref={modalRef}
                className="flex h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full flex-col overflow-hidden bg-[#18181b] shadow-2xl sm:h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-2rem)] sm:max-w-6xl sm:rounded-2xl sm:border sm:border-white/10 xl:h-auto xl:max-h-[92vh]"
            >
                <div className="shrink-0 border-b border-white/10 bg-black/30 px-4 py-4 sm:px-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 space-y-2">
                            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-sky-300">
                                <Sparkles className="h-3.5 w-3.5" />
                                Advanced Standards Generator
                            </div>
                            <h2 id={titleId} className="text-lg font-semibold text-white">Configure milsymbol-supported options</h2>
                            <p id={descriptionId} className="max-w-3xl text-sm text-gray-400">
                                Keep the quick builder for simple SIDC edits, or use this modal for raw SIDC segments, stack-aware rendering, amplifiers, and saved colors.
                            </p>
                        </div>

                        <div className="flex w-full flex-row-reverse items-start justify-between gap-3 sm:w-auto sm:flex-col sm:items-end">
                            <button
                                ref={closeButtonRef}
                                type="button"
                                onClick={onClose}
                                className="rounded-full border border-white/10 bg-black/30 p-2 text-gray-400 transition-colors hover:border-white/20 hover:text-white"
                                aria-label="Close advanced generator"
                            >
                                <X className="h-4 w-4" />
                            </button>
                            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="rounded-lg border border-white/10 bg-black/30 px-4 py-2 text-xs font-medium text-gray-300 transition-colors hover:bg-black/50 hover:text-white"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleApply}
                                    disabled={applyDisabled}
                                    className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:bg-sky-600/40 disabled:text-sky-100/60"
                                >
                                    Apply
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar">
                    <div className="grid gap-5 p-4 xl:grid-cols-[20rem,minmax(0,1fr)] xl:items-start xl:gap-6 xl:p-5">
                        <aside className="sticky top-0 z-10 -mx-4 border-b border-white/10 bg-[#18181b]/95 px-4 py-4 backdrop-blur xl:top-5 xl:z-auto xl:mx-0 xl:border-b-0 xl:bg-transparent xl:px-0 xl:py-0 xl:backdrop-blur-none xl:self-start">
                            <SIDCPreviewCard
                                sidc={normalizedSidc}
                                standard={workingStandard}
                                previewOptions={previewOptions}
                                previewSize={112}
                                layout="adaptive"
                                showInvalidHint={!isSidcValid}
                                className="border-sky-500/20 bg-black/30 p-4 xl:p-5"
                            />
                        </aside>

                        <div className="min-w-0 space-y-4">
                            <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Symbology Standard</div>
                                        <div className="mt-1 text-sm text-gray-300">Choose the upstream standard milsymbol should validate and render against.</div>
                                    </div>
                                    <div className="sm:min-w-[14rem]">
                                        <label htmlFor={standardSelectId} className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">
                                            Standard
                                        </label>
                                        <select
                                            id={standardSelectId}
                                            value={workingStandard}
                                            onChange={(event) => setWorkingStandard(event.target.value as EditorStandard)}
                                            className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-gray-200 focus:border-sky-500 focus:outline-none"
                                        >
                                            {STANDARD_OPTIONS.map((option) => (
                                                <option key={option} value={option}>
                                                    {option}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </section>

                            {!isSidcValid ? (
                                <div className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-100">
                                    <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-300" />
                                    <div>The current SIDC is not valid in the bundled milsymbol tables. Adjust it before applying.</div>
                                </div>
                            ) : null}

                            <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                                <div className="mb-3">
                                    <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-500">Symbol Definition</div>
                                    <div className="text-sm text-gray-300">Edit raw SIDC values directly instead of relying on an app-owned preset catalog.</div>
                                </div>
                                <SIDCBuilder
                                    initialSidc={workingSidc}
                                    onSidcChange={setWorkingSidc}
                                    previewSize={136}
                                    standard={workingStandard}
                                    previewOptions={previewOptions}
                                    onValidityChange={setIsSidcValid}
                                    showPreviewCard={false}
                                />
                            </section>

                            <MilsymbolOptionsPanel
                                sidc={workingSidc}
                                onSidcChange={setWorkingSidc}
                                standard={workingStandard}
                                options={workingOptions}
                                onOptionsChange={setWorkingOptions}
                                colorStrategy={colorStrategy}
                                onColorStrategyChange={setColorStrategy}
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    ), document.body);
};

export default AdvancedMilsymbolModal;
