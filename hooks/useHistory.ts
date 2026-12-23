/**
 * useHistory Hook
 *
 * Provides undo/redo functionality for state management.
 * Uses an immutable stack-based approach to track state changes.
 *
 * Usage:
 * ```ts
 * const { state, setState, undo, redo, canUndo, canRedo, clear } = useHistory(initialState);
 * ```
 */

import { useState, useCallback, useRef, useEffect } from 'react';

interface HistoryState<T> {
    past: T[];
    present: T;
    future: T[];
}

interface UseHistoryOptions {
    /** Maximum number of history entries to keep */
    maxHistoryLength?: number;
    /** Debounce time in ms for batching rapid changes */
    debounceMs?: number;
}

interface UseHistoryReturn<T> {
    /** Current state */
    state: T;
    /** Set new state (creates history entry) */
    setState: (newState: T | ((prev: T) => T)) => void;
    /** Undo to previous state */
    undo: () => void;
    /** Redo to next state */
    redo: () => void;
    /** Check if undo is available */
    canUndo: boolean;
    /** Check if redo is available */
    canRedo: boolean;
    /** Clear all history */
    clear: (newState?: T) => void;
    /** Get history length */
    historyLength: number;
    /** Get future length */
    futureLength: number;
    /** Replace current state without creating history entry */
    replaceState: (newState: T | ((prev: T) => T)) => void;
    /** Batch multiple state changes into a single history entry */
    batch: (fn: (setState: (newState: T | ((prev: T) => T)) => void) => void) => void;
}

export function useHistory<T>(
    initialState: T,
    options: UseHistoryOptions = {}
): UseHistoryReturn<T> {
    const { maxHistoryLength = 100, debounceMs = 0 } = options;

    const [history, setHistory] = useState<HistoryState<T>>({
        past: [],
        present: initialState,
        future: [],
    });

    // Refs for debouncing and batching
    const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isBatchingRef = useRef(false);
    const batchStartStateRef = useRef<T | null>(null);

    /**
     * Set new state with history tracking
     */
    const setState = useCallback(
        (newState: T | ((prev: T) => T)) => {
            setHistory((prev) => {
                const resolvedState =
                    typeof newState === 'function'
                        ? (newState as (prev: T) => T)(prev.present)
                        : newState;

                // If we're batching, don't create new history entries
                if (isBatchingRef.current) {
                    return {
                        ...prev,
                        present: resolvedState,
                    };
                }

                // Handle debouncing: a burst of rapid changes becomes one
                // history entry. Push the pre-burst state when a burst starts;
                // while the burst is active only the present is replaced.
                if (debounceMs > 0) {
                    const isWithinBurst = debounceTimerRef.current !== null;
                    if (debounceTimerRef.current) {
                        clearTimeout(debounceTimerRef.current);
                    }
                    debounceTimerRef.current = setTimeout(() => {
                        debounceTimerRef.current = null;
                    }, debounceMs);

                    return {
                        past: isWithinBurst
                            ? prev.past
                            : [...prev.past, prev.present].slice(-maxHistoryLength),
                        present: resolvedState,
                        future: [],
                    };
                }

                // Normal history push
                const newPast = [...prev.past, prev.present].slice(-maxHistoryLength);

                return {
                    past: newPast,
                    present: resolvedState,
                    future: [],
                };
            });
        },
        [maxHistoryLength, debounceMs]
    );

    /**
     * Replace current state without creating history entry
     */
    const replaceState = useCallback(
        (newState: T | ((prev: T) => T)) => {
            setHistory((prev) => {
                const resolvedState =
                    typeof newState === 'function'
                        ? (newState as (prev: T) => T)(prev.present)
                        : newState;

                return {
                    ...prev,
                    present: resolvedState,
                };
            });
        },
        []
    );

    /**
     * Undo to previous state
     */
    const undo = useCallback(() => {
        // End any active burst so the next change pushes the undone state.
        if (debounceTimerRef.current) {
            clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = null;
        }
        setHistory((prev) => {
            if (prev.past.length === 0) return prev;

            const newPast = prev.past.slice(0, -1);
            const previousState = prev.past[prev.past.length - 1];

            return {
                past: newPast,
                present: previousState,
                future: [prev.present, ...prev.future],
            };
        });
    }, []);

    /**
     * Redo to next state
     */
    const redo = useCallback(() => {
        if (debounceTimerRef.current) {
            clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = null;
        }
        setHistory((prev) => {
            if (prev.future.length === 0) return prev;

            const nextState = prev.future[0];
            const newFuture = prev.future.slice(1);

            return {
                past: [...prev.past, prev.present],
                present: nextState,
                future: newFuture,
            };
        });
    }, []);

    /**
     * Clear all history
     */
    const clear = useCallback((newState?: T) => {
        if (debounceTimerRef.current) {
            clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = null;
        }
        setHistory((prev) => ({
            past: [],
            present: newState !== undefined ? newState : prev.present,
            future: [],
        }));
    }, []);

    /**
     * Batch multiple state changes into a single history entry
     */
    const batch = useCallback(
        (fn: (setState: (newState: T | ((prev: T) => T)) => void) => void) => {
            // Save state before batching
            setHistory((prev) => {
                batchStartStateRef.current = prev.present;
                return prev;
            });

            isBatchingRef.current = true;

            try {
                fn(setState);
            } finally {
                isBatchingRef.current = false;

                // Create single history entry for the batch
                setHistory((prev) => {
                    if (batchStartStateRef.current === null) return prev;

                    const startState = batchStartStateRef.current;
                    batchStartStateRef.current = null;

                    // Only create history if state actually changed
                    if (startState === prev.present) return prev;

                    const newPast = [...prev.past, startState].slice(-maxHistoryLength);

                    return {
                        past: newPast,
                        present: prev.present,
                        future: [],
                    };
                });
            }
        },
        [setState, maxHistoryLength]
    );

    return {
        state: history.present,
        setState,
        undo,
        redo,
        canUndo: history.past.length > 0,
        canRedo: history.future.length > 0,
        clear,
        historyLength: history.past.length,
        futureLength: history.future.length,
        replaceState,
        batch,
    };
}

/**
 * Hook to add keyboard shortcuts for undo/redo
 *
 * Usage:
 * ```ts
 * useUndoRedoShortcuts(undo, redo, canUndo, canRedo);
 * ```
 */
export function useUndoRedoShortcuts(
    undo: () => void,
    redo: () => void,
    canUndo: boolean,
    canRedo: boolean
): void {
    const handleKeyDown = useCallback(
        (event: KeyboardEvent) => {
            const key = event.key.toLowerCase();

            // Check for Ctrl+Z (undo) or Cmd+Z (Mac)
            if ((event.ctrlKey || event.metaKey) && key === 'z') {
                if (event.shiftKey) {
                    // Ctrl+Shift+Z / Cmd+Shift+Z = Redo
                    if (canRedo) {
                        event.preventDefault();
                        redo();
                    }
                } else {
                    // Ctrl+Z = Undo
                    if (canUndo) {
                        event.preventDefault();
                        undo();
                    }
                }
            }

            // Also support Ctrl+Y for redo (Windows convention)
            if ((event.ctrlKey || event.metaKey) && key === 'y') {
                if (canRedo) {
                    event.preventDefault();
                    redo();
                }
            }
        },
        [undo, redo, canUndo, canRedo]
    );

    // Add event listener
    useEffect(() => {
        if (typeof window === 'undefined') return;

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleKeyDown]);
}
