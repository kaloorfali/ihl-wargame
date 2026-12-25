import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import LearnPage from './LearnPage';

beforeAll(() => {
    vi.stubGlobal('IntersectionObserver', class {
        observe() {}
        disconnect() {}
        unobserve() {}
    });
});

describe('LearnPage', () => {
    // The open-source edition has no hero video, so the page must not ask for one.
    it('loads no video', () => {
        const { container } = render(<LearnPage />);
        expect(container.querySelector('video, source')).toBeNull();
    });

    it('shows the sourced notes of the exercise only on request', () => {
        render(<LearnPage />);
        expect(screen.getByText('Has the hospital lost its protection?')).toBeInTheDocument();
        expect(screen.queryByText(/customary Rule 28$/)).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Show the notes' }));
        expect(screen.getByText(/customary Rule 28$/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Hide the notes' })).toHaveAttribute('aria-expanded', 'true');
    });
});
