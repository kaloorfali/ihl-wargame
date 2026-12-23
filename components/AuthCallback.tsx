import React, { useCallback, useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Loader2, CheckCircle, AlertCircle, Lock } from 'lucide-react';
import { consumePostAuthRedirect, getAuthCallbackIntent, mapAuthErrorMessage } from '../utils/authFlow';
import { logger } from '../utils/logger';

type CallbackStatus = 'loading' | 'success' | 'error' | 'password-reset';

function hasSupabaseTokenHash(hash: string): boolean {
    const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
    return hashParams.has('access_token') || hashParams.has('refresh_token');
}

function AuthCallback(): React.ReactElement {
    const { updatePassword, refreshSession, loading: authLoading, error: authError, clearError } = useAuth();
    const router = useRouter();
    const [status, setStatus] = useState<CallbackStatus>('loading');
    const [message, setMessage] = useState('Completing authentication...');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const hasHandledAuth = useRef(false);

    const redirectToApp = useCallback((): void => {
        router.replace(consumePostAuthRedirect());
    }, [router]);

    async function handlePasswordUpdate(e: React.FormEvent): Promise<void> {
        e.preventDefault();
        setPasswordError(null);
        clearError();

        if (newPassword.length < 6) {
            setPasswordError('Password must be at least 6 characters');
            return;
        }

        if (newPassword !== confirmPassword) {
            setPasswordError('Passwords do not match');
            return;
        }

        try {
            await updatePassword(newPassword);
            setStatus('success');
            setMessage('Password updated successfully! Redirecting...');
            setTimeout(() => redirectToApp(), 1500);
        } catch {
            // Error handled by auth context.
        }
    }

    useEffect(() => {
        if (!isSupabaseConfigured) {
            setStatus('error');
            setMessage('Authentication is not configured');
            return;
        }

        const intent = getAuthCallbackIntent(window.location.search, window.location.hash);
        if (intent.kind === 'error') {
            setStatus('error');
            setMessage(intent.message);
            return;
        }

        let timeoutId: ReturnType<typeof setTimeout>;

        function failAuthentication(message: string): void {
            hasHandledAuth.current = true;
            clearTimeout(timeoutId);
            setStatus('error');
            setMessage(mapAuthErrorMessage(message));
        }

        // Timeout fallback - if auth doesn't complete in 15 seconds, show error
        timeoutId = setTimeout(() => {
            if (!hasHandledAuth.current) {
                failAuthentication('Authentication timed out. Please try again.');
            }
        }, 15000);

        const handleResolvedSession = async (session: Awaited<ReturnType<typeof supabase.auth.getSession>>['data']['session']) => {
            if (!session || hasHandledAuth.current) return;

            hasHandledAuth.current = true;
            clearTimeout(timeoutId);

            if (intent.kind === 'recovery') {
                setStatus('password-reset');
                setMessage('');
                return;
            }

            try {
                await refreshSession();
            } catch (err) {
                hasHandledAuth.current = false;
                setStatus('error');
                setMessage(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
                return;
            }
            setStatus('success');
            setMessage(
                session.user?.email_confirmed_at
                    ? 'Email verified successfully! Redirecting...'
                    : 'Authentication successful! Redirecting...'
            );
            setTimeout(() => redirectToApp(), 1500);
        };

        // Listen for auth state change - this fires when Supabase processes URL tokens
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            if (hasHandledAuth.current) return;

            logger.debug('AUTH', `Auth state change: ${event}`, { hasSession: !!session });

            if (event === 'PASSWORD_RECOVERY' && session) {
                void handleResolvedSession(session);
                return;
            }

            if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') && session) {
                void handleResolvedSession(session);
            }
        });

        async function resolveSession(): Promise<void> {
            if (hasHandledAuth.current) return;

            try {
                let exchangeErrorMessage: string | null = null;

                if (intent.kind !== 'error' && intent.code) {
                    const { data, error } = await supabase.auth.exchangeCodeForSession(intent.code);
                    if (error) {
                        exchangeErrorMessage = error.message;
                    } else if (data.session) {
                        await handleResolvedSession(data.session);
                        return;
                    }
                }

                const {
                    data: { session },
                    error,
                } = await supabase.auth.getSession();

                if (error) {
                    failAuthentication(error.message);
                    return;
                }

                if (session) {
                    await handleResolvedSession(session);
                    return;
                }

                if (exchangeErrorMessage) {
                    failAuthentication(exchangeErrorMessage);
                    return;
                }

                if (!hasSupabaseTokenHash(window.location.hash)) {
                    failAuthentication('No active authentication session found. Please sign in again.');
                }
            } catch (err) {
                failAuthentication(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
            }
        }

        void resolveSession();

        return () => {
            clearTimeout(timeoutId);
            subscription.unsubscribe();
        };
    }, [clearError, redirectToApp, refreshSession]);

    // Password reset form
    if (status === 'password-reset') {
        return (
            <div className="fixed inset-0 z-[10000] flex items-stretch justify-center bg-[#0a0a0a] px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] sm:items-center sm:px-4 sm:py-6">
                <div className="w-full max-w-md">
                    <div className="h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] overflow-y-auto rounded-2xl border border-white/10 bg-[#1c1c1e] p-5 shadow-2xl custom-scrollbar sm:h-auto sm:max-h-[90vh] sm:p-8">
                        <div className="flex justify-center mb-6">
                            <div className="w-16 h-16 bg-blue-600/20 rounded-full flex items-center justify-center">
                                <Lock className="w-8 h-8 text-blue-400" />
                            </div>
                        </div>

                        <h2 className="text-2xl font-bold text-white text-center mb-2">
                            Set New Password
                        </h2>
                        <p className="text-gray-400 text-center text-sm mb-6">
                            Enter your new password below.
                        </p>

                        {(passwordError || authError) && (
                            <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm mb-4">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                <span>{passwordError || authError}</span>
                            </div>
                        )}

                        <form onSubmit={handlePasswordUpdate} className="space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-gray-400 mb-1.5 uppercase tracking-wider">
                                    New Password
                                </label>
                                <div className="relative">
                                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                                    <input
                                        type="password"
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        placeholder="Enter new password (min 6 characters)"
                                        required
                                        minLength={6}
                                        autoFocus
                                        className="w-full pl-11 pr-4 py-3 rounded-lg border bg-[#2a2a2e] border-white/10 text-white placeholder-gray-500 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-gray-400 mb-1.5 uppercase tracking-wider">
                                    Confirm Password
                                </label>
                                <div className="relative">
                                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                                    <input
                                        type="password"
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        placeholder="Confirm your new password"
                                        required
                                        minLength={6}
                                        className="w-full pl-11 pr-4 py-3 rounded-lg border bg-[#2a2a2e] border-white/10 text-white placeholder-gray-500 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                                    />
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={authLoading || !newPassword || !confirmPassword}
                                className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white font-semibold rounded-lg shadow-lg hover:shadow-blue-500/25 transition-all flex items-center justify-center gap-2"
                            >
                                {authLoading ? (
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                ) : (
                                    <>
                                        <Lock className="w-4 h-4" />
                                        Update Password
                                    </>
                                )}
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        );
    }

    // Status display (loading, success, error)
    return (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-[#0a0a0a] px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-[calc(var(--safe-top)+1rem)]">
            <div className="max-w-sm text-center">
                <div className="mb-4">
                    {status === 'loading' && (
                        <Loader2 className="w-12 h-12 text-blue-500 animate-spin mx-auto" />
                    )}
                    {status === 'success' && (
                        <CheckCircle className="w-12 h-12 text-green-500 mx-auto" />
                    )}
                    {status === 'error' && (
                        <AlertCircle className="w-12 h-12 text-red-500 mx-auto" />
                    )}
                </div>
                <p className="text-white text-lg font-medium">{message}</p>
                {status === 'error' && (
                    <button
                        onClick={redirectToApp}
                        className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors"
                    >
                        Return to App
                    </button>
                )}
            </div>
        </div>
    );
}

export default AuthCallback;
