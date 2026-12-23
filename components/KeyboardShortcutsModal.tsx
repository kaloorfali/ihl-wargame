/**
 * KeyboardShortcutsModal Component
 *
 * Displays a comprehensive list of keyboard shortcuts available in the application.
 * Can be opened with the "?" key or from the help menu.
 */

import React, { useEffect, useCallback } from 'react';
import { X, Keyboard } from 'lucide-react';

interface KeyboardShortcutsModalProps {
    isOpen: boolean;
    onClose: () => void;
    uiTheme?: 'DARK' | 'LIGHT';
}

interface ShortcutGroup {
    title: string;
    shortcuts: { keys: string[]; description: string }[];
}

const shortcutGroups: ShortcutGroup[] = [
    {
        title: 'Tools',
        shortcuts: [
            { keys: ['V'], description: 'Select tool' },
            { keys: ['U'], description: 'Place unit' },
            { keys: ['R'], description: 'Draw arrow (Route)' },
            { keys: ['X'], description: 'Measure distance' },
            { keys: ['Z'], description: 'Place zone' },
            { keys: ['G'], description: 'Classify building / area' },
            { keys: ['C'], description: 'Erase tool' },
            { keys: ['P'], description: 'Pen / freehand draw' },
        ],
    },
    {
        title: 'Panels',
        shortcuts: [
            { keys: ['B'], description: 'Toggle sandbox panel' },
            { keys: ['I'], description: 'Toggle intelligence panel' },
            { keys: ['T'], description: 'Toggle timeline' },
        ],
    },
    {
        title: 'Navigation',
        shortcuts: [
            { keys: ['W', 'A', 'S', 'D'], description: 'Pan map (up, left, down, right)' },
            { keys: ['Q', 'E'], description: 'Rotate map left / right' },
            { keys: ['\u2191'], description: 'Zoom in' },
            { keys: ['\u2193'], description: 'Zoom out' },
            { keys: ['\u2190'], description: 'Previous slide' },
            { keys: ['\u2192'], description: 'Next slide' },
        ],
    },
    {
        title: 'Editing',
        shortcuts: [
            { keys: ['Ctrl/Cmd+C'], description: 'Copy selected map item(s)' },
            { keys: ['Ctrl/Cmd+X'], description: 'Cut selected map item(s)' },
            { keys: ['Ctrl/Cmd+V'], description: 'Paste copied map item(s) at map center' },
            { keys: ['Ctrl/Cmd+Z'], description: 'Undo' },
            { keys: ['Ctrl/Cmd+Shift+Z'], description: 'Redo' },
            { keys: ['Ctrl/Cmd+Y'], description: 'Redo (alternate)' },
            { keys: ['Delete', 'Backspace'], description: 'Delete selected item(s)' },
            { keys: ['Escape'], description: 'Deselect / cancel / close menus' },
            { keys: ['Shift'], description: 'Multi-select (hold while clicking)' },
            { keys: ['Ctrl'], description: 'Precision mode (hold while dragging)' },
        ],
    },
    {
        title: 'General',
        shortcuts: [
            { keys: ['?'], description: 'Show this help dialog' },
        ],
    },
];

const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
    isOpen,
    onClose,
    uiTheme = 'DARK',
}) => {
    // Handle escape key
    const handleKeyDown = useCallback(
        (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose();
            }
        },
        [onClose]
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
                onClose();
            }
        },
        [onClose]
    );

    if (!isOpen) return null;

    const isDark = uiTheme === 'DARK';
    const bgColor = isDark ? 'bg-gray-900' : 'bg-white';
    const borderColor = isDark ? 'border-gray-700' : 'border-gray-200';
    const textColor = isDark ? 'text-gray-100' : 'text-gray-900';
    const textMuted = isDark ? 'text-gray-400' : 'text-gray-500';
    const keyBg = isDark ? 'bg-gray-800 border-gray-600' : 'bg-gray-100 border-gray-300';
    const sectionBg = isDark ? 'bg-gray-800/50' : 'bg-gray-50';

    return (
        <div
            className="fixed inset-0 z-[9999] flex items-stretch justify-center bg-black/60 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm sm:items-center sm:px-4 sm:py-6"
            onClick={handleBackdropClick}
            role="dialog"
            aria-modal="true"
            aria-labelledby="shortcuts-modal-title"
        >
            <div
                className={`flex h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-2xl flex-col overflow-hidden rounded-lg border shadow-xl animate-in zoom-in-95 fade-in duration-150 sm:h-auto sm:max-h-[80vh] ${bgColor} ${borderColor}`}
            >
                {/* Header */}
                <div className={`flex items-center justify-between px-4 py-3 border-b ${borderColor}`}>
                    <div className="flex items-center gap-2">
                        <Keyboard className={`w-5 h-5 ${textMuted}`} />
                        <h2
                            id="shortcuts-modal-title"
                            className={`text-lg font-semibold ${textColor}`}
                        >
                            Keyboard Shortcuts
                        </h2>
                    </div>
                    <button
                        onClick={onClose}
                        className={`p-1 rounded hover:bg-gray-700/50 transition-colors ${textMuted}`}
                        aria-label="Close dialog"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto px-4 py-4 custom-scrollbar">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {shortcutGroups.map((group) => (
                            <div
                                key={group.title}
                                className={`${sectionBg} rounded-lg p-3`}
                            >
                                <h3 className={`text-sm font-semibold ${textColor} mb-2 uppercase tracking-wide`}>
                                    {group.title}
                                </h3>
                                <div className="space-y-2">
                                    {group.shortcuts.map((shortcut, index) => (
                                        <div
                                            key={index}
                                            className="flex flex-col gap-2 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between"
                                        >
                                            <span className={`text-sm ${textMuted}`}>
                                                {shortcut.description}
                                            </span>
                                            <div className="flex flex-shrink-0 flex-wrap items-center gap-1">
                                                {shortcut.keys.map((key, keyIndex) => (
                                                    <React.Fragment key={keyIndex}>
                                                        {keyIndex > 0 && (
                                                            <span className={`text-xs ${textMuted}`}>
                                                                {shortcut.keys.length > 2 ? '' : '/'}
                                                            </span>
                                                        )}
                                                        <kbd
                                                            className={`px-2 py-0.5 text-xs font-mono rounded border ${keyBg} ${textColor} min-w-[24px] text-center`}
                                                        >
                                                            {key}
                                                        </kbd>
                                                    </React.Fragment>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Footer tip */}
                    <div className={`mt-4 pt-3 border-t ${borderColor}`}>
                        <p className={`text-xs ${textMuted} text-center`}>
                            Tip: Shortcuts are disabled when typing in text fields
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default KeyboardShortcutsModal;
