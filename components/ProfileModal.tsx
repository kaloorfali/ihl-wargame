import React, { useEffect, useRef, useState } from 'react';
import { X, User, Lock, Check, AlertCircle } from 'lucide-react';
import { UiTheme } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { sanitizePlainText } from '../utils/sanitize';

interface ProfileModalProps {
    isOpen: boolean;
    onClose: () => void;
    uiTheme: UiTheme;
}

const DISPLAY_NAME_MAX_LENGTH = 80;
const PASSWORD_MIN_LENGTH = 12;

const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose, uiTheme }) => {
    const { user, profile, refreshUserData, updateProfile, updatePassword } = useAuth();
    const closeButtonRef = useRef<HTMLButtonElement>(null);
    const nameSuccessTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const passwordSuccessTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Display name state
    const [displayName, setDisplayName] = useState(profile?.display_name || '');
    const [nameLoading, setNameLoading] = useState(false);
    const [nameSuccess, setNameSuccess] = useState(false);
    const [nameError, setNameError] = useState<string | null>(null);

    // Password state
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [passwordLoading, setPasswordLoading] = useState(false);
    const [passwordSuccess, setPasswordSuccess] = useState(false);
    const [passwordError, setPasswordError] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen) {
            setDisplayName(profile?.display_name || '');
            void refreshUserData();
        }
    }, [isOpen, profile?.display_name, refreshUserData]);

    useEffect(() => {
        if (!isOpen) return;

        setNameError(null);
        setNameSuccess(false);
        setPasswordError(null);
        setPasswordSuccess(false);
        setNewPassword('');
        setConfirmPassword('');

        const frame = window.requestAnimationFrame(() => {
            closeButtonRef.current?.focus();
        });

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            window.cancelAnimationFrame(frame);
            document.removeEventListener('keydown', handleKeyDown);
            if (nameSuccessTimeoutRef.current) {
                clearTimeout(nameSuccessTimeoutRef.current);
                nameSuccessTimeoutRef.current = null;
            }
            if (passwordSuccessTimeoutRef.current) {
                clearTimeout(passwordSuccessTimeoutRef.current);
                passwordSuccessTimeoutRef.current = null;
            }
        };
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const modalBg = uiTheme === 'LIGHT' ? 'bg-white' : 'bg-[#1c1c1e]';
    const headerBg = uiTheme === 'LIGHT' ? 'bg-slate-50' : 'bg-[#2c2c2e]';
    const borderColor = uiTheme === 'LIGHT' ? 'border-slate-200' : 'border-white/10';
    const textColor = uiTheme === 'LIGHT' ? 'text-slate-900' : 'text-white';
    const mutedText = uiTheme === 'LIGHT' ? 'text-slate-500' : 'text-gray-400';
    const dividerColor = uiTheme === 'LIGHT' ? 'bg-slate-200' : 'bg-white/5';
    const inputBg = uiTheme === 'LIGHT' ? 'bg-slate-50 border-slate-200' : 'bg-white/5 border-white/10';
    const closeHoverClass = uiTheme === 'LIGHT' ? 'hover:text-slate-900' : 'hover:text-white';

    const handleClose = () => {
        setNewPassword('');
        setConfirmPassword('');
        onClose();
    };

    const handleSaveName = async () => {
        if (!user) {
            setNameError('Sign in before updating your profile');
            return;
        }

        const sanitizedDisplayName = sanitizePlainText(displayName, {
            maxLength: DISPLAY_NAME_MAX_LENGTH,
        });

        if (!sanitizedDisplayName) {
            setNameError('Display name cannot be empty');
            return;
        }

        setNameLoading(true);
        setNameError(null);
        setNameSuccess(false);

        try {
            await updateProfile({ display_name: sanitizedDisplayName });
            setDisplayName(sanitizedDisplayName);
            setNameSuccess(true);
            if (nameSuccessTimeoutRef.current) {
                clearTimeout(nameSuccessTimeoutRef.current);
            }
            nameSuccessTimeoutRef.current = setTimeout(() => setNameSuccess(false), 3000);
        } catch (err: unknown) {
            setNameError(err instanceof Error ? err.message : 'Failed to update name');
        } finally {
            setNameLoading(false);
        }
    };

    const handleChangePassword = async () => {
        if (!user) {
            setPasswordError('Sign in before updating your password');
            return;
        }

        if (newPassword.length < PASSWORD_MIN_LENGTH) {
            setPasswordError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`);
            return;
        }
        if (newPassword !== confirmPassword) {
            setPasswordError('Passwords do not match');
            return;
        }

        setPasswordLoading(true);
        setPasswordError(null);
        setPasswordSuccess(false);

        try {
            await updatePassword(newPassword);
            setPasswordSuccess(true);
            setNewPassword('');
            setConfirmPassword('');
            if (passwordSuccessTimeoutRef.current) {
                clearTimeout(passwordSuccessTimeoutRef.current);
            }
            passwordSuccessTimeoutRef.current = setTimeout(() => setPasswordSuccess(false), 3000);
        } catch (err: unknown) {
            setPasswordError(err instanceof Error ? err.message : 'Failed to update password');
        } finally {
            setPasswordLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[3000] flex items-stretch justify-center bg-black/50 px-2 pb-[calc(var(--safe-bottom)+0.5rem)] pt-[calc(var(--safe-top)+0.5rem)] backdrop-blur-sm animate-in fade-in duration-200 sm:items-center sm:px-4 sm:py-6">
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="profile-modal-title"
                className={`flex h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] w-full max-w-sm flex-col overflow-hidden rounded-xl border ${modalBg} ${borderColor} shadow-2xl animate-in zoom-in-95 duration-200 sm:h-auto sm:max-h-[90vh]`}
            >
                <div className={`flex shrink-0 items-center justify-between border-b p-4 ${borderColor} ${headerBg}`}>
                    <h2 id="profile-modal-title" className={`text-sm font-bold ${textColor} uppercase tracking-wider flex items-center gap-2`}>
                        <User className="w-4 h-4" aria-hidden="true" /> Profile
                    </h2>
                    <button
                        ref={closeButtonRef}
                        type="button"
                        onClick={handleClose}
                        aria-label="Close profile"
                        className={`${mutedText} ${closeHoverClass} transition-colors`}
                    >
                        <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                </div>

                <div className="flex-1 space-y-6 overflow-y-auto p-4 custom-scrollbar sm:p-6">

                    {/* Email (Read-only) */}
                    <div>
                        <h3 className={`text-[10px] font-bold ${mutedText} uppercase mb-2`}>Email</h3>
                        <p className={`text-sm ${textColor}`}>{user?.email || 'Not signed in'}</p>
                    </div>

                    <div className={`h-px ${dividerColor}`} />

                    {/* Display Name */}
                    <div>
                        <h3 className={`text-[10px] font-bold ${mutedText} uppercase mb-3`}>Display Name</h3>
                        <div className="flex flex-col gap-2 min-[420px]:flex-row">
                            <input
                                type="text"
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                placeholder="Enter display name"
                                maxLength={DISPLAY_NAME_MAX_LENGTH}
                                autoComplete="name"
                                spellCheck={false}
                                disabled={!user || nameLoading}
                                className={`min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm ${inputBg} ${textColor} focus:outline-none focus:border-blue-500`}
                            />
                            <button
                                type="button"
                                onClick={handleSaveName}
                                disabled={!user || nameLoading || displayName === (profile?.display_name || '')}
                                className={`w-full rounded-lg px-4 py-2 text-xs font-bold transition-colors min-[420px]:w-auto ${
                                    !user || nameLoading || displayName === (profile?.display_name || '')
                                        ? 'bg-gray-500/50 text-gray-400 cursor-not-allowed'
                                        : 'bg-blue-600 text-white hover:bg-blue-500'
                                }`}
                            >
                                {nameLoading ? '...' : 'Save'}
                            </button>
                        </div>
                        {nameSuccess && (
                            <p className="text-green-500 text-xs mt-2 flex items-center gap-1">
                                <Check className="w-3 h-3" aria-hidden="true" /> Name updated successfully
                            </p>
                        )}
                        {nameError && (
                            <p className="text-red-500 text-xs mt-2 flex items-center gap-1">
                                <AlertCircle className="w-3 h-3" aria-hidden="true" /> {nameError}
                            </p>
                        )}
                    </div>

                    <div className={`h-px ${dividerColor}`} />

                    {/* Change Password */}
                    <div>
                        <h3 className={`text-[10px] font-bold ${mutedText} uppercase mb-3 flex items-center gap-2`}>
                            <Lock className="w-3 h-3" aria-hidden="true" /> Change Password
                        </h3>
                        <div className="space-y-3">
                            <input
                                type="password"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder="New password"
                                minLength={PASSWORD_MIN_LENGTH}
                                maxLength={128}
                                autoComplete="new-password"
                                disabled={!user || passwordLoading}
                                className={`w-full px-3 py-2 rounded-lg text-sm border ${inputBg} ${textColor} focus:outline-none focus:border-blue-500`}
                            />
                            <input
                                type="password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="Confirm new password"
                                minLength={PASSWORD_MIN_LENGTH}
                                maxLength={128}
                                autoComplete="new-password"
                                disabled={!user || passwordLoading}
                                className={`w-full px-3 py-2 rounded-lg text-sm border ${inputBg} ${textColor} focus:outline-none focus:border-blue-500`}
                            />
                            <button
                                type="button"
                                onClick={handleChangePassword}
                                disabled={!user || passwordLoading || !newPassword || !confirmPassword}
                                className={`w-full px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                                    !user || passwordLoading || !newPassword || !confirmPassword
                                        ? 'bg-gray-500/50 text-gray-400 cursor-not-allowed'
                                        : 'bg-blue-600 text-white hover:bg-blue-500'
                                }`}
                            >
                                {passwordLoading ? 'Updating...' : 'Update Password'}
                            </button>
                        </div>
                        {passwordSuccess && (
                            <p className="text-green-500 text-xs mt-2 flex items-center gap-1">
                                <Check className="w-3 h-3" aria-hidden="true" /> Password updated successfully
                            </p>
                        )}
                        {passwordError && (
                            <p className="text-red-500 text-xs mt-2 flex items-center gap-1">
                                <AlertCircle className="w-3 h-3" aria-hidden="true" /> {passwordError}
                            </p>
                        )}
                    </div>

                </div>

                <div className={`flex shrink-0 justify-end border-t p-4 ${borderColor} ${headerBg}`}>
                    <button
                        type="button"
                        onClick={handleClose}
                        className="w-full rounded bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-blue-500 sm:w-auto"
                    >
                        Done
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ProfileModal;
