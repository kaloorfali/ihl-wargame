import { expect, test } from '@playwright/test';
import { chooseNewScenario, hasE2EAuth, signIn } from './helpers/auth';
import { placeUnit, unitsOnMap } from './helpers/sandbox';

test.describe('cloud saves', () => {
    test.skip(!hasE2EAuth, 'Requires E2E_AUTH_EMAIL and E2E_AUTH_PASSWORD.');

    test('saves only when asked, and opens the scenario again', async ({ page }) => {
        test.setTimeout(120_000);
        const writes: string[] = [];
        page.on('request', (request) => {
            if (['POST', 'PATCH', 'PUT'].includes(request.method()) && request.postData()?.includes('"slides"')) {
                writes.push(request.postData()!);
            }
        });
        const name = `E2E ${Date.now()}`;
        await signIn(page);
        await chooseNewScenario(page);
        await placeUnit(page, 640, 320);
        await page.keyboard.press('Escape');

        await page.getByRole('button', { name: 'File', exact: true }).click();
        await page.getByRole('menuitem', { name: 'Save', exact: true }).click();
        await page.getByRole('button', { name: 'Save Current as New Project' }).click();
        await page.getByPlaceholder('Project name').fill(name);
        await page.getByPlaceholder('Project name').press('Enter');
        await expect(page.getByRole('button', { name: `Save current scenario to ${name}` })).toBeVisible();
        expect(writes).toHaveLength(1);
        expect(writes[0].length).toBeLessThan(10_000);
        await page.getByRole('button', { name: 'Close' }).click();

        // The old autosave waited 15 seconds after a change.
        await placeUnit(page, 760, 380);
        await page.keyboard.press('Escape');
        await expect(unitsOnMap(page)).toHaveCount(2);
        await expect(page.getByText('Unsaved', { exact: true })).toBeVisible();
        await page.waitForTimeout(17_000);
        expect(writes).toHaveLength(1);

        await page.keyboard.press('Control+s');
        await expect.poll(() => writes.length).toBe(2);
        await expect(page.getByText('Unsaved', { exact: true })).toBeHidden();

        await page.reload();
        await page.getByText(name).first().click();
        await expect(unitsOnMap(page)).toHaveCount(2, { timeout: 60_000 });

        await page.getByRole('button', { name: 'File', exact: true }).click();
        await page.getByRole('menuitem', { name: 'Cloud Saves...' }).click();
        await page.getByRole('button', { name: `Open actions for ${name}` }).click();
        await page.getByRole('button', { name: 'Delete', exact: true }).click();
        await page.getByRole('button', { name: /delete/i }).last().click();
        await expect(page.getByRole('button', { name: `Open actions for ${name}` })).toBeHidden();
    });
});
