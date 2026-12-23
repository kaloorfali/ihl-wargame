import type { ComponentProps } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PresenterShareModal from './PresenterShareModal';
import { DEFAULT_PRESENTER_SETTINGS } from '../constants';
import type { PresenterSettings } from '../types';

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

function renderModal(overrides: Partial<ComponentProps<typeof PresenterShareModal>> = {}) {
    const props: ComponentProps<typeof PresenterShareModal> = {
        isOpen: true,
        onClose: vi.fn(),
        channelCode: 'alpha1',
        participants: [],
        onEndPresentation: vi.fn(),
        presenterSettings: buildSettings(),
        onUpdateSettings: vi.fn(),
        onSetPassword: vi.fn(async () => true),
        onCreatePoll: vi.fn(),
        mode: 'configuring',
        onStartPresentation: vi.fn(),
        ...overrides,
    };

    render(<PresenterShareModal {...props} />);
    return props;
}

describe('PresenterShareModal', () => {
    it('closes when Escape is pressed', () => {
        const onClose = vi.fn();

        renderModal({ onClose });

        fireEvent.keyDown(window, { key: 'Escape' });

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('uses an explicit end action for generated sessions before going live', async () => {
        const onEndPresentation = vi.fn();
        const onClose = vi.fn();
        vi.spyOn(window, 'confirm').mockReturnValue(true);

        renderModal({ onEndPresentation, onClose });

        fireEvent.click(screen.getByRole('button', { name: /end session/i }));

        await waitFor(() => {
            expect(onEndPresentation).toHaveBeenCalledTimes(1);
            expect(onClose).toHaveBeenCalledTimes(1);
        });
    });

    it('updates view settings from the View tab without changing the visible flow', () => {
        const onUpdateSettings = vi.fn();
        const settings = buildSettings();

        renderModal({
            onUpdateSettings,
            presenterSettings: settings,
        });

        fireEvent.click(screen.getByRole('tab', { name: 'View' }));
        fireEvent.click(screen.getByRole('button', { name: 'Toolbar' }));

        expect(onUpdateSettings).toHaveBeenCalledWith({
            ...settings,
            viewSettings: {
                ...settings.viewSettings,
                showToolbar: !settings.viewSettings.showToolbar,
            },
        });
    });

    it('maps audience advisor visibility modes to presenter settings', () => {
        const onUpdateSettings = vi.fn();
        const settings = buildSettings();

        renderModal({
            onUpdateSettings,
            presenterSettings: settings,
        });

        fireEvent.click(screen.getByRole('tab', { name: 'View' }));
        fireEvent.click(screen.getByRole('button', { name: 'Read-Only Mirror' }));

        expect(onUpdateSettings).toHaveBeenCalledWith({
            ...settings,
            viewSettings: {
                ...settings.viewSettings,
                showIHLAdvisor: true,
                audienceAIAdvisorMode: 'MIRROR',
            },
        });
    });

    it('updates live presence controls from the pointer tab', () => {
        const onUpdateSettings = vi.fn();
        const baseSettings = buildSettings();
        const settings = {
            ...baseSettings,
            locationSettings: {
                ...baseSettings.locationSettings,
                enabled: true,
            },
        };

        renderModal({
            onUpdateSettings,
            presenterSettings: settings,
            participants: [
                { odUserId: 'host', displayName: 'Presenter', isHost: true },
                { odUserId: 'viewer-1', displayName: 'Alpha', isHost: false },
                { odUserId: 'viewer-2', displayName: 'Bravo', isHost: false },
            ],
            participantLocations: [
                {
                    odUserId: 'viewer-1',
                    displayName: 'Alpha',
                    position: { lat: 51.5, lng: -0.1 },
                    timestamp: 1000,
                    status: 'sharing',
                    visible: true,
                },
                {
                    odUserId: 'viewer-2',
                    displayName: 'Bravo',
                    timestamp: 1000,
                    status: 'denied',
                    visible: false,
                },
            ],
        });

        fireEvent.click(screen.getByRole('tab', { name: 'Pointer' }));
        expect(screen.getByText('1 sharing')).toBeInTheDocument();
        expect(screen.getByText('1 denied')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /request audience locations/i }));

        expect(onUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({
            locationSettings: expect.objectContaining({
                enabled: true,
                requestActive: true,
                requestId: expect.stringMatching(/^location-/),
            }),
        }));
    });

    it('updates live presence display caps and can hide the location layer separately from requests', () => {
        const onUpdateSettings = vi.fn();
        const baseSettings = buildSettings();
        const settings = {
            ...baseSettings,
            cursorSettings: {
                ...baseSettings.cursorSettings,
                showCursors: true,
            },
            locationSettings: {
                ...baseSettings.locationSettings,
                enabled: true,
                requestActive: true,
                requestId: 'location-active',
            },
        };

        renderModal({
            onUpdateSettings,
            presenterSettings: settings,
        });

        fireEvent.click(screen.getByRole('tab', { name: 'Pointer' }));
        const limitButtons = screen.getAllByRole('button', { name: '150' });

        fireEvent.click(limitButtons[0]);
        expect(onUpdateSettings).toHaveBeenCalledWith({
            ...settings,
            cursorSettings: {
                ...settings.cursorSettings,
                maxVisibleCursors: 150,
            },
        });

        fireEvent.click(limitButtons[1]);
        expect(onUpdateSettings).toHaveBeenCalledWith({
            ...settings,
            locationSettings: {
                ...settings.locationSettings,
                maxVisibleLocations: 150,
            },
        });

        fireEvent.click(screen.getByRole('button', { name: 'Show audience locations on map' }));
        expect(onUpdateSettings).toHaveBeenCalledWith({
            ...settings,
            locationSettings: {
                ...settings.locationSettings,
                enabled: false,
                requestActive: false,
                requestId: null,
            },
        });
    });

    it('keeps the dialog shell and tab buttons at fixed sizes across tabs', () => {
        renderModal();

        const dialog = screen.getByRole('dialog');
        const tabList = screen.getByRole('tablist', { name: 'Presenter settings tabs' });
        const shareTab = screen.getByRole('tab', { name: 'Share' });
        const viewTab = screen.getByRole('tab', { name: 'View' });

        expect(dialog.className).toContain('h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)]');
        expect(dialog.className).toContain('sm:h-[min(92dvh,48rem)]');
        expect(tabList.className).toContain('min-h-12');
        expect(tabList.className).toContain('scrollbar-none');
        expect(shareTab.className).toContain('h-12');
        expect(shareTab.className).toContain('shrink-0');
        expect(viewTab.className).toContain('h-12');
        expect(viewTab.className).toContain('shrink-0');
        expect(screen.getByRole('button', { name: /start presentation/i }).className).toContain('min-h-10');

        fireEvent.click(viewTab);

        expect(dialog.className).toContain('h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)]');
        expect(screen.getByRole('tab', { name: 'Share' }).className).toContain('h-12');
        expect(screen.getByRole('tab', { name: 'View' }).className).toContain('h-12');
    });
});
