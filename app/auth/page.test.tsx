import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AuthRoutePage from './page';

const auth = vi.hoisted(() => ({ user: null as { id: string } | null, loading: true, isEmailVerified: true }));

vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
}));
vi.mock('next/dynamic', async () => {
    const { useState } = await import('react');
    return {
        default: () => function FakeAuthPage() {
            const [email, setEmail] = useState('');
            return <input aria-label="email" value={email} onChange={(event) => setEmail(event.target.value)} />;
        },
    };
});
vi.mock('@/contexts/AuthContext', () => ({ AuthProvider: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('@/contexts', () => ({ useAuth: () => auth }));

describe('sign-in route', () => {
    beforeEach(() => Object.assign(auth, { user: null, loading: true }));

    it('keeps the form and what is in it while a request is running', async () => {
        const { rerender } = render(<AuthRoutePage />);
        expect(screen.getByText('Preparing authentication...')).toBeInTheDocument();

        auth.loading = false;
        rerender(<AuthRoutePage />);
        fireEvent.change(await screen.findByLabelText('email'), { target: { value: 'student@example.com' } });

        auth.loading = true;
        rerender(<AuthRoutePage />);
        auth.loading = false;
        rerender(<AuthRoutePage />);
        expect(screen.getByLabelText('email')).toHaveValue('student@example.com');
    });

    it('hides the form when the user is signed in', () => {
        Object.assign(auth, { user: { id: 'u' }, loading: false });
        render(<AuthRoutePage />);
        expect(screen.queryByLabelText('email')).not.toBeInTheDocument();
    });
});
