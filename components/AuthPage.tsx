import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Mail, AlertCircle, CheckCircle, Loader2, Shield, Lock, UserPlus, LogIn, ArrowLeft, User } from 'lucide-react';
import { useAuth, type SignUpResult } from '../contexts/AuthContext';
import { storePostAuthRedirect } from '../utils/authFlow';
import { safeLocation } from '../utils/browserGuards';

type AuthMode = 'signin' | 'signup' | 'forgot-password';

interface AuthPageProps {
    redirectPath?: string;
}

function AuthPage({ redirectPath = '/sandbox' }: AuthPageProps): React.ReactElement {
    const { signInWithEmail, signUpWithEmail, resetPassword, resendConfirmation, continueAsGuest, loading, error, clearError, isConfigured } = useAuth();

    const [authMode, setAuthMode] = useState<AuthMode>('signin');
    const [displayName, setDisplayName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [rememberMe, setRememberMe] = useState(false);
    const [signUpResult, setSignUpResult] = useState<SignUpResult | null>(null);
    const [resetEmailSent, setResetEmailSent] = useState(false);
    const [resendSuccess, setResendSuccess] = useState(false);
    const [resendLoading, setResendLoading] = useState(false);

    useEffect(() => {
        storePostAuthRedirect(redirectPath);
    }, [redirectPath]);

    async function handleSignIn(e: React.FormEvent): Promise<void> {
        e.preventDefault();
        clearError();
        try {
            await signInWithEmail(email, password, rememberMe);
        } catch {
            // Error handled by auth context.
        }
    }

    async function handleSignUp(e: React.FormEvent): Promise<void> {
        e.preventDefault();
        clearError();
        try {
            const result = await signUpWithEmail(email, password, displayName.trim() || undefined);
            setSignUpResult(result);
        } catch {
            // Error handled by auth context.
        }
    }

    async function handleResendConfirmation(): Promise<void> {
        setResendLoading(true);
        clearError();
        try {
            await resendConfirmation(email);
            setResendSuccess(true);
        } catch {
            // Error is already set by context
        } finally {
            setResendLoading(false);
        }
    }

    async function handleResetPassword(e: React.FormEvent): Promise<void> {
        e.preventDefault();
        clearError();
        try {
            await resetPassword(email);
            setResetEmailSent(true);
        } catch {
            // Error handled by auth context.
        }
    }

    function switchToMode(mode: AuthMode): void {
        setAuthMode(mode);
        setDisplayName('');
        setPassword('');
        setRememberMe(false);
        setSignUpResult(null);
        setResetEmailSent(false);
        setResendSuccess(false);
        clearError();
    }

    function handleGuestAccess(): void {
        clearError();
        continueAsGuest();
        safeLocation.navigate(redirectPath);
    }

    function handleBackToSignIn(): void {
        setSignUpResult(null);
        setResetEmailSent(false);
        setResendSuccess(false);
        setAuthMode('signin');
        setDisplayName('');
        setPassword('');
        clearError();
    }

    const signUpStatus = signUpResult?.status;

    // Show configuration warning if Supabase is not set up
    if (!isConfigured) {
        return (
            <div className="flex min-h-dvh flex-col items-center justify-center bg-[#0a0a0a] px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-[calc(var(--safe-top)+1rem)]">
                <div className="relative z-10 w-full max-w-md">
                    <div className="text-center mb-8">
                        <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-600 rounded-2xl mb-4 shadow-lg shadow-blue-500/20">
                            <Shield className="w-8 h-8 text-white" />
                        </div>
                        <h1 className="text-2xl font-bold text-white tracking-tight">
                            This installation has no accounts
                        </h1>
                        <p className="text-gray-400 mt-4 text-sm">
                            You can use the sandbox as a guest. Scenarios are saved in this browser and can be exported as files.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleGuestAccess}
                        className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-medium rounded-lg transition-all flex items-center justify-center gap-2"
                    >
                        <User className="w-4 h-4" />
                        Open the sandbox
                    </button>
                    <p className="text-gray-500 text-xs text-center mt-6">
                        To add accounts, cloud saves and presenter mode, set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY. See the hosting guide.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex min-h-dvh flex-col items-center justify-center bg-[#0a0a0a] px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-[calc(var(--safe-top)+1rem)]">
            {/* Background pattern */}
            <div className="absolute inset-0 opacity-5">
                <div className="absolute inset-0" style={{
                    backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='0.4'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
                }} />
            </div>

            {/* Content */}
            <div className="relative z-10 w-full max-w-md">
                {/* Header */}
                <div className="text-center mb-8">
                    <div className="flex items-center justify-center gap-4 mb-4 text-sm">
                        <Link href="/" className="text-gray-500 hover:text-gray-200 transition-colors">
                            Home
                        </Link>
                        <Link href="/learn" className="text-gray-500 hover:text-gray-200 transition-colors">
                            Learn
                        </Link>
                    </div>
                    <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-600 rounded-2xl mb-4 shadow-lg shadow-blue-500/20">
                        <Shield className="w-8 h-8 text-white" />
                    </div>
                    <h1 className="text-3xl font-bold text-white tracking-tight">
                        IHL WARGAME
                    </h1>
                    <p className="text-gray-400 mt-2 text-sm uppercase tracking-widest">
                        Tactical Scenario Simulator
                    </p>
                </div>

                {/* Card */}
                <div className="bg-[#1c1c1e] border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
                    {/* Sign In Form */}
                    {authMode === 'signin' && (
                        <div className="p-5 sm:p-8">
                            <h2 className="text-xl font-semibold text-white mb-2">
                                Sign in to your account
                            </h2>
                            <p className="text-gray-400 text-sm mb-6">
                                Enter your email and password to sign in.
                            </p>

                            {error && (
                                <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm mb-4">
                                    <AlertCircle className="w-4 h-4 shrink-0" />
                                    <span>{error}</span>
                                </div>
                            )}

                            <form onSubmit={handleSignIn} className="space-y-4">
                                <div>
                                    <label htmlFor="signin-email" className="block text-xs font-medium text-gray-400 mb-1.5 uppercase tracking-wider">
                                        Email Address
                                    </label>
                                    <div className="relative">
                                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                                        <input
                                            id="signin-email"
                                            type="email"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            placeholder="you@example.com"
                                            required
                                            autoFocus
                                            className="w-full pl-11 pr-4 py-3 rounded-lg border bg-[#2a2a2e] border-white/10 text-white placeholder-gray-500 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label htmlFor="signin-password" className="block text-xs font-medium text-gray-400 mb-1.5 uppercase tracking-wider">
                                        Password
                                    </label>
                                    <div className="relative">
                                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                                        <input
                                            id="signin-password"
                                            type="password"
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            placeholder="Enter your password"
                                            required
                                            minLength={6}
                                            className="w-full pl-11 pr-4 py-3 rounded-lg border bg-[#2a2a2e] border-white/10 text-white placeholder-gray-500 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                                        />
                                    </div>
                                </div>

                                <div className="flex flex-col gap-3 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between">
                                    <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={rememberMe}
                                            onChange={(e) => setRememberMe(e.target.checked)}
                                            className="w-4 h-4 rounded border-gray-600 bg-[#2a2a2e] text-blue-500 focus:ring-blue-500/50 focus:ring-offset-0"
                                        />
                                        <span className="text-gray-400">
                                            Keep me logged in
                                        </span>
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => switchToMode('forgot-password')}
                                        className="text-sm text-blue-400 hover:text-blue-300"
                                    >
                                        Forgot password?
                                    </button>
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading || !email || !password}
                                    className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white font-semibold rounded-lg shadow-lg hover:shadow-blue-500/25 transition-all flex items-center justify-center gap-2"
                                >
                                    {loading ? (
                                        <Loader2 className="w-5 h-5 animate-spin" />
                                    ) : (
                                        <>
                                            <LogIn className="w-4 h-4" />
                                            Sign In
                                        </>
                                    )}
                                </button>
                            </form>

                            <div className="mt-6 pt-6 border-t border-white/10 text-center">
                                <p className="text-gray-400 text-sm">
                                    Don't have an account?{' '}
                                    <button
                                        onClick={() => switchToMode('signup')}
                                        className="text-blue-400 hover:text-blue-300 font-medium"
                                    >
                                        Sign up
                                    </button>
                                </p>
                            </div>

                            <div className="mt-6 pt-6 border-t border-white/10">
                                <button
                                    type="button"
                                    onClick={handleGuestAccess}
                                    className="w-full py-3 bg-[#2a2a2e] hover:bg-[#3a3a3e] text-white font-medium rounded-lg transition-all flex items-center justify-center gap-2 border border-white/10"
                                >
                                    <User className="w-4 h-4" />
                                    Continue as Guest
                                </button>
                                <p className="text-gray-500 text-xs text-center mt-3">
                                    Explore the sandbox without an account. Scenarios are saved in this browser only.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Sign Up Form */}
                    {authMode === 'signup' && !signUpResult && (
                        <div className="p-5 sm:p-8">
                            <h2 className="text-xl font-semibold text-white mb-2">
                                Create an account
                            </h2>
                            <p className="text-gray-400 text-sm mb-6">
                                Enter your email and create a password to get started.
                            </p>

                            {error && (
                                <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm mb-4">
                                    <AlertCircle className="w-4 h-4 shrink-0" />
                                    <span>{error}</span>
                                </div>
                            )}

                            <form onSubmit={handleSignUp} className="space-y-4">
                                <div>
                                    <label htmlFor="signup-display-name" className="block text-xs font-medium text-gray-400 mb-1.5 uppercase tracking-wider">
                                        Display Name
                                    </label>
                                    <input
                                        id="signup-display-name"
                                        type="text"
                                        value={displayName}
                                        onChange={(e) => setDisplayName(e.target.value)}
                                        placeholder="How should we address you?"
                                        maxLength={60}
                                        className="w-full px-4 py-3 rounded-lg border bg-[#2a2a2e] border-white/10 text-white placeholder-gray-500 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                                    />
                                </div>

                                <div>
                                    <label htmlFor="signup-email" className="block text-xs font-medium text-gray-400 mb-1.5 uppercase tracking-wider">
                                        Email Address
                                    </label>
                                    <div className="relative">
                                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                                        <input
                                            id="signup-email"
                                            type="email"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            placeholder="you@example.com"
                                            required
                                            autoFocus
                                            className="w-full pl-11 pr-4 py-3 rounded-lg border bg-[#2a2a2e] border-white/10 text-white placeholder-gray-500 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label htmlFor="signup-password" className="block text-xs font-medium text-gray-400 mb-1.5 uppercase tracking-wider">
                                        Password
                                    </label>
                                    <div className="relative">
                                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                                        <input
                                            id="signup-password"
                                            type="password"
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            placeholder="Create a password (min 6 characters)"
                                            required
                                            minLength={6}
                                            className="w-full pl-11 pr-4 py-3 rounded-lg border bg-[#2a2a2e] border-white/10 text-white placeholder-gray-500 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                                        />
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading || !email || !password}
                                    className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white font-semibold rounded-lg shadow-lg hover:shadow-blue-500/25 transition-all flex items-center justify-center gap-2"
                                >
                                    {loading ? (
                                        <Loader2 className="w-5 h-5 animate-spin" />
                                    ) : (
                                        <>
                                            <UserPlus className="w-4 h-4" />
                                            Create Account
                                        </>
                                    )}
                                </button>
                            </form>

                            <div className="mt-6 pt-6 border-t border-white/10 text-center">
                                <p className="text-gray-400 text-sm">
                                    Already have an account?{' '}
                                    <button
                                        onClick={() => switchToMode('signin')}
                                        className="text-blue-400 hover:text-blue-300 font-medium"
                                    >
                                        Sign in
                                    </button>
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Sign Up Success - Enhanced for edge cases */}
                    {authMode === 'signup' && signUpResult && (
                        <div className="p-5 sm:p-8">
                            <div className="flex justify-center mb-6">
                                <div className="w-20 h-20 bg-blue-500/20 rounded-full flex items-center justify-center">
                                    <Mail className="w-10 h-10 text-blue-400" />
                                </div>
                            </div>

                            <h2 className="text-2xl font-bold text-white text-center mb-3">
                                Check Your Email
                            </h2>

                            <p className="text-gray-400 text-center mb-2">
                                {signUpStatus === 'created'
                                    ? 'We created your account and sent a verification link to your email.'
                                    : signUpStatus === 'existing_unconfirmed'
                                        ? 'This account already exists, but it still needs email verification.'
                                        : 'If this email can sign in, a confirmation link is available for that account.'}
                            </p>
                            <p className="text-amber-400 text-center font-medium mb-4">
                                You must verify your email before you can use the app.
                            </p>

                            <div className="bg-[#2a2a2e] rounded-lg p-4 mb-4">
                                <p className="text-gray-300 text-center text-sm mb-2">
                                    Verification email target
                                </p>
                                <p className="text-blue-400 font-semibold text-center break-all">
                                    {email}
                                </p>
                            </div>

                            {/* Error display for resend */}
                            {error && (
                                <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm mb-4">
                                    <AlertCircle className="w-4 h-4 shrink-0" />
                                    <span>{error}</span>
                                </div>
                            )}

                            {/* Helpful guidance section */}
                            <div className="bg-[#2a2a2e] rounded-lg p-4 mb-6 space-y-3">
                                <p className="text-gray-300 text-sm font-medium">
                                    Didn't receive an email?
                                </p>
                                <ul className="text-gray-400 text-sm list-disc list-inside space-y-1">
                                    <li>Check your spam or junk folder</li>
                                    <li>Make sure you entered the correct email</li>
                                    <li>Wait a few minutes and try again</li>
                                </ul>
                            </div>

                            {/* Action buttons */}
                            <div className="space-y-3">
                                {/* Resend confirmation button */}
                                <button
                                    onClick={handleResendConfirmation}
                                    disabled={resendLoading || resendSuccess}
                                    className="w-full py-3 bg-[#2a2a2e] hover:bg-[#3a3a3e] disabled:opacity-50 text-white font-medium rounded-lg transition-all flex items-center justify-center gap-2 border border-white/10"
                                >
                                    {resendLoading ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : resendSuccess ? (
                                        <>
                                            <CheckCircle className="w-4 h-4 text-green-400" />
                                            Email Sent
                                        </>
                                    ) : (
                                        <>
                                            <Mail className="w-4 h-4" />
                                            Resend Confirmation Email
                                        </>
                                    )}
                                </button>

                                {/* Password reset link - subtle but available */}
                                <button
                                    onClick={() => switchToMode('forgot-password')}
                                    className="w-full py-3 text-gray-400 hover:text-white text-sm transition-colors"
                                >
                                    Already have an account? Reset your password
                                </button>

                                {/* Back to sign in */}
                                <button
                                    onClick={handleBackToSignIn}
                                    className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg shadow-lg hover:shadow-blue-500/25 transition-all flex items-center justify-center gap-2"
                                >
                                    <ArrowLeft className="w-4 h-4" />
                                    Back to Sign In
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Forgot Password Form */}
                    {authMode === 'forgot-password' && !resetEmailSent && (
                        <div className="p-5 sm:p-8">
                            <button
                                onClick={() => switchToMode('signin')}
                                className="flex items-center gap-1 text-gray-400 hover:text-white text-sm mb-4 transition-colors"
                            >
                                <ArrowLeft className="w-4 h-4" />
                                Back to sign in
                            </button>

                            <h2 className="text-xl font-semibold text-white mb-2">
                                Reset your password
                            </h2>
                            <p className="text-gray-400 text-sm mb-6">
                                Enter your email address and we'll send you a link to reset your password.
                            </p>

                            {error && (
                                <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm mb-4">
                                    <AlertCircle className="w-4 h-4 shrink-0" />
                                    <span>{error}</span>
                                </div>
                            )}

                            <form onSubmit={handleResetPassword} className="space-y-4">
                                <div>
                                    <label htmlFor="reset-email" className="block text-xs font-medium text-gray-400 mb-1.5 uppercase tracking-wider">
                                        Email Address
                                    </label>
                                    <div className="relative">
                                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                                        <input
                                            id="reset-email"
                                            type="email"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            placeholder="you@example.com"
                                            required
                                            autoFocus
                                            className="w-full pl-11 pr-4 py-3 rounded-lg border bg-[#2a2a2e] border-white/10 text-white placeholder-gray-500 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                                        />
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading || !email}
                                    className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white font-semibold rounded-lg shadow-lg hover:shadow-blue-500/25 transition-all flex items-center justify-center gap-2"
                                >
                                    {loading ? (
                                        <Loader2 className="w-5 h-5 animate-spin" />
                                    ) : (
                                        <>
                                            <Mail className="w-4 h-4" />
                                            Send Reset Link
                                        </>
                                    )}
                                </button>
                            </form>
                        </div>
                    )}

                    {/* Reset Email Sent Success */}
                    {authMode === 'forgot-password' && resetEmailSent && (
                        <div className="p-5 sm:p-8">
                            <div className="flex justify-center mb-6">
                                <div className="relative">
                                    <div className="w-20 h-20 bg-blue-600/20 rounded-full flex items-center justify-center">
                                        <Mail className="w-10 h-10 text-blue-400" />
                                    </div>
                                    <div className="absolute -top-1 -right-1 w-6 h-6 bg-green-500 rounded-full flex items-center justify-center shadow-lg">
                                        <CheckCircle className="w-4 h-4 text-white" />
                                    </div>
                                </div>
                            </div>

                            <h2 className="text-2xl font-bold text-white text-center mb-3">
                                Check your email
                            </h2>

                            <div className="bg-[#2a2a2e] rounded-lg p-4 mb-6">
                                <p className="text-gray-300 text-center text-sm mb-2">
                                    We've sent a password reset link to:
                                </p>
                                <p className="text-blue-400 font-semibold text-center text-lg break-all">
                                    {email}
                                </p>
                            </div>

                            <p className="text-gray-400 text-sm text-center mb-6">
                                Click the link in the email to reset your password. If you don't see it, check your spam folder.
                            </p>

                            <button
                                onClick={handleBackToSignIn}
                                className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg shadow-lg hover:shadow-blue-500/25 transition-all flex items-center justify-center gap-2"
                            >
                                <ArrowLeft className="w-4 h-4" />
                                Back to Sign In
                            </button>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="text-center text-gray-600 text-xs mt-6 space-y-2">
                    <p>Built for IHL Training &amp; Education</p>
                    <p>
                        Need context first? <Link href="/learn" className="text-blue-400 hover:text-blue-300">Read the guide</Link>
                    </p>
                </div>
            </div>
        </div>
    );
}

export default AuthPage;
