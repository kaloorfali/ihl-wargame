import { ToolMode } from '../types';

interface AppKeyboardShortcutOptions {
    hasBlockingOverlayOpen: boolean;
    hasOpenPanels: boolean;
    onOpenShortcuts: () => void;
    onClosePanels: () => void;
    onToggleLeft: () => void;
    onToggleRight: () => void;
    onToggleBottom: () => void;
    onSetToolMode: (mode: ToolMode) => void;
}

function isTypingTarget(target: EventTarget | null): boolean {
    const element = target as HTMLElement | null;
    if (!element) {
        return false;
    }

    return ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName) || element.isContentEditable;
}

export function handleAppKeyboardShortcut(
    event: KeyboardEvent,
    options: AppKeyboardShortcutOptions,
): boolean {
    // Something nearer, such as an open menu, has already used the key.
    if (event.defaultPrevented || isTypingTarget(event.target)) {
        return false;
    }

    if (event.ctrlKey || event.altKey || event.metaKey) {
        return false;
    }

    if (event.key === '?' || (event.shiftKey && event.key === '/')) {
        event.preventDefault();
        options.onOpenShortcuts();
        return true;
    }

    if (options.hasBlockingOverlayOpen) {
        return false;
    }

    if (event.key === 'Escape') {
        if (!options.hasOpenPanels) {
            return false;
        }

        event.preventDefault();
        options.onClosePanels();
        return true;
    }

    if (event.shiftKey) {
        return false;
    }

    switch (event.key.toUpperCase()) {
        case 'B':
            event.preventDefault();
            options.onToggleLeft();
            return true;
        case 'I':
            event.preventDefault();
            options.onToggleRight();
            return true;
        case 'T':
            event.preventDefault();
            options.onToggleBottom();
            return true;
        case 'V':
            event.preventDefault();
            options.onSetToolMode(ToolMode.SELECT);
            return true;
        case 'U':
            event.preventDefault();
            options.onSetToolMode(ToolMode.PLACE_UNIT);
            return true;
        case 'R':
            event.preventDefault();
            options.onSetToolMode(ToolMode.DRAW_ARROW);
            return true;
        case 'X':
            event.preventDefault();
            options.onSetToolMode(ToolMode.MEASURE);
            return true;
        case 'Z':
            event.preventDefault();
            options.onSetToolMode(ToolMode.PLACE_ZONE);
            return true;
        case 'C':
            event.preventDefault();
            options.onSetToolMode(ToolMode.ERASE);
            return true;
        case 'P':
            event.preventDefault();
            options.onSetToolMode(ToolMode.PEN);
            return true;
        default:
            return false;
    }
}
