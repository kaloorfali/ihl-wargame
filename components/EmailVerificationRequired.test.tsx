import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EmailVerificationRequired from './EmailVerificationRequired';

const mockResendConfirmation = vi.fn();
const mockSignOut = vi.fn();
const mockRefreshVerificationStatus = vi.fn();
const mockClearError = vi.fn();

vi.mock('../contexts/AuthContext', () => ({
    useAuth: () => ({
        resendConfirmation: mockResendConfirmation,
        signOut: mockSignOut,
        refreshVerificationStatus: mockRefreshVerificationStatus,
        error: null,
        clearError: mockClearError,
    }),
}));

describe('EmailVerificationRequired', () => {
    beforeEach(() => {
        mockResendConfirmation.mockReset();
        mockSignOut.mockReset();
        mockRefreshVerificationStatus.mockReset();
        mockClearError.mockReset();
    });

    it('checks verification status without reloading the page', async () => {
        mockRefreshVerificationStatus.mockResolvedValue(false);

        render(<EmailVerificationRequired email="student@example.com" />);

        fireEvent.click(screen.getByRole('button', { name: "I've Verified My Email" }));

        await waitFor(() => {
            expect(mockRefreshVerificationStatus).toHaveBeenCalledTimes(1);
        });

        expect(
            screen.getByText('Verification is not visible yet. Wait a moment and try again.')
        ).toBeInTheDocument();
    });
});
