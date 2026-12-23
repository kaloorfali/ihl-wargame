import { expect, test } from '@playwright/test';
import { chooseNewScenario, hasE2EAuth, signIn } from './helpers/auth';

test.describe('cloud save slots', () => {
    test.skip(!hasE2EAuth, 'Requires E2E_AUTH_EMAIL and E2E_AUTH_PASSWORD.');

    test('opens cloud save slots modal from file menu', async ({ page }) => {
        await signIn(page);
        await chooseNewScenario(page);

        await page.getByRole('button', { name: 'File', exact: true }).click();
        await page.getByRole('menuitem', { name: 'Cloud Saves...' }).click();

        await expect(page.getByText('Cloud Saves')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Save Current as New Project' })).toBeVisible();
        await expect(page.getByText('No saved projects yet.')).toBeVisible();
    });
});
