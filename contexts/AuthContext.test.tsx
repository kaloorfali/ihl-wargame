import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';

const {
    mockGetSession,
    mockOnAuthStateChange,
    mockFetch,
    mockFrom,
    mockRpc,
    mockUnsubscribe,
} = vi.hoisted(() => ({
    mockGetSession: vi.fn(),
    mockOnAuthStateChange: vi.fn(),
    mockFetch: vi.fn(),
    mockFrom: vi.fn(),
    mockRpc: vi.fn(),
    mockUnsubscribe: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
    isSupabaseConfigured: true,
    setRememberMePreference: vi.fn(),
    clearRememberMePreference: vi.fn(),
    supabase: {
        auth: {
            getSession: mockGetSession,
            getUser: vi.fn(),
            onAuthStateChange: mockOnAuthStateChange,
            signInWithPassword: vi.fn(),
            signUp: vi.fn(),
            signInWithOAuth: vi.fn(),
            resetPasswordForEmail: vi.fn(),
            resend: vi.fn(),
            updateUser: vi.fn(),
            signOut: vi.fn(),
        },
        from: mockFrom,
        rpc: mockRpc,
    },
}));

function AuthProbe(): React.ReactElement {
    const { loading } = useAuth();
    return <div>{loading ? 'auth-loading' : 'auth-ready'}</div>;
}

function GuestProbe(): React.ReactElement {
    const { loading, isGuest, continueAsGuest } = useAuth();
    return (
        <div>
            <div>{loading ? 'auth-loading' : 'auth-ready'}</div>
            <div data-testid="guest-status">{isGuest ? 'guest' : 'not-guest'}</div>
            <button type="button" onClick={continueAsGuest}>
                Continue as guest
            </button>
        </div>
    );
}

function ProfileProbe(): React.ReactElement {
    const { loading, profile, updateProfile, refreshUserData } = useAuth();
    return (
        <div>
            <div>{loading ? 'auth-loading' : 'auth-ready'}</div>
            <div data-testid="display-name">{profile?.display_name ?? 'no-profile'}</div>
            <button type="button" onClick={() => void updateProfile({ display_name: 'Updated Name' })}>
                Save profile
            </button>
            <button type="button" onClick={() => void refreshUserData()}>
                Refresh profile
            </button>
        </div>
    );
}

const user = {
    id: 'user-1',
    email: 'learner@example.com',
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00.000Z',
};

const session = {
    access_token: 'token',
    expires_in: 3600,
    token_type: 'bearer',
    user,
};

function createProfileTableMock(getProfile: () => Record<string, unknown> | null, setProfile: (profile: Record<string, unknown>) => void) {
    return {
        select: vi.fn(() => ({
            eq: vi.fn(() => ({
                maybeSingle: vi.fn(async () => ({
                    data: getProfile(),
                    error: null,
                })),
            })),
        })),
        upsert: vi.fn((payload: Record<string, unknown>) => {
            const nextProfile = {
                created_at: '2026-01-01T00:00:00.000Z',
                updated_at: '2026-01-01T00:00:00.000Z',
                ...getProfile(),
                ...payload,
            };
            setProfile(nextProfile);
            return {
                select: vi.fn(() => ({
                    single: vi.fn(async () => ({
                        data: nextProfile,
                        error: null,
                    })),
                })),
            };
        }),
    };
}

function createPreferencesTableMock() {
    return {
        select: vi.fn(() => ({
            eq: vi.fn(() => ({
                maybeSingle: vi.fn(async () => ({
                    data: null,
                    error: null,
                })),
            })),
        })),
    };
}

describe('AuthProvider', () => {
    beforeEach(() => {
        vi.useRealTimers();
        mockGetSession.mockReset();
        mockFetch.mockReset();
        mockFrom.mockReset();
        mockRpc.mockReset();
        mockUnsubscribe.mockReset();
        mockOnAuthStateChange.mockReset();
        mockRpc.mockResolvedValue({
            data: null,
            error: {
                code: 'PGRST202',
                message: 'Could not find the function public.update_current_user_profile',
            },
        });
        mockOnAuthStateChange.mockReturnValue({
            data: {
                subscription: {
                    unsubscribe: mockUnsubscribe,
                },
            },
        });
        vi.stubGlobal('fetch', mockFetch);
        vi.mocked(window.localStorage.getItem).mockReturnValue(null);
        vi.mocked(window.localStorage.setItem).mockClear();
        vi.mocked(window.localStorage.removeItem).mockClear();
    });

    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('does not block initial auth loading on server cookie sync', async () => {
        let resolveCookieSync: (response: Response) => void = () => undefined;
        const cookieSync = new Promise<Response>((resolve) => {
            resolveCookieSync = resolve;
        });
        mockGetSession.mockResolvedValue({
            data: { session: null },
            error: null,
        });
        mockFetch.mockReturnValue(cookieSync);

        render(
            <AuthProvider>
                <AuthProbe />
            </AuthProvider>
        );

        await act(async () => {
            await Promise.resolve();
            await Promise.resolve();
            await Promise.resolve();
        });

        expect(screen.getByText('auth-ready')).toBeInTheDocument();

        expect(mockFetch).toHaveBeenCalledWith(
            '/api/auth/session',
            expect.objectContaining({
                method: 'POST',
            })
        );

        resolveCookieSync(new Response('{}', { status: 200 }));
        await act(async () => {
            await cookieSync;
        });
    });

    it('opens the app shell without warning when the initial session check is slow', () => {
        vi.useFakeTimers();
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const slowSessionCheck = new Promise<never>(() => {
            // Intentionally unresolved to exercise the initial auth watchdog.
        });
        mockGetSession.mockReturnValue(slowSessionCheck);

        render(
            <AuthProvider>
                <AuthProbe />
            </AuthProvider>
        );

        expect(screen.getByText('auth-loading')).toBeInTheDocument();

        act(() => {
            vi.advanceTimersByTime(3000);
        });

        expect(screen.getByText('auth-ready')).toBeInTheDocument();
        expect(warnSpy).not.toHaveBeenCalledWith(
            'Auth session check timed out, proceeding without session'
        );

        warnSpy.mockRestore();
    });

    it('creates a missing profile row when updating the display name', async () => {
        let storedProfile: Record<string, unknown> | null = null;
        const profileTable = createProfileTableMock(
            () => storedProfile,
            (profile) => {
                storedProfile = profile;
            }
        );
        mockGetSession.mockResolvedValue({
            data: { session },
            error: null,
        });
        mockFetch.mockResolvedValue(new Response('{}', { status: 200 }));
        mockFrom.mockImplementation((table: string) => (
            table === 'profiles'
                ? profileTable
                : createPreferencesTableMock()
        ));

        render(
            <AuthProvider>
                <ProfileProbe />
            </AuthProvider>
        );

        expect(await screen.findByText('auth-ready')).toBeInTheDocument();

        await act(async () => {
            screen.getByRole('button', { name: 'Save profile' }).click();
        });

        expect(profileTable.upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                id: 'user-1',
                email: 'learner@example.com',
                display_name: 'Updated Name',
            }),
            { onConflict: 'id' }
        );
        expect(screen.getByTestId('display-name')).toHaveTextContent('Updated Name');
    });

    it('keeps a new display name when the profile was still loading', async () => {
        const oldProfile = { id: 'user-1', email: 'learner@example.com', display_name: 'Initial Name', avatar_url: null };
        let finishLoading: () => void = () => undefined;
        const slowProfile = new Promise((resolve) => {
            finishLoading = () => resolve({ data: oldProfile, error: null });
        });
        const profileTable = { select: () => ({ eq: () => ({ maybeSingle: () => slowProfile }) }) };
        mockRpc.mockResolvedValue({ data: { ...oldProfile, display_name: 'Updated Name' }, error: null });
        mockGetSession.mockResolvedValue({ data: { session }, error: null });
        mockFetch.mockResolvedValue(new Response('{}', { status: 200 }));
        mockFrom.mockImplementation((table: string) => (table === 'profiles' ? profileTable : createPreferencesTableMock()));

        render(
            <AuthProvider>
                <ProfileProbe />
            </AuthProvider>
        );
        expect(await screen.findByText('auth-ready')).toBeInTheDocument();
        await act(async () => {
            screen.getByRole('button', { name: 'Save profile' }).click();
        });
        expect(screen.getByTestId('display-name')).toHaveTextContent('Updated Name');

        await act(async () => {
            finishLoading();
            await slowProfile;
        });
        expect(screen.getByTestId('display-name')).toHaveTextContent('Updated Name');
    });

    it('updates the display name through the profile RPC when available', async () => {
        let storedProfile: Record<string, unknown> | null = {
            id: 'user-1',
            email: 'learner@example.com',
            display_name: 'Initial Name',
            avatar_url: null,
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: '2026-01-01T00:00:00.000Z',
        };
        const profileTable = createProfileTableMock(
            () => storedProfile,
            (profile) => {
                storedProfile = profile;
            }
        );
        mockRpc.mockResolvedValue({
            data: {
                ...(storedProfile ?? {}),
                display_name: 'Updated Name',
                updated_at: '2026-01-01T00:01:00.000Z',
            },
            error: null,
        });
        mockGetSession.mockResolvedValue({
            data: { session },
            error: null,
        });
        mockFetch.mockResolvedValue(new Response('{}', { status: 200 }));
        mockFrom.mockImplementation((table: string) => (
            table === 'profiles'
                ? profileTable
                : createPreferencesTableMock()
        ));

        render(
            <AuthProvider>
                <ProfileProbe />
            </AuthProvider>
        );

        expect(await screen.findByText('auth-ready')).toBeInTheDocument();

        await act(async () => {
            screen.getByRole('button', { name: 'Save profile' }).click();
        });

        expect(mockRpc).toHaveBeenCalledWith('update_current_user_profile', {
            p_display_name: 'Updated Name',
            p_avatar_url: null,
        });
        expect(profileTable.upsert).not.toHaveBeenCalled();
        expect(screen.getByTestId('display-name')).toHaveTextContent('Updated Name');
    });

    it('refreshes profile data even after the profile was previously loaded', async () => {
        let storedProfile: Record<string, unknown> | null = {
            id: 'user-1',
            email: 'learner@example.com',
            display_name: 'Initial Name',
            avatar_url: null,
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: '2026-01-01T00:00:00.000Z',
        };
        mockGetSession.mockResolvedValue({
            data: { session },
            error: null,
        });
        mockFetch.mockResolvedValue(new Response('{}', { status: 200 }));
        mockFrom.mockImplementation((table: string) => (
            table === 'profiles'
                ? createProfileTableMock(
                    () => storedProfile,
                    (profile) => {
                        storedProfile = profile;
                    }
                )
                : createPreferencesTableMock()
        ));

        render(
            <AuthProvider>
                <ProfileProbe />
            </AuthProvider>
        );

        expect(await screen.findByText('auth-ready')).toBeInTheDocument();
        expect(await screen.findByText('Initial Name')).toBeInTheDocument();

        storedProfile = {
            ...(storedProfile ?? {}),
            display_name: 'Fresh Name',
        };

        await act(async () => {
            screen.getByRole('button', { name: 'Refresh profile' }).click();
        });

        expect(screen.getByTestId('display-name')).toHaveTextContent('Fresh Name');
    });

    it('persists guest mode and clears it when a real session arrives', async () => {
        let authStateCallback: ((event: string, session: unknown) => void) | undefined;
        mockOnAuthStateChange.mockImplementation((callback: (event: string, session: unknown) => void) => {
            authStateCallback = callback;
            return {
                data: {
                    subscription: {
                        unsubscribe: mockUnsubscribe,
                    },
                },
            };
        });
        mockGetSession.mockResolvedValue({
            data: { session: null },
            error: null,
        });
        mockFetch.mockResolvedValue(new Response('{}', { status: 200 }));
        mockFrom.mockImplementation((table: string) => (
            table === 'profiles'
                ? createProfileTableMock(() => null, () => undefined)
                : createPreferencesTableMock()
        ));

        render(
            <AuthProvider>
                <GuestProbe />
            </AuthProvider>
        );

        expect(await screen.findByText('auth-ready')).toBeInTheDocument();
        expect(screen.getByTestId('guest-status')).toHaveTextContent('not-guest');

        await act(async () => {
            screen.getByRole('button', { name: 'Continue as guest' }).click();
        });

        expect(screen.getByTestId('guest-status')).toHaveTextContent('guest');
        expect(window.localStorage.setItem).toHaveBeenCalledWith('ihl-guest-mode', 'true');

        await act(async () => {
            authStateCallback?.('SIGNED_IN', session);
        });

        expect(screen.getByTestId('guest-status')).toHaveTextContent('not-guest');
        expect(window.localStorage.removeItem).toHaveBeenCalledWith('ihl-guest-mode');
    });
});
