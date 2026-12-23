import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AudienceLocationPrompt from './AudienceLocationPrompt';

describe('AudienceLocationPrompt', () => {
    it('prompts viewers before browser geolocation is started', () => {
        const onDecline = vi.fn();
        const onShare = vi.fn();

        render(
            <AudienceLocationPrompt
                request={{ active: true, requestId: 'location-1', requestedAt: 1000 }}
                status="stopped"
                requestActive={true}
                onDecline={onDecline}
                onShare={onShare}
                onStop={vi.fn()}
            />,
        );

        expect(screen.getByRole('dialog', { name: /share live location/i })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /not now/i }));
        fireEvent.click(screen.getByRole('button', { name: /^share$/i }));

        expect(onDecline).toHaveBeenCalledTimes(1);
        expect(onShare).toHaveBeenCalledTimes(1);
    });

    it('shows a stop control while sharing for an active request', () => {
        const onStop = vi.fn();

        render(
            <AudienceLocationPrompt
                request={{ active: true, requestId: 'location-1', requestedAt: 1000 }}
                status="sharing"
                requestActive={true}
                onDecline={vi.fn()}
                onShare={vi.fn()}
                onStop={onStop}
            />,
        );

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(screen.getByText('Sharing location')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /stop/i }));
        expect(onStop).toHaveBeenCalledTimes(1);
    });
});
