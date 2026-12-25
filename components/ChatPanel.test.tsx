import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import ChatPanel from './ChatPanel';
import type { ChatMessage, ChatSettings, Team } from '../types';

beforeAll(() => {
    Element.prototype.scrollIntoView = vi.fn();
});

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
    vi.restoreAllMocks();
});

const now = Date.now();

const chatSettings: ChatSettings = {
    enabled: true,
    maxMessagesPerViewer: 20,
    autoExpireSeconds: 0,
    defaultVisibility: 'all',
};

const teams: Team[] = [
    { id: 'alpha', name: 'Alpha', color: '#3b82f6', members: ['viewer-1'] },
    { id: 'bravo', name: 'Bravo', color: '#ef4444', members: ['viewer-2'] },
];

const messages: ChatMessage[] = [
    {
        id: 'global',
        viewerId: 'viewer-2',
        viewerName: 'Bravo Viewer',
        teamId: 'bravo',
        message: 'Global update',
        timestamp: now,
        visible: 'all',
    },
    {
        id: 'alpha-team',
        viewerId: 'viewer-3',
        viewerName: 'Alpha Teammate',
        teamId: 'alpha',
        teamName: 'Alpha',
        message: 'Alpha team update',
        timestamp: now,
        visible: 'team',
    },
    {
        id: 'alpha-targeted',
        viewerId: 'presenter',
        viewerName: 'Presenter',
        isPresenter: true,
        message: 'Presenter to Alpha',
        targetTeamId: 'alpha',
        timestamp: now,
        visible: 'all',
    },
    {
        id: 'bravo-team',
        viewerId: 'viewer-4',
        viewerName: 'Bravo Teammate',
        teamId: 'bravo',
        teamName: 'Bravo',
        message: 'Bravo team update',
        timestamp: now,
        visible: 'team',
    },
    {
        id: 'own-private',
        viewerId: 'viewer-1',
        viewerName: 'Observer',
        message: 'Own presenter-only note',
        timestamp: now,
        visible: 'presenter',
    },
];

function renderChat(overrides: Partial<React.ComponentProps<typeof ChatPanel>> = {}) {
    return render(
        <ChatPanel
            isOpen={true}
            onClose={() => {}}
            messages={messages}
            onSendMessage={() => {}}
            viewerId="viewer-1"
            viewerName="Observer"
            teamId="alpha"
            teamColor="#3b82f6"
            chatSettings={chatSettings}
            participants={[]}
            teams={teams}
            {...overrides}
        />
    );
}

describe('ChatPanel', () => {
    it('shows public, own, targeted, and same-team messages to viewers', () => {
        renderChat();

        expect(screen.getByText('Global update')).toBeInTheDocument();
        expect(screen.getByText('Alpha team update')).toBeInTheDocument();
        expect(screen.getByText('Presenter to Alpha')).toBeInTheDocument();
        expect(screen.getByText('Own presenter-only note')).toBeInTheDocument();
        expect(screen.queryByText('Bravo team update')).not.toBeInTheDocument();
        expect(screen.getAllByText('Presenter')).toHaveLength(2);
        expect(screen.getAllByText('Audience member')).toHaveLength(3);
        expect(screen.getByText('Bravo')).toBeInTheDocument();
        expect(screen.getAllByText('Alpha')).toHaveLength(2);
    });

    it('does not hide readable messages when the compose visibility changes', () => {
        renderChat();

        fireEvent.click(screen.getByRole('button', { name: /Visibility:/i }));
        fireEvent.click(screen.getByRole('menuitem', { name: 'Team Only' }));

        expect(screen.getByText('Global update')).toBeInTheDocument();
        expect(screen.getByText('Alpha team update')).toBeInTheDocument();
    });

    it('shows all message scopes to the host', () => {
        renderChat({
            isHost: true,
            viewerId: 'presenter',
            viewerName: 'Presenter',
            teamId: undefined,
            teamColor: undefined,
        });

        expect(screen.getByText('Global update')).toBeInTheDocument();
        expect(screen.getByText('Alpha team update')).toBeInTheDocument();
        expect(screen.getByText('Presenter to Alpha')).toBeInTheDocument();
        expect(screen.getByText('Bravo team update')).toBeInTheDocument();
    });

    it('marks host-sent messages as presenter messages', () => {
        const onSendMessage = vi.fn();

        renderChat({
            isHost: true,
            viewerId: 'presenter',
            viewerName: 'Presenter',
            teamId: undefined,
            teamColor: undefined,
            onSendMessage,
        });

        fireEvent.change(screen.getByLabelText('Chat message'), { target: { value: 'Host update' } });
        fireEvent.click(screen.getByLabelText('Send message'));

        expect(onSendMessage).toHaveBeenCalledWith(expect.objectContaining({
            isPresenter: true,
            teamId: undefined,
            teamName: undefined,
            message: 'Host update',
        }));
    });

    it('uses a safe-area bottom sheet on tablet and mobile viewports', () => {
        setViewport(900, 768);

        renderChat();

        const dialog = screen.getByRole('dialog', { name: 'Chat' });
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(dialog.className).toContain('rounded-t-2xl');
        expect(dialog.className).toContain('left-[var(--safe-left)]');
        expect(dialog.className).toContain('right-[var(--safe-right)]');
        expect(dialog.className).toContain('bottom-[var(--safe-bottom)]');
    });

    it('coalesces desktop resize work into one animation frame and commits the final height', () => {
        setViewport(1200, 800);
        const frames: FrameRequestCallback[] = [];
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
            frames.push(callback);
            return frames.length;
        });
        vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);

        renderChat();

        const dialog = screen.getByRole('dialog', { name: 'Chat' });
        const resizeHandle = dialog.querySelector<HTMLElement>('[data-resize-handle]');
        expect(resizeHandle).not.toBeNull();

        fireEvent.mouseDown(resizeHandle!, { clientY: 300 });
        fireEvent.mouseMove(window, { clientY: 260 });
        fireEvent.mouseMove(window, { clientY: 220 });

        expect(frames).toHaveLength(1);
        frames[0](0);
        expect(dialog.style.height).toBe('430px');

        fireEvent.mouseUp(window);
        expect(dialog.style.height).toBe('430px');
        expect(dialog.style.willChange).toBe('');
    });

    it('writes to everyone again when the chosen team has been removed', () => {
        const onSendMessage = vi.fn();
        const host = { isHost: true, viewerId: 'presenter', viewerName: 'Presenter', teamId: undefined, onSendMessage };
        const props = {
            isOpen: true, onClose: () => {}, messages, chatSettings, participants: [], ...host,
        };
        const { rerender } = render(<ChatPanel {...props} teams={teams} />);
        fireEvent.click(screen.getByRole('button', { name: /Send to|Target|Everyone|All/i }));
        fireEvent.click(screen.getByRole('menuitem', { name: /Bravo/ }));
        rerender(<ChatPanel {...props} teams={teams.slice(0, 1)} />);
        fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hello' } });
        fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
        expect(onSendMessage).toHaveBeenCalledTimes(1);
        expect(onSendMessage.mock.calls[0]).not.toContain('bravo');
    });

    it('lets a viewer without a team write to the presenter alone', () => {
        const onSendMessage = vi.fn();
        renderChat({ teamId: undefined, teams: [], onSendMessage });
        fireEvent.click(screen.getByRole('button', { name: 'Visibility: All' }));
        fireEvent.click(screen.getByRole('menuitem', { name: 'Presenter Only' }));
        fireEvent.change(screen.getByRole('textbox'), { target: { value: 'A private question' } });
        fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
        expect(onSendMessage.mock.calls[0][0]).toMatchObject({ message: 'A private question', visible: 'presenter' });
    });
});
