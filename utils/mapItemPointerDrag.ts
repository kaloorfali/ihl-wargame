export interface MapItemPointerDragStartEvent {
    currentTarget: EventTarget | null;
    pointerId: number;
    pointerType?: string;
    button?: number;
    preventDefault: () => void;
    stopPropagation: () => void;
}

export interface MapItemPointerDragLock {
    pointerId: number;
    release: () => void;
}

export interface MapItemPointerPoint {
    clientX: number;
    clientY: number;
}

export const MAP_ITEM_LONG_PRESS_DURATION_MS = 500;
export const MAP_ITEM_LONG_PRESS_MOVE_THRESHOLD_PX = 10;

type PointerCaptureElement = Element & {
    setPointerCapture?: (pointerId: number) => void;
    releasePointerCapture?: (pointerId: number) => void;
    hasPointerCapture?: (pointerId: number) => boolean;
};

const isPointerCaptureElement = (target: EventTarget | null): target is PointerCaptureElement => (
    typeof Element !== 'undefined' && target instanceof Element
);

const getEventDocument = (target: EventTarget | null): Document | null => {
    if (isPointerCaptureElement(target)) {
        return target.ownerDocument;
    }

    return typeof document !== 'undefined' ? document : null;
};

export const shouldStartMapItemPointerDrag = (event: MapItemPointerDragStartEvent): boolean => (
    event.pointerType !== 'mouse' || event.button === 0
);

export const isTouchLikeMapItemPointerEvent = (event: Pick<MapItemPointerDragStartEvent, 'pointerType'>): boolean => (
    event.pointerType === 'touch' || event.pointerType === 'pen'
);

export const hasMapItemLongPressMovedPastThreshold = (
    start: MapItemPointerPoint,
    current: MapItemPointerPoint,
    threshold = MAP_ITEM_LONG_PRESS_MOVE_THRESHOLD_PX,
): boolean => (
    Math.hypot(current.clientX - start.clientX, current.clientY - start.clientY) > threshold
);

export const beginMapItemPointerDrag = (
    event: MapItemPointerDragStartEvent,
): MapItemPointerDragLock | null => {
    if (!shouldStartMapItemPointerDrag(event)) {
        return null;
    }

    event.preventDefault();
    event.stopPropagation();

    const target = isPointerCaptureElement(event.currentTarget) ? event.currentTarget : null;
    if (target?.setPointerCapture) {
        try {
            target.setPointerCapture(event.pointerId);
        } catch {
            // Pointer capture is best-effort; older mobile browsers may reject it.
        }
    }

    const doc = getEventDocument(event.currentTarget);
    const body = doc?.body ?? null;
    const previousTouchAction = body?.style.touchAction ?? '';
    const previousUserSelect = body?.style.userSelect ?? '';
    const previousCursor = body?.style.cursor ?? '';

    if (body) {
        body.style.touchAction = 'none';
        body.style.userSelect = 'none';
        body.style.cursor = 'grabbing';
    }

    let released = false;

    return {
        pointerId: event.pointerId,
        release: () => {
            if (released) {
                return;
            }
            released = true;

            if (target?.releasePointerCapture) {
                try {
                    if (!target.hasPointerCapture || target.hasPointerCapture(event.pointerId)) {
                        target.releasePointerCapture(event.pointerId);
                    }
                } catch {
                    // Release is also best-effort.
                }
            }

            if (body) {
                body.style.touchAction = previousTouchAction;
                body.style.userSelect = previousUserSelect;
                body.style.cursor = previousCursor;
            }
        },
    };
};

export const isActiveMapItemPointerDragEvent = (
    event: PointerEvent,
    lock: MapItemPointerDragLock | null,
): boolean => (
    !lock || event.pointerId === lock.pointerId
);

export const suppressMapItemPointerDragEvent = (
    event: PointerEvent,
    lock: MapItemPointerDragLock | null,
): boolean => {
    if (!isActiveMapItemPointerDragEvent(event, lock)) {
        return false;
    }

    if (event.cancelable) {
        event.preventDefault();
    }
    event.stopPropagation();
    return true;
};
