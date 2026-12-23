// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    hasMapItemLongPressMovedPastThreshold,
    beginMapItemPointerDrag,
    isTouchLikeMapItemPointerEvent,
    shouldStartMapItemPointerDrag,
    suppressMapItemPointerDragEvent,
    type MapItemPointerDragStartEvent,
} from './mapItemPointerDrag';

const createStartEvent = (overrides: Partial<MapItemPointerDragStartEvent> = {}): MapItemPointerDragStartEvent => ({
    currentTarget: document.createElement('div'),
    pointerId: 7,
    pointerType: 'touch',
    button: 0,
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
    ...overrides,
});

describe('mapItemPointerDrag', () => {
    afterEach(() => {
        document.body.removeAttribute('style');
        vi.restoreAllMocks();
    });

    it('ignores non-primary mouse buttons', () => {
        expect(shouldStartMapItemPointerDrag(createStartEvent({ pointerType: 'mouse', button: 2 }))).toBe(false);
        expect(beginMapItemPointerDrag(createStartEvent({ pointerType: 'mouse', button: 2 }))).toBeNull();
    });

    it('detects touch-like pointers for long-press handling', () => {
        expect(isTouchLikeMapItemPointerEvent(createStartEvent({ pointerType: 'touch' }))).toBe(true);
        expect(isTouchLikeMapItemPointerEvent(createStartEvent({ pointerType: 'pen' }))).toBe(true);
        expect(isTouchLikeMapItemPointerEvent(createStartEvent({ pointerType: 'mouse' }))).toBe(false);
    });

    it('cancels long press after meaningful pointer movement', () => {
        expect(hasMapItemLongPressMovedPastThreshold(
            { clientX: 100, clientY: 100 },
            { clientX: 106, clientY: 108 },
        )).toBe(false);
        expect(hasMapItemLongPressMovedPastThreshold(
            { clientX: 100, clientY: 100 },
            { clientX: 112, clientY: 100 },
        )).toBe(true);
    });

    it('captures the pointer and restores body touch state on release', () => {
        const target = document.createElement('div');
        target.setPointerCapture = vi.fn();
        target.releasePointerCapture = vi.fn();
        target.hasPointerCapture = vi.fn(() => true);
        document.body.style.touchAction = 'pan-x';
        document.body.style.userSelect = 'text';
        document.body.style.cursor = 'default';
        const event = createStartEvent({ currentTarget: target });

        const lock = beginMapItemPointerDrag(event);

        expect(lock).not.toBeNull();
        expect(event.preventDefault).toHaveBeenCalled();
        expect(event.stopPropagation).toHaveBeenCalled();
        expect(target.setPointerCapture).toHaveBeenCalledWith(7);
        expect(document.body.style.touchAction).toBe('none');
        expect(document.body.style.userSelect).toBe('none');
        expect(document.body.style.cursor).toBe('grabbing');

        lock?.release();

        expect(target.releasePointerCapture).toHaveBeenCalledWith(7);
        expect(document.body.style.touchAction).toBe('pan-x');
        expect(document.body.style.userSelect).toBe('text');
        expect(document.body.style.cursor).toBe('default');
    });

    it('suppresses only the active pointer while dragging', () => {
        const lock = { pointerId: 7, release: vi.fn() };
        const activeEvent = {
            pointerId: 7,
            cancelable: true,
            preventDefault: vi.fn(),
            stopPropagation: vi.fn(),
        } as unknown as PointerEvent;
        const otherEvent = {
            pointerId: 8,
            cancelable: true,
            preventDefault: vi.fn(),
            stopPropagation: vi.fn(),
        } as unknown as PointerEvent;

        expect(suppressMapItemPointerDragEvent(otherEvent, lock)).toBe(false);
        expect(suppressMapItemPointerDragEvent(activeEvent, lock)).toBe(true);
        expect(activeEvent.preventDefault).toHaveBeenCalled();
        expect(activeEvent.stopPropagation).toHaveBeenCalled();
    });
});
