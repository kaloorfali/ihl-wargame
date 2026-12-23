import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import ViewerListPanel from './ViewerListPanel';
import type { Team } from '../types';

const originalViewport = {
    width: window.innerWidth,
    height: window.innerHeight,
};

function setViewport(width: number, height = originalViewport.height) {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
    fireEvent(window, new Event('resize'));
}

afterEach(() => {
    setViewport(originalViewport.width, originalViewport.height);
});

const teams: Team[] = [
    { id: 'alpha', name: 'Alpha', color: '#3b82f6', members: ['viewer-1'] },
];

describe('ViewerListPanel', () => {
    it('uses a safe-area bottom sheet on tablet and mobile viewports', () => {
        setViewport(900, 768);

        render(
            <ViewerListPanel
                isOpen={true}
                onClose={() => {}}
                participants={[
                    { odUserId: 'host', displayName: 'Presenter', isHost: true },
                    { odUserId: 'viewer-1', displayName: 'Observer', isHost: false, teamId: 'alpha' },
                ]}
                teams={teams}
                myUserId="viewer-1"
                myTeamId="alpha"
                visibility="all"
            />
        );

        const dialog = screen.getByRole('dialog', { name: 'Connected viewers' });
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(dialog.className).toContain('rounded-t-2xl');
        expect(dialog.className).toContain('left-[var(--safe-left)]');
        expect(dialog.className).toContain('right-[var(--safe-right)]');
        expect(dialog.className).toContain('bottom-[var(--safe-bottom)]');
    });
});
