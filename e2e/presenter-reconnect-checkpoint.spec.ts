import { expect, test } from '@playwright/test';
import { chooseNewScenario, hasE2EAuth, signIn } from './helpers/auth';

test.describe('presenter reconnect checkpoint', () => {
    test.skip(!hasE2EAuth, 'Requires E2E_AUTH_EMAIL and E2E_AUTH_PASSWORD.');

    test('opens presenter settings and can generate a channel code', async ({ page }) => {
        await signIn(page);
        await chooseNewScenario(page);

        await page.getByRole('button', { name: /start presentation mode/i }).click();
        await expect(page.getByText(/presentation settings|presenting/i)).toBeVisible();

        const generateButton = page.getByRole('button', { name: /generate code|generate new code/i });
        await expect(generateButton).toBeVisible();
        await generateButton.click();

        await expect(page.getByRole('dialog').getByLabel('Audience share link')).toBeVisible({ timeout: 20_000 });
    });
});
