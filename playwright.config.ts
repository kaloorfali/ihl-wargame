import nextEnv from '@next/env';
import { defineConfig, devices } from '@playwright/test';

nextEnv.loadEnvConfig(process.cwd());

// Its own port, so the tests never use a development server that is already
// running with other settings.
const PORT = 6101;
// Set E2E_BASE_URL to test an app that already runs, such as a production build.
const runningApp = process.env.E2E_BASE_URL;
const BASE_URL = runningApp ?? `http://localhost:${PORT}`;

// Tests run without accounts unless a test account is given. This also keeps
// them away from whatever database .env.local points to.
const usesTestAccount = Boolean(process.env.E2E_AUTH_EMAIL);

export default defineConfig({
    testDir: './e2e',
    outputDir: 'playwright-results',
    timeout: 90_000,
    expect: { timeout: 15_000 },
    fullyParallel: true,
    // There is one test account, and it can only present one thing at a time.
    workers: usesTestAccount ? 1 : 2,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? 'github' : 'list',
    use: {
        baseURL: BASE_URL,
        actionTimeout: 15_000,
        // For a browser that is already installed. Otherwise: npx playwright install chromium
        launchOptions: { executablePath: process.env.E2E_BROWSER_PATH },
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    webServer: runningApp ? undefined : {
        command: `npx next dev -p ${PORT}`,
        url: `${BASE_URL}/api/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 240_000,
        env: usesTestAccount ? {} : {
            NEXT_PUBLIC_SUPABASE_URL: '',
            NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
            SUPABASE_SERVICE_ROLE_KEY: '',
            NEXT_PUBLIC_SENTRY_DSN: '',
            SENTRY_DSN: '',
            NEXT_PUBLIC_GA_MEASUREMENT_ID: '',
        },
    },
    projects: [
        { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /mobile\.spec/ },
        { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec/ },
    ],
});
