import { useRef, useState, useCallback, useEffect } from 'react';

// Constants
const LONG_PRESS_DURATION = 250; // ms - faster to feel responsive on mobile
const MOVE_THRESHOLD = 10; // px - cancel long press if moved more than this

export interface TouchDragData {
    typeId: string;
    faction: string;
}

export interface TouchDragState {
    isDragging: boolean;
    isLongPressing: boolean;
    dragData: TouchDragData | null;
    position: { x: number; y: number } | null;
}

export interface TouchDragHandlers {
    onTouchStart: (e: React.TouchEvent) => void;
    onTouchMove: (e: React.TouchEvent) => void;
    onTouchEnd: (e: React.TouchEvent) => void;
    onTouchCancel: (e: React.TouchEvent) => void;
}

export interface UseTouchDragOptions {
    /** Called when drag starts (after long press) */
    onDragStart?: (data: TouchDragData) => void;
    /** Called when drag ends with final position */
    onDragEnd?: (data: TouchDragData, position: { x: number; y: number }) => void;
    /** Called when drag is cancelled */
    onDragCancel?: () => void;
    /** Whether touch drag is enabled */
    enabled?: boolean;
}

export interface UseTouchDragReturn {
    state: TouchDragState;
    getTouchHandlers: (typeId: string, faction: string) => TouchDragHandlers;
    cancelDrag: () => void;
}

/**
 * Hook for managing touch-based drag-and-drop from the unit library.
 * Implements long-press (500ms) to initiate drag, with movement threshold
 * to distinguish from scroll gestures.
 */
export function useTouchDrag(options: UseTouchDragOptions = {}): UseTouchDragReturn {
    const {
        onDragStart,
        onDragEnd,
        onDragCancel,
        enabled = true,
    } = options;

    const [state, setState] = useState<TouchDragState>({
        isDragging: false,
        isLongPressing: false,
        dragData: null,
        position: null,
    });

    // Refs for tracking without re-renders
    const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const startPositionRef = useRef<{ x: number; y: number } | null>(null);
    const pendingDataRef = useRef<TouchDragData | null>(null);
    const isDraggingRef = useRef(false);
    const previousTouchActionRef = useRef<string | null>(null);

    const setGlobalTouchAction = useCallback((value: string | null) => {
        if (typeof document === 'undefined') return;
        const body = document.body;
        if (!body) return;
        if (value === null) {
            if (previousTouchActionRef.current !== null) {
                body.style.touchAction = previousTouchActionRef.current;
            }
            previousTouchActionRef.current = null;
        } else {
            if (previousTouchActionRef.current === null) {
                previousTouchActionRef.current = body.style.touchAction || '';
            }
            body.style.touchAction = value;
        }
    }, []);

    const updateDragPosition = useCallback((position: { x: number; y: number }) => {
        setState(prev => (
            prev.isDragging
                ? { ...prev, position }
                : prev
        ));
    }, []);

    // Cleanup timer on unmount
    useEffect(() => {
        return () => {
            if (longPressTimerRef.current) {
                clearTimeout(longPressTimerRef.current);
            }
            setGlobalTouchAction(null);
        };
    }, [setGlobalTouchAction]);

    useEffect(() => {
        if (!state.isDragging) return undefined;
        if (typeof window === 'undefined') return undefined;

        const handleWindowTouchMove = (event: TouchEvent) => {
            if (!isDraggingRef.current || event.touches.length !== 1) return;

            if (event.cancelable) {
                event.preventDefault();
            }

            const touch = event.touches[0];
            updateDragPosition({ x: touch.clientX, y: touch.clientY });
        };

        window.addEventListener('touchmove', handleWindowTouchMove, { passive: false });
        return () => window.removeEventListener('touchmove', handleWindowTouchMove);
    }, [state.isDragging, updateDragPosition]);

    const cancelDrag = useCallback(() => {
        if (longPressTimerRef.current) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
        }
        startPositionRef.current = null;
        pendingDataRef.current = null;
        isDraggingRef.current = false;
        setGlobalTouchAction(null);
        setState({
            isDragging: false,
            isLongPressing: false,
            dragData: null,
            position: null,
        });
        onDragCancel?.();
    }, [onDragCancel, setGlobalTouchAction]);

    const getTouchHandlers = useCallback((typeId: string, faction: string): TouchDragHandlers => {
        const handleTouchStart = (e: React.TouchEvent) => {
            if (!enabled || e.touches.length !== 1) return;

            const touch = e.touches[0];
            startPositionRef.current = { x: touch.clientX, y: touch.clientY };
            pendingDataRef.current = { typeId, faction };

            // Start long press timer
            setState(prev => ({ ...prev, isLongPressing: true, dragData: { typeId, faction } }));

            longPressTimerRef.current = setTimeout(() => {
                // Long press completed - start drag
                if (pendingDataRef.current) {
                    isDraggingRef.current = true;
                    setState(prev => ({
                        ...prev,
                        isDragging: true,
                        isLongPressing: false,
                        position: startPositionRef.current,
                    }));
                    onDragStart?.(pendingDataRef.current);
                    setGlobalTouchAction('none');

                    // Haptic feedback if available
                    if (navigator.vibrate) {
                        navigator.vibrate(50);
                    }
                }
            }, LONG_PRESS_DURATION);
        };

        const handleTouchMove = (e: React.TouchEvent) => {
            if (!enabled || e.touches.length !== 1) return;

            const touch = e.touches[0];
            const currentPos = { x: touch.clientX, y: touch.clientY };

            if (isDraggingRef.current) {
                updateDragPosition(currentPos);
            } else if (startPositionRef.current && longPressTimerRef.current) {
                // Still in long press phase - check if moved too much
                const dx = currentPos.x - startPositionRef.current.x;
                const dy = currentPos.y - startPositionRef.current.y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                if (distance > MOVE_THRESHOLD) {
                    // User is scrolling, cancel long press
                    clearTimeout(longPressTimerRef.current);
                    longPressTimerRef.current = null;
                    startPositionRef.current = null;
                    pendingDataRef.current = null;
                    setState(prev => ({
                        ...prev,
                        isLongPressing: false,
                        dragData: null,
                    }));
                }
            }
        };

        const handleTouchEnd = (e: React.TouchEvent) => {
            if (!enabled) return;

            // Clear long press timer if still pending
            if (longPressTimerRef.current) {
                clearTimeout(longPressTimerRef.current);
                longPressTimerRef.current = null;
            }

            if (isDraggingRef.current && state.dragData && state.position) {
                // Get final position from changedTouches (touchend doesn't have touches)
                const touch = e.changedTouches[0];
                const finalPosition = touch
                    ? { x: touch.clientX, y: touch.clientY }
                    : state.position;

                onDragEnd?.(state.dragData, finalPosition);
            }

            // Reset state
            startPositionRef.current = null;
            pendingDataRef.current = null;
            isDraggingRef.current = false;
            setGlobalTouchAction(null);
            setState({
                isDragging: false,
                isLongPressing: false,
                dragData: null,
                position: null,
            });
        };

        const handleTouchCancel = () => {
            cancelDrag();
        };

        return {
            onTouchStart: handleTouchStart,
            onTouchMove: handleTouchMove,
            onTouchEnd: handleTouchEnd,
            onTouchCancel: handleTouchCancel,
        };
    }, [enabled, onDragStart, onDragEnd, cancelDrag, state.dragData, state.position, setGlobalTouchAction, updateDragPosition]);

    return {
        state,
        getTouchHandlers,
        cancelDrag,
    };
}
