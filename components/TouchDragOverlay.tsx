'use client';

import type { TouchDragState } from '../hooks/useTouchDrag';

interface TouchDragOverlayProps {
    state: TouchDragState;
    /** Render function that creates the symbol preview for the dragged item */
    renderPreview: () => React.ReactNode;
}

/**
 * Overlay component that shows a floating preview of the unit being dragged.
 * Uses fixed positioning to appear above all other content.
 */
export default function TouchDragOverlay({ state, renderPreview }: TouchDragOverlayProps) {
    if (!state.isDragging || !state.position) {
        return null;
    }

    // Offset the preview so it's not directly under the finger
    const offsetX = -20;
    const offsetY = -60;

    return (
        <div
            className="fixed pointer-events-none z-[10000]"
            style={{
                left: state.position.x + offsetX,
                top: state.position.y + offsetY,
                transform: 'scale(1.2)',
                transition: 'transform 0.1s ease-out',
            }}
        >
            <div className="bg-black/80 rounded-xl p-3 shadow-2xl border border-white/20 backdrop-blur-sm">
                <div className="w-12 h-12 flex items-center justify-center">
                    {renderPreview()}
                </div>
            </div>
        </div>
    );
}
