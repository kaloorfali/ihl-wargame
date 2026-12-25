// @vitest-environment jsdom
import { StrictMode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useHistory, useUndoRedoShortcuts } from './useHistory';

describe('useHistory (debounced)', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('collapses a rapid burst of changes into a single undo step', () => {
        vi.useFakeTimers();
        const { result } = renderHook(() => useHistory('start', { debounceMs: 300 }));

        act(() => {
            result.current.setState('a');
            result.current.setState('ab');
            result.current.setState('abc');
        });

        expect(result.current.state).toBe('abc');
        expect(result.current.historyLength).toBe(1);

        act(() => {
            result.current.undo();
        });

        expect(result.current.state).toBe('start');
        expect(result.current.canUndo).toBe(false);
    });

    it('keeps the state before a change when React calls updaters twice', () => {
        const { result } = renderHook(() => useHistory('start', { debounceMs: 300 }), { wrapper: StrictMode });

        act(() => {
            result.current.setState('a');
            result.current.setState('ab');
        });
        act(() => result.current.undo());

        expect(result.current.state).toBe('start');
    });

    it('creates separate undo steps for changes spaced past the debounce window', () => {
        vi.useFakeTimers();
        const { result } = renderHook(() => useHistory('start', { debounceMs: 300 }));

        act(() => {
            result.current.setState('first');
            vi.advanceTimersByTime(400);
        });
        act(() => {
            result.current.setState('second');
        });

        expect(result.current.historyLength).toBe(2);

        act(() => {
            result.current.undo();
        });
        expect(result.current.state).toBe('first');

        act(() => {
            result.current.undo();
        });
        expect(result.current.state).toBe('start');
    });

    it('does not resurrect pre-clear state into history after clear', () => {
        vi.useFakeTimers();
        const { result } = renderHook(() => useHistory('old-scenario', { debounceMs: 300 }));

        act(() => {
            result.current.setState('old-edit');
            vi.advanceTimersByTime(400);
        });
        act(() => {
            result.current.clear('loaded-scenario');
        });

        expect(result.current.canUndo).toBe(false);

        act(() => {
            result.current.setState('loaded-edit');
        });
        act(() => {
            result.current.undo();
        });

        // Undo must return to the loaded scenario, never to pre-clear state.
        expect(result.current.state).toBe('loaded-scenario');
        expect(result.current.canUndo).toBe(false);
    });

    it('lets a change made right after undo be undone back to the undone state', () => {
        vi.useFakeTimers();
        const { result } = renderHook(() => useHistory('start', { debounceMs: 300 }));

        act(() => {
            result.current.setState('first');
            vi.advanceTimersByTime(400);
        });
        act(() => {
            result.current.undo();
        });
        act(() => {
            // Within 300ms of the undo — must still create a history entry.
            result.current.setState('second');
        });
        act(() => {
            result.current.undo();
        });

        expect(result.current.state).toBe('start');
    });
});

describe('useUndoRedoShortcuts', () => {
    it('redos on Ctrl+Shift+Z when the browser reports an uppercase Z key', () => {
        const undo = vi.fn();
        const redo = vi.fn();

        renderHook(() => useUndoRedoShortcuts(undo, redo, true, true));

        act(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Z',
                ctrlKey: true,
                shiftKey: true,
                bubbles: true,
                cancelable: true,
            }));
        });

        expect(redo).toHaveBeenCalledTimes(1);
        expect(undo).not.toHaveBeenCalled();
    });

    it('still redos on Ctrl+Y', () => {
        const undo = vi.fn();
        const redo = vi.fn();

        renderHook(() => useUndoRedoShortcuts(undo, redo, true, true));

        act(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'y',
                ctrlKey: true,
                bubbles: true,
                cancelable: true,
            }));
        });

        expect(redo).toHaveBeenCalledTimes(1);
        expect(undo).not.toHaveBeenCalled();
    });
});
