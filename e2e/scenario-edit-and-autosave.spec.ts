import { expect, test } from '@playwright/test';
import { chooseNewScenario, hasE2EAuth, signIn } from './helpers/auth';

test.describe('scenario edit and autosave', () => {
    test.skip(!hasE2EAuth, 'Requires E2E_AUTH_EMAIL and E2E_AUTH_PASSWORD.');

    test('renames scenario and exposes cloud save controls', async ({ page }) => {
        await signIn(page);
        await chooseNewScenario(page);

        await page.getByRole('button', { name: 'Rename scenario' }).click();
        const renameInput = page.locator('input[maxlength=\"22\"]').first();
        await renameInput.fill('E2E Scenario');
        await renameInput.press('Enter');
        await expect(page.getByRole('button', { name: 'Rename scenario' })).toHaveText('E2E Scenario');

        await page.getByRole('button', { name: 'File', exact: true }).click();
        await expect(page.getByRole('menuitem', { name: 'Cloud Saves...' })).toBeVisible();
    });
});
