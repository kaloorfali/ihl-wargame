import { expect, test } from '@playwright/test';
import { failOnPageErrors, importScenario, openSandbox, unitsOnMap } from './helpers/sandbox';
import { createLargeScenario } from './helpers/largeScenario.mjs';

test.describe('sandbox on a phone', () => {
    test('fits the screen and shows an imported scenario', async ({ page }) => {
        const errors = failOnPageErrors(page);
        await openSandbox(page);
        await importScenario(page, createLargeScenario({ units: 30, arrows: 10, zones: 5, annotations: 5 }));
        await expect(unitsOnMap(page)).toHaveCount(30);

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
        expect(errors).toEqual([]);
    });

    test('shows the public pages without sideways scrolling', async ({ page }) => {
        for (const path of ['/learn', '/about', '/blog', '/auth', '/view']) {
            await page.goto(path);
            await expect(page.locator('body')).not.toBeEmpty();
            expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
        }
    });
});
