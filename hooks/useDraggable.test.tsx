import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useDraggable } from './useDraggable';

const DraggableFixture = ({
    onDragStart = vi.fn(),
    onInnerClick = vi.fn(),
}: {
    onDragStart?: () => void;
    onInnerClick?: () => void;
}) => {
    const { containerRef, handleProps } = useDraggable({
        enabled: true,
        onDragStart,
    });

    return (
        <div ref={containerRef}>
            <div {...handleProps}>
                <span>Drag Handle</span>
                <button type="button" onClick={onInnerClick}>
                    Close
                </button>
            </div>
        </div>
    );
};

const PositionedDraggableFixture = () => {
    const { containerRef, handleProps, position } = useDraggable({
        enabled: true,
    });

    return (
        <div ref={containerRef} data-testid="container">
            <div {...handleProps}>Drag Handle</div>
            <output data-testid="position">
                {position ? `${position.x},${position.y}` : 'unset'}
            </output>
        </div>
    );
};

function dispatchPointerEvent(
    target: Element | Document | Window,
    type: 'pointerdown' | 'pointermove' | 'pointerup',
    properties: Record<string, number | string>,
) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.entries(properties).forEach(([name, value]) => {
        Object.defineProperty(event, name, { configurable: true, value });
    });
    fireEvent(target, event);
}

describe('useDraggable', () => {
    it('starts dragging when the drag handle itself is pressed', () => {
        const onDragStart = vi.fn();

        render(<DraggableFixture onDragStart={onDragStart} />);

        fireEvent.pointerDown(screen.getByText('Drag Handle'), {
            button: 0,
            pointerId: 1,
            pointerType: 'mouse',
        });

        expect(onDragStart).toHaveBeenCalledTimes(1);
    });

    it('does not start dragging when an interactive child inside the handle is pressed', () => {
        const onDragStart = vi.fn();
        const onInnerClick = vi.fn();

        render(
            <DraggableFixture
                onDragStart={onDragStart}
                onInnerClick={onInnerClick}
            />,
        );

        const closeButton = screen.getByRole('button', { name: 'Close' });

        fireEvent.pointerDown(closeButton, {
            button: 0,
            pointerId: 1,
            pointerType: 'mouse',
        });
        fireEvent.click(closeButton);

        expect(onDragStart).not.toHaveBeenCalled();
        expect(onInnerClick).toHaveBeenCalledTimes(1);
    });

    it('locks the current position when a touch drag starts', () => {
        render(<PositionedDraggableFixture />);

        vi.spyOn(screen.getByTestId('container'), 'getBoundingClientRect').mockReturnValue({
            x: 32,
            y: 48,
            left: 32,
            top: 48,
            right: 152,
            bottom: 96,
            width: 120,
            height: 48,
            toJSON: () => ({}),
        });

        fireEvent.pointerDown(screen.getByText('Drag Handle'), {
            button: 0,
            pointerId: 7,
            pointerType: 'touch',
            clientX: 40,
            clientY: 56,
        });

        expect(screen.getByTestId('position')).toHaveTextContent('32,48');
    });

    it('uses compositor translation during a drag and commits layout once at the end', () => {
        const animationFrame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
            callback(0);
            return 1;
        });
        const cancelAnimationFrame = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);

        render(<PositionedDraggableFixture />);

        const container = screen.getByTestId('container');
        vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({
            x: 32,
            y: 48,
            left: 32,
            top: 48,
            right: 152,
            bottom: 96,
            width: 120,
            height: 48,
            toJSON: () => ({}),
        });

        dispatchPointerEvent(screen.getByText('Drag Handle'), 'pointerdown', {
            button: 0,
            pointerId: 1,
            pointerType: 'mouse',
            clientX: 40,
            clientY: 56,
        });
        dispatchPointerEvent(window, 'pointermove', {
            pointerId: 1,
            pointerType: 'mouse',
            clientX: 80,
            clientY: 86,
        });

        expect(container.style.left).toBe('32px');
        expect(container.style.top).toBe('48px');
        expect(container.style.translate).toBe('40px 30px');

        dispatchPointerEvent(window, 'pointerup', {
            pointerId: 1,
            pointerType: 'mouse',
            clientX: 80,
            clientY: 86,
        });

        expect(container.style.translate).toBe('');
        expect(container.style.left).toBe('72px');
        expect(container.style.top).toBe('78px');
        expect(screen.getByTestId('position')).toHaveTextContent('72,78');

        animationFrame.mockRestore();
        cancelAnimationFrame.mockRestore();
    });
});
