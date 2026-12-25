import { expect, test } from '@playwright/test';
import { startNewScenario } from './helpers/sandbox';

test('renames the scenario, and keeps the name after a reload', async ({ page }) => {
    await startNewScenario(page);
    await page.getByRole('button', { name: 'Rename scenario' }).click();
    const nameField = page.locator('input[maxlength="22"]').first();
    await nameField.fill('E2E Scenario');
    await nameField.press('Enter');
    await expect(page.getByRole('button', { name: 'Rename scenario' })).toHaveText('E2E Scenario');

    await page.reload();
    await expect(page.getByRole('button', { name: 'Rename scenario' })).toHaveText('E2E Scenario');
});
