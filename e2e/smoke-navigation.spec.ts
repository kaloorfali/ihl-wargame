import { expect, test } from '@playwright/test';
import { hasE2EAuth } from './helpers/auth';
import { openSandbox } from './helpers/sandbox';

test.describe('public pages', () => {
    for (const [path, text] of [
        ['/learn', /humanitarian law/i],
        ['/about', /humanitarian law/i],
        ['/view', 'No Channel Code Provided'],
    ] as const) {
        test(`shows ${path}`, async ({ page }) => {
            await page.goto(path);
            await expect(page.getByText(text).first()).toBeVisible();
        });
    }

    test('shows the blog when there are posts', async ({ page }) => {
        const response = await page.goto('/blog');
        test.skip(response?.status() === 404, 'This installation has no blog posts.');
        await expect(page.getByText(/notes from the project/i)).toBeVisible();
    });

    test('opens the sandbox directly when there are no accounts', async ({ page }) => {
        test.skip(hasE2EAuth, 'This installation has accounts.');
        await openSandbox(page);
        await expect(page).toHaveURL(/\/sandbox$/);
    });
});
