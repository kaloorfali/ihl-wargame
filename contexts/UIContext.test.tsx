import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UIProvider, useUIContext } from './UIContext';

function setViewport(width: number) {
    Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: width,
    });
}

function PanelStateProbe() {
    const context = useUIContext();

    return (
        <div>
            <div data-testid="panel-state">{JSON.stringify({
                leftOpen: context.leftOpen,
                rightOpen: context.rightOpen,
                bottomOpen: context.bottomOpen,
                isMobileViewport: context.isMobileViewport,
            })}</div>
            <button type="button" onClick={context.toggleLeft}>Toggle Left</button>
            <button type="button" onClick={context.toggleRight}>Toggle Right</button>
            <button type="button" onClick={context.toggleBottom}>Toggle Bottom</button>
        </div>
    );
}

function readPanelState() {
    return JSON.parse(screen.getByTestId('panel-state').textContent || '{}') as {
        leftOpen: boolean;
        rightOpen: boolean;
        bottomOpen: boolean;
        isMobileViewport: boolean;
    };
}

describe('UIContext', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        setViewport(1280);
        window.sessionStorage.clear();
        (window.localStorage.getItem as unknown as ReturnType<typeof vi.fn>).mockReturnValue(null);
    });

    it('keeps desktop panel toggles independent', () => {
        render(
            <UIProvider>
                <PanelStateProbe />
            </UIProvider>
        );

        expect(readPanelState()).toMatchObject({
            leftOpen: true,
            rightOpen: true,
            bottomOpen: true,
            isMobileViewport: false,
        });

        fireEvent.click(screen.getByRole('button', { name: /toggle left/i }));
        expect(readPanelState()).toMatchObject({
            leftOpen: false,
            rightOpen: true,
            bottomOpen: true,
        });

        fireEvent.click(screen.getByRole('button', { name: /toggle right/i }));
        expect(readPanelState()).toMatchObject({
            leftOpen: false,
            rightOpen: false,
            bottomOpen: true,
        });
    });

    it('enforces a single open panel on mobile', () => {
        setViewport(500);

        render(
            <UIProvider>
                <PanelStateProbe />
            </UIProvider>
        );

        expect(readPanelState()).toMatchObject({
            leftOpen: false,
            rightOpen: false,
            bottomOpen: false,
            isMobileViewport: true,
        });

        fireEvent.click(screen.getByRole('button', { name: /toggle left/i }));
        expect(readPanelState()).toMatchObject({
            leftOpen: true,
            rightOpen: false,
            bottomOpen: false,
        });

        fireEvent.click(screen.getByRole('button', { name: /toggle right/i }));
        expect(readPanelState()).toMatchObject({
            leftOpen: false,
            rightOpen: true,
            bottomOpen: false,
        });

        fireEvent.click(screen.getByRole('button', { name: /toggle bottom/i }));
        expect(readPanelState()).toMatchObject({
            leftOpen: false,
            rightOpen: false,
            bottomOpen: true,
        });
    });

    it('uses compact drawer panels on tablet widths', () => {
        setViewport(900);

        render(
            <UIProvider>
                <PanelStateProbe />
            </UIProvider>
        );

        expect(readPanelState()).toMatchObject({
            leftOpen: false,
            rightOpen: false,
            bottomOpen: false,
            isMobileViewport: true,
        });
    });

    it('converges desktop panel state to a single panel when resizing to mobile', () => {
        render(
            <UIProvider>
                <PanelStateProbe />
            </UIProvider>
        );

        expect(readPanelState()).toMatchObject({
            leftOpen: true,
            rightOpen: true,
            bottomOpen: true,
        });

        act(() => {
            setViewport(500);
            window.dispatchEvent(new Event('resize'));
        });

        expect(readPanelState()).toMatchObject({
            leftOpen: true,
            rightOpen: false,
            bottomOpen: false,
            isMobileViewport: true,
        });
    });
});
