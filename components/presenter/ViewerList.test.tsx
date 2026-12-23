import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ViewerList from './ViewerList';

const buildParticipants = (viewerCount: number) => [
    { odUserId: 'host', displayName: 'Presenter', isHost: true },
    ...Array.from({ length: viewerCount }, (_, index) => ({
        odUserId: `viewer-${index + 1}`,
        displayName: `Viewer ${index + 1}`,
        isHost: false,
    })),
];

describe('ViewerList', () => {
    it('caps the initial live viewer render and can expand on demand', () => {
        render(
            <ViewerList
                participants={buildParticipants(160)}
                teamsEnabled={false}
            />
        );

        expect(screen.getByText('Showing 150 of 160 connected viewers.')).toBeInTheDocument();
        expect(screen.getByText('Viewer 150')).toBeInTheDocument();
        expect(screen.queryByText('Viewer 151')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Show all' }));

        expect(screen.getByText('Viewer 151')).toBeInTheDocument();
        expect(screen.queryByText('Showing 150 of 160 connected viewers.')).not.toBeInTheDocument();
    });
});
