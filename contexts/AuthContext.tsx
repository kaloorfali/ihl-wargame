'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, ReactNode } from 'react';
import { User, Session, AuthChangeEvent } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured, setRememberMePreference, clearRememberMePreference } from '../lib/supabase';
import type { Profile, ProfileInsert, UserPreferences, ProfileUpdate } from '../lib/database.types';
import { CONFIGURED_SITE_ORIGIN, SITE_ORIGIN } from '../config/site';
import { safeLocalStorage, safeLocation } from '../utils/browserGuards';
import { mapAuthErrorMessage, sanitizeAppPath } from '../utils/authFlow';
import {
    isSupabasePoolBackoffActive,
    isSupabasePoolTimeout,
    noteSupabasePoolTimeout,
} from '../utils/supabasePoolHealth';

const USER_DATA_RETRY_DELAY_MS = 60_000;
const SERVER_SESSION_SYNC_TIMEOUT_MS = 4_000;
const INITIAL_AUTH_TIMEOUT_MS = 3_000;
const PROFILE_UPDATE_RPC = 'update_current_user_profile';
const GUEST_MODE_STORAGE_KEY = 'ihl-guest-mode';

function getSessionSyncKey(nextSession: Session | null): string {
    return nextSession
        ? `${nextSession.access_token}:${nextSession.expires_at ?? nextSession.expires_in ?? ''}`
        : 'signed-out';
}

function isMissingProfileUpdateRpc(error: { code?: string; message?: string } | null | undefined): boolean {
    const message = (error?.message ?? '').toLowerCase();
    return error?.code === 'PGRST202'
        || error?.code === '42883'
        || (
            message.includes(PROFILE_UPDATE_RPC)
            && (
                message.includes('could not find')
                || message.includes('does not exist')
                || message.includes('not exist')
                || message.includes('not found')
            )
        );
}

function firstProfileRow(data: Profile[] | Profile | null): Profile | null {
    if (!data) return null;
    return Array.isArray(data) ? data[0] ?? null : data;
}

/**
 * Redirect URL for OAuth flows. Always this app's own origin, so the sanitized
 * path is the only part that can vary.
 */
function getSafeRedirectUrl(path: string): string {
    return `${safeLocation.origin || SITE_ORIGIN}${sanitizeAppPath(path, '/auth/callback')}`;
}

/**
 * Redirect URL for links sent by email (signup, password reset). Uses the
 * configured public address so links work no matter where the signup happened.
 */
function getEmailRedirectUrl(path: string): string {
    const origin = CONFIGURED_SITE_ORIGIN ?? (safeLocation.origin || SITE_ORIGIN);
    return `${origin}${sanitizeAppPath(path, '/auth/callback')}`;
}

interface RefreshSessionOptions {
    waitForServerSync?: boolean;
}

// SignUp result types to handle edge cases (existing accounts, unconfirmed accounts)
export type SignUpResult =
    | { status: 'created'; needsConfirmation: true }
    | { status: 'existing_unconfirmed'; needsConfirmation: true }
    | { status: 'existing_or_created'; needsConfirmation: true };

interface AuthContextType {
    user: User | null;
    session: Session | null;
    profile: Profile | null;
    preferences: Partial<UserPreferences> | null;
    loading: boolean;
    error: string | null;
    isConfigured: boolean;
    isEmailVerified: boolean;
    isGuest: boolean;
    continueAsGuest: () => void;
    refreshSession: (options?: RefreshSessionOptions) => Promise<void>;
    refreshVerificationStatus: () => Promise<boolean>;
    refreshUserData: () => Promise<void>;
    signInWithEmail: (email: string, password: string, remember?: boolean) => Promise<void>;
    signUpWithEmail: (email: string, password: string, displayName?: string) => Promise<SignUpResult>;
    signInWithOAuth: (provider: 'google' | 'github') => Promise<void>;
    signOut: () => Promise<void>;
    resetPassword: (email: string) => Promise<void>;
    resendConfirmation: (email: string) => Promise<void>;
    updatePassword: (newPassword: string) => Promise<void>;
    updateProfile: (updates: ProfileUpdate) => Promise<void>;
    updatePreferences: (updates: Partial<UserPreferences>) => Promise<void>;
    clearError: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

interface AuthProviderProps {
    children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps): React.ReactElement {
    const [user, setUser] = useState<User | null>(null);
    const [session, setSession] = useState<Session | null>(null);
    const [profile, setProfile] = useState<Profile | null>(null);
    const [preferences, setPreferences] = useState<Partial<UserPreferences> | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    // Without a database there is nothing to sign in to, so everyone is a guest.
    const [isGuest, setIsGuest] = useState<boolean>(() => (
        !isSupabaseConfigured || safeLocalStorage.getItem(GUEST_MODE_STORAGE_KEY) === 'true'
    ));
    const activeUserIdRef = React.useRef<string | null>(null);
    const sessionSyncInFlightKeyRef = React.useRef<string | null>(null);
    const sessionSyncPromiseRef = React.useRef<Promise<boolean> | null>(null);
    const lastSyncedSessionKeyRef = React.useRef<string | null>(null);
    const userDataFetchInFlightRef = React.useRef<string | null>(null);
    const userDataLoadedForRef = React.useRef<string | null>(null);
    const userDataRetryAfterRef = React.useRef<Map<string, number>>(new Map());

    const setMappedError = useCallback((message: string | null | undefined) => {
        setError(message ? mapAuthErrorMessage(message) : null);
    }, []);

    const continueAsGuest = useCallback(() => {
        safeLocalStorage.setItem(GUEST_MODE_STORAGE_KEY, 'true');
        setIsGuest(true);
    }, []);

    const clearGuestMode = useCallback(() => {
        safeLocalStorage.removeItem(GUEST_MODE_STORAGE_KEY);
        setIsGuest(false);
    }, []);

    const clearUserState = useCallback(() => {
        activeUserIdRef.current = null;
        userDataFetchInFlightRef.current = null;
        userDataLoadedForRef.current = null;
        userDataRetryAfterRef.current.clear();
        setSession(null);
        setUser(null);
        setProfile(null);
        setPreferences(null);
    }, []);

    const syncSessionToServer = useCallback(async (nextSession: Session | null): Promise<boolean> => {
        let lastError: unknown = null;

        for (let attempt = 1; attempt <= 2; attempt += 1) {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => {
                controller.abort();
            }, SERVER_SESSION_SYNC_TIMEOUT_MS);

            try {
                const response = await fetch('/api/auth/session', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    signal: controller.signal,
                    body: JSON.stringify(nextSession ? {
                        access_token: nextSession.access_token,
                        expires_in: nextSession.expires_in,
                    } : {}),
                });

                if (!response.ok) {
                    throw new Error(`Session sync failed with status ${response.status}`);
                }
                return true;
            } catch (err) {
                lastError = err;
                if (attempt === 1) {
                    await new Promise((resolve) => setTimeout(resolve, 250));
                }
            } finally {
                clearTimeout(timeoutId);
            }
        }

        console.warn('Failed to sync auth session cookie', lastError);
        return false;
    }, []);

    const ensureServerSessionSynced = useCallback((nextSession: Session | null): Promise<boolean> => {
        const sessionSyncKey = getSessionSyncKey(nextSession);

        if (lastSyncedSessionKeyRef.current === sessionSyncKey) {
            return Promise.resolve(true);
        }

        if (
            sessionSyncInFlightKeyRef.current === sessionSyncKey &&
            sessionSyncPromiseRef.current
        ) {
            return sessionSyncPromiseRef.current;
        }

        sessionSyncInFlightKeyRef.current = sessionSyncKey;
        const syncPromise = syncSessionToServer(nextSession)
            .then((synced) => {
                if (synced) {
                    lastSyncedSessionKeyRef.current = sessionSyncKey;
                }
                return synced;
            })
            .finally(() => {
                if (sessionSyncInFlightKeyRef.current === sessionSyncKey) {
                    sessionSyncInFlightKeyRef.current = null;
                    sessionSyncPromiseRef.current = null;
                }
            });

        sessionSyncPromiseRef.current = syncPromise;
        return syncPromise;
    }, [syncSessionToServer]);

    const fetchUserData = useCallback(async (userId: string): Promise<void> => {
        if (!isSupabaseConfigured) return;
        if (userDataFetchInFlightRef.current === userId || userDataLoadedForRef.current === userId) {
            return;
        }

        const retryAfter = userDataRetryAfterRef.current.get(userId) ?? 0;
        if (Date.now() < retryAfter) {
            return;
        }

        if (isSupabasePoolBackoffActive()) {
            userDataRetryAfterRef.current.set(userId, Date.now() + USER_DATA_RETRY_DELAY_MS);
            return;
        }

        userDataFetchInFlightRef.current = userId;

        try {
            const profileResult = await supabase
                .from('profiles')
                .select('*')
                .eq('id', userId)
                .maybeSingle();

            if (activeUserIdRef.current !== userId) {
                return;
            }

            const { data: profileData, error: profileError } = profileResult;
            const profileFetchFailed = Boolean(profileError && profileError.code !== 'PGRST116');
            const profilePoolTimedOut = isSupabasePoolTimeout(profileError);
            if (profileFetchFailed) {
                if (profilePoolTimedOut) {
                    noteSupabasePoolTimeout();
                    console.warn('Skipping user profile sync while Supabase connection pool is saturated.');
                } else {
                    console.error('Error fetching profile:', profileError);
                }
            } else if (userDataLoadedForRef.current !== userId) {
                // Otherwise the user changed the profile meanwhile, and this is the old one.
                setProfile(profileData ?? null);
            }

            let prefsData: Partial<UserPreferences> | null = null;
            let prefsFetchFailed = false;
            if (profilePoolTimedOut) {
                prefsFetchFailed = true;
                console.warn('Skipping preferences fetch while Supabase connection pool is saturated.');
            } else {
                const prefsResult = await supabase
                    .from('user_preferences')
                    .select([
                        'id',
                        'user_id',
                        'symbol_size',
                        'arrow_thickness',
                        'show_labels',
                        'show_unit_labels',
                        'show_status',
                        'grid_type',
                        'grid_size',
                        'symbol_standard',
                        'color_mode',
                        'ui_theme',
                        'map_theme',
                        'ui_scale',
                        'created_at',
                        'updated_at',
                    ].join(','))
                    .eq('user_id', userId)
                    .maybeSingle();

                if (activeUserIdRef.current !== userId) {
                    return;
                }

                const { data, error: prefsError } = prefsResult;
                prefsFetchFailed = Boolean(prefsError && prefsError.code !== 'PGRST116');
                if (prefsFetchFailed) {
                    if (isSupabasePoolTimeout(prefsError)) {
                        noteSupabasePoolTimeout();
                        console.warn('Skipping preferences sync while Supabase connection pool is saturated.');
                    } else {
                        console.error('Error fetching preferences:', prefsError);
                    }
                } else {
                    prefsData = data ? (data as Partial<UserPreferences>) : null;
                    setPreferences(prefsData);
                }
            }

            if (!profileFetchFailed && !prefsFetchFailed) {
                userDataLoadedForRef.current = userId;
                userDataRetryAfterRef.current.delete(userId);
            } else {
                userDataRetryAfterRef.current.set(userId, Date.now() + USER_DATA_RETRY_DELAY_MS);
            }
        } catch (err) {
            if (activeUserIdRef.current === userId) {
                console.warn('Unable to load user profile data:', err);
                userDataRetryAfterRef.current.set(userId, Date.now() + USER_DATA_RETRY_DELAY_MS);
            }
        } finally {
            if (userDataFetchInFlightRef.current === userId) {
                userDataFetchInFlightRef.current = null;
            }
        }
    }, []);

    const applySessionState = useCallback((nextSession: Session | null): Promise<boolean> => {
        const nextUserId = nextSession?.user?.id ?? null;
        const userChanged = activeUserIdRef.current !== nextUserId;
        const serverSessionSync = ensureServerSessionSynced(nextSession);

        activeUserIdRef.current = nextUserId;
        setSession(nextSession);
        setUser(nextSession?.user ?? null);
        void serverSessionSync;

        if (nextSession?.user) {
            // A real session supersedes guest access.
            clearGuestMode();
            if (userChanged) {
                setProfile(null);
                setPreferences(null);
                userDataFetchInFlightRef.current = null;
                userDataLoadedForRef.current = null;
            }
            return serverSessionSync;
        }

        setProfile(null);
        setPreferences(null);
        userDataFetchInFlightRef.current = null;
        userDataLoadedForRef.current = null;
        return serverSessionSync;
    }, [clearGuestMode, ensureServerSessionSynced]);

    const refreshSession = useCallback(async (
        options: RefreshSessionOptions = {}
    ): Promise<void> => {
        const { waitForServerSync = true } = options;

        if (!isSupabaseConfigured) {
            clearUserState();
            setLoading(false);
            return;
        }

        setMappedError(null);
        setLoading(true);

        const {
            data: { session: currentSession },
            error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) {
            console.warn('Error getting session:', sessionError.message);
            setMappedError(sessionError.message);
            setLoading(false);
            throw sessionError;
        }

        const serverSessionSync = applySessionState(currentSession);
        if (waitForServerSync) {
            await serverSessionSync;
        }
        setLoading(false);
    }, [applySessionState, clearUserState, setMappedError]);

    const refreshUserData = useCallback(async (): Promise<void> => {
        if (!user?.id) return;
        userDataLoadedForRef.current = null;
        userDataRetryAfterRef.current.delete(user.id);
        await fetchUserData(user.id);
    }, [fetchUserData, user?.id]);

    const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
        if (!isSupabaseConfigured) {
            clearUserState();
            return false;
        }

        setMappedError(null);

        const {
            data: { user: refreshedUser },
            error: userError,
        } = await supabase.auth.getUser();

        if (userError) {
            setMappedError(userError.message);
            throw userError;
        }

        const {
            data: { session: currentSession },
            error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) {
            setMappedError(sessionError.message);
            throw sessionError;
        }

        if (!currentSession || !refreshedUser) {
            clearUserState();
            return false;
        }

        const mergedSession = {
            ...currentSession,
            user: refreshedUser,
        } satisfies Session;

        void applySessionState(mergedSession);

        const provider = refreshedUser.app_metadata?.provider;
        if (provider && provider !== 'email') {
            return true;
        }

        return Boolean(refreshedUser.email_confirmed_at);
    }, [applySessionState, clearUserState, setMappedError]);

    useEffect(() => {
        if (!isSupabaseConfigured) {
            setLoading(false);
            return;
        }

        let timeoutId: ReturnType<typeof setTimeout>;
        let isMounted = true;

        async function initializeAuth(): Promise<void> {
            timeoutId = setTimeout(() => {
                if (isMounted) {
                    setLoading(false);
                }
            }, INITIAL_AUTH_TIMEOUT_MS);

            try {
                await refreshSession({ waitForServerSync: false });
            } catch {
                if (isMounted) {
                    setLoading(false);
                }
            }

            if (!isMounted) return;
            clearTimeout(timeoutId);
        }

        initializeAuth();

        const { data: { subscription } } = supabase.auth.onAuthStateChange(
            (_event: AuthChangeEvent, currentSession: Session | null) => {
                if (!isMounted) return;

                void applySessionState(currentSession);
                setLoading(false);
            }
        );

        return () => {
            isMounted = false;
            clearTimeout(timeoutId);
            subscription.unsubscribe();
        };
    }, [applySessionState, refreshSession]);

    useEffect(() => {
        if (!user?.id) {
            return;
        }

        void fetchUserData(user.id);
    }, [fetchUserData, user?.id]);

    const signInWithEmail = useCallback(async (email: string, password: string, remember: boolean = false): Promise<void> => {
        if (!isSupabaseConfigured) {
            setMappedError('Authentication is not configured');
            throw new Error('Authentication is not configured');
        }

        setMappedError(null);
        setLoading(true);

        // Store the preference before signing in
        setRememberMePreference(remember);

        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });

        if (signInError) {
            setLoading(false);
            // Clear preference on failure
            clearRememberMePreference();
            setMappedError(signInError.message);
            throw signInError;
        }

        await refreshSession();
    }, [refreshSession, setMappedError]);

    const signUpWithEmail = useCallback(async (email: string, password: string, displayName?: string): Promise<SignUpResult> => {
        if (!isSupabaseConfigured) {
            setMappedError('Authentication is not configured');
            throw new Error('Authentication is not configured');
        }

        setMappedError(null);
        setLoading(true);

        const { data, error: signUpError } = await supabase.auth.signUp({
            email,
            password,
            options: {
                // Use production URL for email links so they work regardless of signup location
                emailRedirectTo: getEmailRedirectUrl('/auth/callback'),
                data: {
                    full_name: displayName,
                },
            },
        });
        setLoading(false);

        if (signUpError) {
            setMappedError(signUpError.message);
            throw signUpError;
        }

        // Analyze the response to determine what happened
        const user = data?.user;

        // Case 1: No user returned - existing confirmed account (Supabase doesn't reveal this for security)
        if (!user) {
            return { status: 'existing_or_created', needsConfirmation: true };
        }

        // Case 2: User returned with empty identities - existing unconfirmed account
        if (user.identities && user.identities.length === 0) {
            return { status: 'existing_unconfirmed', needsConfirmation: true };
        }

        // Case 3: User returned with identities - new account created
        return { status: 'created', needsConfirmation: true };
    }, [setMappedError]);

    const signInWithOAuth = useCallback(async (provider: 'google' | 'github'): Promise<void> => {
        if (!isSupabaseConfigured) {
            setMappedError('Authentication is not configured');
            throw new Error('Authentication is not configured');
        }

        setMappedError(null);

        const { error: oauthError } = await supabase.auth.signInWithOAuth({
            provider,
            options: {
                // SECURITY: Use validated redirect URL to prevent open redirect attacks
                redirectTo: getSafeRedirectUrl('/auth/callback'),
            },
        });

        if (oauthError) {
            setMappedError(oauthError.message);
            throw oauthError;
        }
    }, [setMappedError]);

    const resetPassword = useCallback(async (email: string): Promise<void> => {
        if (!isSupabaseConfigured) {
            setMappedError('Authentication is not configured');
            throw new Error('Authentication is not configured');
        }

        setMappedError(null);
        setLoading(true);

        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
            // Use production URL for email links so they work regardless of request location
            redirectTo: getEmailRedirectUrl('/auth/callback?type=recovery'),
        });
        setLoading(false);

        if (resetError) {
            setMappedError(resetError.message);
            throw resetError;
        }
    }, [setMappedError]);

    const resendConfirmation = useCallback(async (email: string): Promise<void> => {
        if (!isSupabaseConfigured) {
            setMappedError('Authentication is not configured');
            throw new Error('Authentication is not configured');
        }

        setMappedError(null);
        setLoading(true);

        const { error: resendError } = await supabase.auth.resend({
            type: 'signup',
            email,
            options: {
                // Use production URL for email links so they work regardless of request location
                emailRedirectTo: getEmailRedirectUrl('/auth/callback'),
            },
        });
        setLoading(false);

        if (resendError) {
            setMappedError(resendError.message);
            throw resendError;
        }
    }, [setMappedError]);

    const updatePassword = useCallback(async (newPassword: string): Promise<void> => {
        if (!isSupabaseConfigured) {
            setMappedError('Authentication is not configured');
            throw new Error('Authentication is not configured');
        }

        setMappedError(null);
        setLoading(true);

        const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });

        if (updateError) {
            setLoading(false);
            setMappedError(updateError.message);
            throw updateError;
        }

        await refreshSession();
    }, [refreshSession, setMappedError]);

    const signOut = useCallback(async (): Promise<void> => {
        if (!isSupabaseConfigured) {
            // Even if not configured, clear local state
            clearUserState();
            clearGuestMode();
            clearRememberMePreference();
            await ensureServerSessionSynced(null);
            return;
        }

        setMappedError(null);

        const { error: signOutError } = await supabase.auth.signOut();

        // Always clear local state and preferences regardless of error
        clearUserState();
        clearGuestMode();
        clearRememberMePreference();
        await ensureServerSessionSynced(null);

        if (signOutError) {
            console.warn('Sign out error:', signOutError.message);
            // Don't throw - user is already logged out locally
        }
    }, [clearGuestMode, clearUserState, ensureServerSessionSynced, setMappedError]);

    const updateProfile = useCallback(async (updates: ProfileUpdate): Promise<void> => {
        if (!user) throw new Error('Must be logged in to update profile');
        if (!isSupabaseConfigured) {
            setMappedError('Authentication is not configured');
            throw new Error('Authentication is not configured');
        }

        setMappedError(null);

        const email = updates.email ?? user.email ?? profile?.email;
        if (!email) {
            const message = 'Profile email is unavailable';
            setMappedError(message);
            throw new Error(message);
        }

        const profilePayload: ProfileInsert = {
            id: user.id,
            email,
            display_name: updates.display_name ?? profile?.display_name ?? null,
            avatar_url: updates.avatar_url ?? profile?.avatar_url ?? null,
            ...(updates.updated_at ? { updated_at: updates.updated_at } : {}),
        };

        // Prefer the SECURITY DEFINER RPC so deployed RLS policy drift cannot block
        // ordinary profile edits such as display name changes.
        // @ts-expect-error - Generated DB types may not include freshly deployed RPCs.
        const rpcResult = await supabase.rpc(PROFILE_UPDATE_RPC, {
            p_display_name: profilePayload.display_name,
            p_avatar_url: profilePayload.avatar_url,
        });

        if (!rpcResult.error) {
            const rpcProfile = firstProfileRow(rpcResult.data as Profile[] | Profile | null);
            if (!rpcProfile) {
                const message = 'Profile update returned no data';
                setMappedError(message);
                throw new Error(message);
            }

            setProfile(rpcProfile);
            userDataLoadedForRef.current = user.id;
            userDataRetryAfterRef.current.delete(user.id);
            return;
        }

        if (!isMissingProfileUpdateRpc(rpcResult.error)) {
            setMappedError(rpcResult.error.message);
            throw rpcResult.error;
        }

        const { data, error: updateError } = await supabase
            .from('profiles')
            // @ts-expect-error - Supabase types incorrectly infer upsert parameter as never
            .upsert(profilePayload, { onConflict: 'id' })
            .select()
            .single();

        if (updateError) {
            setMappedError(updateError.message);
            throw updateError;
        }

        setProfile(data as Profile);
        userDataLoadedForRef.current = user.id;
        userDataRetryAfterRef.current.delete(user.id);
    }, [profile, setMappedError, user]);

    const updatePreferences = useCallback(async (updates: Partial<UserPreferences>): Promise<void> => {
        if (!user) throw new Error('Must be logged in to update preferences');
        if (!isSupabaseConfigured) {
            setMappedError('Authentication is not configured');
            throw new Error('Authentication is not configured');
        }

        setMappedError(null);

        const { data, error: updateError } = await supabase
            .from('user_preferences')
            // @ts-expect-error - Supabase types incorrectly infer update parameter as never
            .update(updates)
            .eq('user_id', user.id)
            .select([
                'id',
                'user_id',
                'symbol_size',
                'arrow_thickness',
                'show_labels',
                'show_unit_labels',
                'show_status',
                'grid_type',
                'grid_size',
                'symbol_standard',
                'color_mode',
                'ui_theme',
                'map_theme',
                'ui_scale',
                'created_at',
                'updated_at',
            ].join(','))
            .single();

        if (updateError) {
            setMappedError(updateError.message);
            throw updateError;
        }

        if (data) {
            setPreferences(data as unknown as Partial<UserPreferences>);
        }
    }, [setMappedError, user]);

    const clearError = useCallback(() => setMappedError(null), [setMappedError]);

    // Compute email verification status
    const isEmailVerified = useMemo(() => {
        if (!user) return false;
        // OAuth users (Google, GitHub) are auto-verified
        const provider = user.app_metadata?.provider;
        if (provider && provider !== 'email') {
            return true;
        }
        // Email/password users must confirm their email
        return Boolean(user.email_confirmed_at);
    }, [user]);

    const value = useMemo<AuthContextType>(() => ({
        user,
        session,
        profile,
        preferences,
        loading,
        error,
        isConfigured: isSupabaseConfigured,
        isEmailVerified,
        isGuest,
        continueAsGuest,
        refreshSession,
        refreshVerificationStatus,
        refreshUserData,
        signInWithEmail,
        signUpWithEmail,
        signInWithOAuth,
        signOut,
        resetPassword,
        resendConfirmation,
        updatePassword,
        updateProfile,
        updatePreferences,
        clearError,
    }), [
        user,
        session,
        profile,
        preferences,
        loading,
        error,
        isEmailVerified,
        isGuest,
        continueAsGuest,
        refreshSession,
        refreshVerificationStatus,
        refreshUserData,
        signInWithEmail,
        signUpWithEmail,
        signInWithOAuth,
        signOut,
        resetPassword,
        resendConfirmation,
        updatePassword,
        updateProfile,
        updatePreferences,
        clearError,
    ]);

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth(): AuthContextType {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}

export { AuthContext };



