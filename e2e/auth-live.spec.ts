import { expect, test } from '@playwright/test';
import {
    clearAuthState,
    createSupabaseAuthLink,
    expectSignedIn,
    hasE2EAuth,
    hasE2EEmailLinkAuth,
    signIn,
    signOut,
} from './helpers/auth';

test.describe('live Supabase authentication', () => {
    test.skip(
        !hasE2EAuth,
        'Requires NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, E2E_AUTH_EMAIL, and E2E_AUTH_PASSWORD.'
    );

    test('signs in against Supabase, preserves the remembered session, and signs out cleanly', async ({ page }) => {
        const redirectPath = '/sandbox?e2e=auth-live';

        await signIn(page, { redirectPath, rememberMe: true });

        await expect
            .poll(() => page.evaluate(() => window.localStorage.getItem('ihl-remember-me')))
            .toBe('true');

        await page.reload();
        await expectSignedIn(page, redirectPath);

        await signOut(page);
    });
});

test.describe('live Supabase email links', () => {
    test.skip(
        !hasE2EEmailLinkAuth,
        'Requires live auth envs plus SUPABASE_SERVICE_ROLE_KEY and E2E_AUTH_TEST_SECRET.'
    );

    test('accepts a real Supabase magic link and lands in the sandbox', async ({ page, request }) => {
        const actionLink = await createSupabaseAuthLink(request, 'magiclink');

        await clearAuthState(page);
        await page.goto(actionLink);

        await expectSignedIn(page);
        await signOut(page);
    });

    test('opens password recovery mode from a real Supabase recovery link', async ({ page, request }) => {
        const actionLink = await createSupabaseAuthLink(request, 'recovery');

        await clearAuthState(page);
        await page.goto(actionLink);

        await expect(page).toHaveURL(/\/auth\/callback(?:[?#].*)?$/);
        await expect(page.getByRole('heading', { name: 'Set New Password' })).toBeVisible({ timeout: 20_000 });
        await expect(page.getByPlaceholder('Enter new password (min 6 characters)')).toBeVisible();
        await expect(page.getByPlaceholder('Confirm your new password')).toBeVisible();
    });
});
