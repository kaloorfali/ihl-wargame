import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AuthPage from './AuthPage';
import { readPostAuthRedirect } from '../utils/authFlow';
import { safeLocation } from '../utils/browserGuards';

const mockSignInWithEmail = vi.fn();
const mockSignUpWithEmail = vi.fn();
const mockResetPassword = vi.fn();
const mockResendConfirmation = vi.fn();
const mockContinueAsGuest = vi.fn();
const mockClearError = vi.fn();
let isConfigured = true;

vi.mock('../contexts/AuthContext', () => ({
    useAuth: () => ({
        signInWithEmail: mockSignInWithEmail,
        signUpWithEmail: mockSignUpWithEmail,
        resetPassword: mockResetPassword,
        resendConfirmation: mockResendConfirmation,
        continueAsGuest: mockContinueAsGuest,
        loading: false,
        error: null,
        clearError: mockClearError,
        isConfigured,
    }),
}));

describe('AuthPage', () => {
    beforeEach(() => {
        mockSignInWithEmail.mockReset();
        mockSignUpWithEmail.mockReset();
        mockResetPassword.mockReset();
        mockResendConfirmation.mockReset();
        mockContinueAsGuest.mockReset();
        mockClearError.mockReset();
        isConfigured = true;
        window.sessionStorage.clear();
    });

    afterEach(() => {
        window.sessionStorage.clear();
    });

    it('stores the sandbox redirect and passes display name during sign-up', async () => {
        mockSignUpWithEmail.mockResolvedValue({
            status: 'created',
            needsConfirmation: true,
        });

        render(<AuthPage />);

        expect(readPostAuthRedirect()).toBe('/sandbox');

        fireEvent.click(screen.getByRole('button', { name: 'Sign up' }));
        fireEvent.change(screen.getByPlaceholderText('How should we address you?'), {
            target: { value: 'Alex Tester' },
        });
        fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
            target: { value: 'alex@example.com' },
        });
        fireEvent.change(screen.getByPlaceholderText('Create a password (min 6 characters)'), {
            target: { value: 'hunter2' },
        });

        fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));

        await waitFor(() => {
            expect(mockSignUpWithEmail).toHaveBeenCalledWith(
                'alex@example.com',
                'hunter2',
                'Alex Tester'
            );
        });

        expect(await screen.findByText('Verification email target')).toBeInTheDocument();
        expect(screen.getByText('alex@example.com')).toBeInTheDocument();
    });

    it('enters guest mode and navigates to the sandbox', () => {
        const navigateSpy = vi.spyOn(safeLocation, 'navigate').mockImplementation(() => undefined);

        render(<AuthPage />);

        fireEvent.click(screen.getByRole('button', { name: 'Continue as Guest' }));

        expect(mockContinueAsGuest).toHaveBeenCalledTimes(1);
        expect(navigateSpy).toHaveBeenCalledWith('/sandbox');

        navigateSpy.mockRestore();
    });

    it('offers the sandbox instead of a sign-in form when there are no accounts', () => {
        isConfigured = false;
        const navigateSpy = vi.spyOn(safeLocation, 'navigate').mockImplementation(() => undefined);

        render(<AuthPage />);

        expect(screen.queryByPlaceholderText(/password/i)).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Open the sandbox' }));
        expect(navigateSpy).toHaveBeenCalledWith('/sandbox');

        navigateSpy.mockRestore();
    });
});
