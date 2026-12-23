import { useRef, useState, useEffect, useCallback } from 'react';

const INTERACTIVE_DRAG_EXCLUSION_SELECTOR = [
    'button',
    'a',
    'input',
    'select',
    'textarea',
    'summary',
    '[role="button"]',
    '[role="link"]',
    '[contenteditable="true"]',
    '[data-no-drag]',
].join(', ');

export interface DragBounds {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

export interface DraggableOptions {
    /** Initial position (optional - if not provided, element stays in its natural position until dragged) */
    initialPosition?: { x: number; y: number };
    /** Whether dragging is currently enabled */
    enabled?: boolean;
    /** Clamp position to viewport bounds */
    clampToViewport?: boolean;
    /** Minimum distance from viewport edge when clamping */
    viewportPadding?: number;
    /** Optional explicit drag bounds in viewport coordinates */
    bounds?: DragBounds;
    /** Callback when drag starts */
    onDragStart?: () => void;
    /** Callback when drag ends with final position */
    onDragEnd?: (position: { x: number; y: number }) => void;
}

export interface DraggableResult {
    /** Ref to attach to the draggable container element */
    containerRef: React.RefObject<HTMLDivElement | null>;
    /** Props to spread on the drag handle element */
    handleProps: {
        onPointerDown: (e: React.PointerEvent) => void;
        style: React.CSSProperties;
        'data-drag-handle': 'true';
    };
    /** Whether currently being dragged */
    isDragging: boolean;
    /** Current position (null if never dragged) */
    position: { x: number; y: number } | null;
    /** Reset position to null (element returns to natural position) */
    resetPosition: () => void;
    /** Manually set position */
    setPosition: (pos: { x: number; y: number } | null) => void;
}

/**
 * Unified hook for performant draggable windows/panels.
 * Uses direct DOM manipulation during drag for 60fps performance,
 * then syncs to React state on drag end.
 */
export function useDraggable(options: DraggableOptions = {}): DraggableResult {
    const {
        initialPosition,
        enabled = true,
        clampToViewport = true,
        viewportPadding = 0,
        bounds,
        onDragStart,
        onDragEnd,
    } = options;

    const containerRef = useRef<HTMLDivElement>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [position, setPosition] = useState<{ x: number; y: number } | null>(initialPosition || null);

    // Refs for tracking drag state without causing re-renders
    const dragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
    const currentDragPosRef = useRef<{ x: number; y: number } | null>(null);
    const dragOriginRef = useRef<{ x: number; y: number } | null>(null);
    const sizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
    const frameRef = useRef<number | null>(null);
    const pendingPosRef = useRef<{ x: number; y: number } | null>(null);
    const activePointerIdRef = useRef<number | null>(null);

    const ensurePositioned = useCallback(() => {
        const el = containerRef.current;
        if (!el) return;

        const rect = el.getBoundingClientRect();
        sizeRef.current = { width: rect.width, height: rect.height };

        // Make sure the element is positioned so left/top changes take effect
        const computed = window.getComputedStyle(el);
        if (computed.position === 'static') {
            el.style.position = 'fixed';
        }

        // Lock current position so the element doesn't jump when we start dragging
        el.style.left = `${rect.left}px`;
        el.style.top = `${rect.top}px`;
        el.style.right = 'auto';
        el.style.bottom = 'auto';
        el.style.translate = '';
        el.style.willChange = 'translate';
    }, []);

    const handlePointerDown = useCallback((e: React.PointerEvent) => {
        if (!enabled || !containerRef.current) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;

        const target = e.target as HTMLElement | null;
        const interactiveTarget = target?.closest(INTERACTIVE_DRAG_EXCLUSION_SELECTOR);
        if (interactiveTarget && interactiveTarget !== e.currentTarget) {
            return;
        }

        e.preventDefault();
        e.stopPropagation();

        ensurePositioned();

        const rect = containerRef.current.getBoundingClientRect();
        dragOffsetRef.current = {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
        };
        const startPosition = { x: rect.left, y: rect.top };
        dragOriginRef.current = startPosition;
        currentDragPosRef.current = startPosition;
        pendingPosRef.current = startPosition;
        activePointerIdRef.current = e.pointerId;
        setPosition(startPosition);

        const handleElement = e.currentTarget as HTMLElement;
        if (handleElement.setPointerCapture) {
            try {
                handleElement.setPointerCapture(e.pointerId);
            } catch {
                // Pointer capture is best-effort.
            }
        }

        setIsDragging(true);
        onDragStart?.();
    }, [enabled, onDragStart, ensurePositioned]);

    useEffect(() => {
        if (!isDragging) return;
        const dragElement = containerRef.current;
        if (!dragElement) return;

        const previousUserSelect = document.body.style.userSelect;
        document.body.style.userSelect = 'none';

        const clampPosition = (next: { x: number; y: number }) => {
            let { x, y } = next;

            // Clamp to explicit bounds first, otherwise viewport if enabled.
            const { width, height } = sizeRef.current.width && sizeRef.current.height
                ? sizeRef.current
                : (() => {
                    const rect = dragElement.getBoundingClientRect();
                    sizeRef.current = { width: rect.width, height: rect.height };
                    return sizeRef.current;
                })();

            if (bounds) {
                const minX = Math.min(bounds.minX, bounds.maxX);
                const maxX = Math.max(bounds.minX, bounds.maxX);
                const minY = Math.min(bounds.minY, bounds.maxY);
                const maxY = Math.max(bounds.minY, bounds.maxY);
                x = Math.max(minX, Math.min(maxX, x));
                y = Math.max(minY, Math.min(maxY, y));
            } else if (clampToViewport) {
                x = Math.max(viewportPadding, Math.min(window.innerWidth - width - viewportPadding, x));
                y = Math.max(viewportPadding, Math.min(window.innerHeight - height - viewportPadding, y));
            }

            return { x, y };
        };

        const renderPosition = (next: { x: number; y: number }) => {
            const position = clampPosition(next);
            const origin = dragOriginRef.current ?? position;
            dragElement.style.translate = `${position.x - origin.x}px ${position.y - origin.y}px`;
            currentDragPosRef.current = position;
            return position;
        };

        const applyPosition = (clientX: number, clientY: number) => {
            pendingPosRef.current = { x: clientX - dragOffsetRef.current.x, y: clientY - dragOffsetRef.current.y };
            if (frameRef.current !== null) return;

            frameRef.current = requestAnimationFrame(() => {
                frameRef.current = null;
                const next = pendingPosRef.current;
                if (!next) return;
                renderPosition(next);
            });
        };

        const updatePosition = (clientX: number, clientY: number) => {
            applyPosition(clientX, clientY);
        };

        const handlePointerMove = (e: PointerEvent) => {
            if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
            if (e.cancelable) e.preventDefault();
            updatePosition(e.clientX, e.clientY);
        };

        const handleDragEnd = (e?: PointerEvent) => {
            if (e && activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
            setIsDragging(false);
            activePointerIdRef.current = null;

            if (frameRef.current !== null) {
                cancelAnimationFrame(frameRef.current);
                frameRef.current = null;
            }

            const finalPosition = e
                ? renderPosition({
                    x: e.clientX - dragOffsetRef.current.x,
                    y: e.clientY - dragOffsetRef.current.y,
                })
                : currentDragPosRef.current;

            // Sync final position to React state
            if (finalPosition) {
                setPosition(finalPosition);
                onDragEnd?.(finalPosition);
            }

            if (finalPosition) {
                dragElement.style.left = `${finalPosition.x}px`;
                dragElement.style.top = `${finalPosition.y}px`;
                dragElement.style.right = 'auto';
                dragElement.style.bottom = 'auto';
            }
            dragElement.style.translate = '';
            dragElement.style.willChange = '';

            dragOriginRef.current = null;
            pendingPosRef.current = null;
            document.body.style.userSelect = previousUserSelect;
        };

        window.addEventListener('pointermove', handlePointerMove, { passive: false });
        window.addEventListener('pointerup', handleDragEnd);
        window.addEventListener('pointercancel', handleDragEnd);

        return () => {
            window.removeEventListener('pointermove', handlePointerMove);
            window.removeEventListener('pointerup', handleDragEnd);
            window.removeEventListener('pointercancel', handleDragEnd);
            if (frameRef.current !== null) {
                cancelAnimationFrame(frameRef.current);
                frameRef.current = null;
            }
            dragElement.style.translate = '';
            dragElement.style.willChange = '';
            document.body.style.userSelect = previousUserSelect;
        };
    }, [isDragging, bounds, clampToViewport, viewportPadding, onDragEnd]);

    const resetPosition = useCallback(() => {
        setPosition(null);
        currentDragPosRef.current = null;
        dragOriginRef.current = null;
        pendingPosRef.current = null;
        const el = containerRef.current;
        if (el) {
            el.style.left = '';
            el.style.top = '';
            el.style.right = '';
            el.style.bottom = '';
            el.style.position = '';
            el.style.translate = '';
            el.style.willChange = '';
        }
    }, []);

    const handleProps = {
        onPointerDown: handlePointerDown,
        'data-drag-handle': 'true' as const,
        style: {
            cursor: enabled ? (isDragging ? 'grabbing' : 'grab') : 'default',
            userSelect: 'none' as const,
            touchAction: 'none' as const, // Prevent default touch behaviors
        },
    };

    return {
        containerRef,
        handleProps,
        isDragging,
        position,
        resetPosition,
        setPosition,
    };
}
