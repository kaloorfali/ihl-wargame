/**
 * ConfirmModal Component
 *
 * A styled replacement for window.confirm() dialogs.
 * Provides a consistent UI experience with the rest of the application.
 */

import React, { useCallback, useEffect, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export interface ConfirmModalProps {
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: 'default' | 'danger';
    onConfirm: () => void;
    onCancel: () => void;
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({
    isOpen,
    title,
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    variant = 'default',
    onConfirm,
    onCancel,
}) => {
    const confirmButtonRef = useRef<HTMLButtonElement>(null);
    const modalRef = useRef<HTMLDivElement>(null);

    // Focus the confirm button when modal opens
    useEffect(() => {
        if (isOpen && confirmButtonRef.current) {
            confirmButtonRef.current.focus();
        }
    }, [isOpen]);

    // Handle escape key
    const handleKeyDown = useCallback(
        (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onCancel();
            }
        },
        [onCancel]
    );

    useEffect(() => {
        if (isOpen) {
            document.addEventListener('keydown', handleKeyDown);
            return () => document.removeEventListener('keydown', handleKeyDown);
        }
    }, [isOpen, handleKeyDown]);

    // Handle backdrop click
    const handleBackdropClick = useCallback(
        (e: React.MouseEvent) => {
            if (e.target === e.currentTarget) {
                onCancel();
            }
        },
        [onCancel]
    );

    if (!isOpen) return null;

    const isDanger = variant === 'danger';

    return (
        <div
            className="fixed inset-0 z-[11000] flex items-stretch justify-center bg-black/60 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:items-center sm:px-4 sm:py-6"
            onClick={handleBackdropClick}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-modal-title"
            aria-describedby="confirm-modal-description"
        >
            <div
                ref={modalRef}
                className="flex h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-md flex-col overflow-hidden rounded-lg border border-gray-700 bg-gray-900 shadow-xl animate-in zoom-in-95 fade-in duration-150 sm:h-auto sm:max-h-[90vh]"
            >
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700">
                    <div className="flex items-center gap-2">
                        {isDanger && (
                            <AlertTriangle className="w-5 h-5 text-amber-500" />
                        )}
                        <h2
                            id="confirm-modal-title"
                            className="text-lg font-semibold text-gray-100"
                        >
                            {title}
                        </h2>
                    </div>
                    <button
                        onClick={onCancel}
                        className="p-1 rounded hover:bg-gray-700 transition-colors"
                        aria-label="Close dialog"
                    >
                        <X className="w-5 h-5 text-gray-400" />
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto px-4 py-4 custom-scrollbar">
                    <p
                        id="confirm-modal-description"
                        className="text-gray-300 text-sm leading-relaxed"
                    >
                        {message}
                    </p>
                </div>

                {/* Footer */}
                <div className="flex flex-col-reverse gap-2 rounded-b-lg border-t border-gray-700 bg-gray-800/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-end">
                    <button
                        onClick={onCancel}
                        className="w-full rounded-md bg-gray-700 px-4 py-2 text-sm font-medium text-gray-300 transition-colors hover:bg-gray-600 sm:w-auto"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        ref={confirmButtonRef}
                        onClick={onConfirm}
                        className={`w-full rounded-md px-4 py-2 text-sm font-medium transition-colors sm:w-auto ${
                            isDanger
                                ? 'text-white bg-red-600 hover:bg-red-500'
                                : 'text-white bg-blue-600 hover:bg-blue-500'
                        }`}
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ConfirmModal;
