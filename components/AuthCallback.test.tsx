import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AuthCallback from './AuthCallback';

const {
    mockReplace,
    mockRefreshSession,
    mockUpdatePassword,
    mockClearError,
    mockExchangeCodeForSession,
    mockGetSession,
    mockOnAuthStateChange,
} = vi.hoisted(() => ({
    mockReplace: vi.fn(),
    mockRefreshSession: vi.fn(),
    mockUpdatePassword: vi.fn(),
    mockClearError: vi.fn(),
    mockExchangeCodeForSession: vi.fn(),
    mockGetSession: vi.fn(),
    mockOnAuthStateChange: vi.fn(),
}));

vi.mock('next/navigation', () => ({
    useRouter: () => ({
        replace: mockReplace,
    }),
}));

vi.mock('../contexts/AuthContext', () => ({
    useAuth: () => ({
        updatePassword: mockUpdatePassword,
        refreshSession: mockRefreshSession,
        loading: false,
        error: null,
        clearError: mockClearError,
    }),
}));

vi.mock('../lib/supabase', () => ({
    isSupabaseConfigured: true,
    supabase: {
        auth: {
            exchangeCodeForSession: mockExchangeCodeForSession,
            getSession: mockGetSession,
            onAuthStateChange: mockOnAuthStateChange,
        },
    },
}));

vi.mock('../utils/logger', () => ({
    logger: {
        debug: vi.fn(),
    },
}));

describe('AuthCallback', () => {
    beforeEach(() => {
        vi.useRealTimers();
        mockReplace.mockReset();
        mockRefreshSession.mockReset();
        mockUpdatePassword.mockReset();
        mockClearError.mockReset();
        mockExchangeCodeForSession.mockReset();
        mockGetSession.mockReset();
        mockOnAuthStateChange.mockReset();
        mockOnAuthStateChange.mockReturnValue({
            data: {
                subscription: {
                    unsubscribe: vi.fn(),
                },
            },
        });
        window.history.replaceState({}, '', '/auth/callback');
        window.sessionStorage.clear();
    });

    it('exchanges auth code, refreshes session, and redirects to stored target', async () => {
        window.sessionStorage.setItem('ihl-post-auth-redirect', '/sandbox');
        window.history.replaceState({}, '', '/auth/callback?code=abc123');

        mockExchangeCodeForSession.mockResolvedValue({
            data: {
                session: {
                    user: {
                        email_confirmed_at: '2026-03-06T00:00:00Z',
                    },
                },
            },
            error: null,
        });
        mockGetSession.mockResolvedValue({
            data: { session: null },
            error: null,
        });
        mockRefreshSession.mockResolvedValue(undefined);

        render(<AuthCallback />);

        await waitFor(() => {
            expect(mockExchangeCodeForSession).toHaveBeenCalledWith('abc123');
        });
        await waitFor(() => {
            expect(mockRefreshSession).toHaveBeenCalledTimes(1);
        });
        await waitFor(() => {
            expect(screen.getByText('Email verified successfully! Redirecting...')).toBeInTheDocument();
        });
        await waitFor(() => {
            expect(mockReplace).toHaveBeenCalledWith('/sandbox');
        }, { timeout: 2500 });
    });

    it('falls back to the current session when an already-used callback code is present', async () => {
        window.sessionStorage.setItem('ihl-post-auth-redirect', '/sandbox');
        window.history.replaceState({}, '', '/auth/callback?code=already-used');

        mockExchangeCodeForSession.mockResolvedValue({
            data: { session: null },
            error: { message: 'invalid or expired auth code' },
        });
        mockGetSession.mockResolvedValue({
            data: {
                session: {
                    user: {
                        email_confirmed_at: '2026-03-06T00:00:00Z',
                    },
                },
            },
            error: null,
        });
        mockRefreshSession.mockResolvedValue(undefined);

        render(<AuthCallback />);

        await waitFor(() => {
            expect(mockExchangeCodeForSession).toHaveBeenCalledWith('already-used');
        });
        await waitFor(() => {
            expect(mockRefreshSession).toHaveBeenCalledTimes(1);
        });
        await waitFor(() => {
            expect(screen.getByText('Email verified successfully! Redirecting...')).toBeInTheDocument();
        });
        await waitFor(() => {
            expect(mockReplace).toHaveBeenCalledWith('/sandbox');
        }, { timeout: 2500 });
    });

    it('shows an immediate error for callback pages without a code or token hash', async () => {
        mockGetSession.mockResolvedValue({
            data: { session: null },
            error: null,
        });

        render(<AuthCallback />);

        await waitFor(() => {
            expect(screen.getByText('No active authentication session found. Please sign in again.')).toBeInTheDocument();
        });
    });

    it('shows the password reset form for recovery callbacks', async () => {
        window.history.replaceState({}, '', '/auth/callback?type=recovery');
        mockGetSession.mockResolvedValue({
            data: {
                session: {
                    user: {
                        email_confirmed_at: null,
                    },
                },
            },
            error: null,
        });

        render(<AuthCallback />);

        await waitFor(() => {
            expect(screen.getByText('Set New Password')).toBeInTheDocument();
        });
    });
});
