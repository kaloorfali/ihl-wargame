import { APIRequestContext, expect, Page } from '@playwright/test';
import { ONLINE_SERVICES } from './sandbox';

type AuthLinkType = 'magiclink' | 'recovery';

interface SignInOptions {
    redirectPath?: string;
    rememberMe?: boolean;
    resetState?: boolean;
}

const AUTH_ROUTE = '/auth';
const DEFAULT_REDIRECT_PATH = '/sandbox';

export const hasLiveSupabaseConfig =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

export const hasE2EAuth =
    hasLiveSupabaseConfig &&
    Boolean(process.env.E2E_AUTH_EMAIL) &&
    Boolean(process.env.E2E_AUTH_PASSWORD);

export const hasE2EEmailLinkAuth =
    hasE2EAuth &&
    Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY) &&
    Boolean(process.env.E2E_AUTH_TEST_SECRET);

function sanitizeRedirectPath(path: string = DEFAULT_REDIRECT_PATH): string {
    const trimmed = path.trim();

    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
        return DEFAULT_REDIRECT_PATH;
    }

    return trimmed.replace(/\\/g, '/');
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function requireEnv(name: string): string {
    const value = process.env[name]?.trim();
    if (!value) {
        throw new Error(`${name} is required for this E2E auth flow.`);
    }
    return value;
}

export function getE2EAuthEmail(): string {
    return requireEnv('E2E_AUTH_EMAIL');
}

export async function clearAuthState(page: Page): Promise<void> {
    await page.goto('/');
    await page.context().clearCookies();
    await page.evaluate(() => {
        window.localStorage.clear();
        window.sessionStorage.clear();
    });
}

export async function expectSignedIn(page: Page, expectedPath: string = DEFAULT_REDIRECT_PATH): Promise<void> {
    const nextPath = sanitizeRedirectPath(expectedPath);
    const expectedUrl = new RegExp(`${escapeRegExp(nextPath)}(?:[?#].*)?$`);

    await expect(page).toHaveURL(expectedUrl, { timeout: 20_000 });
    await expect(page.getByText(/operation sandbox/i)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('button', { name: /account menu for/i })).toBeVisible({ timeout: 20_000 });
}

export async function signIn(page: Page, options: SignInOptions = {}): Promise<void> {
    await page.route(ONLINE_SERVICES, (route) => route.abort());
    const email = getE2EAuthEmail();
    const password = requireEnv('E2E_AUTH_PASSWORD');
    const redirectPath = sanitizeRedirectPath(options.redirectPath ?? DEFAULT_REDIRECT_PATH);
    const rememberMe = options.rememberMe ?? true;
    const resetState = options.resetState ?? true;

    if (resetState) {
        await clearAuthState(page);
    }

    await page.goto(`${AUTH_ROUTE}?next=${encodeURIComponent(redirectPath)}`);
    await expect(page.getByRole('heading', { name: /sign in to your account/i })).toBeVisible();

    await page.getByPlaceholder('you@example.com').first().fill(email);
    await page.getByPlaceholder('Enter your password').first().fill(password);

    const rememberMeCheckbox = page.getByRole('checkbox').first();
    if (rememberMe) {
        await rememberMeCheckbox.check();
    } else {
        await rememberMeCheckbox.uncheck();
    }

    await page.getByRole('button', { name: /^sign in$/i }).click();

    await expectSignedIn(page, redirectPath);
}

/** The start dialog covers the top bar until a scenario is chosen. */
export async function chooseNewScenario(page: Page): Promise<void> {
    await page.getByRole('button', { name: /new scenario/i }).click();
    await expect(page.getByRole('heading', { name: 'Welcome to IHL Sandbox' })).toBeHidden();
    await expect(page.locator('.maplibregl-canvas')).toBeVisible();
}

export async function openUserMenu(page: Page): Promise<void> {
    const menuButton = page.getByRole('button', { name: /account menu for/i });
    await expect(menuButton).toBeVisible({ timeout: 20_000 });
    await menuButton.click();
    await expect(page.getByRole('menu', { name: 'User account menu' })).toBeVisible();
}

export async function signOut(page: Page): Promise<void> {
    const currentUrl = new URL(page.url());
    const nextPath = `${currentUrl.pathname}${currentUrl.search}`;

    if (await page.getByRole('heading', { name: 'Welcome to IHL Sandbox' }).isVisible()) await chooseNewScenario(page);
    await openUserMenu(page);
    await page.getByRole('menuitem', { name: 'Sign Out' }).click();
    await expect(page).toHaveURL(
        new RegExp(`/auth\\?next=${escapeRegExp(encodeURIComponent(nextPath))}(?:[&#].*)?$`),
        { timeout: 20_000 }
    );
    await expect(page.getByRole('heading', { name: /sign in to your account/i })).toBeVisible({ timeout: 20_000 });
}

export async function createSupabaseAuthLink(
    request: APIRequestContext,
    type: AuthLinkType
): Promise<string> {
    const secret = requireEnv('E2E_AUTH_TEST_SECRET');
    const response = await request.post('/api/test/auth/link', {
        headers: {
            'content-type': 'application/json',
            'x-e2e-test-secret': secret,
        },
        data: {
            type,
            email: getE2EAuthEmail(),
        },
    });

    expect(response.ok()).toBeTruthy();

    const payload = await response.json();
    if (!payload?.actionLink || typeof payload.actionLink !== 'string') {
        throw new Error('Auth link response did not include an actionLink.');
    }

    return payload.actionLink;
}
