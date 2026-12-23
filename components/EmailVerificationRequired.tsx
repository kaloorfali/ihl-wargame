import React, { useState } from 'react';
import { Mail, CheckCircle, Loader2, AlertCircle, LogOut, RefreshCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface EmailVerificationRequiredProps {
    email: string;
}

function EmailVerificationRequired({ email }: EmailVerificationRequiredProps): React.ReactElement {
    const { resendConfirmation, signOut, refreshVerificationStatus, error, clearError } = useAuth();
    const [resendLoading, setResendLoading] = useState(false);
    const [resendSuccess, setResendSuccess] = useState(false);
    const [verificationCheckLoading, setVerificationCheckLoading] = useState(false);
    const [verificationMessage, setVerificationMessage] = useState<string | null>(null);

    async function handleResend(): Promise<void> {
        setResendLoading(true);
        setResendSuccess(false);
        setVerificationMessage(null);
        clearError();
        try {
            await resendConfirmation(email);
            setResendSuccess(true);
        } catch {
            // Error handled by context
        } finally {
            setResendLoading(false);
        }
    }

    async function handleSignOut(): Promise<void> {
        await signOut();
    }

    async function handleRefresh(): Promise<void> {
        setVerificationCheckLoading(true);
        setVerificationMessage(null);
        clearError();

        try {
            const isVerified = await refreshVerificationStatus();
            if (!isVerified) {
                setVerificationMessage('Verification is not visible yet. Wait a moment and try again.');
            }
        } catch {
            // Error handled by auth context
        } finally {
            setVerificationCheckLoading(false);
        }
    }

    return (
        <div className="flex min-h-dvh flex-col items-center justify-center bg-[#0a0a0a] px-4 pb-[calc(var(--safe-bottom)+1rem)] pt-[calc(var(--safe-top)+1rem)]">
            {/* Background pattern */}
            <div className="absolute inset-0 opacity-5">
                <div
                    className="absolute inset-0"
                    style={{
                        backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='0.4'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
                    }}
                />
            </div>

            <div className="relative z-10 w-full max-w-md">
                <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#1c1c1e] p-5 shadow-2xl sm:p-8">
                    {/* Icon */}
                    <div className="flex justify-center mb-6">
                        <div className="w-20 h-20 bg-amber-500/20 rounded-full flex items-center justify-center">
                            <Mail className="w-10 h-10 text-amber-400" />
                        </div>
                    </div>

                    {/* Title */}
                    <h2 className="text-2xl font-bold text-white text-center mb-3">
                        Verify Your Email
                    </h2>

                    {/* Description */}
                    <p className="text-gray-400 text-center mb-2">
                        We sent a verification link to:
                    </p>
                    <p className="text-blue-400 font-semibold text-center text-lg mb-6 break-all">
                        {email}
                    </p>

                    {/* Error display */}
                    {verificationMessage && (
                        <div className="flex items-center gap-2 p-3 bg-blue-500/10 border border-blue-500/20 rounded-lg text-blue-300 text-sm mb-4">
                            <RefreshCw className="w-4 h-4 shrink-0" />
                            <span>{verificationMessage}</span>
                        </div>
                    )}
                    {error && (
                        <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm mb-4">
                            <AlertCircle className="w-4 h-4 shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {/* Instructions */}
                    <div className="bg-[#2a2a2e] rounded-lg p-4 mb-6">
                        <p className="text-gray-300 text-sm font-medium mb-2">
                            Check your inbox and click the verification link.
                        </p>
                        <ul className="text-gray-400 text-sm list-disc list-inside space-y-1">
                            <li>Check spam/junk folder if not found</li>
                            <li>Link expires in 24 hours</li>
                            <li>After verifying, click &quot;I&apos;ve Verified&quot; below</li>
                        </ul>
                    </div>

                    {/* Action buttons */}
                    <div className="space-y-3">
                        {/* Resend button */}
                        <button
                            onClick={handleResend}
                            disabled={resendLoading || resendSuccess}
                            className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-all flex items-center justify-center gap-2"
                        >
                            {resendLoading ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : resendSuccess ? (
                                <>
                                    <CheckCircle className="w-4 h-4 text-green-400" />
                                    Email Sent!
                                </>
                            ) : (
                                <>
                                    <Mail className="w-4 h-4" />
                                    Resend Verification Email
                                </>
                            )}
                        </button>

                        {/* Refresh button (check verification status) */}
                        <button
                            onClick={() => { void handleRefresh(); }}
                            disabled={verificationCheckLoading}
                            className="w-full py-3 bg-[#2a2a2e] hover:bg-[#3a3a3e] text-white font-medium rounded-lg transition-all flex items-center justify-center gap-2 border border-white/10"
                        >
                            {verificationCheckLoading ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <RefreshCw className="w-4 h-4" />
                            )}
                            I&apos;ve Verified My Email
                        </button>

                        {/* Sign out link */}
                        <button
                            onClick={handleSignOut}
                            className="w-full py-2 text-gray-500 hover:text-gray-300 text-sm transition-colors flex items-center justify-center gap-2"
                        >
                            <LogOut className="w-3 h-3" />
                            Sign out and use a different email
                        </button>
                    </div>
                </div>

                {/* Footer */}
                <p className="text-center text-gray-600 text-xs mt-6">
                    IHL Wargame &middot; Military Tactical Sandbox
                </p>
            </div>
        </div>
    );
}

export default EmailVerificationRequired;
