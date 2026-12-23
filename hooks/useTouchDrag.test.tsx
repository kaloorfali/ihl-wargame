import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useTouchDrag } from './useTouchDrag';

const TouchDragHarness = () => {
    const { state, getTouchHandlers } = useTouchDrag({ enabled: true });

    return (
        <button type="button" data-testid="drag-source" {...getTouchHandlers('INFANTRY', 'BLUE')}>
            {state.position ? `${state.position.x},${state.position.y}` : 'none'}
        </button>
    );
};

describe('useTouchDrag', () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('prevents active drag scrolling from a native non-passive touch listener', async () => {
        vi.useFakeTimers();
        const addEventListenerSpy = vi.spyOn(window, 'addEventListener');

        render(<TouchDragHarness />);

        fireEvent.touchStart(screen.getByTestId('drag-source'), {
            touches: [{ clientX: 10, clientY: 20 }],
        });

        await act(async () => {
            vi.advanceTimersByTime(251);
        });

        expect(addEventListenerSpy).toHaveBeenCalledWith('touchmove', expect.any(Function), { passive: false });

        const touchMove = new Event('touchmove', { bubbles: true, cancelable: true });
        Object.defineProperty(touchMove, 'touches', {
            configurable: true,
            value: [{ clientX: 30, clientY: 40 }],
        });

        act(() => {
            window.dispatchEvent(touchMove);
        });

        expect(touchMove.defaultPrevented).toBe(true);
        expect(screen.getByTestId('drag-source')).toHaveTextContent('30,40');
    });
});
