import { expect, test } from '@playwright/test';
import { chooseNewScenario, hasE2EAuth, signIn } from './helpers/auth';
import { failOnPageErrors, placeUnit, unitsOnMap } from './helpers/sandbox';

test.describe('cloud saves', () => {
    test.skip(!hasE2EAuth, 'Requires E2E_AUTH_EMAIL and E2E_AUTH_PASSWORD.');

    test('saves a project, opens it after a reload and deletes it', async ({ page }) => {
        const errors = failOnPageErrors(page);
        const project = `Test ${Date.now()}`;
        await signIn(page);
        await chooseNewScenario(page);
        await placeUnit(page, 640, 300);
        await expect(unitsOnMap(page)).toHaveCount(1);

        const openCloudSaves = async () => {
            await page.getByRole('button', { name: 'File', exact: true }).click();
            await page.getByRole('menuitem', { name: /cloud saves/i }).click();
        };
        await openCloudSaves();
        await page.getByRole('button', { name: 'Save Current as New Project' }).click();
        await page.getByPlaceholder('Project name').fill(project);
        await page.getByPlaceholder('Project name').press('Enter');
        await expect(page.getByLabel(`Open actions for ${project}`)).toBeVisible();

        await page.reload();
        await page.getByRole('button', { name: new RegExp(project) }).first().click();
        await expect(unitsOnMap(page)).toHaveCount(1);

        await openCloudSaves();
        await page.getByLabel(`Open actions for ${project}`).click();
        await page.getByRole('button', { name: 'Delete', exact: true }).click();
        await page.getByRole('button', { name: 'Delete Slot' }).click();
        await expect(page.getByLabel(`Open actions for ${project}`)).toBeHidden();
        expect(errors).toEqual([]);
    });
});
