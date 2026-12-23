// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { ToolMode } from '../types';
import { handleAppKeyboardShortcut } from './appKeyboardShortcuts';

const createOptions = () => ({
    hasBlockingOverlayOpen: false,
    hasOpenPanels: false,
    onOpenShortcuts: vi.fn(),
    onClosePanels: vi.fn(),
    onToggleLeft: vi.fn(),
    onToggleRight: vi.fn(),
    onToggleBottom: vi.fn(),
    onSetToolMode: vi.fn(),
});

const createEvent = (key: string, init: KeyboardEventInit & { target?: EventTarget | null } = {}) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    Object.defineProperty(event, 'target', {
        value: init.target ?? document.body,
        configurable: true,
    });
    return event;
};

describe('handleAppKeyboardShortcut', () => {
    it('opens the shortcuts modal with question mark', () => {
        const options = createOptions();

        const handled = handleAppKeyboardShortcut(createEvent('?'), options);

        expect(handled).toBe(true);
        expect(options.onOpenShortcuts).toHaveBeenCalledTimes(1);
    });

    it('toggles panels with B, I, and T', () => {
        const options = createOptions();

        handleAppKeyboardShortcut(createEvent('b'), options);
        handleAppKeyboardShortcut(createEvent('i'), options);
        handleAppKeyboardShortcut(createEvent('t'), options);

        expect(options.onToggleLeft).toHaveBeenCalledTimes(1);
        expect(options.onToggleRight).toHaveBeenCalledTimes(1);
        expect(options.onToggleBottom).toHaveBeenCalledTimes(1);
    });

    it('selects tools with the existing shortcuts', () => {
        const options = createOptions();

        handleAppKeyboardShortcut(createEvent('v'), options);
        handleAppKeyboardShortcut(createEvent('u'), options);
        handleAppKeyboardShortcut(createEvent('c'), options);

        expect(options.onSetToolMode).toHaveBeenNthCalledWith(1, ToolMode.SELECT);
        expect(options.onSetToolMode).toHaveBeenNthCalledWith(2, ToolMode.PLACE_UNIT);
        expect(options.onSetToolMode).toHaveBeenNthCalledWith(3, ToolMode.ERASE);
    });

    it('leaves E available for map rotation instead of selecting erase', () => {
        const options = createOptions();

        const handled = handleAppKeyboardShortcut(createEvent('e'), options);

        expect(handled).toBe(false);
        expect(options.onSetToolMode).not.toHaveBeenCalled();
    });

    it('ignores shortcuts while typing or when modifiers are pressed', () => {
        const options = createOptions();
        const input = document.createElement('input');

        expect(handleAppKeyboardShortcut(createEvent('b', { target: input }), options)).toBe(false);
        expect(handleAppKeyboardShortcut(createEvent('b', { ctrlKey: true }), options)).toBe(false);
        expect(options.onToggleLeft).not.toHaveBeenCalled();
    });

    it('closes panels on Escape when panels are open', () => {
        const options = createOptions();
        options.hasOpenPanels = true;

        const handled = handleAppKeyboardShortcut(createEvent('Escape'), options);

        expect(handled).toBe(true);
        expect(options.onClosePanels).toHaveBeenCalledTimes(1);
    });
});
