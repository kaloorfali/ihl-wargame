import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PresenterOverlay from './PresenterOverlay';
import type { PresenterSettings } from '../../types';
import { DEFAULT_PRESENTER_SETTINGS } from '../../constants';

function buildSettings(): PresenterSettings {
    return {
        ...DEFAULT_PRESENTER_SETTINGS,
        teamSettings: {
            ...DEFAULT_PRESENTER_SETTINGS.teamSettings,
            teams: [],
        },
        polls: [],
        activePollId: null,
    };
}

describe('PresenterOverlay', () => {
    it('toggles presenter annotation mode from the floating toolbar', () => {
        const setPresenterAnnotationMode = vi.fn();

        render(
            <PresenterOverlay
                isPresenting={true}
                presenterConnected={true}
                isLivePresentation={false}
                leftOpen={false}
                rightOpen={false}
                bottomOpen={false}
                clampedLeftWidth={256}
                clampedRightWidth={320}
                clampedBottomHeight={192}
                presenterChatMessages={[]}
                presenterParticipants={[]}
                presenterSettings={buildSettings()}
                presenterAnnotationMode={null}
                setPresenterAnnotationMode={setPresenterAnnotationMode}
                sendChatMessage={() => {}}
                removeChatMessage={() => {}}
                clearChat={() => {}}
                userId="presenter"
                viewerName="Presenter"
                presenterPendingQuestionPos={null}
                presenterQuestionMessage=""
                setPresenterQuestionMessage={() => {}}
                onPresenterQuestionSubmit={() => {}}
                onPresenterQuestionCancel={() => {}}
            />
        );

        expect(screen.getByRole('toolbar', { name: 'Presenter tools' })).toHaveStyle({
            maxWidth: 'calc(100vw - var(--safe-left) - var(--safe-right) - 16px)',
        });

        fireEvent.click(screen.getByTitle('Mark a point'));

        expect(setPresenterAnnotationMode).toHaveBeenCalledWith('mark');
    });

    it('renders the question modal and wires submit/cancel actions', () => {
        const onPresenterQuestionSubmit = vi.fn();
        const onPresenterQuestionCancel = vi.fn();
        const setPresenterQuestionMessage = vi.fn();

        render(
            <PresenterOverlay
                isPresenting={true}
                presenterConnected={true}
                isLivePresentation={true}
                leftOpen={false}
                rightOpen={false}
                bottomOpen={false}
                clampedLeftWidth={256}
                clampedRightWidth={320}
                clampedBottomHeight={192}
                presenterChatMessages={[]}
                presenterParticipants={[{ odUserId: 'host', displayName: 'Host', isHost: true }]}
                presenterSettings={buildSettings()}
                presenterAnnotationMode="question"
                setPresenterAnnotationMode={() => {}}
                sendChatMessage={() => {}}
                removeChatMessage={() => {}}
                clearChat={() => {}}
                userId="presenter"
                viewerName="Presenter"
                presenterPendingQuestionPos={{ lat: 0, lng: 0 }}
                presenterQuestionMessage="Where is the target?"
                setPresenterQuestionMessage={setPresenterQuestionMessage}
                onPresenterQuestionSubmit={onPresenterQuestionSubmit}
                onPresenterQuestionCancel={onPresenterQuestionCancel}
            />
        );

        expect(screen.getByText('Add Question')).toBeInTheDocument();

        fireEvent.change(screen.getByPlaceholderText('Type your question here (optional)...'), {
            target: { value: 'Updated question' },
        });
        fireEvent.click(screen.getByText('Place Mark'));
        fireEvent.click(screen.getByText('Cancel'));

        expect(setPresenterQuestionMessage).toHaveBeenCalledWith('Updated question');
        expect(onPresenterQuestionSubmit).toHaveBeenCalledTimes(1);
        expect(onPresenterQuestionCancel).toHaveBeenCalledTimes(1);
    });

    it('closes the presenter question dialog on Escape', () => {
        const onPresenterQuestionCancel = vi.fn();

        render(
            <PresenterOverlay
                isPresenting={true}
                presenterConnected={true}
                isLivePresentation={true}
                leftOpen={false}
                rightOpen={false}
                bottomOpen={false}
                clampedLeftWidth={256}
                clampedRightWidth={320}
                clampedBottomHeight={192}
                presenterChatMessages={[]}
                presenterParticipants={[{ odUserId: 'host', displayName: 'Host', isHost: true }]}
                presenterSettings={buildSettings()}
                presenterAnnotationMode={null}
                setPresenterAnnotationMode={() => {}}
                sendChatMessage={() => {}}
                removeChatMessage={() => {}}
                clearChat={() => {}}
                userId="presenter"
                viewerName="Presenter"
                presenterPendingQuestionPos={{ lat: 0, lng: 0 }}
                presenterQuestionMessage=""
                setPresenterQuestionMessage={() => {}}
                onPresenterQuestionSubmit={() => {}}
                onPresenterQuestionCancel={onPresenterQuestionCancel}
            />
        );

        fireEvent.keyDown(window, { key: 'Escape' });

        expect(onPresenterQuestionCancel).toHaveBeenCalledTimes(1);
    });
});
